import { getSessionFromRequest } from "./auth.server";
import { getOptionalSupabaseServer } from "./supabase.server";
import { generateRoomCode, normalizeRoomCode, sanitizeChatMessage } from "./nocturia-pro";

const NO_STORE_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: NO_STORE_HEADERS });
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ ok: false, error: message }, status);
}

function isSameOriginMutation(request: Request): boolean {
  const origin = request.headers.get("origin");
  const expectedHost =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    new URL(request.url).host;

  if (origin) {
    try {
      return new URL(origin).host === expectedHost;
    } catch {
      return false;
    }
  }
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }
  return (
    request.headers.get("x-requested-with") === "XMLHttpRequest" ||
    secFetchSite === "same-origin" ||
    secFetchSite === "none"
  );
}

function safeImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function positiveInt(value: unknown): number | null {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/* ============================================================================
   Types partagés (Reviews, Watch Party, Notifications, AniList Sync)
   ============================================================================ */

export interface CommunityReview {
  id: string;
  animeId: number;
  animeTitle: string;
  animeCover: string | null;
  userId: string;
  authorName: string;
  authorAvatar: string | null;
  rating: number;
  title: string;
  body: string;
  hasSpoilers: boolean;
  episodeNumber: number | null;
  helpfulCount: number;
  viewerVotedHelpful: boolean;
  createdAt: string;
}

export interface WatchPartyMessage {
  id: string;
  roomCode: string;
  senderName: string;
  senderAvatar: string | null;
  content: string;
  messageType: "chat" | "system";
  createdAt: string;
}

export interface WatchPartyRoom {
  roomCode: string;
  hostUserId: string | null;
  hostName: string;
  animeId: number;
  animeTitle: string;
  coverImage: string | null;
  season: number;
  episode: number;
  totalEpisodes: number;
  language: "VOSTFR" | "VF" | "VO";
  isPlaying: boolean;
  playbackSeconds: number;
  syncedAt: string;
  createdAt: string;
  viewerCount: number;
  messages: WatchPartyMessage[];
}

/* ============================================================================
   Stockage serveur en mémoire (fallback instantané + bus SSE temps réel)
   ============================================================================ */

const memoryReviews: CommunityReview[] = [
  {
    id: "seed-review-frieren",
    animeId: 154587,
    animeTitle: "Frieren: Beyond Journey's End",
    animeCover:
      "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587-gNbdhiaEZBh0.jpg",
    userId: "community-curator",
    authorName: "Kaito · Équipe Nocturia",
    authorAvatar: null,
    rating: 10,
    title: "Une méditation rare sur le temps qui passe",
    body: "Direction artistique somptueuse de Madhouse et bande-son inoubliable d'Evan Call. Chaque épisode prend le temps de respirer sans jamais perdre en émotion.",
    hasSpoilers: false,
    episodeNumber: null,
    helpfulCount: 14,
    viewerVotedHelpful: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
  },
  {
    id: "seed-review-aot",
    animeId: 16498,
    animeTitle: "Attack on Titan",
    animeCover:
      "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx16498-73IhOXpJZiMF.jpg",
    userId: "community-curator-2",
    authorName: "Yuki",
    authorAvatar: null,
    rating: 9,
    title: "Un tournant magistral dès la première saison",
    body: "La tension dramatique et la mise en scène des combats en équipement tridimensionnel restent une référence absolue du shōnen moderne.",
    hasSpoilers: false,
    episodeNumber: null,
    helpfulCount: 9,
    viewerVotedHelpful: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 42).toISOString(),
  },
];

const memoryHelpfulVotes = new Set<string>(); // `${reviewId}::${voterKey}`
const memoryRooms = new Map<string, WatchPartyRoom>();
const roomSubscribers = new Map<string, Set<(event: string, data: unknown) => void>>();
const memoryPinnedByProfile = new Map<string, number[]>();

function broadcastRoomEvent(roomCode: string, event: string, data: unknown) {
  const subs = roomSubscribers.get(roomCode);
  if (!subs) return;
  for (const send of subs) {
    try {
      send(event, data);
    } catch {
      // Ignore closed stream
    }
  }
}

function getRoomViewerCount(roomCode: string): number {
  return Math.max(1, roomSubscribers.get(roomCode)?.size ?? 0);
}

/* ============================================================================
   1. Routes Avis Communautaires (/api/reviews)
   ============================================================================ */

function mapSupabaseReview(
  row: Record<string, unknown>,
  votedIds: ReadonlySet<string>,
): CommunityReview {
  const id = String(row["id"] ?? "");
  return {
    id,
    animeId: Number(row["anime_id"] ?? 0),
    animeTitle: String(row["anime_title"] ?? "Animé"),
    animeCover: typeof row["anime_cover"] === "string" ? row["anime_cover"] : null,
    userId: String(row["user_id"] ?? ""),
    authorName: String(row["author_name"] ?? "Membre"),
    authorAvatar: typeof row["author_avatar"] === "string" ? row["author_avatar"] : null,
    rating: Number(row["rating"] ?? 8),
    title: String(row["title"] ?? ""),
    body: String(row["body"] ?? ""),
    hasSpoilers: Boolean(row["has_spoilers"]),
    episodeNumber: typeof row["episode_number"] === "number" ? row["episode_number"] : null,
    helpfulCount: Number(row["helpful_count"] ?? 0),
    viewerVotedHelpful: votedIds.has(id),
    createdAt: String(row["created_at"] ?? new Date().toISOString()),
  };
}

async function handleReviewsRoutes(request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith("/api/reviews")) return null;

  const session = getSessionFromRequest(request);
  const supabase = getOptionalSupabaseServer();

  // GET /api/reviews?animeId=123 or GET /api/reviews/recent
  if (request.method === "GET" && (path === "/api/reviews" || path === "/api/reviews/recent")) {
    const animeIdParam = url.searchParams.get("animeId");
    const animeId = animeIdParam ? positiveInt(animeIdParam) : null;
    const limit = Math.min(30, Math.max(1, Number(url.searchParams.get("limit")) || 15));

    if (supabase) {
      try {
        let query = supabase
          .from("anime_reviews")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(limit);
        if (animeId) {
          query = query.eq("anime_id", animeId);
        }
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          const votedIds = new Set<string>();
          if (session && data.length > 0) {
            const ids = data.map((r) => String(r["id"]));
            const { data: votes } = await supabase
              .from("anime_review_votes")
              .select("review_id")
              .eq("user_id", session.discordId)
              .in("review_id", ids);
            for (const v of votes ?? []) {
              votedIds.add(String(v["review_id"]));
            }
          }
          const reviews = data.map((r) =>
            mapSupabaseReview(r as Record<string, unknown>, votedIds),
          );
          return jsonResponse({ ok: true, reviews, source: "supabase" });
        }
      } catch {
        // Fallback mémoire si la migration SQL n'a pas encore été exécutée
      }
    }

    const voterKey = session?.discordId ?? "guest";
    const list = (animeId ? memoryReviews.filter((r) => r.animeId === animeId) : memoryReviews)
      .slice(0, limit)
      .map((r) => ({
        ...r,
        viewerVotedHelpful: memoryHelpfulVotes.has(`${r.id}::${voterKey}`),
      }));
    return jsonResponse({ ok: true, reviews: list, source: "memory" });
  }

  // POST /api/reviews (Publier / mettre à jour un avis)
  if (request.method === "POST" && path === "/api/reviews") {
    if (!isSameOriginMutation(request)) {
      return errorResponse("Requête refusée (origine invalide)", 403);
    }
    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse("Corps JSON invalide", 400);
    }

    const animeId = positiveInt(payload["animeId"]);
    const animeTitle = String(payload["animeTitle"] ?? "")
      .trim()
      .slice(0, 140);
    const animeCover = safeImageUrl(payload["animeCover"]);
    const rating = Number(payload["rating"]);
    const title = String(payload["title"] ?? "")
      .trim()
      .slice(0, 100);
    const body = String(payload["body"] ?? "")
      .trim()
      .slice(0, 2000);
    const hasSpoilers = Boolean(payload["hasSpoilers"]);
    const epRaw = payload["episodeNumber"];
    const episodeNumber =
      epRaw !== null && epRaw !== undefined && epRaw !== "" ? positiveInt(epRaw) : null;
    const authorNameInput = String(payload["authorName"] ?? "")
      .trim()
      .slice(0, 40);

    if (!animeId || !animeTitle) return errorResponse("Animé invalide", 400);
    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
      return errorResponse("Note invalide (1 à 10)", 400);
    }
    if (body.length < 10) {
      return errorResponse("Votre avis doit contenir au moins 10 caractères.", 400);
    }

    const authorName = session
      ? authorNameInput || session.globalName || session.username
      : authorNameInput || "Spectateur invité";
    const userId =
      session?.discordId ?? `guest-${authorName.toLowerCase().replace(/[^a-z0-9]/g, "") || "anon"}`;

    if (supabase && session) {
      try {
        const { data: existing } = await supabase
          .from("anime_reviews")
          .select("id")
          .eq("user_id", session.discordId)
          .eq("anime_id", animeId)
          .is("episode_number", episodeNumber)
          .maybeSingle();

        const rowPayload = {
          anime_id: animeId,
          anime_title: animeTitle,
          anime_cover: animeCover,
          user_id: session.discordId,
          author_name: authorName,
          author_avatar: session.avatar
            ? `https://cdn.discordapp.com/avatars/${session.discordId}/${session.avatar}.png?size=128`
            : null,
          rating,
          title,
          body,
          has_spoilers: hasSpoilers,
          episode_number: episodeNumber,
          updated_at: new Date().toISOString(),
        };

        const query = existing?.id
          ? supabase
              .from("anime_reviews")
              .update(rowPayload)
              .eq("id", existing.id)
              .select("*")
              .single()
          : supabase.from("anime_reviews").insert(rowPayload).select("*").single();

        const { data, error } = await query;
        if (!error && data) {
          return jsonResponse({
            ok: true,
            review: mapSupabaseReview(data as Record<string, unknown>, new Set()),
          });
        }
      } catch {
        // Fallback mémoire si la table n'existe pas encore
      }
    }

    const review: CommunityReview = {
      id: crypto.randomUUID(),
      animeId,
      animeTitle,
      animeCover,
      userId,
      authorName,
      authorAvatar: null,
      rating,
      title,
      body,
      hasSpoilers,
      episodeNumber,
      helpfulCount: 0,
      viewerVotedHelpful: false,
      createdAt: new Date().toISOString(),
    };
    const existingIdx = memoryReviews.findIndex(
      (r) => r.userId === userId && r.animeId === animeId && r.episodeNumber === episodeNumber,
    );
    if (existingIdx >= 0) {
      memoryReviews[existingIdx] = {
        ...review,
        id: memoryReviews[existingIdx]!.id,
        helpfulCount: memoryReviews[existingIdx]!.helpfulCount,
      };
      return jsonResponse({ ok: true, review: memoryReviews[existingIdx] });
    }
    memoryReviews.unshift(review);
    return jsonResponse({ ok: true, review }, 201);
  }

  // POST /api/reviews/:id/helpful
  const helpfulMatch = path.match(/^\/api\/reviews\/([^/]+)\/helpful$/);
  if (request.method === "POST" && helpfulMatch) {
    if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
    const reviewId = decodeURIComponent(helpfulMatch[1]!);
    const voterKey = session?.discordId ?? "guest";

    if (supabase && session) {
      try {
        const { data: existingVote } = await supabase
          .from("anime_review_votes")
          .select("review_id")
          .eq("review_id", reviewId)
          .eq("user_id", session.discordId)
          .maybeSingle();

        if (existingVote) {
          await supabase
            .from("anime_review_votes")
            .delete()
            .eq("review_id", reviewId)
            .eq("user_id", session.discordId);
        } else {
          await supabase
            .from("anime_review_votes")
            .insert({ review_id: reviewId, user_id: session.discordId });
        }

        const { data: updated } = await supabase
          .from("anime_reviews")
          .select("helpful_count")
          .eq("id", reviewId)
          .maybeSingle();

        if (updated) {
          return jsonResponse({
            ok: true,
            voted: !existingVote,
            helpfulCount: Number(updated["helpful_count"] ?? 0),
          });
        }
      } catch {
        // Fallback mémoire
      }
    }

    const found = memoryReviews.find((r) => r.id === reviewId);
    if (!found) return errorResponse("Avis introuvable", 404);
    const key = `${reviewId}::${voterKey}`;
    if (memoryHelpfulVotes.has(key)) {
      memoryHelpfulVotes.delete(key);
      found.helpfulCount = Math.max(0, found.helpfulCount - 1);
      return jsonResponse({ ok: true, voted: false, helpfulCount: found.helpfulCount });
    }
    memoryHelpfulVotes.add(key);
    found.helpfulCount += 1;
    return jsonResponse({ ok: true, voted: true, helpfulCount: found.helpfulCount });
  }

  // DELETE /api/reviews/:id
  const deleteMatch = path.match(/^\/api\/reviews\/([^/]+)$/);
  if (request.method === "DELETE" && deleteMatch) {
    if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
    const reviewId = decodeURIComponent(deleteMatch[1]!);

    if (supabase && session) {
      try {
        const { error } = await supabase
          .from("anime_reviews")
          .delete()
          .eq("id", reviewId)
          .eq("user_id", session.discordId);
        if (!error) return jsonResponse({ ok: true });
      } catch {
        // Fallback mémoire
      }
    }

    const idx = memoryReviews.findIndex((r) => r.id === reviewId);
    if (idx < 0) return errorResponse("Avis introuvable", 404);
    memoryReviews.splice(idx, 1);
    return jsonResponse({ ok: true });
  }

  return null;
}

/* ============================================================================
   2. Routes Watch Party (/api/watch-party) + Temps réel SSE
   ============================================================================ */

async function loadRoom(roomCode: string): Promise<WatchPartyRoom | null> {
  const cached = memoryRooms.get(roomCode);
  if (cached) {
    return { ...cached, viewerCount: getRoomViewerCount(roomCode) };
  }
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return null;

  try {
    const { data: roomRow } = await supabase
      .from("watch_parties")
      .select("*")
      .eq("room_code", roomCode)
      .maybeSingle();
    if (!roomRow) return null;

    const { data: msgRows } = await supabase
      .from("watch_party_messages")
      .select("*")
      .eq("room_code", roomCode)
      .order("created_at", { ascending: true })
      .limit(100);

    const room: WatchPartyRoom = {
      roomCode: String(roomRow["room_code"]),
      hostUserId: typeof roomRow["host_user_id"] === "string" ? roomRow["host_user_id"] : null,
      hostName: String(roomRow["host_name"] ?? "Hôte"),
      animeId: Number(roomRow["anime_id"] ?? 1),
      animeTitle: String(roomRow["anime_title"] ?? "Animé"),
      coverImage: typeof roomRow["cover_image"] === "string" ? roomRow["cover_image"] : null,
      season: Number(roomRow["season"] ?? 1),
      episode: Number(roomRow["episode"] ?? 1),
      totalEpisodes: Number(roomRow["total_episodes"] ?? 12),
      language:
        roomRow["language"] === "VF" || roomRow["language"] === "VO"
          ? roomRow["language"]
          : "VOSTFR",
      isPlaying: Boolean(roomRow["is_playing"]),
      playbackSeconds: Number(roomRow["playback_seconds"] ?? 0),
      syncedAt: String(roomRow["synced_at"] ?? new Date().toISOString()),
      createdAt: String(roomRow["created_at"] ?? new Date().toISOString()),
      viewerCount: getRoomViewerCount(roomCode),
      messages: (msgRows ?? []).map((m) => ({
        id: String(m["id"]),
        roomCode: String(m["room_code"]),
        senderName: String(m["sender_name"] ?? "Membre"),
        senderAvatar: typeof m["sender_avatar"] === "string" ? m["sender_avatar"] : null,
        content: String(m["content"] ?? ""),
        messageType: m["message_type"] === "system" ? "system" : "chat",
        createdAt: String(m["created_at"] ?? new Date().toISOString()),
      })),
    };
    memoryRooms.set(roomCode, room);
    return room;
  } catch {
    return null;
  }
}

async function handleWatchPartyRoutes(request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith("/api/watch-party")) return null;

  const session = getSessionFromRequest(request);
  const supabase = getOptionalSupabaseServer();

  // POST /api/watch-party — Créer une nouvelle salle
  if (request.method === "POST" && path === "/api/watch-party") {
    if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse("Corps JSON invalide", 400);
    }

    const animeId = positiveInt(payload["animeId"]);
    const animeTitle = String(payload["animeTitle"] ?? "")
      .trim()
      .slice(0, 140);
    if (!animeId || !animeTitle) return errorResponse("Choisis un animé valide.", 400);

    const roomCode = generateRoomCode(6);
    const hostName =
      String(payload["hostName"] ?? "")
        .trim()
        .slice(0, 32) ||
      session?.globalName ||
      session?.username ||
      "Hôte Nocturia";
    const coverImage = safeImageUrl(payload["coverImage"]);
    const season = positiveInt(payload["season"]) ?? 1;
    const episode = positiveInt(payload["episode"]) ?? 1;
    const totalEpisodes = positiveInt(payload["totalEpisodes"]) ?? 12;
    const language =
      payload["language"] === "VF" || payload["language"] === "VO" ? payload["language"] : "VOSTFR";
    const nowIso = new Date().toISOString();

    const welcomeMsg: WatchPartyMessage = {
      id: crypto.randomUUID(),
      roomCode,
      senderName: "Nocturia",
      senderAvatar: null,
      content: `${hostName} a ouvert la salle pour ${animeTitle} (S${season} · Ép. ${episode}).`,
      messageType: "system",
      createdAt: nowIso,
    };

    const room: WatchPartyRoom = {
      roomCode,
      hostUserId: session?.discordId ?? null,
      hostName,
      animeId,
      animeTitle,
      coverImage,
      season,
      episode,
      totalEpisodes,
      language,
      isPlaying: false,
      playbackSeconds: 0,
      syncedAt: nowIso,
      createdAt: nowIso,
      viewerCount: 1,
      messages: [welcomeMsg],
    };

    memoryRooms.set(roomCode, room);

    if (supabase) {
      try {
        await supabase.from("watch_parties").insert({
          room_code: roomCode,
          host_user_id: session?.discordId ?? null,
          host_name: hostName,
          anime_id: animeId,
          anime_title: animeTitle,
          cover_image: coverImage,
          season,
          episode,
          total_episodes: totalEpisodes,
          language,
          is_playing: false,
          playback_seconds: 0,
          synced_at: nowIso,
        });
        await supabase.from("watch_party_messages").insert({
          id: welcomeMsg.id,
          room_code: roomCode,
          sender_name: welcomeMsg.senderName,
          content: welcomeMsg.content,
          message_type: "system",
          created_at: nowIso,
        });
      } catch {
        // Garde le fonctionnement mémoire si la migration SQL n'est pas encore appliquée
      }
    }

    return jsonResponse({ ok: true, room }, 201);
  }

  // GET /api/watch-party/:code/stream — Flux temps réel SSE
  const streamMatch = path.match(/^\/api\/watch-party\/([^/]+)\/stream$/);
  if (request.method === "GET" && streamMatch) {
    const code = normalizeRoomCode(decodeURIComponent(streamMatch[1]!));
    if (!code) return errorResponse("Code de salle invalide", 400);
    const room = await loadRoom(code);
    if (!room) return errorResponse("Salle introuvable ou expirée", 404);

    const encoder = new TextEncoder();
    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream({
      start(controller) {
        const send = (event: string, data: unknown) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        let subs = roomSubscribers.get(code);
        if (!subs) {
          subs = new Set();
          roomSubscribers.set(code, subs);
        }
        subs.add(send);

        const currentViewerCount = subs.size;
        send("init", { ...room, viewerCount: currentViewerCount });
        broadcastRoomEvent(code, "presence", { viewerCount: currentViewerCount });

        const heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(": keepalive\n\n"));
          } catch {
            clearInterval(heartbeat);
          }
        }, 20_000);

        cleanup = () => {
          clearInterval(heartbeat);
          subs?.delete(send);
          if (subs && subs.size === 0) {
            roomSubscribers.delete(code);
          } else {
            broadcastRoomEvent(code, "presence", { viewerCount: getRoomViewerCount(code) });
          }
        };

        request.signal.addEventListener("abort", () => {
          cleanup?.();
          try {
            controller.close();
          } catch {
            // Already closed
          }
        });
      },
      cancel() {
        cleanup?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  // GET /api/watch-party/:code
  const getMatch = path.match(/^\/api\/watch-party\/([^/]+)$/);
  if (request.method === "GET" && getMatch) {
    const code = normalizeRoomCode(decodeURIComponent(getMatch[1]!));
    if (!code) return errorResponse("Code de salle invalide", 400);
    const room = await loadRoom(code);
    if (!room) return errorResponse("Salle introuvable ou expirée", 404);
    return jsonResponse({ ok: true, room });
  }

  // POST /api/watch-party/:code/sync
  const syncMatch = path.match(/^\/api\/watch-party\/([^/]+)\/sync$/);
  if (request.method === "POST" && syncMatch) {
    if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
    const code = normalizeRoomCode(decodeURIComponent(syncMatch[1]!));
    if (!code) return errorResponse("Code de salle invalide", 400);
    const room = await loadRoom(code);
    if (!room) return errorResponse("Salle introuvable", 404);

    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse("Corps JSON invalide", 400);
    }

    const actorName =
      String(payload["actorName"] ?? "")
        .trim()
        .slice(0, 32) ||
      session?.globalName ||
      session?.username ||
      "Un membre";

    const nextSeason = positiveInt(payload["season"]) ?? room.season;
    const nextEpisode = positiveInt(payload["episode"]) ?? room.episode;
    const nextPlaying =
      typeof payload["isPlaying"] === "boolean" ? payload["isPlaying"] : room.isPlaying;
    const nextSeconds =
      typeof payload["playbackSeconds"] === "number" &&
      Number.isFinite(payload["playbackSeconds"]) &&
      payload["playbackSeconds"] >= 0
        ? Math.min(86_400, payload["playbackSeconds"])
        : room.playbackSeconds;
    const nowIso = new Date().toISOString();

    const episodeChanged = nextEpisode !== room.episode || nextSeason !== room.season;

    room.season = nextSeason;
    room.episode = nextEpisode;
    room.isPlaying = nextPlaying;
    room.playbackSeconds = nextSeconds;
    room.syncedAt = nowIso;

    let systemMsg: WatchPartyMessage | null = null;
    if (episodeChanged) {
      systemMsg = {
        id: crypto.randomUUID(),
        roomCode: code,
        senderName: "Nocturia",
        senderAvatar: null,
        content: `${actorName} est passé à S${nextSeason} · Ép. ${nextEpisode}.`,
        messageType: "system",
        createdAt: nowIso,
      };
      room.messages = [...room.messages.slice(-99), systemMsg];
    }

    memoryRooms.set(code, room);

    if (supabase) {
      try {
        await supabase
          .from("watch_parties")
          .update({
            season: nextSeason,
            episode: nextEpisode,
            is_playing: nextPlaying,
            playback_seconds: nextSeconds,
            synced_at: nowIso,
          })
          .eq("room_code", code);
        if (systemMsg) {
          await supabase.from("watch_party_messages").insert({
            id: systemMsg.id,
            room_code: code,
            sender_name: systemMsg.senderName,
            content: systemMsg.content,
            message_type: "system",
            created_at: nowIso,
          });
        }
      } catch {
        // Ignore if table not migrated yet
      }
    }

    broadcastRoomEvent(code, "sync", {
      season: room.season,
      episode: room.episode,
      isPlaying: room.isPlaying,
      playbackSeconds: room.playbackSeconds,
      syncedAt: room.syncedAt,
      systemMessage: systemMsg,
    });

    return jsonResponse({ ok: true, room });
  }

  // POST /api/watch-party/:code/chat
  const chatMatch = path.match(/^\/api\/watch-party\/([^/]+)\/chat$/);
  if (request.method === "POST" && chatMatch) {
    if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
    const code = normalizeRoomCode(decodeURIComponent(chatMatch[1]!));
    if (!code) return errorResponse("Code de salle invalide", 400);
    const room = await loadRoom(code);
    if (!room) return errorResponse("Salle introuvable", 404);

    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse("Corps JSON invalide", 400);
    }

    const content = sanitizeChatMessage(String(payload["content"] ?? ""));
    if (!content) return errorResponse("Message vide", 400);

    const senderName =
      String(payload["senderName"] ?? "")
        .trim()
        .slice(0, 32) ||
      session?.globalName ||
      session?.username ||
      "Invité";

    const msg: WatchPartyMessage = {
      id: crypto.randomUUID(),
      roomCode: code,
      senderName,
      senderAvatar: session?.avatar
        ? `https://cdn.discordapp.com/avatars/${session.discordId}/${session.avatar}.png?size=64`
        : null,
      content,
      messageType: "chat",
      createdAt: new Date().toISOString(),
    };

    room.messages = [...room.messages.slice(-99), msg];
    memoryRooms.set(code, room);

    if (supabase) {
      try {
        await supabase.from("watch_party_messages").insert({
          id: msg.id,
          room_code: code,
          user_id: session?.discordId ?? null,
          sender_name: msg.senderName,
          sender_avatar: msg.senderAvatar,
          content: msg.content,
          message_type: "chat",
          created_at: msg.createdAt,
        });
      } catch {
        // Ignore if table not migrated yet
      }
    }

    broadcastRoomEvent(code, "message", msg);
    return jsonResponse({ ok: true, message: msg }, 201);
  }

  return null;
}

/* ============================================================================
   3. Routes Synchronisation AniList (OAuth + 1-clic username GraphQL)
   ============================================================================ */

interface AniListSyncedItem {
  animeId: number;
  title: string;
  coverImage: string | null;
  status: "En cours" | "À voir" | "Terminés" | "Favoris";
  episode: number;
  totalEpisodes: number;
  score: number | null;
}

function mapAniListStatus(status: string): "En cours" | "À voir" | "Terminés" | "Favoris" {
  switch (status) {
    case "CURRENT":
    case "REPEATING":
      return "En cours";
    case "COMPLETED":
      return "Terminés";
    default:
      return "À voir";
  }
}

async function fetchAniListMediaList(params: {
  username?: string;
  accessToken?: string;
}): Promise<{ username: string; anilistUserId: number | null; items: AniListSyncedItem[] }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (params.accessToken) {
    headers["Authorization"] = `Bearer ${params.accessToken}`;
  }

  let resolvedUsername = params.username?.trim() ?? "";
  let anilistUserId: number | null = null;

  if (params.accessToken && !resolvedUsername) {
    const viewerRes = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers,
      body: JSON.stringify({ query: "query { Viewer { id name } }" }),
      signal: AbortSignal.timeout(8_000),
    });
    const viewerJson = (await viewerRes.json()) as {
      data?: { Viewer?: { id: number; name: string } };
    };
    resolvedUsername = viewerJson.data?.Viewer?.name ?? "";
    anilistUserId = viewerJson.data?.Viewer?.id ?? null;
  }

  if (!resolvedUsername) {
    throw new Error("Nom d'utilisateur AniList introuvable.");
  }

  const query = `
    query ($userName: String) {
      MediaListCollection(userName: $userName, type: ANIME) {
        user { id name }
        lists {
          entries {
            status
            progress
            score(format: POINT_10)
            media {
              id
              episodes
              title { english romaji userPreferred }
              coverImage { large extraLarge }
            }
          }
        }
      }
    }
  `;

  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables: { userName: resolvedUsername } }),
    signal: AbortSignal.timeout(10_000),
  });

  const json = (await res.json()) as {
    data?: {
      MediaListCollection?: {
        user?: { id: number; name: string };
        lists?: Array<{
          entries?: Array<{
            status: string;
            progress: number;
            score: number | null;
            media: {
              id: number;
              episodes: number | null;
              title: {
                english: string | null;
                romaji: string | null;
                userPreferred: string | null;
              };
              coverImage: { large: string | null; extraLarge: string | null };
            };
          }>;
        }>;
      };
    };
    errors?: Array<{ message: string }>;
  };

  if (!res.ok || json.errors?.length || !json.data?.MediaListCollection) {
    throw new Error(json.errors?.[0]?.message ?? "Profil AniList introuvable ou privé.");
  }

  const collection = json.data.MediaListCollection;
  const dedup = new Map<number, AniListSyncedItem>();

  for (const list of collection.lists ?? []) {
    for (const entry of list.entries ?? []) {
      if (!entry.media?.id) continue;
      dedup.set(entry.media.id, {
        animeId: entry.media.id,
        title:
          entry.media.title.english ??
          entry.media.title.userPreferred ??
          entry.media.title.romaji ??
          `Animé #${entry.media.id}`,
        coverImage: entry.media.coverImage.large ?? entry.media.coverImage.extraLarge ?? null,
        status: mapAniListStatus(entry.status),
        episode: Math.max(0, Number(entry.progress) || 0),
        totalEpisodes: Math.max(1, Number(entry.media.episodes) || 12),
        score:
          typeof entry.score === "number" && entry.score > 0
            ? Math.min(10, Math.round(entry.score))
            : null,
      });
    }
  }

  return {
    username: collection.user?.name ?? resolvedUsername,
    anilistUserId: collection.user?.id ?? anilistUserId,
    items: [...dedup.values()].slice(0, 250),
  };
}

async function handleAniListSyncRoutes(request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith("/api/anilist-sync")) return null;

  const session = getSessionFromRequest(request);
  const supabase = getOptionalSupabaseServer();
  const oauthConfigured = Boolean(
    process.env["ANILIST_CLIENT_ID"] && process.env["ANILIST_CLIENT_SECRET"],
  );

  // GET /api/anilist-sync/status
  if (request.method === "GET" && path === "/api/anilist-sync/status") {
    let connection: Record<string, unknown> | null = null;
    if (supabase && session) {
      try {
        const { data } = await supabase
          .from("anilist_connections")
          .select("anilist_username, last_synced_at, last_imported_count, auto_sync")
          .eq("user_id", session.discordId)
          .maybeSingle();
        if (data) connection = data as Record<string, unknown>;
      } catch {
        // Table non encore migrée
      }
    }
    return jsonResponse({ ok: true, oauthConfigured, connection });
  }

  // GET /api/anilist-sync/oauth/start
  if (request.method === "GET" && path === "/api/anilist-sync/oauth/start") {
    const clientId = process.env["ANILIST_CLIENT_ID"]?.trim();
    if (!clientId) {
      return errorResponse(
        "OAuth AniList non configuré sur le serveur (ajoute ANILIST_CLIENT_ID et ANILIST_CLIENT_SECRET). Utilise la synchro par pseudo AniList juste en dessous.",
        503,
      );
    }
    const redirectUri =
      process.env["ANILIST_REDIRECT_URI"]?.trim() ||
      `${url.origin}/api/anilist-sync/oauth/callback`;
    const authUrl = new URL("https://anilist.co/api/v2/oauth/authorize");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    return Response.redirect(authUrl.toString(), 302);
  }

  // GET /api/anilist-sync/oauth/callback
  if (request.method === "GET" && path === "/api/anilist-sync/oauth/callback") {
    const code = url.searchParams.get("code");
    const clientId = process.env["ANILIST_CLIENT_ID"]?.trim();
    const clientSecret = process.env["ANILIST_CLIENT_SECRET"]?.trim();
    const redirectUri =
      process.env["ANILIST_REDIRECT_URI"]?.trim() ||
      `${url.origin}/api/anilist-sync/oauth/callback`;

    if (!code || !clientId || !clientSecret) {
      return Response.redirect(`${url.origin}/ma-liste?anilistError=config`, 302);
    }
    try {
      const tokenRes = await fetch("https://anilist.co/api/v2/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          code,
        }),
      });
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        return Response.redirect(`${url.origin}/ma-liste?anilistError=token`, 302);
      }
      const synced = await fetchAniListMediaList({ accessToken: tokenJson.access_token });
      if (supabase && session) {
        await supabase.from("anilist_connections").upsert(
          {
            user_id: session.discordId,
            anilist_user_id: synced.anilistUserId,
            anilist_username: synced.username,
            access_token: tokenJson.access_token,
            last_synced_at: new Date().toISOString(),
            last_imported_count: synced.items.length,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      }
      return Response.redirect(
        `${url.origin}/ma-liste?anilistSynced=${encodeURIComponent(synced.username)}`,
        302,
      );
    } catch {
      return Response.redirect(`${url.origin}/ma-liste?anilistError=sync`, 302);
    }
  }

  // POST /api/anilist-sync/pull — Synchronisation 1-clic par pseudo AniList
  if (request.method === "POST" && path === "/api/anilist-sync/pull") {
    if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse("Corps JSON invalide", 400);
    }

    const username = String(payload["username"] ?? "")
      .trim()
      .slice(0, 60);
    if (!username || !/^[a-zA-Z0-9_-]{2,60}$/.test(username)) {
      return errorResponse("Entre un pseudo AniList valide (lettres, chiffres, _ ou -).", 400);
    }

    try {
      const synced = await fetchAniListMediaList({ username });
      if (supabase && session) {
        try {
          await supabase.from("anilist_connections").upsert(
            {
              user_id: session.discordId,
              anilist_user_id: synced.anilistUserId,
              anilist_username: synced.username,
              last_synced_at: new Date().toISOString(),
              last_imported_count: synced.items.length,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );
        } catch {
          // Ignore si table pas encore créée
        }
      }
      return jsonResponse({
        ok: true,
        username: synced.username,
        count: synced.items.length,
        items: synced.items,
      });
    } catch (error) {
      return errorResponse(
        error instanceof Error ? error.message : "Impossible de récupérer la liste AniList.",
        400,
      );
    }
  }

  return null;
}

/* ============================================================================
   4. Routes Vitrine Profil (Top 4 épinglés) & Notifications serveur
   ============================================================================ */

async function handleProfileShowcaseRoutes(request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (path !== "/api/profile/pinned" && path !== "/api/notifications") return null;

  const session = getSessionFromRequest(request);
  const supabase = getOptionalSupabaseServer();

  if (path === "/api/profile/pinned") {
    const profileId = url.searchParams.get("profileId") ?? "";
    if (request.method === "GET") {
      if (supabase && session && profileId) {
        try {
          const { data } = await supabase
            .from("profiles")
            .select("pinned_anime_ids")
            .eq("id", profileId)
            .eq("user_id", session.discordId)
            .maybeSingle();
          if (data && Array.isArray(data["pinned_anime_ids"])) {
            return jsonResponse({ ok: true, pinnedAnimeIds: data["pinned_anime_ids"] });
          }
        } catch {
          // Fallback mémoire
        }
      }
      return jsonResponse({
        ok: true,
        pinnedAnimeIds: memoryPinnedByProfile.get(profileId) ?? [],
      });
    }

    if (request.method === "PUT") {
      if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
      let payload: Record<string, unknown>;
      try {
        payload = (await request.json()) as Record<string, unknown>;
      } catch {
        return errorResponse("Corps JSON invalide", 400);
      }
      const targetProfileId = String(payload["profileId"] ?? profileId).trim();
      const rawIds = Array.isArray(payload["pinnedAnimeIds"]) ? payload["pinnedAnimeIds"] : [];
      const cleanIds = [
        ...new Set(rawIds.map(positiveInt).filter((n): n is number => n !== null)),
      ].slice(0, 4);

      if (targetProfileId) {
        memoryPinnedByProfile.set(targetProfileId, cleanIds);
      }

      if (supabase && session && targetProfileId) {
        try {
          await supabase
            .from("profiles")
            .update({ pinned_anime_ids: cleanIds, updated_at: new Date().toISOString() })
            .eq("id", targetProfileId)
            .eq("user_id", session.discordId);
        } catch {
          // Ignore si colonne pas encore migrée
        }
      }
      return jsonResponse({ ok: true, pinnedAnimeIds: cleanIds });
    }
  }

  if (path === "/api/notifications" && request.method === "GET") {
    if (supabase && session) {
      try {
        const { data } = await supabase
          .from("user_notifications")
          .select("*")
          .eq("user_id", session.discordId)
          .order("created_at", { ascending: false })
          .limit(20);
        if (Array.isArray(data)) {
          return jsonResponse({ ok: true, notifications: data });
        }
      } catch {
        // Table non migrée
      }
    }
    return jsonResponse({ ok: true, notifications: [] });
  }

  if (path === "/api/notifications" && request.method === "POST") {
    if (!isSameOriginMutation(request)) return errorResponse("Requête refusée", 403);
    if (supabase && session) {
      try {
        await supabase
          .from("user_notifications")
          .update({ is_read: true })
          .eq("user_id", session.discordId)
          .eq("is_read", false);
      } catch {
        // Table non migrée
      }
    }
    return jsonResponse({ ok: true });
  }

  return null;
}

/* ============================================================================
   Point d'entrée unique pour src/server.ts
   ============================================================================ */

export async function handleProFeaturesRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;

  return (
    (await handleReviewsRoutes(request, url)) ??
    (await handleWatchPartyRoutes(request, url)) ??
    (await handleAniListSyncRoutes(request, url)) ??
    (await handleProfileShowcaseRoutes(request, url))
  );
}
