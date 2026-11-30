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

function errorResponse(message: string, status = 500, details?: unknown): Response {
  const body = { ok: false, error: message, details };
  console.error(`[Watch Routes] ${status} - ${message}`, details ?? "");
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Récupère ou crée le profil par défaut pour l'utilisateur Discord.
 * Retourne le profileId ou undefined en cas d'erreur.
 * Ordre de priorité :
 * 1. active_profile_id depuis user_settings (s'il existe dans profiles)
 * 2. profil principal (is_primary = true)
 * 3. premier profil créé
 * 4. création d'un nouveau profil */
async function getOrCreateProfile(supabase: ReturnType<typeof getSupabaseServer>, discordId: string): Promise<string | undefined> {
  // 1. Vérifier active_profile_id dans user_settings
  try {
    const { data: settings, error: settingsError } = await supabase
      .from("user_settings")
      .select("active_profile_id")
      .eq("user_id", discordId)
      .maybeSingle();

    if (!settingsError && settings?.active_profile_id) {
      // Vérifier que ce profil existe bien pour cet utilisateur
      const { data: profileExists, error: profileCheckError } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", settings.active_profile_id)
        .eq("user_id", discordId)
        .maybeSingle();

      if (!profileCheckError && profileExists) {
        console.log("[Watch Routes] ✅ Profil actif depuis user_settings", { profileId: settings.active_profile_id, discordId });
        return settings.active_profile_id;
      }
    }
  } catch (err) {
    console.warn("[Watch Routes] Erreur lecture active_profile_id:", err);
  }

  // 2. Chercher le profil principal
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", discordId)
    .eq("is_primary", true)
    .maybeSingle();

  if (profileError) {
    console.error("[Watch Routes] Erreur recherche profil principal:", { 
      code: profileError.code, 
      message: profileError.message, 
      details: profileError.details,
      discordId 
    });
    return undefined;
  }

  if (profile) {
    console.log("[Watch Routes] ✅ Profil principal trouvé", { profileId: profile.id, discordId });
    return profile.id;
  }

  // 3. Chercher n'importe quel profil pour cet utilisateur
  const { data: firstProfile, error: firstProfileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", discordId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (firstProfileError) {
    console.error("[Watch Routes] Erreur recherche premier profil:", { 
      code: firstProfileError.code, 
      message: firstProfileError.message, 
      details: firstProfileError.details,
      discordId 
    });
    return undefined;
  }

  if (firstProfile) {
    console.log("[Watch Routes] ✅ Profil existant trouvé (non principal)", { profileId: firstProfile.id, discordId });
    return firstProfile.id;
  }

  // 4. Créer un profil par défaut
  const { data: newProfile, error: createError } = await supabase
    .from("profiles")
    .insert({
      user_id: discordId,
      name: "Profil principal",
      is_primary: true,
      avatar_source: "initial",
      banner_source: "gradient",
      accent_gradient: "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
    })
    .select("id")
    .single();

  if (createError || !newProfile) {
    console.error("[Watch Routes] Impossible de créer le profil:", { 
      code: createError?.code, 
      message: createError?.message, 
      details: createError?.details,
      discordId 
    });
    return undefined;
  }

  console.log("[Watch Routes] ✅ Nouveau profil créé", { profileId: newProfile.id, discordId });
  return newProfile.id;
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
    console.log("[Watch Routes] /api/watch/history - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getSupabaseServer();

  // Trouver l'utilisateur
  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return errorResponse("Utilisateur non trouvé", 404, { userError: userError?.message });
  }

  // Récupérer ou créer le profil
  const profileId = await getOrCreateProfile(supabase, dbUser.discord_id);
  if (!profileId) {
    return errorResponse("Impossible de récupérer/créer le profil", 500);
  }

  // Charger l'historique
  const { data: historyData, error: historyError } = await supabase
    .from("watch_history")
    .select("*")
    .eq("profile_id", profileId)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (historyError) {
    return errorResponse("Erreur chargement historique", 500, { historyError: historyError.message, historyErrorCode: historyError.code });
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
    console.log("[Watch Routes] /api/watch/list - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getSupabaseServer();

  // Trouver l'utilisateur
  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return errorResponse("Utilisateur non trouvé", 404, { userError: userError?.message });
  }

  // Récupérer ou créer le profil
  const profileId = await getOrCreateProfile(supabase, dbUser.discord_id);
  if (!profileId) {
    return errorResponse("Impossible de récupérer/créer le profil", 500);
  }

  // Charger la liste
  const { data: listData, error: listError } = await supabase
    .from("watch_list")
    .select("*")
    .eq("profile_id", profileId)
    .order("updated_at", { ascending: false });

  if (listError) {
    return errorResponse("Erreur chargement liste", 500, { listError: listError.message, listErrorCode: listError.code });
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
  profileId?: string;
  animeId: number;
  tmdb?: number;
  type?: "tv" | "movie";
  season: number;
  episode: number;
  lang: "VOSTFR" | "VF";
  progressSeconds?: number;
  title?: string;
  coverImage?: string | null;
  totalEpisodes?: number;
}

export async function handleWatchProgress(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    console.log("[Watch Routes] /api/watch/progress - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  let payload: ProgressPayload;
  try {
    payload = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  const { profileId: requestedProfileId, animeId, tmdb, type, season, episode, lang, progressSeconds = 0, title, coverImage, totalEpisodes } = payload;

  if (!animeId || !season || !episode || !lang) {
    return errorResponse("Champs requis manquants", 400, { received: payload });
  }

  const supabase = getSupabaseServer();

  // Trouver l'utilisateur
  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return errorResponse("Utilisateur non trouvé", 404, { userError: userError?.message, sessionDiscordId: session.discordId });
  }

  // Résoudre le profileId : utiliser celui fourni s'il est valide et appartient à l'utilisateur,
  // sinon résoudre automatiquement via getOrCreateProfile
  let profileId: string | undefined;
  if (requestedProfileId) {
    // Valider le format UUID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(requestedProfileId)) {
      console.log("[Watch Routes] profileId invalide (format UUID), résolution automatique", { 
        requestedProfileId, 
        discordId: session.discordId 
      });
    } else {
      // Vérifier que le profil appartient à l'utilisateur
      const { data: profileExists, error: profileCheckError } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", requestedProfileId)
        .eq("user_id", session.discordId)
        .maybeSingle();
      
      if (profileCheckError) {
        console.error("[Watch Routes] Erreur vérification profileId:", profileCheckError);
        return errorResponse("Erreur vérification profil", 500, { error: profileCheckError.message });
      }
      
      if (profileExists) {
        profileId = requestedProfileId;
        console.log("[Watch Routes] ✅ profileId fourni validé", { 
          profileId, 
          discordId: session.discordId 
        });
      } else {
        console.log("[Watch Routes] profileId fourni n'appartient pas à l'utilisateur, résolution automatique", { 
          requestedProfileId, 
          discordId: session.discordId 
        });
      }
    }
  }
  
  if (!profileId) {
    profileId = await getOrCreateProfile(supabase, dbUser.discord_id);
  }
  if (!profileId) {
    return errorResponse("Impossible de récupérer/créer le profil", 500);
  }

  // Upsert dans watch_history
  const now = new Date().toISOString();
  const historyPayload = {
    profile_id: profileId,
    anime_id: animeId,
    title: title ?? `Anime ${animeId}`,
    cover_image: coverImage ?? null,
    season,
    episode,
    total_episodes: totalEpisodes ?? 12,
    language: lang,
    updated_at: now,
    progress_seconds: progressSeconds,
  };

  const { error: historyError } = await supabase
    .from("watch_history")
    .upsert(historyPayload, {
      onConflict: "profile_id,anime_id",
    });

  if (historyError) {
    console.error("[Watch Routes] Erreur upsert watch_history:", { 
      code: historyError.code, 
      message: historyError.message, 
      details: historyError.details,
      historyPayload 
    });
    return errorResponse("Erreur sauvegarde historique", 500, { 
      historyError: historyError.message, 
      historyErrorCode: historyError.code,
      historyErrorDetails: historyError.details,
      historyPayload 
    });
  }

  // Aussi mettre à jour watch_list
  const listPayload = {
    profile_id: profileId,
    anime_id: animeId,
    title: title ?? `Anime ${animeId}`,
    cover_image: coverImage ?? null,
    status: "En cours",
    episode,
    total_episodes: totalEpisodes ?? 12,
    language: lang,
    updated_at: now,
  };

  const { error: listError } = await supabase
    .from("watch_list")
    .upsert(listPayload, {
      onConflict: "profile_id,anime_id",
    });

  if (listError) {
    console.error("[Watch Routes] Erreur upsert watch_list:", { 
      code: listError.code, 
      message: listError.message, 
      details: listError.details,
      listPayload 
    });
  }

  return jsonResponse({ ok: true, success: true, profileId });
}

/* ------------------------------------------------------------------ */
/*  POST /api/watch/list — Ajouter / mettre à jour dans Ma Liste       */
/* ------------------------------------------------------------------ */

interface WatchListBody {
  profileId?: string;
  animeId: number;
  title: string;
  coverImage?: string | null;
  status?: "En cours" | "À voir" | "Terminés" | "Favoris";
  episode?: number;
  totalEpisodes?: number;
  language?: "VOSTFR" | "VF";
}

export async function handleWatchListCreate(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return errorResponse("Non authentifié", 401);
  }

  let body: WatchListBody;
  try {
    body = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  if (!body.animeId || !body.title) {
    return errorResponse("animeId et title requis", 400, { received: body });
  }

  const supabase = getSupabaseServer();

  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return errorResponse("Utilisateur non trouvé", 404);
  }

  let profileId: string | undefined;
  if (body.profileId) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(body.profileId)) {
      console.log("[Watch Routes] profileId invalide (format UUID), résolution automatique", { 
        requestedProfileId: body.profileId, 
        discordId: session.discordId 
      });
    } else {
      const { data: profileExists, error: profileCheckError } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", body.profileId)
        .eq("user_id", session.discordId)
        .maybeSingle();
      
      if (profileCheckError) {
        console.error("[Watch Routes] Erreur vérification profileId:", profileCheckError);
        return errorResponse("Erreur vérification profil", 500, { error: profileCheckError.message });
      }
      
      if (profileExists) {
        profileId = body.profileId;
        console.log("[Watch Routes] ✅ profileId fourni validé", { 
          profileId, 
          discordId: session.discordId 
        });
      } else {
        console.log("[Watch Routes] profileId fourni n'appartient pas à l'utilisateur, résolution automatique", { 
          requestedProfileId: body.profileId, 
          discordId: session.discordId 
        });
      }
    }
  }
  
  if (!profileId) {
    profileId = await getOrCreateProfile(supabase, dbUser.discord_id);
  }
  if (!profileId) {
    return errorResponse("Impossible de récupérer/créer le profil", 404);
  }

  const now = new Date().toISOString();
  const listPayload = {
    profile_id: profileId,
    anime_id: body.animeId,
    title: body.title,
    cover_image: body.coverImage ?? null,
    status: body.status ?? "À voir",
    episode: body.episode ?? 1,
    total_episodes: body.totalEpisodes ?? 12,
    language: body.language ?? "VOSTFR",
    updated_at: now,
  };

  const { error } = await supabase
    .from("watch_list")
    .upsert(listPayload, { onConflict: "profile_id,anime_id" });

  if (error) {
    console.error("[Watch Routes] Erreur upsert watch_list:", error);
    return errorResponse("Erreur sauvegarde liste", 500, { error: error.message });
  }

  return jsonResponse({ ok: true, profileId, animeId: body.animeId });
}

/* ------------------------------------------------------------------ */
/*  DELETE /api/watch/list — Supprimer de Ma Liste                     */
/* ------------------------------------------------------------------ */

export async function handleWatchListDelete(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return errorResponse("Non authentifié", 401);
  }

  let body: { animeId: number; profileId?: string };
  try {
    body = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  if (!body.animeId) {
    return errorResponse("animeId requis", 400);
  }

  const supabase = getSupabaseServer();

  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return errorResponse("Utilisateur non trouvé", 404);
  }

  let profileId: string | undefined;
  if (body.profileId) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(body.profileId)) {
      console.log("[Watch Routes] profileId invalide (format UUID), résolution automatique", { 
        requestedProfileId: body.profileId, 
        discordId: session.discordId 
      });
    } else {
      const { data: profileExists, error: profileCheckError } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", body.profileId)
        .eq("user_id", session.discordId)
        .maybeSingle();
      
      if (profileCheckError) {
        console.error("[Watch Routes] Erreur vérification profileId:", profileCheckError);
        return errorResponse("Erreur vérification profil", 500, { error: profileCheckError.message });
      }
      
      if (profileExists) {
        profileId = body.profileId;
        console.log("[Watch Routes] ✅ profileId fourni validé", { 
          profileId, 
          discordId: session.discordId 
        });
      } else {
        console.log("[Watch Routes] profileId fourni n'appartient pas à l'utilisateur, résolution automatique", { 
          requestedProfileId: body.profileId, 
          discordId: session.discordId 
        });
      }
    }
  }
  
  if (!profileId) {
    profileId = await getOrCreateProfile(supabase, dbUser.discord_id);
  }
  if (!profileId) {
    return errorResponse("Impossible de récupérer/créer le profil", 404);
  }

  const { error } = await supabase
    .from("watch_list")
    .delete()
    .eq("profile_id", profileId)
    .eq("anime_id", body.animeId);

  if (error) {
    return errorResponse("Erreur suppression liste", 500, { error: error.message });
  }

  return jsonResponse({ ok: true, deleted: true });
}

/* ------------------------------------------------------------------ */
/*  DELETE /api/watch/history — Supprimer un animé de l'historique     */
/* ------------------------------------------------------------------ */

export async function handleWatchHistoryDelete(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return errorResponse("Non authentifié", 401);
  }

  let body: { animeId: number; profileId?: string };
  try {
    body = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  if (!body.animeId) {
    return errorResponse("animeId requis", 400);
  }

  const supabase = getSupabaseServer();

  const { data: dbUser, error: userError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", session.discordId)
    .single();

  if (userError || !dbUser) {
    return errorResponse("Utilisateur non trouvé", 404);
  }

  let profileId: string | undefined;
  if (body.profileId) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(body.profileId)) {
      console.log("[Watch Routes] profileId invalide (format UUID), résolution automatique", { 
        requestedProfileId: body.profileId, 
        discordId: session.discordId 
      });
    } else {
      const { data: profileExists, error: profileCheckError } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", body.profileId)
        .eq("user_id", session.discordId)
        .maybeSingle();
      
      if (profileCheckError) {
        console.error("[Watch Routes] Erreur vérification profileId:", profileCheckError);
        return errorResponse("Erreur vérification profil", 500, { error: profileCheckError.message });
      }
      
      if (profileExists) {
        profileId = body.profileId;
        console.log("[Watch Routes] ✅ profileId fourni validé", { 
          profileId, 
          discordId: session.discordId 
        });
      } else {
        console.log("[Watch Routes] profileId fourni n'appartient pas à l'utilisateur, résolution automatique", { 
          requestedProfileId: body.profileId, 
          discordId: session.discordId 
        });
      }
    }
  }
  
  if (!profileId) {
    profileId = await getOrCreateProfile(supabase, dbUser.discord_id);
  }
  if (!profileId) {
    return errorResponse("Impossible de récupérer/créer le profil", 404);
  }

  const { error } = await supabase
    .from("watch_history")
    .delete()
    .eq("profile_id", profileId)
    .eq("anime_id", body.animeId);

  if (error) {
    return errorResponse("Erreur suppression historique", 500, { error: error.message });
  }

  return jsonResponse({ ok: true, deleted: true });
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
        if (request.method === "DELETE") return handleWatchHistoryDelete(request);
        break;
      case "/list":
        if (request.method === "GET") return handleWatchList(request);
        if (request.method === "POST") return handleWatchListCreate(request);
        if (request.method === "DELETE") return handleWatchListDelete(request);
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