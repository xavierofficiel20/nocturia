import { getSessionFromRequest, isSessionKicked, createClearSessionCookie } from "./auth.server";
import { getOptionalSupabaseServer, type getSupabaseServer } from "./supabase.server";
import { logSiteActivity } from "./site-logger.server";

const NO_STORE_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: NO_STORE_HEADERS });
}

function errorResponse(message: string, status = 500, details?: unknown): Response {
  console.error(`[Watch Routes] ${status} - ${message}`, details ?? "");
  return jsonResponse({ ok: false, error: message, details }, status);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

async function ensureUserExists(
  supabase: ReturnType<typeof getSupabaseServer>,
  session: NonNullable<ReturnType<typeof getSessionFromRequest>>,
) {
  const { error } = await supabase
    .from("users")
    .upsert(
      {
        discord_id: session.discordId,
        username: session.username,
        avatar: session.avatar,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "discord_id" },
    )
    .select("discord_id")
    .single();
  if (error) throw new Error(`ensureUserExists: ${error.message} (${error.code})`);
  return session.discordId;
}

async function resolveAuthorizedProfileId(
  supabase: ReturnType<typeof getSupabaseServer>,
  discordId: string,
  username: string,
  requestedProfileId?: string | null,
) {
  if (requestedProfileId && isUuid(requestedProfileId)) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", requestedProfileId)
      .eq("user_id", discordId)
      .maybeSingle();
    if (error) throw new Error(`profile authorization: ${error.message} (${error.code})`);
    if (data) return data.id;
  }

  const { data: settings, error: settingsError } = await supabase
    .from("user_settings")
    .select("active_profile_id")
    .eq("user_id", discordId)
    .maybeSingle();
  if (settingsError)
    throw new Error(`active profile lookup: ${settingsError.message} (${settingsError.code})`);

  if (settings?.active_profile_id && isUuid(settings.active_profile_id)) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", settings.active_profile_id)
      .eq("user_id", discordId)
      .maybeSingle();
    if (error) throw new Error(`active profile authorization: ${error.message} (${error.code})`);
    if (data) return data.id;
  }

  const { data: primary, error: primaryError } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", discordId)
    .eq("is_primary", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (primaryError)
    throw new Error(`primary profile lookup: ${primaryError.message} (${primaryError.code})`);
  if (primary) return primary.id;

  const { data: first, error: firstError } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", discordId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (firstError) throw new Error(`profile lookup: ${firstError.message} (${firstError.code})`);
  if (first) return first.id;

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
  if (createError || !created) {
    throw new Error(
      `default profile creation: ${createError?.message ?? "unknown"} (${createError?.code ?? ""})`,
    );
  }
  return created.id;
}

function language(value: unknown): "VOSTFR" | "VF" | "VO" {
  const normalized = String(value ?? "VOSTFR").toUpperCase();
  return normalized === "VF" || normalized === "VO" ? normalized : "VOSTFR";
}

function positiveInt(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

interface HistoryDbRow {
  anime_id: number;
  title: string | null;
  cover_image: string | null;
  season: number;
  episode: number;
  total_episodes: number | null;
  language: string;
  progress_seconds: number;
  updated_at: string;
}

export async function handleWatchHistory(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) return errorResponse("Non authentifié", 401);
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return errorResponse("Base de données non configurée", 503);
  const { data: sessionUser } = await supabase
    .from("users")
    .select("force_logout_at")
    .eq("discord_id", session.discordId)
    .maybeSingle();
  if (isSessionKicked(session, sessionUser?.force_logout_at)) {
    return new Response(
      JSON.stringify({ ok: false, authenticated: false, kicked: true, error: "SESSION_KICKED" }),
      {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": createClearSessionCookie(),
          "Cache-Control": "no-store",
        },
      },
    );
  }
  try {
    await ensureUserExists(supabase, session);
    const requestedProfileId = new URL(request.url).searchParams.get("profileId");
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.username,
      requestedProfileId,
    );
    const { data, error } = await supabase
      .from("watch_history")
      .select("*")
      .eq("profile_id", profileId)
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error)
      return errorResponse("Erreur chargement historique", 500, {
        code: error.code,
        message: error.message,
      });

    const seen = new Set<number>();
    const history = ((data ?? []) as HistoryDbRow[])
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .filter((item) => {
        const animeId = Number(item.anime_id);
        if (seen.has(animeId)) return false;
        seen.add(animeId);
        return true;
      })
      .map((item) => ({
        animeId: Number(item.anime_id),
        title: item.title ?? `Anime ${item.anime_id}`,
        coverImage: item.cover_image,
        season: positiveInt(item.season, 1),
        episode: positiveInt(item.episode, 1),
        totalEpisodes: positiveInt(item.total_episodes, 12),
        language: language(item.language),
        progressSeconds: Number(item.progress_seconds) || 0,
        updatedAt: new Date(item.updated_at).getTime(),
      }));
    return jsonResponse({ ok: true, history });
  } catch (error) {
    return errorResponse("Erreur serveur historique", 500, { error: String(error) });
  }
}

interface WatchListDbRow {
  id: string;
  profile_id: string;
  anime_id: number;
  title: string | null;
  cover_image: string | null;
  status: string;
  is_favorite: boolean;
  total_episodes: number | null;
  language: string;
  added_at: string;
  updated_at: string;
}

export async function handleWatchList(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) return errorResponse("Non authentifié", 401);
  try {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return errorResponse("Base de données non configurée", 503);
    await ensureUserExists(supabase, session);
    const requestedProfileId = new URL(request.url).searchParams.get("profileId");
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.username,
      requestedProfileId,
    );
    const { data, error } = await supabase
      .from("watch_list")
      .select("*")
      .eq("profile_id", profileId)
      .order("updated_at", { ascending: false });
    if (error)
      return errorResponse("Erreur chargement liste", 500, {
        code: error.code,
        message: error.message,
      });

    const watchList = ((data ?? []) as WatchListDbRow[]).map((item) => ({
      id: item.id,
      profileId: item.profile_id,
      animeId: Number(item.anime_id),
      title: item.title ?? `Anime ${item.anime_id}`,
      coverImage: item.cover_image,
      status: item.status || "plan_to_watch",
      isFavorite: Boolean(item.is_favorite),
      totalEpisodes: positiveInt(item.total_episodes, 12),
      language: language(item.language),
      addedAt: new Date(item.added_at).getTime(),
      updatedAt: new Date(item.updated_at).getTime(),
    }));
    return jsonResponse({ ok: true, watchList });
  } catch (error) {
    return errorResponse("Erreur serveur liste", 500, { error: String(error) });
  }
}

interface WatchListBody {
  profileId?: string;
  profile_id?: string;
  animeId?: number;
  anime_id?: number;
  title?: string;
  coverImage?: string | null;
  cover_image?: string | null;
  status?: string;
  isFavorite?: boolean;
  is_favorite?: boolean;
  episode?: number;
  totalEpisodes?: number;
  total_episodes?: number;
  language?: "VOSTFR" | "VF" | "VO";
}

export async function handleWatchListCreate(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) return errorResponse("Non authentifié", 401);
  let body: WatchListBody;
  try {
    body = await request.json();
  } catch (error) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(error) });
  }
  const animeId = Number(body.animeId ?? body.anime_id);
  if (!Number.isInteger(animeId) || animeId <= 0) {
    return errorResponse("animeId requis", 400, { received: body });
  }
  try {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return errorResponse("Base de données non configurée", 503);
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.username,
      body.profileId ?? body.profile_id,
    );
    const now = new Date().toISOString();
    const payload = {
      profile_id: profileId,
      anime_id: animeId,
      title: body.title ?? `Anime ${animeId}`,
      cover_image: body.coverImage ?? body.cover_image ?? null,
      status: body.status ?? "plan_to_watch",
      is_favorite: body.isFavorite ?? body.is_favorite ?? false,
      episode: positiveInt(body.episode, 1),
      total_episodes: positiveInt(body.totalEpisodes ?? body.total_episodes, 12),
      language: language(body.language),
      updated_at: now,
    };
    const { data, error } = await supabase
      .from("watch_list")
      .upsert(payload, { onConflict: "profile_id,anime_id" })
      .select("*")
      .single();
    if (error || !data) {
      return errorResponse("Erreur sauvegarde liste", 500, {
        code: error?.code,
        message: error?.message,
        details: error?.details,
        payload,
      });
    }
    const entry = {
      id: data.id,
      profileId: data.profile_id,
      animeId: Number(data.anime_id),
      title: data.title,
      coverImage: data.cover_image,
      status: data.status,
      isFavorite: Boolean(data.is_favorite),
      totalEpisodes: positiveInt(data.total_episodes, 12),
      language: language(data.language),
      addedAt: new Date(data.added_at).getTime(),
      updatedAt: new Date(data.updated_at).getTime(),
    };
    logSiteActivity({
      category: "watch",
      level: "info",
      eventType: "watch:list_save",
      userId: session.discordId,
      username: session.username,
      path: "/api/watch/list",
      method: request.method,
      statusCode: 200,
      details: `Liste mise à jour : ${entry.title} (${entry.status})`,
      metadata: { animeId, status: entry.status, isFavorite: entry.isFavorite },
    });
    return jsonResponse({ ok: true, entry });
  } catch (error) {
    return errorResponse("Erreur serveur liste", 500, { error: String(error) });
  }
}

export async function handleWatchListDelete(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) return errorResponse("Non authentifié", 401);
  const url = new URL(request.url);
  let body: { animeId?: number; anime_id?: number; profileId?: string; profile_id?: string } = {};
  if (
    request.method !== "GET" &&
    request.headers.get("content-type")?.includes("application/json")
  ) {
    try {
      body = await request.json();
    } catch (error) {
      return errorResponse("Body JSON invalide", 400, { parseError: String(error) });
    }
  }
  const animeId = Number(url.searchParams.get("animeId") ?? body.animeId ?? body.anime_id);
  if (!Number.isInteger(animeId) || animeId <= 0) return errorResponse("animeId requis", 400);
  try {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return errorResponse("Base de données non configurée", 503);
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.username,
      url.searchParams.get("profileId") ?? body.profileId ?? body.profile_id,
    );
    const { error } = await supabase
      .from("watch_list")
      .delete()
      .eq("profile_id", profileId)
      .eq("anime_id", animeId);
    if (error)
      return errorResponse("Erreur suppression liste", 500, {
        code: error.code,
        message: error.message,
      });
    logSiteActivity({
      category: "watch",
      level: "info",
      eventType: "watch:list_delete",
      userId: session.discordId,
      username: session.username,
      path: "/api/watch/list",
      method: "DELETE",
      statusCode: 200,
      details: `Animé #${animeId} retiré de Ma Liste`,
      metadata: { animeId },
    });
    return jsonResponse({ ok: true, deleted: true, animeId, profileId });
  } catch (error) {
    return errorResponse("Erreur serveur liste", 500, { error: String(error) });
  }
}

interface ProgressBody {
  profileId?: string;
  profile_id?: string;
  animeId: number;
  title?: string;
  coverImage?: string | null;
  season: number;
  episode: number;
  totalEpisodes?: number;
  lang?: "VOSTFR" | "VF" | "VO";
  language?: "VOSTFR" | "VF" | "VO";
  progressSeconds?: number;
}

export async function handleWatchProgress(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) return errorResponse("Non authentifié", 401);
  let body: ProgressBody;
  try {
    body = await request.json();
  } catch (error) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(error) });
  }
  const animeId = Number(body.animeId);
  const season = positiveInt(body.season, 1);
  const episode = positiveInt(body.episode, 1);
  if (!Number.isInteger(animeId) || animeId <= 0) return errorResponse("animeId requis", 400);
  try {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return errorResponse("Base de données non configurée", 503);
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.username,
      body.profileId ?? body.profile_id,
    );
    const now = new Date().toISOString();
    const payload = {
      profile_id: profileId,
      anime_id: animeId,
      title: body.title ?? `Anime ${animeId}`,
      cover_image: body.coverImage ?? null,
      season,
      episode,
      total_episodes: positiveInt(body.totalEpisodes, 12),
      language: language(body.lang ?? body.language),
      progress_seconds: Math.max(0, Math.round(Number(body.progressSeconds) || 0)),
      updated_at: now,
    };
    const { data, error } = await supabase
      .from("watch_history")
      .upsert(payload, { onConflict: "profile_id,anime_id" })
      .select("*")
      .single();
    if (error || !data) {
      return errorResponse("Erreur sauvegarde historique", 500, {
        code: error?.code,
        message: error?.message,
        details: error?.details,
        payload,
      });
    }
    const entry = {
      animeId: Number(data.anime_id),
      title: data.title,
      coverImage: data.cover_image,
      season: positiveInt(data.season, 1),
      episode: positiveInt(data.episode, 1),
      totalEpisodes: positiveInt(data.total_episodes, 12),
      language: language(data.language),
      progressSeconds: Number(data.progress_seconds) || 0,
      updatedAt: new Date(data.updated_at).getTime(),
    };
    logSiteActivity({
      category: "watch",
      level: "info",
      eventType: "watch:progress",
      userId: session.discordId,
      username: session.username,
      path: "/api/watch/progress",
      method: "POST",
      statusCode: 200,
      details: `Lecture : ${entry.title} — S${entry.season}E${entry.episode} (${entry.language})`,
      metadata: {
        animeId,
        season: entry.season,
        episode: entry.episode,
        language: entry.language,
      },
    });
    return jsonResponse({ ok: true, entry });
  } catch (error) {
    return errorResponse("Erreur serveur historique", 500, { error: String(error) });
  }
}

export async function handleWatchHistoryDelete(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) return errorResponse("Non authentifié", 401);
  let body: { animeId?: number; anime_id?: number; profileId?: string; profile_id?: string } = {};
  try {
    body = await request.json();
  } catch (error) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(error) });
  }
  const animeId = Number(body.animeId ?? body.anime_id);
  if (!Number.isInteger(animeId) || animeId <= 0) return errorResponse("animeId requis", 400);
  try {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return errorResponse("Base de données non configurée", 503);
    await ensureUserExists(supabase, session);
    const profileId = await resolveAuthorizedProfileId(
      supabase,
      session.discordId,
      session.username,
      body.profileId ?? body.profile_id,
    );
    const { error } = await supabase
      .from("watch_history")
      .delete()
      .eq("profile_id", profileId)
      .eq("anime_id", animeId);
    if (error)
      return errorResponse("Erreur suppression historique", 500, {
        code: error.code,
        message: error.message,
      });
    return jsonResponse({ ok: true, deleted: true, animeId, profileId });
  } catch (error) {
    return errorResponse("Erreur serveur historique", 500, { error: String(error) });
  }
}

export async function handleWatchRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/watch/")) return null;
  const session = getSessionFromRequest(request);
  if (session && session.discordId !== "1409981197043372164") {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return errorResponse("Base de données non configurée", 503);
    const { data: dbUser, error } = await supabase
      .from("users")
      .select("is_banned, force_logout_at")
      .eq("discord_id", session.discordId)
      .maybeSingle();
    if (error)
      return errorResponse("Erreur vérification suspension", 500, { error: error.message });
    if (isSessionKicked(session, dbUser?.force_logout_at)) {
      return new Response(
        JSON.stringify({ ok: false, authenticated: false, kicked: true, error: "SESSION_KICKED" }),
        {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": createClearSessionCookie(),
            "Cache-Control": "no-store",
          },
        },
      );
    }
    if (dbUser?.is_banned) return errorResponse("ACCOUNT_BANNED", 403);
  }
  const subPath = path.slice("/api/watch".length);
  if (subPath === "/history") {
    if (request.method === "GET") return handleWatchHistory(request);
    if (request.method === "DELETE") return handleWatchHistoryDelete(request);
  }
  if (subPath === "/list") {
    if (request.method === "GET") return handleWatchList(request);
    if (["POST", "PUT", "PATCH"].includes(request.method)) return handleWatchListCreate(request);
    if (request.method === "DELETE") return handleWatchListDelete(request);
  }
  if (subPath === "/progress" && request.method === "POST") return handleWatchProgress(request);
  return jsonResponse({ ok: false, error: "Méthode non autorisée" }, 405);
}
