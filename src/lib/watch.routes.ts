/* ============================================================================
  Routes Watch (progression, historique, liste) — Handlers HTTP purs
  Ces fonctions gèrent les endpoints /api/watch/* directement au niveau HTTP.
  Vérifient le cookie de session Discord et utilisent supabaseServer.
============================================================================ */

import { getSessionFromRequest } from "./auth.server";
import { getSupabaseServer } from "./supabase.server";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/* ------------------------------------------------------------------ */
/*  GET /api/watch/history — Historique "Reprendre la lecture"         */
/* ------------------------------------------------------------------ */

export interface HistoryItem {
  animeId: number;
  title: string;
  coverImage: string | null;
  season: number;
  episode: number;
  totalEpisodes: number;
  language: "VOSTFR" | "VF";
  updatedAt: number;
  progressSeconds?: number;
}

export async function handleWatchHistory(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ history: [] }, 401);
  }

  const supabase = getSupabaseServer();

  // Trouver l'utilisateur
  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return jsonResponse({ history: [] }, 404);
  }

  // Trouver le profil actif
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", dbUser.discord_id)
    .eq("is_primary", true)
    .maybeSingle();

  let profileId = profile?.id;

  if (!profileId) {
    const { data: firstProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", dbUser.discord_id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    
    profileId = firstProfile?.id;
  }

  if (!profileId) {
    return jsonResponse({ history: [] }, 200);
  }

  // Charger l'historique
  const { data: historyData, error: historyError } = await supabase
    .from("watch_history")
    .select("*")
    .eq("profile_id", profileId)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (historyError) {
    console.error("[Watch History] Erreur chargement:", historyError);
    return jsonResponse({ history: [] }, 500);
  }

  const history: HistoryItem[] = (historyData ?? []).map((item) => ({
    animeId: item.anime_id,
    title: item.title,
    coverImage: item.cover_image,
    season: item.season,
    episode: item.episode,
    totalEpisodes: item.total_episodes,
    language: item.language,
    updatedAt: new Date(item.updated_at).getTime(),
    progressSeconds: item.progress_seconds ?? 0,
  }));

  return jsonResponse({ history });
}

/* ------------------------------------------------------------------ */
/*  GET /api/watch/list — Liste de lecture "Ma Liste"                  */
/* ------------------------------------------------------------------ */

export interface WatchListItem {
  animeId: number;
  title: string;
  coverImage: string | null;
  status: "En cours" | "À voir" | "Terminés" | "Favoris";
  episode: number;
  totalEpisodes: number;
  language: "VOSTFR" | "VF";
  updatedAt: number;
}

export async function handleWatchList(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ watchList: [] }, 401);
  }

  const supabase = getSupabaseServer();

  // Trouver l'utilisateur
  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return jsonResponse({ watchList: [] }, 404);
  }

  // Trouver le profil actif
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", dbUser.discord_id)
    .eq("is_primary", true)
    .maybeSingle();

  let profileId = profile?.id;

  if (!profileId) {
    const { data: firstProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", dbUser.discord_id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    
    profileId = firstProfile?.id;
  }

  if (!profileId) {
    return jsonResponse({ watchList: [] }, 200);
  }

  // Charger la liste
  const { data: listData, error: listError } = await supabase
    .from("watch_list")
    .select("*")
    .eq("profile_id", profileId)
    .order("updated_at", { ascending: false });

  if (listError) {
    console.error("[Watch List] Erreur chargement:", listError);
    return jsonResponse({ watchList: [] }, 500);
  }

  const watchList: WatchListItem[] = (listData ?? []).map((item) => ({
    animeId: item.anime_id,
    title: item.title,
    coverImage: item.cover_image,
    status: item.status,
    episode: item.episode,
    totalEpisodes: item.total_episodes,
    language: item.language,
    updatedAt: new Date(item.updated_at).getTime(),
  }));

  return jsonResponse({ watchList });
}

/* ------------------------------------------------------------------ */
/*  POST /api/watch/progress — Sauvegarde progression                  */
/* ------------------------------------------------------------------ */

interface ProgressPayload {
  animeId: number;
  tmdb: number;
  type: "tv" | "movie";
  season: number;
  episode: number;
  lang: "VOSTFR" | "VF";
  progressSeconds?: number;
}

export async function handleWatchProgress(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ error: "Non authentifié" }, 401);
  }

  let payload: ProgressPayload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Body JSON invalide" }, 400);
  }

  const { animeId, tmdb, type, season, episode, lang, progressSeconds = 0 } = payload;

  if (!animeId || !tmdb || !type || !season || !episode) {
    return jsonResponse({ error: "Champs requis manquants" }, 400);
  }

  const supabase = getSupabaseServer();

  // Trouver l'utilisateur
  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return jsonResponse({ error: "Utilisateur non trouvé" }, 404);
  }

  // Trouver le profil actif
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", dbUser.discord_id)
    .eq("is_primary", true)
    .maybeSingle();

  let profileId = profile?.id;

  if (!profileId) {
    const { data: firstProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", dbUser.discord_id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    
    profileId = firstProfile?.id;
  }

  if (!profileId) {
    // Créer un profil par défaut
    const { data: newProfile, error: createError } = await supabase
      .from("profiles")
      .insert({
        user_id: dbUser.discord_id,
        name: "Profil principal",
        is_primary: true,
        avatar_source: "initial",
        banner_source: "gradient",
        accent_gradient: "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
      })
      .select("id")
      .single();

    if (createError || !newProfile) {
      console.error("[Watch Progress] Impossible de créer le profil:", createError);
      return jsonResponse({ error: "Impossible de créer le profil" }, 500);
    }
    profileId = newProfile.id;
  }

  // Upsert dans watch_history
  const now = new Date().toISOString();
  const { error: historyError } = await supabase
    .from("watch_history")
    .upsert({
      profile_id: profileId,
      anime_id: animeId,
      title: `Anime ${animeId}`,
      cover_image: null,
      season,
      episode,
      total_episodes: 12,
      language: lang,
      updated_at: now,
      progress_seconds: progressSeconds,
    }, {
      onConflict: "profile_id,anime_id",
    });

  if (historyError) {
    console.error("[Watch Progress] Erreur upsert watch_history:", historyError);
    return jsonResponse({ error: "Erreur sauvegarde historique" }, 500);
  }

  // Aussi mettre à jour watch_list
  const { error: listError } = await supabase
    .from("watch_list")
    .upsert({
      profile_id: profileId,
      anime_id: animeId,
      title: `Anime ${animeId}`,
      cover_image: null,
      status: "En cours",
      episode,
      total_episodes: 12,
      language: lang,
      updated_at: now,
    }, {
      onConflict: "profile_id,anime_id",
    });

  if (listError) {
    console.warn("[Watch Progress] Erreur upsert watch_list (non bloquant):", listError);
  }

  return jsonResponse({ success: true, profileId });
}

/* ------------------------------------------------------------------ */
/*  Router principal pour /api/watch/*                                 */
/* ------------------------------------------------------------------ */

export async function handleWatchRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (!path.startsWith("/api/watch/")) return null;

  const subPath = path.slice("/api/watch".length);

  try {
    switch (subPath) {
      case "/history":
        if (request.method === "GET") return handleWatchHistory(request);
        break;
      case "/list":
        if (request.method === "GET") return handleWatchList(request);
        break;
      case "/progress":
        if (request.method === "POST") return handleWatchProgress(request);
        break;
    }
  } catch (err) {
    console.error("[Watch Routes] Erreur inattendue:", err);
    return jsonResponse({ error: "Erreur interne" }, 500);
  }

  return jsonResponse({ error: "Méthode non autorisée" }, 405);
}