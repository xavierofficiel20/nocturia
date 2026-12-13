import {
  detectImageMimeFromBytes,
  stripHtmlToPlainText,
  validatePublicImageUrl,
} from "./nocturia-tools";

interface CacheEntry {
  expiresAt: number;
  payload: unknown;
}

const RESPONSE_CACHE = new Map<string, CacheEntry>();
const RATE_LIMIT_BUCKETS = new Map<string, { count: number; resetAt: number }>();

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
const UPSTREAM_TIMEOUT_MS = 9000;

function jsonResponse(payload: unknown, status = 200, cacheSeconds = 0): Response {
  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
  };
  if (cacheSeconds > 0) {
    headers["cache-control"] = `public, max-age=${cacheSeconds}`;
  } else {
    headers["cache-control"] = "no-store";
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "local";
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = RATE_LIMIT_BUCKETS.get(key);
  if (!bucket || bucket.resetAt <= now) {
    RATE_LIMIT_BUCKETS.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

function getCached<T>(key: string): T | null {
  const entry = RESPONSE_CACHE.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    RESPONSE_CACHE.delete(key);
    return null;
  }
  return entry.payload as T;
}

function setCached(key: string, payload: unknown, ttlMs: number): void {
  if (RESPONSE_CACHE.size > 400) {
    const oldestKey = RESPONSE_CACHE.keys().next().value;
    if (oldestKey) RESPONSE_CACHE.delete(oldestKey);
  }
  RESPONSE_CACHE.set(key, { payload, expiresAt: Date.now() + ttlMs });
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        "user-agent": "Nocturia/2.0 (Anime Cinema Platform)",
        ...(init?.headers ?? {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const u = new URL(raw);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
    return null;
  } catch {
    return null;
  }
}

// ─── 1. trace.moe Anime Scene Finder ────────────────────────────────────────

async function handleTraceQuota(): Promise<Response> {
  const cached = getCached<unknown>("trace:quota");
  if (cached) return jsonResponse(cached, 200, 60);

  try {
    const res = await fetchWithTimeout("https://api.trace.moe/me");
    if (!res.ok)
      return jsonResponse(
        { ok: false, error: "Le service de reconnaissance est indisponible." },
        502,
      );
    const data = (await res.json()) as { quota?: number; quotaUsed?: number; concurrency?: number };
    const payload = {
      ok: true,
      quota: data.quota ?? 1000,
      quotaUsed: data.quotaUsed ?? 0,
      remaining: Math.max(0, (data.quota ?? 1000) - (data.quotaUsed ?? 0)),
    };
    setCached("trace:quota", payload, 60_000);
    return jsonResponse(payload, 200, 60);
  } catch {
    return jsonResponse(
      { ok: false, error: "Impossible de joindre le service de reconnaissance." },
      502,
    );
  }
}

interface TraceResultRaw {
  anilist?:
    | number
    | {
        id?: number;
        idMal?: number;
        title?: { native?: string; romaji?: string; english?: string };
        isAdult?: boolean;
      };
  filename?: string;
  episode?: number | string | null;
  from?: number;
  to?: number;
  similarity?: number;
  video?: string;
  image?: string;
}

async function handleTraceSearch(request: Request): Promise<Response> {
  const ip = getClientIp(request);
  if (!checkRateLimit(`trace:${ip}`, 12, 60_000)) {
    return jsonResponse(
      { ok: false, error: "Trop de recherches en peu de temps. Réessaie dans une minute." },
      429,
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  let upstreamRes: Response;

  try {
    if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as {
        imageUrl?: unknown;
        cutBorders?: unknown;
      } | null;
      if (!body || typeof body.imageUrl !== "string") {
        return jsonResponse(
          { ok: false, error: "Fournis une image ou une URL d'image valide." },
          400,
        );
      }
      const checked = validatePublicImageUrl(body.imageUrl);
      if (!checked.ok) {
        return jsonResponse({ ok: false, error: checked.error }, 400);
      }
      const cutBorders = body.cutBorders !== false ? "&cutBorders" : "";
      const target = `https://api.trace.moe/search?anilistInfo${cutBorders}&url=${encodeURIComponent(checked.url)}`;
      upstreamRes = await fetchWithTimeout(target);
    } else if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("image");
      const cutBorders = formData.get("cutBorders") !== "false" ? "&cutBorders" : "";
      if (!(file instanceof File)) {
        return jsonResponse({ ok: false, error: "Aucun fichier image reçu." }, 400);
      }
      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        return jsonResponse({ ok: false, error: "L'image doit faire moins de 4 Mo." }, 400);
      }
      const buffer = new Uint8Array(await file.arrayBuffer());
      const detectedMime = detectImageMimeFromBytes(buffer);
      if (!detectedMime) {
        return jsonResponse(
          { ok: false, error: "Format non pris en charge. Utilise JPG, PNG, WebP ou GIF." },
          400,
        );
      }
      upstreamRes = await fetchWithTimeout(
        `https://api.trace.moe/search?anilistInfo${cutBorders}`,
        {
          method: "POST",
          headers: { "content-type": detectedMime },
          body: buffer,
        },
      );
    } else {
      return jsonResponse(
        { ok: false, error: "Envoie une image (multipart) ou un JSON avec imageUrl." },
        400,
      );
    }
  } catch {
    return jsonResponse(
      { ok: false, error: "Impossible d'analyser cette image pour le moment." },
      502,
    );
  }

  if (!upstreamRes.ok) {
    return jsonResponse(
      {
        ok: false,
        error:
          upstreamRes.status === 429
            ? "Trop de recherches en même temps. Réessayez dans un instant."
            : "L'analyse n'a pas abouti. Essayez avec une autre image.",
      },
      upstreamRes.status === 429 ? 429 : 502,
    );
  }

  const data = (await upstreamRes.json()) as {
    frameCount?: number;
    error?: string;
    result?: TraceResultRaw[];
  };

  if (data.error) {
    return jsonResponse({ ok: false, error: data.error }, 400);
  }

  const matches = (data.result ?? [])
    .filter((item) => {
      if (typeof item.anilist === "object" && item.anilist?.isAdult) return false;
      return true;
    })
    .slice(0, 6)
    .map((item) => {
      const info = typeof item.anilist === "object" && item.anilist ? item.anilist : null;
      const anilistId = info?.id ?? (typeof item.anilist === "number" ? item.anilist : null);
      const title =
        info?.title?.english ??
        info?.title?.romaji ??
        info?.title?.native ??
        item.filename ??
        "Scène identifiée";
      return {
        anilistId,
        malId: info?.idMal ?? null,
        title,
        nativeTitle: info?.title?.native ?? null,
        episode: item.episode ?? null,
        from: Math.max(0, Math.round(item.from ?? 0)),
        to: Math.max(0, Math.round(item.to ?? 0)),
        similarity: Math.round((item.similarity ?? 0) * 1000) / 10,
        videoUrl: safeExternalUrl(item.video),
        imageUrl: safeExternalUrl(item.image),
      };
    });

  return jsonResponse({
    ok: true,
    frameCount: data.frameCount ?? 0,
    matches,
  });
}

// ─── 2. iTunes Anime OP / ED / OST Jukebox & Blind Test Audio ───────────────

interface ITunesResultRaw {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  trackViewUrl?: string;
}

async function handleThemesSearch(url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const limit = Math.max(1, Math.min(20, Number(url.searchParams.get("limit") ?? 10) || 10));
  if (!q) {
    return jsonResponse({ ok: false, error: "Paramètre de recherche requis." }, 400);
  }

  const cacheKey = `themes:${q.toLowerCase()}:${limit}`;
  const cached = getCached<unknown>(cacheKey);
  if (cached) return jsonResponse(cached, 200, 600);

  try {
    const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${limit}`;
    const res = await fetchWithTimeout(endpoint);
    if (!res.ok) return jsonResponse({ ok: false, error: "API audio indisponible." }, 502);
    const data = (await res.json()) as { results?: ITunesResultRaw[] };

    const tracks = (data.results ?? [])
      .filter((t) => Boolean(t.previewUrl && t.trackName))
      .map((t) => ({
        id: t.trackId ?? Math.floor(Math.random() * 1_000_000),
        title: t.trackName ?? "Titre inconnu",
        artist: t.artistName ?? "Artiste inconnu",
        album: t.collectionName ?? "",
        previewUrl: safeExternalUrl(t.previewUrl),
        artwork: safeExternalUrl((t.artworkUrl100 ?? "").replace("100x100bb", "400x400bb")),
        releaseYear: t.releaseDate ? t.releaseDate.slice(0, 4) : null,
        durationMs: t.trackTimeMillis ?? 0,
        appleMusicUrl: safeExternalUrl(t.trackViewUrl),
      }))
      .filter((t) => Boolean(t.previewUrl));

    const payload = { ok: true, query: q, tracks };
    setCached(cacheKey, payload, 30 * 60_000);
    return jsonResponse(payload, 200, 600);
  } catch {
    return jsonResponse({ ok: false, error: "Impossible de charger les thèmes musicaux." }, 502);
  }
}

// ─── 3. AniList Extended GraphQL (Characters, Birthdays, Studios) ───────────

async function queryAniList(query: string, variables: Record<string, unknown>): Promise<unknown> {
  const res = await fetchWithTimeout("https://graphql.anilist.co", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  return res.json();
}

async function handleCharacters(url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const mode = url.searchParams.get("mode") ?? "top";
  const page = Math.max(1, Math.min(20, Number(url.searchParams.get("page") ?? 1) || 1));

  const cacheKey = `chars:${mode}:${q.toLowerCase()}:${page}`;
  const cached = getCached<unknown>(cacheKey);
  if (cached) return jsonResponse(cached, 200, 600);

  const gql = `
    query ($page: Int, $search: String, $isBirthday: Boolean) {
      Page(page: $page, perPage: 16) {
        characters(
          search: $search,
          isBirthday: $isBirthday,
          sort: [FAVOURITES_DESC]
        ) {
          id
          name { full native }
          image { large }
          favourites
          age
          gender
          dateOfBirth { month day }
          description(asHtml: false)
          media(sort: POPULARITY_DESC, perPage: 2, type: ANIME) {
            nodes {
              id
              title { english romaji userPreferred }
              coverImage { large }
            }
          }
        }
      }
    }
  `;

  try {
    const vars: Record<string, unknown> = { page };
    if (q) vars["search"] = q;
    if (mode === "birthday" && !q) vars["isBirthday"] = true;

    const raw = (await queryAniList(gql, vars)) as {
      data?: {
        Page?: {
          characters?: Array<{
            id: number;
            name: { full?: string; native?: string };
            image?: { large?: string };
            favourites?: number;
            age?: string | null;
            gender?: string | null;
            dateOfBirth?: { month?: number | null; day?: number | null };
            description?: string | null;
            media?: {
              nodes?: Array<{
                id: number;
                title?: {
                  english?: string | null;
                  romaji?: string | null;
                  userPreferred?: string | null;
                };
                coverImage?: { large?: string | null };
              }>;
            };
          }>;
        };
      };
    };

    const characters = (raw.data?.Page?.characters ?? []).map((c) => {
      const mainAnime = c.media?.nodes?.[0] ?? null;
      return {
        id: c.id,
        name: c.name?.full ?? "Personnage",
        nativeName: c.name?.native ?? null,
        image: safeExternalUrl(c.image?.large),
        favourites: c.favourites ?? 0,
        age: c.age ?? null,
        gender: c.gender ?? null,
        birthday:
          c.dateOfBirth?.day && c.dateOfBirth?.month
            ? `${String(c.dateOfBirth.day).padStart(2, "0")}/${String(c.dateOfBirth.month).padStart(2, "0")}`
            : null,
        bio: c.description
          ? stripHtmlToPlainText(c.description)
              .replace(/~!([\s\S]*?)!~/g, "[Spoiler masqué]")
              .slice(0, 260)
          : null,
        anime: mainAnime
          ? {
              id: mainAnime.id,
              title:
                mainAnime.title?.english ??
                mainAnime.title?.romaji ??
                mainAnime.title?.userPreferred ??
                "Animé",
              cover: safeExternalUrl(mainAnime.coverImage?.large),
            }
          : null,
      };
    });

    const payload = { ok: true, mode, characters };
    setCached(cacheKey, payload, 15 * 60_000);
    return jsonResponse(payload, 200, 600);
  } catch {
    return jsonResponse(
      { ok: false, error: "Impossible de charger les personnages AniList." },
      502,
    );
  }
}

async function handleStudios(url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const cacheKey = `studios:${q.toLowerCase()}`;
  const cached = getCached<unknown>(cacheKey);
  if (cached) return jsonResponse(cached, 200, 900);

  const gql = `
    query ($search: String) {
      Page(page: 1, perPage: 12) {
        studios(search: $search, sort: [FAVOURITES_DESC]) {
          id
          name
          isAnimationStudio
          favourites
          siteUrl
          media(sort: POPULARITY_DESC, perPage: 4, isMain: true) {
            nodes {
              id
              title { english romaji userPreferred }
              coverImage { large }
              averageScore
              seasonYear
            }
          }
        }
      }
    }
  `;

  try {
    const vars: Record<string, unknown> = {};
    if (q) vars["search"] = q;
    const raw = (await queryAniList(gql, vars)) as {
      data?: {
        Page?: {
          studios?: Array<{
            id: number;
            name: string;
            isAnimationStudio?: boolean;
            favourites?: number;
            siteUrl?: string;
            media?: {
              nodes?: Array<{
                id: number;
                title?: {
                  english?: string | null;
                  romaji?: string | null;
                  userPreferred?: string | null;
                };
                coverImage?: { large?: string | null };
                averageScore?: number | null;
                seasonYear?: number | null;
              }>;
            };
          }>;
        };
      };
    };

    const studios = (raw.data?.Page?.studios ?? [])
      .filter((s) => s.isAnimationStudio !== false)
      .map((s) => ({
        id: s.id,
        name: s.name,
        favourites: s.favourites ?? 0,
        siteUrl: safeExternalUrl(s.siteUrl),
        topAnime: (s.media?.nodes ?? []).map((m) => ({
          id: m.id,
          title: m.title?.english ?? m.title?.romaji ?? m.title?.userPreferred ?? "Animé",
          cover: safeExternalUrl(m.coverImage?.large),
          score: m.averageScore ?? null,
          year: m.seasonYear ?? null,
        })),
      }));

    const payload = { ok: true, studios };
    setCached(cacheKey, payload, 20 * 60_000);
    return jsonResponse(payload, 200, 900);
  } catch {
    return jsonResponse({ ok: false, error: "Impossible de charger les studios." }, 502);
  }
}

// ─── 4. Kitsu + AniZip + Wikipedia FR Cross-Platform Enrichment ─────────────

async function handleCrossIntel(url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const anilistId = Number(url.searchParams.get("anilistId") ?? 0);
  if (!q && (!Number.isInteger(anilistId) || anilistId <= 0)) {
    return jsonResponse({ ok: false, error: "Spécifie un titre ou un identifiant AniList." }, 400);
  }

  const cacheKey = `intel:${anilistId}:${q.toLowerCase()}`;
  const cached = getCached<unknown>(cacheKey);
  if (cached) return jsonResponse(cached, 200, 900);

  const [kitsuRes, anizipRes, wikiRes] = await Promise.allSettled([
    q
      ? fetchWithTimeout(
          `https://kitsu.io/api/edge/anime?filter%5Btext%5D=${encodeURIComponent(q)}&page%5Blimit%5D=1`,
          { headers: { accept: "application/vnd.api+json" } },
        ).then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null),
    anilistId > 0
      ? fetchWithTimeout(`https://api.ani.zip/mappings?anilist_id=${anilistId}`).then((r) =>
          r.ok ? r.json() : null,
        )
      : Promise.resolve(null),
    q
      ? fetchWithTimeout(
          `https://fr.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=1&namespace=0&format=json`,
        )
          .then((r) =>
            r.ok ? (r.json() as Promise<[string, string[], string[], string[]]>) : null,
          )
          .then(async (open) => {
            const pageTitle = open?.[1]?.[0];
            if (!pageTitle) return null;
            const summaryRes = await fetchWithTimeout(
              `https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`,
            );
            return summaryRes.ok ? summaryRes.json() : null;
          })
      : Promise.resolve(null),
  ]);

  let kitsu: {
    id: string;
    slug: string;
    rating: number | null;
    ratingRank: number | null;
    popularityRank: number | null;
    ageRating: string | null;
    ageRatingGuide: string | null;
    episodeCount: number | null;
    url: string | null;
  } | null = null;

  if (kitsuRes.status === "fulfilled" && kitsuRes.value) {
    const first = (
      kitsuRes.value as { data?: Array<{ id: string; attributes?: Record<string, unknown> }> }
    ).data?.[0];
    if (first?.attributes) {
      const attr = first.attributes;
      const ratingNum = attr["averageRating"] ? Number(attr["averageRating"]) : null;
      kitsu = {
        id: first.id,
        slug: String(attr["slug"] ?? ""),
        rating: ratingNum && Number.isFinite(ratingNum) ? Math.round(ratingNum * 10) / 10 : null,
        ratingRank: typeof attr["ratingRank"] === "number" ? attr["ratingRank"] : null,
        popularityRank: typeof attr["popularityRank"] === "number" ? attr["popularityRank"] : null,
        ageRating: typeof attr["ageRating"] === "string" ? attr["ageRating"] : null,
        ageRatingGuide: typeof attr["ageRatingGuide"] === "string" ? attr["ageRatingGuide"] : null,
        episodeCount: typeof attr["episodeCount"] === "number" ? attr["episodeCount"] : null,
        url: attr["slug"] ? `https://kitsu.app/anime/${String(attr["slug"])}` : null,
      };
    }
  }

  let mappings: {
    malId: number | null;
    kitsuId: number | null;
    tmdbId: number | null;
    imdbId: string | null;
    frenchTitle: string | null;
    episodeGuide: Array<{
      number: number;
      title: string;
      airDate: string | null;
      rating: string | null;
      runtime: number | null;
      image: string | null;
    }>;
  } | null = null;

  if (anizipRes.status === "fulfilled" && anizipRes.value) {
    const z = anizipRes.value as {
      titles?: Record<string, string>;
      mappings?: Record<string, unknown>;
      episodes?: Record<
        string,
        {
          episodeNumber?: number;
          title?: Record<string, string>;
          airDate?: string;
          rating?: string;
          runtime?: number;
          image?: string;
        }
      >;
    };
    const m = z.mappings ?? {};
    const seenEpisodeNumbers = new Set<number>();
    const epEntries = Object.entries(z.episodes ?? {})
      .filter(([, ep]) => typeof ep.episodeNumber === "number" && ep.episodeNumber > 0)
      .sort(([keyA, a], [keyB, b]) => {
        const numDiff = (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0);
        if (numDiff !== 0) return numDiff;
        const aExact = keyA === String(a.episodeNumber) ? 0 : 1;
        const bExact = keyB === String(b.episodeNumber) ? 0 : 1;
        return aExact - bExact;
      })
      .filter(([, ep]) => {
        const num = ep.episodeNumber ?? 0;
        if (seenEpisodeNumbers.has(num)) return false;
        seenEpisodeNumbers.add(num);
        return true;
      })
      .slice(0, 24)
      .map(([, ep]) => ({
        number: ep.episodeNumber ?? 0,
        title:
          ep.title?.["fr"] ??
          ep.title?.["en"] ??
          ep.title?.["x-jat"] ??
          `Épisode ${ep.episodeNumber}`,
        airDate: ep.airDate ?? null,
        rating: ep.rating ?? null,
        runtime: ep.runtime ?? null,
        image: safeExternalUrl(ep.image),
      }));

    mappings = {
      malId: typeof m["mal_id"] === "number" ? m["mal_id"] : null,
      kitsuId: typeof m["kitsu_id"] === "number" ? m["kitsu_id"] : null,
      tmdbId: typeof m["themoviedb_id"] === "number" ? m["themoviedb_id"] : null,
      imdbId: typeof m["imdb_id"] === "string" ? m["imdb_id"] : null,
      frenchTitle: z.titles?.["fr"] ?? null,
      episodeGuide: epEntries,
    };
  }

  let wikipedia: {
    title: string;
    extract: string;
    url: string | null;
    thumbnail: string | null;
  } | null = null;

  if (wikiRes.status === "fulfilled" && wikiRes.value) {
    const w = wikiRes.value as {
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
      thumbnail?: { source?: string };
    };
    if (w.title && w.extract) {
      wikipedia = {
        title: w.title,
        extract: stripHtmlToPlainText(w.extract).slice(0, 480),
        url: safeExternalUrl(w.content_urls?.desktop?.page),
        thumbnail: safeExternalUrl(w.thumbnail?.source),
      };
    }
  }

  const payload = { ok: true, kitsu, mappings, wikipedia };
  setCached(cacheKey, payload, 30 * 60_000);
  return jsonResponse(payload, 200, 900);
}

// ─── 5. Live French Anime News Feed (Adala News + AnimOtaku RSS) ────────────

interface NewsItem {
  id: string;
  source: string;
  title: string;
  excerpt: string;
  link: string;
  pubDate: string;
  image: string | null;
}

function parseRssFeed(xml: string, source: string): NewsItem[] {
  const items: NewsItem[] = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRe.exec(xml)) !== null && items.length < 10) {
    const block = match[1] ?? "";
    const tag = (name: string) => {
      const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(block);
      return m?.[1] ? stripHtmlToPlainText(m[1]) : "";
    };
    const title = tag("title");
    const link = safeExternalUrl(tag("link"));
    if (!title || !link) continue;

    const descRaw = /<description[^>]*>([\s\S]*?)<\/description>/i.exec(block)?.[1] ?? "";
    const imgMatch =
      /<media:content[^>]+url=["']([^"']+)["']/i.exec(block) ??
      /<enclosure[^>]+url=["']([^"']+)["']/i.exec(block) ??
      /<img[^>]+src=["']([^"']+)["']/i.exec(descRaw);

    items.push({
      id: `${source}-${items.length}-${title.slice(0, 18)}`,
      source,
      title,
      excerpt: stripHtmlToPlainText(descRaw).slice(0, 190),
      link,
      pubDate: tag("pubDate"),
      image: safeExternalUrl(imgMatch?.[1]),
    });
  }

  return items;
}

async function handleAnimeNews(): Promise<Response> {
  const cached = getCached<unknown>("news:fr");
  if (cached) return jsonResponse(cached, 200, 600);

  const [adala, animotaku] = await Promise.allSettled([
    fetchWithTimeout("https://adala-news.fr/feed/").then((r) => (r.ok ? r.text() : "")),
    fetchWithTimeout("https://animotaku.fr/feed/").then((r) => (r.ok ? r.text() : "")),
  ]);

  const items: NewsItem[] = [];
  if (adala.status === "fulfilled" && adala.value) {
    items.push(...parseRssFeed(adala.value, "Adala News"));
  }
  if (animotaku.status === "fulfilled" && animotaku.value) {
    items.push(...parseRssFeed(animotaku.value, "AnimOtaku"));
  }

  items.sort((a, b) => {
    const ta = Date.parse(a.pubDate) || 0;
    const tb = Date.parse(b.pubDate) || 0;
    return tb - ta;
  });

  const payload = { ok: true, items: items.slice(0, 16) };
  setCached("news:fr", payload, 15 * 60_000);
  return jsonResponse(payload, 200, 600);
}

export interface HubTraceMatch {
  anilistId: number | null;
  malId: number | null;
  title: string;
  nativeTitle: string | null;
  episode: number | string | null;
  from: number;
  to: number;
  similarity: number;
  videoUrl: string | null;
  imageUrl: string | null;
}

export interface HubThemeTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  previewUrl: string | null;
  artwork: string | null;
  releaseYear: string | null;
  durationMs: number;
  appleMusicUrl: string | null;
}

export interface HubCharacter {
  id: number;
  name: string;
  nativeName: string | null;
  image: string | null;
  favourites: number;
  age: string | null;
  gender: string | null;
  birthday: string | null;
  bio: string | null;
  anime: {
    id: number;
    title: string;
    cover: string | null;
  } | null;
}

export interface HubStudio {
  id: number;
  name: string;
  favourites: number;
  siteUrl: string | null;
  topAnime: Array<{
    id: number;
    title: string;
    cover: string | null;
    score: number | null;
    year: number | null;
  }>;
}

export interface HubNewsItem {
  id: string;
  source: string;
  title: string;
  excerpt: string;
  link: string;
  pubDate: string;
  image: string | null;
}

export interface HubCrossIntel {
  kitsu: {
    id: string;
    slug: string;
    rating: number | null;
    ratingRank: number | null;
    popularityRank: number | null;
    ageRating: string | null;
    ageRatingGuide: string | null;
    episodeCount: number | null;
    url: string | null;
  } | null;
  mappings: {
    malId: number | null;
    kitsuId: number | null;
    tmdbId: number | null;
    imdbId: string | null;
    frenchTitle: string | null;
    episodeGuide: Array<{
      number: number;
      title: string;
      airDate: string | null;
      rating: string | null;
      runtime: number | null;
      image: string | null;
    }>;
  } | null;
  wikipedia: {
    title: string;
    extract: string;
    url: string | null;
    thumbnail: string | null;
  } | null;
}

async function readHubPayload<T extends { ok?: boolean; error?: string }>(
  res: Response,
): Promise<T> {
  const payload = (await res.json()) as T;
  if (!res.ok || payload.ok === false) {
    throw new Error(payload.error ?? `Erreur outil (${res.status})`);
  }
  return payload;
}

export async function searchTraceSceneByUrl(
  imageUrl: string,
  cutBorders = true,
): Promise<{ frameCount: number; matches: HubTraceMatch[] }> {
  const req = new Request("http://nocturia.internal/api/hub/trace", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "ai-agent" },
    body: JSON.stringify({ imageUrl, cutBorders }),
  });
  const data = await readHubPayload<{
    ok: boolean;
    error?: string;
    frameCount?: number;
    matches?: HubTraceMatch[];
  }>(await handleTraceSearch(req));
  return { frameCount: data.frameCount ?? 0, matches: data.matches ?? [] };
}

export async function searchAnimeThemesData(query: string, limit = 6): Promise<HubThemeTrack[]> {
  const safeLimit = Math.max(1, Math.min(12, Math.floor(limit) || 6));
  const url = new URL("http://nocturia.internal/api/hub/themes");
  url.searchParams.set("q", query.trim().slice(0, 80));
  url.searchParams.set("limit", String(safeLimit));
  const data = await readHubPayload<{
    ok: boolean;
    error?: string;
    tracks?: HubThemeTrack[];
  }>(await handleThemesSearch(url));
  return data.tracks ?? [];
}

export async function searchCharactersData(params: {
  query?: string;
  mode?: "top" | "birthday";
  limit?: number;
}): Promise<HubCharacter[]> {
  const url = new URL("http://nocturia.internal/api/hub/characters");
  if (params.query?.trim()) url.searchParams.set("q", params.query.trim().slice(0, 80));
  if (params.mode) url.searchParams.set("mode", params.mode);
  const data = await readHubPayload<{
    ok: boolean;
    error?: string;
    characters?: HubCharacter[];
  }>(await handleCharacters(url));
  const limit = Math.max(1, Math.min(12, Math.floor(params.limit ?? 8)));
  return (data.characters ?? []).slice(0, limit);
}

export async function searchStudiosData(query: string, limit = 6): Promise<HubStudio[]> {
  const url = new URL("http://nocturia.internal/api/hub/studios");
  if (query.trim()) url.searchParams.set("q", query.trim().slice(0, 80));
  const data = await readHubPayload<{
    ok: boolean;
    error?: string;
    studios?: HubStudio[];
  }>(await handleStudios(url));
  const safeLimit = Math.max(1, Math.min(10, Math.floor(limit) || 6));
  return (data.studios ?? []).slice(0, safeLimit);
}

export async function fetchCrossIntelData(params: {
  query?: string;
  anilistId?: number;
}): Promise<HubCrossIntel> {
  const url = new URL("http://nocturia.internal/api/hub/intel");
  if (params.query?.trim()) url.searchParams.set("q", params.query.trim().slice(0, 100));
  if (
    typeof params.anilistId === "number" &&
    Number.isInteger(params.anilistId) &&
    params.anilistId > 0
  ) {
    url.searchParams.set("anilistId", String(params.anilistId));
  }
  const data = await readHubPayload<{
    ok: boolean;
    error?: string;
    kitsu?: HubCrossIntel["kitsu"];
    mappings?: HubCrossIntel["mappings"];
    wikipedia?: HubCrossIntel["wikipedia"];
  }>(await handleCrossIntel(url));
  return {
    kitsu: data.kitsu ?? null,
    mappings: data.mappings ?? null,
    wikipedia: data.wikipedia ?? null,
  };
}

export async function fetchLatestAnimeNewsData(limit = 8): Promise<HubNewsItem[]> {
  const data = await readHubPayload<{
    ok: boolean;
    error?: string;
    items?: HubNewsItem[];
  }>(await handleAnimeNews());
  const safeLimit = Math.max(1, Math.min(16, Math.floor(limit) || 8));
  return (data.items ?? []).slice(0, safeLimit);
}

// ─── Main Router Entry Point ────────────────────────────────────────────────

export async function handleExternalHubRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/hub/")) return null;

  if (url.pathname === "/api/hub/trace/quota" && request.method === "GET") {
    return handleTraceQuota();
  }
  if (url.pathname === "/api/hub/trace" && request.method === "POST") {
    return handleTraceSearch(request);
  }
  if (url.pathname === "/api/hub/themes" && request.method === "GET") {
    return handleThemesSearch(url);
  }
  if (url.pathname === "/api/hub/characters" && request.method === "GET") {
    return handleCharacters(url);
  }
  if (url.pathname === "/api/hub/studios" && request.method === "GET") {
    return handleStudios(url);
  }
  if (url.pathname === "/api/hub/intel" && request.method === "GET") {
    return handleCrossIntel(url);
  }
  if (url.pathname === "/api/hub/news" && request.method === "GET") {
    return handleAnimeNews();
  }

  return jsonResponse({ ok: false, error: "Route /api/hub inconnue." }, 404);
}
