import { createClearSessionCookie, getSessionFromRequest, isSessionKicked } from "./auth.server";
import { getOptionalSupabaseServer, type getSupabaseServer } from "./supabase.server";
import { logSiteActivity } from "./site-logger.server";
import type {
  CompareAnimeItem,
  CustomCollection,
  EpisodeMoment,
  GameRoundRecord,
  NocturiaExtrasState,
  RecentlyViewedAnime,
} from "./nocturia-extras";
import type { AnimePersonalNote } from "./anime-notes";

const NO_STORE_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: NO_STORE_HEADERS });
}

function errorResponse(message: string, status = 500, details?: unknown): Response {
  console.error(`[Extras Routes] ${status} - ${message}`, details ?? "");
  return jsonResponse({ ok: false, error: message }, status);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

function positiveInt(value: unknown): number | null {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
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
    request.headers.get("x-requested-with") === "XMLHttpRequest" || secFetchSite === "same-origin"
  );
}

function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9_-]{1,64}$/i.test(value);
}

async function ensureUserExists(
  supabase: ReturnType<typeof getSupabaseServer>,
  session: NonNullable<ReturnType<typeof getSessionFromRequest>>,
) {
  const { error } = await supabase.from("users").upsert(
    {
      discord_id: session.discordId,
      username: session.globalName ?? session.username,
      avatar: session.avatar,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "discord_id" },
  );
  if (error) throw new Error(`ensureUserExists: ${error.message}`);
}

async function verifySessionAndDb(request: Request): Promise<
  | {
      ok: true;
      session: NonNullable<ReturnType<typeof getSessionFromRequest>>;
      supabase: ReturnType<typeof getSupabaseServer>;
    }
  | { ok: false; response: Response }
> {
  const session = getSessionFromRequest(request);
  if (!session) return { ok: false, response: errorResponse("Non authentifié", 401) };

  const supabase = getOptionalSupabaseServer();
  if (!supabase)
    return { ok: false, response: errorResponse("Base de données non configurée", 503) };

  const { data: sessionUser } = await supabase
    .from("users")
    .select("force_logout_at, is_banned, role")
    .eq("discord_id", session.discordId)
    .maybeSingle();

  if (isSessionKicked(session, sessionUser?.force_logout_at)) {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ ok: false, authenticated: false, kicked: true, error: "SESSION_KICKED" }),
        {
          status: 401,
          headers: {
            ...NO_STORE_HEADERS,
            "Set-Cookie": createClearSessionCookie(),
          },
        },
      ),
    };
  }

  if (
    sessionUser?.is_banned &&
    session.discordId !== "1409981197043372164" &&
    sessionUser?.role !== "founder"
  ) {
    return {
      ok: false,
      response: errorResponse("Compte suspendu", 403),
    };
  }

  return { ok: true, session, supabase };
}

/**
 * Vérifie strictement que le profile_id appartient au user_id (discord_id) connecté.
 */
async function resolveAuthorizedProfileId(
  supabase: ReturnType<typeof getSupabaseServer>,
  discordId: string,
  username: string,
  requestedProfileId?: string | null,
): Promise<string> {
  if (requestedProfileId && isUuid(requestedProfileId)) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", requestedProfileId)
      .eq("user_id", discordId)
      .maybeSingle();
    if (error) throw new Error(`profile auth: ${error.message}`);
    if (data?.id) return data.id;
  }

  const { data: settings } = await supabase
    .from("user_settings")
    .select("active_profile_id")
    .eq("user_id", discordId)
    .maybeSingle();

  if (settings?.active_profile_id && isUuid(settings.active_profile_id)) {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", settings.active_profile_id)
      .eq("user_id", discordId)
      .maybeSingle();
    if (data?.id) return data.id;
  }

  const { data: primary } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", discordId)
    .eq("is_primary", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (primary?.id) return primary.id;

  const { data: first } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", discordId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (first?.id) return first.id;

  const { data: created, error: createError } = await supabase
    .from("profiles")
    .insert({
      user_id: discordId,
      name: username || "Profil principal",
      is_primary: true,
      avatar_source: "initial",
      banner_source: "gradient",
      accent_gradient: "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
    })
    .select("id")
    .single();

  if (createError || !created?.id) {
    throw new Error(`default profile creation: ${createError?.message ?? "unknown"}`);
  }
  return created.id;
}

function sanitizeCompareItems(raw: unknown): CompareAnimeItem[] {
  if (!Array.isArray(raw)) return [];
  const result: CompareAnimeItem[] = [];
  for (const item of raw.slice(-2)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = positiveInt(obj["id"]);
    if (!id) continue;
    const title = typeof obj["title"] === "string" ? obj["title"].trim().slice(0, 180) : "";
    if (!title) continue;
    result.push({
      id,
      title,
      coverImage: safeImageUrl(obj["coverImage"]),
      score:
        typeof obj["score"] === "number" && Number.isFinite(obj["score"])
          ? Math.round(obj["score"])
          : null,
      episodes:
        typeof obj["episodes"] === "number" && Number.isFinite(obj["episodes"])
          ? Math.max(0, Math.round(obj["episodes"]))
          : 0,
      year:
        typeof obj["year"] === "number" && Number.isFinite(obj["year"])
          ? Math.round(obj["year"])
          : null,
      format: typeof obj["format"] === "string" ? obj["format"].slice(0, 24) : null,
      popularity:
        typeof obj["popularity"] === "number" && Number.isFinite(obj["popularity"])
          ? Math.max(0, Math.round(obj["popularity"]))
          : null,
      studio: typeof obj["studio"] === "string" ? obj["studio"].slice(0, 80) : null,
      genres: Array.isArray(obj["genres"])
        ? obj["genres"]
            .filter((g): g is string => typeof g === "string")
            .map((g) => g.slice(0, 40))
            .slice(0, 8)
        : [],
    });
  }
  return result;
}

async function handleGetExtras(request: Request): Promise<Response> {
  const auth = await verifySessionAndDb(request);
  if (!auth.ok) return auth.response;

  const { session, supabase } = auth;
  const url = new URL(request.url);
  const requestedProfileId = url.searchParams.get("profileId");

  try {
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.globalName ?? session.username,
      requestedProfileId,
    );

    const [
      extrasRes,
      recentRes,
      tagsRes,
      momentsRes,
      collectionsRes,
      arcadeStatsRes,
      arcadeRoundsRes,
      pollVotesRes,
    ] = await Promise.all([
      supabase
        .from("user_extras")
        .select("*")
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId)
        .maybeSingle(),
      supabase
        .from("recently_viewed")
        .select("anime_id, title, cover_image, score, year, viewed_at")
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId)
        .order("viewed_at", { ascending: false })
        .limit(12),
      supabase
        .from("anime_tags")
        .select("anime_id, tags")
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId),
      supabase
        .from("episode_moments")
        .select("id, anime_id, episode, label, created_at")
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("custom_collections")
        .select("id, name, created_at, custom_collection_items(anime_id, added_at)")
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId)
        .order("created_at", { ascending: false })
        .limit(12),
      supabase.from("arcade_stats").select("*").eq("user_id", session.discordId).maybeSingle(),
      supabase
        .from("arcade_rounds")
        .select("id, game_id, game_label, score, played_at")
        .eq("user_id", session.discordId)
        .order("played_at", { ascending: false })
        .limit(6),
      supabase
        .from("community_poll_votes")
        .select("poll_id, option_id")
        .eq("user_id", session.discordId),
    ]);

    const recentlyViewed: RecentlyViewedAnime[] = (recentRes.data ?? []).map((row) => ({
      id: Number(row.anime_id),
      title: String(row.title ?? ""),
      coverImage: typeof row.cover_image === "string" ? row.cover_image : null,
      score: typeof row.score === "number" ? row.score : null,
      year: typeof row.year === "number" ? row.year : null,
      viewedAt: row.viewed_at ? new Date(row.viewed_at).getTime() : Date.now(),
    }));

    const tagsByAnime: Record<string, string[]> = {};
    for (const row of tagsRes.data ?? []) {
      const tags = Array.isArray(row.tags)
        ? row.tags.filter((t): t is string => typeof t === "string")
        : [];
      if (tags.length > 0) {
        tagsByAnime[String(row.anime_id)] = tags;
      }
    }

    const momentsByAnime: Record<string, EpisodeMoment[]> = {};
    for (const row of momentsRes.data ?? []) {
      const key = String(row.anime_id);
      const list = momentsByAnime[key] ?? [];
      if (list.length < 20) {
        list.push({
          id: String(row.id),
          episode: Number(row.episode) || 1,
          label: String(row.label ?? ""),
          createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
        });
        momentsByAnime[key] = list;
      }
    }

    const collections: CustomCollection[] = (collectionsRes.data ?? []).map((row) => {
      const rawItems = Array.isArray(row.custom_collection_items)
        ? (row.custom_collection_items as { anime_id?: unknown }[])
        : [];
      return {
        id: String(row.id),
        name: String(row.name ?? ""),
        animeIds: rawItems
          .map((item) => positiveInt(item.anime_id))
          .filter((id): id is number => id !== null),
        createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
      };
    });

    const recentRounds: GameRoundRecord[] = (arcadeRoundsRes.data ?? []).map((row) => ({
      id: String(row.id),
      gameId: String(row.game_id ?? ""),
      gameLabel: String(row.game_label ?? ""),
      score: Number(row.score) || 0,
      playedAt: row.played_at ? new Date(row.played_at).getTime() : Date.now(),
    }));

    const pollVotes: Record<string, string> = {};
    const discoveredSecrets: string[] = [];
    for (const row of pollVotesRes.data ?? []) {
      if (typeof row.poll_id === "string" && typeof row.option_id === "string") {
        if (row.poll_id.startsWith("__secret__")) {
          const secretId = row.poll_id.slice("__secret__".length);
          if (isValidSlug(secretId)) discoveredSecrets.push(secretId);
        } else {
          pollVotes[row.poll_id] = row.option_id;
        }
      }
    }

    const bestScoresRaw = arcadeStatsRes.data?.best_scores;
    const bestScores: Record<string, number> = {};
    if (bestScoresRaw && typeof bestScoresRaw === "object" && !Array.isArray(bestScoresRaw)) {
      for (const [k, v] of Object.entries(bestScoresRaw as Record<string, unknown>)) {
        if (typeof v === "number" && Number.isFinite(v)) bestScores[k] = v;
      }
    }

    const extrasRow = extrasRes.data;
    const state: NocturiaExtrasState = {
      recentlyViewed,
      tagsByAnime,
      momentsByAnime,
      collections,
      compareItems: sanitizeCompareItems(extrasRow?.compare_items),
      yearlyGoalEpisodes:
        typeof extrasRow?.yearly_goal_episodes === "number"
          ? Math.max(10, Math.min(2000, extrasRow.yearly_goal_episodes))
          : 100,
      streakDays:
        typeof extrasRow?.streak_days === "number" ? Math.max(1, extrasRow.streak_days) : 1,
      bestStreakDays:
        typeof extrasRow?.best_streak_days === "number"
          ? Math.max(1, extrasRow.best_streak_days)
          : 1,
      lastActiveDate:
        typeof extrasRow?.last_active_date === "string" ? extrasRow.last_active_date : null,
      gameStats: {
        totalXp:
          typeof arcadeStatsRes.data?.total_xp === "number" ? arcadeStatsRes.data.total_xp : 0,
        gamesPlayed:
          typeof arcadeStatsRes.data?.games_played === "number"
            ? arcadeStatsRes.data.games_played
            : 0,
        bestStreak:
          typeof arcadeStatsRes.data?.best_streak === "number"
            ? arcadeStatsRes.data.best_streak
            : 0,
        bestScores,
        recentRounds,
      },
      pollVotes,
      bingoChecked: Array.isArray(extrasRow?.bingo_checked)
        ? extrasRow.bingo_checked.filter(
            (n: unknown): n is number =>
              typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 8,
          )
        : [],
      hiddenAnimeIds: Array.isArray(extrasRow?.hidden_anime_ids)
        ? extrasRow.hidden_anime_ids.filter(
            (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0,
          )
        : [],
      discoveredSecrets,
    };

    const hasCloudData = Boolean(
      extrasRow ||
      recentlyViewed.length > 0 ||
      Object.keys(tagsByAnime).length > 0 ||
      Object.keys(momentsByAnime).length > 0 ||
      collections.length > 0 ||
      arcadeStatsRes.data ||
      Object.keys(pollVotes).length > 0 ||
      discoveredSecrets.length > 0,
    );

    return jsonResponse({ ok: true, profileId, hasCloudData, extras: state });
  } catch (error) {
    return errorResponse("Erreur lecture synchronisation extras", 500, String(error));
  }
}

async function handlePutExtras(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return errorResponse("Origine non autorisée", 403);
  }
  const auth = await verifySessionAndDb(request);
  if (!auth.ok) return auth.response;

  let body: { profileId?: string | null; extras?: Partial<NocturiaExtrasState> };
  try {
    body = (await request.json()) as {
      profileId?: string | null;
      extras?: Partial<NocturiaExtrasState>;
    };
  } catch {
    return errorResponse("Body JSON invalide", 400);
  }

  if (!body?.extras || typeof body.extras !== "object") {
    return errorResponse("Objet extras manquant", 400);
  }

  const { session, supabase } = auth;
  const extras = body.extras;

  try {
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.globalName ?? session.username,
      body.profileId ?? null,
    );

    const nowIso = new Date().toISOString();

    // 1. user_extras (objectif, streak, comparateur, bingo, masqués)
    const yearlyGoal =
      typeof extras.yearlyGoalEpisodes === "number" && Number.isFinite(extras.yearlyGoalEpisodes)
        ? Math.max(10, Math.min(2000, Math.round(extras.yearlyGoalEpisodes)))
        : 100;
    const streakDays =
      typeof extras.streakDays === "number" && Number.isFinite(extras.streakDays)
        ? Math.max(1, Math.min(3650, Math.round(extras.streakDays)))
        : 1;
    const bestStreakDays =
      typeof extras.bestStreakDays === "number" && Number.isFinite(extras.bestStreakDays)
        ? Math.max(streakDays, Math.min(3650, Math.round(extras.bestStreakDays)))
        : streakDays;
    const lastActiveDate =
      typeof extras.lastActiveDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(extras.lastActiveDate)
        ? extras.lastActiveDate
        : null;
    const bingoChecked = Array.isArray(extras.bingoChecked)
      ? [
          ...new Set(
            extras.bingoChecked.filter(
              (n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 8,
            ),
          ),
        ]
      : [];
    const hiddenAnimeIds = Array.isArray(extras.hiddenAnimeIds)
      ? [
          ...new Set(
            extras.hiddenAnimeIds.map((n) => positiveInt(n)).filter((n): n is number => n !== null),
          ),
        ].slice(0, 200)
      : [];

    await supabase.from("user_extras").upsert(
      {
        user_id: session.discordId,
        profile_id: profileId,
        yearly_goal_episodes: yearlyGoal,
        streak_days: streakDays,
        best_streak_days: bestStreakDays,
        last_active_date: lastActiveDate,
        compare_items: sanitizeCompareItems(extras.compareItems),
        bingo_checked: bingoChecked,
        hidden_anime_ids: hiddenAnimeIds,
        updated_at: nowIso,
      },
      { onConflict: "user_id,profile_id" },
    );

    // 2. recently_viewed (synchronisation complète des 12 derniers)
    if (Array.isArray(extras.recentlyViewed)) {
      const cleanedRecent = extras.recentlyViewed
        .slice(0, 12)
        .map((item) => {
          const animeId = positiveInt(item?.id);
          const title = typeof item?.title === "string" ? item.title.trim().slice(0, 180) : "";
          if (!animeId || !title) return null;
          return {
            user_id: session.discordId,
            profile_id: profileId,
            anime_id: animeId,
            title,
            cover_image: safeImageUrl(item.coverImage),
            score:
              typeof item.score === "number" && Number.isFinite(item.score)
                ? Math.round(item.score)
                : null,
            year:
              typeof item.year === "number" && Number.isFinite(item.year)
                ? Math.round(item.year)
                : null,
            viewed_at:
              typeof item.viewedAt === "number" && Number.isFinite(item.viewedAt)
                ? new Date(item.viewedAt).toISOString()
                : nowIso,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      await supabase
        .from("recently_viewed")
        .delete()
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId);

      if (cleanedRecent.length > 0) {
        await supabase
          .from("recently_viewed")
          .upsert(cleanedRecent, { onConflict: "profile_id,anime_id" });
      }
    }

    // 3. anime_tags
    if (extras.tagsByAnime && typeof extras.tagsByAnime === "object") {
      const tagRows: {
        user_id: string;
        profile_id: string;
        anime_id: number;
        tags: string[];
        updated_at: string;
      }[] = [];
      for (const [k, rawTags] of Object.entries(extras.tagsByAnime).slice(0, 200)) {
        const animeId = positiveInt(k);
        if (!animeId || !Array.isArray(rawTags)) continue;
        const tags = [
          ...new Set(
            rawTags
              .filter((t): t is string => typeof t === "string")
              .map((t) => t.trim().slice(0, 40))
              .filter(Boolean),
          ),
        ].slice(0, 12);
        if (tags.length > 0) {
          tagRows.push({
            user_id: session.discordId,
            profile_id: profileId,
            anime_id: animeId,
            tags,
            updated_at: nowIso,
          });
        }
      }

      await supabase
        .from("anime_tags")
        .delete()
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId);

      if (tagRows.length > 0) {
        await supabase.from("anime_tags").upsert(tagRows, { onConflict: "profile_id,anime_id" });
      }
    }

    // 4. episode_moments
    if (extras.momentsByAnime && typeof extras.momentsByAnime === "object") {
      const momentRows: {
        user_id: string;
        profile_id: string;
        anime_id: number;
        episode: number;
        label: string;
        created_at: string;
      }[] = [];
      for (const [k, list] of Object.entries(extras.momentsByAnime).slice(0, 100)) {
        const animeId = positiveInt(k);
        if (!animeId || !Array.isArray(list)) continue;
        for (const m of list.slice(0, 20)) {
          const ep = positiveInt(m?.episode) ?? 1;
          const label = typeof m?.label === "string" ? m.label.trim().slice(0, 120) : "";
          if (!label) continue;
          momentRows.push({
            user_id: session.discordId,
            profile_id: profileId,
            anime_id: animeId,
            episode: ep,
            label,
            created_at:
              typeof m.createdAt === "number" && Number.isFinite(m.createdAt)
                ? new Date(m.createdAt).toISOString()
                : nowIso,
          });
        }
      }

      await supabase
        .from("episode_moments")
        .delete()
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId);

      if (momentRows.length > 0) {
        await supabase.from("episode_moments").insert(momentRows);
      }
    }

    // 5. custom_collections + custom_collection_items
    if (Array.isArray(extras.collections)) {
      await supabase
        .from("custom_collections")
        .delete()
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId);

      for (const col of extras.collections.slice(0, 12)) {
        const name = typeof col?.name === "string" ? col.name.trim().slice(0, 40) : "";
        if (!name) continue;
        const insertPayload: {
          id?: string;
          user_id: string;
          profile_id: string;
          name: string;
          created_at: string;
          updated_at: string;
        } = {
          user_id: session.discordId,
          profile_id: profileId,
          name,
          created_at:
            typeof col.createdAt === "number" && Number.isFinite(col.createdAt)
              ? new Date(col.createdAt).toISOString()
              : nowIso,
          updated_at: nowIso,
        };
        if (isUuid(col.id)) insertPayload.id = col.id;

        const { data: createdCol } = await supabase
          .from("custom_collections")
          .insert(insertPayload)
          .select("id")
          .single();

        if (createdCol?.id && Array.isArray(col.animeIds) && col.animeIds.length > 0) {
          const itemRows = [
            ...new Set(
              col.animeIds.map((id) => positiveInt(id)).filter((id): id is number => id !== null),
            ),
          ]
            .slice(0, 200)
            .map((animeId) => ({
              collection_id: createdCol.id,
              anime_id: animeId,
              added_at: nowIso,
            }));

          if (itemRows.length > 0) {
            await supabase
              .from("custom_collection_items")
              .upsert(itemRows, { onConflict: "collection_id,anime_id" });
          }
        }
      }
    }

    // 6. arcade_stats & arcade_rounds (niveau compte)
    if (extras.gameStats && typeof extras.gameStats === "object") {
      const gs = extras.gameStats;
      const bestScores: Record<string, number> = {};
      if (gs.bestScores && typeof gs.bestScores === "object") {
        for (const [k, v] of Object.entries(gs.bestScores).slice(0, 20)) {
          if (isValidSlug(k) && typeof v === "number" && Number.isFinite(v)) {
            bestScores[k] = Math.max(0, Math.round(v));
          }
        }
      }

      await supabase.from("arcade_stats").upsert(
        {
          user_id: session.discordId,
          total_xp:
            typeof gs.totalXp === "number" && Number.isFinite(gs.totalXp)
              ? Math.max(0, Math.round(gs.totalXp))
              : 0,
          games_played:
            typeof gs.gamesPlayed === "number" && Number.isFinite(gs.gamesPlayed)
              ? Math.max(0, Math.round(gs.gamesPlayed))
              : 0,
          best_streak:
            typeof gs.bestStreak === "number" && Number.isFinite(gs.bestStreak)
              ? Math.max(0, Math.round(gs.bestStreak))
              : 0,
          best_scores: bestScores,
          updated_at: nowIso,
        },
        { onConflict: "user_id" },
      );

      if (Array.isArray(gs.recentRounds)) {
        const roundRows = gs.recentRounds
          .slice(0, 6)
          .map((r) => {
            if (!isValidSlug(r?.gameId)) return null;
            const gameLabel =
              typeof r.gameLabel === "string" ? r.gameLabel.trim().slice(0, 60) : r.gameId;
            return {
              user_id: session.discordId,
              game_id: r.gameId,
              game_label: gameLabel,
              score:
                typeof r.score === "number" && Number.isFinite(r.score)
                  ? Math.max(0, Math.round(r.score))
                  : 0,
              streak: 0,
              played_at:
                typeof r.playedAt === "number" && Number.isFinite(r.playedAt)
                  ? new Date(r.playedAt).toISOString()
                  : nowIso,
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null);

        await supabase.from("arcade_rounds").delete().eq("user_id", session.discordId);
        if (roundRows.length > 0) {
          await supabase.from("arcade_rounds").insert(roundRows);
        }
      }
    }

    // 7. community_poll_votes & easter eggs secrets (niveau compte)
    const voteRows: {
      poll_id: string;
      user_id: string;
      option_id: string;
      voted_at: string;
    }[] = [];

    if (extras.pollVotes && typeof extras.pollVotes === "object") {
      for (const [pollId, optionId] of Object.entries(extras.pollVotes).slice(0, 30)) {
        if (!pollId.startsWith("__secret__") && isValidSlug(pollId) && isValidSlug(optionId)) {
          voteRows.push({
            poll_id: pollId,
            user_id: session.discordId,
            option_id: optionId,
            voted_at: nowIso,
          });
        }
      }
    }

    if (Array.isArray(extras.discoveredSecrets)) {
      for (const secretId of extras.discoveredSecrets.slice(0, 20)) {
        if (isValidSlug(secretId)) {
          voteRows.push({
            poll_id: `__secret__${secretId}`,
            user_id: session.discordId,
            option_id: "discovered",
            voted_at: nowIso,
          });
        }
      }
    }

    if (voteRows.length > 0) {
      await supabase
        .from("community_poll_votes")
        .upsert(voteRows, { onConflict: "poll_id,user_id" });
    }

    logSiteActivity({
      category: "extras",
      level: "info",
      eventType: "extras:sync",
      userId: session.discordId,
      username: session.username,
      path: "/api/extras",
      method: request.method,
      statusCode: 200,
      details: "Données extras, collections et arcade synchronisées",
      metadata: { profileId },
    });

    return jsonResponse({ ok: true, profileId, syncedAt: nowIso });
  } catch (error) {
    return errorResponse("Erreur sauvegarde synchronisation extras", 500, String(error));
  }
}

async function handleGetNotes(request: Request): Promise<Response> {
  const auth = await verifySessionAndDb(request);
  if (!auth.ok) return auth.response;

  const { session, supabase } = auth;
  const requestedProfileId = new URL(request.url).searchParams.get("profileId");

  try {
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.globalName ?? session.username,
      requestedProfileId,
    );

    const { data, error } = await supabase
      .from("anime_notes")
      .select("anime_id, rating, note, updated_at")
      .eq("user_id", session.discordId)
      .eq("profile_id", profileId);

    if (error) return errorResponse("Erreur lecture notes", 500, error.message);

    const notes: Record<string, AnimePersonalNote> = {};
    for (const row of data ?? []) {
      notes[String(row.anime_id)] = {
        rating: typeof row.rating === "number" ? row.rating : null,
        note: typeof row.note === "string" ? row.note : "",
        updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
      };
    }

    return jsonResponse({ ok: true, profileId, notes });
  } catch (error) {
    return errorResponse("Erreur lecture notes", 500, String(error));
  }
}

async function handlePutNotes(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return errorResponse("Origine non autorisée", 403);
  }
  const auth = await verifySessionAndDb(request);
  if (!auth.ok) return auth.response;

  let body: {
    profileId?: string | null;
    animeId?: number;
    rating?: number | null;
    note?: string;
    notes?: Record<string, AnimePersonalNote>;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return errorResponse("Body JSON invalide", 400);
  }

  const { session, supabase } = auth;

  try {
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.globalName ?? session.username,
      body.profileId ?? null,
    );

    const nowIso = new Date().toISOString();

    // Mode bulk (première synchro / import)
    if (body.notes && typeof body.notes === "object") {
      const rows = Object.entries(body.notes)
        .slice(0, 500)
        .map(([k, entry]) => {
          const animeId = positiveInt(k);
          if (!animeId || !entry || typeof entry !== "object") return null;
          const rating =
            typeof entry.rating === "number" &&
            Number.isInteger(entry.rating) &&
            entry.rating >= 1 &&
            entry.rating <= 10
              ? entry.rating
              : null;
          const note = typeof entry.note === "string" ? entry.note.slice(0, 500) : "";
          if (rating === null && !note.trim()) return null;
          return {
            user_id: session.discordId,
            profile_id: profileId,
            anime_id: animeId,
            rating,
            note,
            updated_at:
              typeof entry.updatedAt === "number" && Number.isFinite(entry.updatedAt)
                ? new Date(entry.updatedAt).toISOString()
                : nowIso,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      if (rows.length > 0) {
        const { error } = await supabase
          .from("anime_notes")
          .upsert(rows, { onConflict: "profile_id,anime_id" });
        if (error) return errorResponse("Erreur sauvegarde notes", 500, error.message);
      }
      return jsonResponse({ ok: true, profileId });
    }

    // Mode unitaire
    const animeId = positiveInt(body.animeId);
    if (!animeId) return errorResponse("animeId invalide", 400);

    const rating =
      typeof body.rating === "number" &&
      Number.isInteger(body.rating) &&
      body.rating >= 1 &&
      body.rating <= 10
        ? body.rating
        : null;
    const note = typeof body.note === "string" ? body.note.slice(0, 500) : "";

    if (rating === null && !note.trim()) {
      await supabase
        .from("anime_notes")
        .delete()
        .eq("user_id", session.discordId)
        .eq("profile_id", profileId)
        .eq("anime_id", animeId);
    } else {
      const { error } = await supabase.from("anime_notes").upsert(
        {
          user_id: session.discordId,
          profile_id: profileId,
          anime_id: animeId,
          rating,
          note,
          updated_at: nowIso,
        },
        { onConflict: "profile_id,anime_id" },
      );
      if (error) return errorResponse("Erreur sauvegarde note", 500, error.message);
    }

    logSiteActivity({
      category: "extras",
      level: "info",
      eventType: "notes:save",
      userId: session.discordId,
      username: session.username,
      path: "/api/notes",
      method: request.method,
      statusCode: 200,
      details: `Note personnelle enregistrée pour l'animé #${animeId}`,
      metadata: { animeId, rating },
    });

    return jsonResponse({ ok: true, profileId });
  } catch (error) {
    return errorResponse("Erreur sauvegarde notes", 500, String(error));
  }
}

async function handleDeleteNotes(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return errorResponse("Origine non autorisée", 403);
  }
  const auth = await verifySessionAndDb(request);
  if (!auth.ok) return auth.response;

  const { session, supabase } = auth;
  const requestedProfileId = new URL(request.url).searchParams.get("profileId");

  try {
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.globalName ?? session.username,
      requestedProfileId,
    );

    await supabase
      .from("anime_notes")
      .delete()
      .eq("user_id", session.discordId)
      .eq("profile_id", profileId);

    return jsonResponse({ ok: true, profileId });
  } catch (error) {
    return errorResponse("Erreur suppression notes", 500, String(error));
  }
}

async function readGlobalPollTotals(
  supabase: ReturnType<typeof getSupabaseServer>,
): Promise<Record<string, Record<string, number>>> {
  const { data, error } = await supabase
    .from("community_poll_totals")
    .select("poll_id, option_id, votes_count");

  const totals: Record<string, Record<string, number>> = {};
  if (error || !Array.isArray(data)) return totals;

  for (const row of data) {
    const pollId = typeof row.poll_id === "string" ? row.poll_id : null;
    const optionId = typeof row.option_id === "string" ? row.option_id : null;
    const count = Number(row.votes_count) || 0;
    if (!pollId || !optionId) continue;
    totals[pollId] = totals[pollId] ?? {};
    totals[pollId][optionId] = count;
  }
  return totals;
}

async function handleGetPolls(request: Request): Promise<Response> {
  const supabase = getOptionalSupabaseServer();
  if (!supabase) {
    return jsonResponse({ ok: true, totals: {}, userVotes: {} });
  }

  try {
    const totals = await readGlobalPollTotals(supabase);
    const userVotes: Record<string, string> = {};

    const session = getSessionFromRequest(request);
    if (session) {
      const { data: sessionUser } = await supabase
        .from("users")
        .select("force_logout_at")
        .eq("discord_id", session.discordId)
        .maybeSingle();

      if (!isSessionKicked(session, sessionUser?.force_logout_at)) {
        const { data } = await supabase
          .from("community_poll_votes")
          .select("poll_id, option_id")
          .eq("user_id", session.discordId);
        for (const row of data ?? []) {
          if (typeof row.poll_id === "string" && typeof row.option_id === "string") {
            userVotes[row.poll_id] = row.option_id;
          }
        }
      }
    }

    return jsonResponse({ ok: true, totals, userVotes });
  } catch (error) {
    return errorResponse("Erreur lecture sondages", 500, String(error));
  }
}

async function handlePostPollVote(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return errorResponse("Origine non autorisée", 403);
  }
  const auth = await verifySessionAndDb(request);
  if (!auth.ok) return auth.response;

  let body: { pollId?: unknown; optionId?: unknown };
  try {
    body = (await request.json()) as { pollId?: unknown; optionId?: unknown };
  } catch {
    return errorResponse("Body JSON invalide", 400);
  }

  if (
    !isValidSlug(body.pollId) ||
    !isValidSlug(body.optionId) ||
    body.pollId.startsWith("__secret__")
  ) {
    return errorResponse("Identifiant de sondage invalide", 400);
  }

  const { session, supabase } = auth;

  try {
    await ensureUserExists(supabase, session);
    const { error } = await supabase.from("community_poll_votes").upsert(
      {
        poll_id: body.pollId,
        user_id: session.discordId,
        option_id: body.optionId,
        voted_at: new Date().toISOString(),
      },
      { onConflict: "poll_id,user_id" },
    );
    if (error) return errorResponse("Erreur enregistrement vote", 500, error.message);

    logSiteActivity({
      category: "extras",
      level: "success",
      eventType: "poll:vote",
      userId: session.discordId,
      username: session.username,
      path: "/api/community/polls/vote",
      method: request.method,
      statusCode: 200,
      details: `Vote sondage ${body.pollId} → ${body.optionId}`,
      metadata: { pollId: body.pollId, optionId: body.optionId },
    });

    const totals = await readGlobalPollTotals(supabase);
    return jsonResponse({ ok: true, pollId: body.pollId, optionId: body.optionId, totals });
  } catch (error) {
    return errorResponse("Erreur vote sondage", 500, String(error));
  }
}

export async function handleExtrasRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;

  if (path === "/api/extras") {
    if (request.method === "GET") return handleGetExtras(request);
    if (request.method === "PUT" || request.method === "POST" || request.method === "PATCH") {
      return handlePutExtras(request);
    }
    return errorResponse("Méthode non autorisée", 405);
  }

  if (path === "/api/notes") {
    if (request.method === "GET") return handleGetNotes(request);
    if (request.method === "PUT" || request.method === "POST" || request.method === "PATCH") {
      return handlePutNotes(request);
    }
    if (request.method === "DELETE") return handleDeleteNotes(request);
    return errorResponse("Méthode non autorisée", 405);
  }

  if (path === "/api/community/polls") {
    if (request.method === "GET") return handleGetPolls(request);
    return errorResponse("Méthode non autorisée", 405);
  }

  if (path === "/api/community/polls/vote") {
    if (request.method === "POST" || request.method === "PUT") return handlePostPollVote(request);
    return errorResponse("Méthode non autorisée", 405);
  }

  return null;
}
