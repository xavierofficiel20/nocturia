/* ============================================================================
  Routes Profils (GET/POST/PATCH/DELETE /api/profiles) — Handlers HTTP purs
  Toutes les routes valident le cookie Discord via getSessionFromRequest
  et utilisent supabaseServer (SUPABASE_SERVICE_ROLE_KEY).
============================================================================ */

import { getSessionFromRequest, isSessionKicked, createClearSessionCookie } from "./auth.server";
import { getOptionalSupabaseServer } from "./supabase.server";
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "./discord-avatar";
import { logSiteActivity } from "./site-logger.server";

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
  console.error(`[Profiles Routes] ${status} - ${message}`, details ?? "");
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface DbProfile {
  id: string;
  user_id: string;
  name: string;
  bio: string;
  is_primary: boolean;
  avatar_source: string;
  avatar_url: string | null;
  avatar_character_name: string | null;
  banner_source: string;
  banner_url: string | null;
  banner_anime_title: string | null;
  accent_gradient: string;
  created_at: string;
}

interface CreateProfileBody {
  name?: string;
  avatarSource?: "discord" | "anilist" | "initial";
  avatarUrl?: string | null;
  avatarCharacterName?: string | null;
  bannerSource?: "discord" | "anilist" | "gradient";
  bannerUrl?: string | null;
  bannerAnimeTitle?: string | null;
  accentGradient?: string;
  isPrimary?: boolean;
}

interface UpdateProfileBody {
  profileId: string;
  name?: string;
  bio?: string;
  avatarSource?: "discord" | "anilist" | "initial";
  avatarUrl?: string | null;
  avatarCharacterName?: string | null;
  bannerSource?: "discord" | "anilist" | "gradient";
  bannerUrl?: string | null;
  bannerAnimeTitle?: string | null;
  accentGradient?: string;
  isPrimary?: boolean;
}

interface DeleteProfileBody {
  profileId: string;
}

/* ------------------------------------------------------------------ */
/*  GET /api/profiles — Liste des profils de l'utilisateur             */
/* ------------------------------------------------------------------ */

export async function handleGetProfiles(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    console.log("[Profiles Routes] GET /api/profiles - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getOptionalSupabaseServer();
  if (!supabase) return errorResponse("Base de données non configurée", 503);

  try {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", session.discordId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true });

    if (error) {
      console.error("[Profiles Routes] Erreur lecture profiles:", error);
      return errorResponse("Erreur lecture profils", 500, { error: error.message });
    }

    const profilesList = (profiles ?? []).map((p: DbProfile) => ({
      id: p.id,
      name: p.name,
      bio: p.bio,
      isPrimary: p.is_primary,
      avatarSource: p.avatar_source,
      avatarUrl:
        p.avatar_source === "discord"
          ? buildDiscordAvatarUrl(session.discordId, p.avatar_url ?? "discord", 256)
          : p.avatar_url,
      avatarCharacterName: p.avatar_character_name,
      bannerSource: p.banner_source,
      bannerUrl:
        p.banner_source === "discord"
          ? buildDiscordBannerUrl(session.discordId, p.banner_url ?? session.banner, 1024)
          : p.banner_url,
      bannerAnimeTitle: p.banner_anime_title,
      accentGradient: p.accent_gradient,
      createdAt: p.created_at,
    }));

    // Si aucun profil n'existe, en créer un par défaut automatiquement
    if (profilesList.length === 0) {
      console.log("[Profiles Routes] Aucun profil trouvé, création du profil par défaut", {
        discordId: session.discordId,
      });

      const avatarUrl = buildDiscordAvatarUrl(session.discordId, session.avatar, 256);

      const { data: newProfile, error: createError } = await supabase
        .from("profiles")
        .insert({
          user_id: session.discordId,
          name: session.globalName ?? session.username ?? "Nouveau profil",
          bio: "",
          is_primary: true,
          avatar_source: "discord",
          avatar_url: avatarUrl,
          banner_source: "gradient",
          accent_gradient: "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
        })
        .select("*")
        .single();

      if (createError || !newProfile) {
        console.error("[Profiles Routes] Erreur création profil par défaut:", createError);
        return errorResponse("Impossible de créer le profil par défaut", 500, {
          error: createError?.message,
        });
      }

      return jsonResponse({
        ok: true,
        profiles: [
          {
            id: newProfile.id,
            name: newProfile.name,
            bio: newProfile.bio,
            isPrimary: newProfile.is_primary,
            avatarSource: newProfile.avatar_source,
            avatarUrl:
              newProfile.avatar_source === "discord"
                ? buildDiscordAvatarUrl(session.discordId, newProfile.avatar_url ?? "discord", 256)
                : newProfile.avatar_url,
            avatarCharacterName: newProfile.avatar_character_name,
            bannerSource: newProfile.banner_source,
            bannerUrl: newProfile.banner_url,
            bannerAnimeTitle: newProfile.banner_anime_title,
            accentGradient: newProfile.accent_gradient,
            createdAt: newProfile.created_at,
          },
        ],
        created: true,
      });
    }

    return jsonResponse({ ok: true, profiles: profilesList, created: false });
  } catch (err) {
    console.error("[Profiles Routes] Erreur inattendue GET /api/profiles:", err);
    return errorResponse("Erreur interne", 500, { error: String(err) });
  }
}

/* ------------------------------------------------------------------ */
/*  POST /api/profiles — Créer un nouveau profil                       */
/* ------------------------------------------------------------------ */

export async function handleCreateProfile(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    console.log("[Profiles Routes] POST /api/profiles - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getOptionalSupabaseServer();
  if (!supabase) return errorResponse("Base de données non configurée", 503);

  let body: CreateProfileBody;
  try {
    body = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  try {
    // Vérifier le nombre de profils existants (max 4)
    const { data: existingProfiles, error: countError } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", session.discordId);

    if (countError) {
      return errorResponse("Erreur lecture profils existants", 500, { error: countError.message });
    }

    if (existingProfiles && existingProfiles.length >= 4) {
      return errorResponse("Nombre maximum de profils atteint (4)", 400);
    }

    const avatarUrl =
      body.avatarUrl ?? buildDiscordAvatarUrl(session.discordId, session.avatar, 256);

    const isPrimary = body.isPrimary === true;

    // Si on définit ce profil comme principal, retirer le flag des autres
    if (isPrimary) {
      await supabase
        .from("profiles")
        .update({ is_primary: false })
        .eq("user_id", session.discordId);
    }

    const resolvedBannerUrl =
      body.bannerSource === "discord"
        ? buildDiscordBannerUrl(session.discordId, body.bannerUrl ?? session.banner, 1024)
        : (body.bannerUrl ?? null);

    const { data: newProfile, error: createError } = await supabase
      .from("profiles")
      .insert({
        user_id: session.discordId,
        name: body.name ?? "Nouveau profil",
        bio: "",
        is_primary: isPrimary,
        avatar_source: body.avatarSource ?? "initial",
        avatar_url: avatarUrl,
        avatar_character_name: body.avatarCharacterName ?? null,
        banner_source: body.bannerSource ?? "gradient",
        banner_url: resolvedBannerUrl,
        banner_anime_title: body.bannerAnimeTitle ?? null,
        accent_gradient:
          body.accentGradient ?? "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
      })
      .select("*")
      .single();

    if (createError || !newProfile) {
      console.error("[Profiles Routes] Erreur création profil:", createError);
      return errorResponse("Impossible de créer le profil", 500, {
        error: createError?.message,
        details: createError?.details,
      });
    }

    logSiteActivity({
      category: "profile",
      level: "success",
      eventType: "profile:create",
      userId: session.discordId,
      username: session.username,
      path: "/api/profiles",
      method: "POST",
      statusCode: 200,
      details: `Profil créé : ${newProfile.name}`,
      metadata: { profileId: newProfile.id, isPrimary: newProfile.is_primary },
    });

    return jsonResponse({
      ok: true,
      profile: {
        id: newProfile.id,
        name: newProfile.name,
        bio: newProfile.bio,
        isPrimary: newProfile.is_primary,
        avatarSource: newProfile.avatar_source,
        avatarUrl: newProfile.avatar_url,
        avatarCharacterName: newProfile.avatar_character_name,
        bannerSource: newProfile.banner_source,
        bannerUrl: newProfile.banner_url,
        bannerAnimeTitle: newProfile.banner_anime_title,
        accentGradient: newProfile.accent_gradient,
        createdAt: newProfile.created_at,
      },
    });
  } catch (err) {
    console.error("[Profiles Routes] Erreur inattendue POST /api/profiles:", err);
    return errorResponse("Erreur interne", 500, { error: String(err) });
  }
}

/* ------------------------------------------------------------------ */
/*  PATCH /api/profiles — Mettre à jour un profil                      */
/* ------------------------------------------------------------------ */

export async function handleUpdateProfile(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    console.log("[Profiles Routes] PATCH /api/profiles - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getOptionalSupabaseServer();
  if (!supabase) return errorResponse("Base de données non configurée", 503);

  let body: UpdateProfileBody;
  try {
    body = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  if (!body.profileId) {
    return errorResponse("profileId requis", 400);
  }

  try {
    // Vérifier que le profil appartient bien à l'utilisateur
    const { data: existing, error: checkError } = await supabase
      .from("profiles")
      .select("id, is_primary")
      .eq("id", body.profileId)
      .eq("user_id", session.discordId)
      .maybeSingle();

    if (checkError) {
      return errorResponse("Erreur vérification profil", 500, { error: checkError.message });
    }

    if (!existing) {
      return errorResponse("Profil introuvable ou non autorisé", 404);
    }

    // Si on définit ce profil comme principal, retirer le flag des autres
    if (body.isPrimary === true && !existing.is_primary) {
      await supabase
        .from("profiles")
        .update({ is_primary: false })
        .eq("user_id", session.discordId);
    }

    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) updateData["name"] = body.name;
    if (body.bio !== undefined) updateData["bio"] = body.bio;
    if (body.avatarSource !== undefined) updateData["avatar_source"] = body.avatarSource;
    if (body.avatarSource === "discord") {
      updateData["avatar_url"] =
        body.avatarUrl ?? buildDiscordAvatarUrl(session.discordId, session.avatar, 256);
    } else if (body.avatarUrl !== undefined) {
      updateData["avatar_url"] = body.avatarUrl;
    }
    if (body.avatarCharacterName !== undefined)
      updateData["avatar_character_name"] = body.avatarCharacterName;
    if (body.bannerSource !== undefined) updateData["banner_source"] = body.bannerSource;
    if (body.bannerSource === "discord") {
      updateData["banner_url"] = buildDiscordBannerUrl(
        session.discordId,
        body.bannerUrl ?? session.banner,
        1024,
      );
    } else if (body.bannerUrl !== undefined) {
      updateData["banner_url"] = body.bannerUrl;
    }
    if (body.bannerAnimeTitle !== undefined)
      updateData["banner_anime_title"] = body.bannerAnimeTitle;
    if (body.accentGradient !== undefined) updateData["accent_gradient"] = body.accentGradient;
    if (body.isPrimary !== undefined) updateData["is_primary"] = body.isPrimary;

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update(updateData)
      .eq("id", body.profileId)
      .eq("user_id", session.discordId)
      .select("*")
      .single();

    if (updateError || !updated) {
      console.error("[Profiles Routes] Erreur mise à jour profil:", updateError);
      return errorResponse("Impossible de mettre à jour le profil", 500, {
        error: updateError?.message,
      });
    }

    logSiteActivity({
      category: "profile",
      level: "info",
      eventType: "profile:update",
      userId: session.discordId,
      username: session.username,
      path: "/api/profiles",
      method: "PATCH",
      statusCode: 200,
      details: `Profil modifié : ${updated.name}`,
      metadata: { profileId: updated.id },
    });

    return jsonResponse({
      ok: true,
      profile: {
        id: updated.id,
        name: updated.name,
        bio: updated.bio,
        isPrimary: updated.is_primary,
        avatarSource: updated.avatar_source,
        avatarUrl:
          updated.avatar_source === "discord"
            ? buildDiscordAvatarUrl(session.discordId, updated.avatar_url ?? "discord", 256)
            : updated.avatar_url,
        avatarCharacterName: updated.avatar_character_name,
        bannerSource: updated.banner_source,
        bannerUrl:
          updated.banner_source === "discord"
            ? buildDiscordBannerUrl(session.discordId, updated.banner_url ?? session.banner, 1024)
            : updated.banner_url,
        bannerAnimeTitle: updated.banner_anime_title,
        accentGradient: updated.accent_gradient,
        createdAt: updated.created_at,
      },
    });
  } catch (err) {
    console.error("[Profiles Routes] Erreur inattendue PATCH /api/profiles:", err);
    return errorResponse("Erreur interne", 500, { error: String(err) });
  }
}

/* ------------------------------------------------------------------ */
/*  DELETE /api/profiles — Supprimer un profil                         */
/* ------------------------------------------------------------------ */

export async function handleDeleteProfile(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    console.log("[Profiles Routes] DELETE /api/profiles - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getOptionalSupabaseServer();
  if (!supabase) return errorResponse("Base de données non configurée", 503);

  let body: DeleteProfileBody;
  try {
    body = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  if (!body.profileId) {
    return errorResponse("profileId requis", 400);
  }

  try {
    // Vérifier que le profil appartient à l'utilisateur
    const { data: existing, error: checkError } = await supabase
      .from("profiles")
      .select("id, is_primary")
      .eq("id", body.profileId)
      .eq("user_id", session.discordId)
      .maybeSingle();

    if (checkError) {
      return errorResponse("Erreur vérification profil", 500, { error: checkError.message });
    }

    if (!existing) {
      return errorResponse("Profil introuvable ou non autorisé", 404);
    }

    // Compter les profils restants
    const { data: allProfiles, error: countError } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", session.discordId);

    if (countError) {
      return errorResponse("Erreur lecture profils", 500, { error: countError.message });
    }

    if (allProfiles && allProfiles.length <= 1) {
      return errorResponse("Impossible de supprimer le dernier profil", 400);
    }

    // Si on supprime le profil principal, promouvoir un autre
    if (existing.is_primary) {
      const remaining = allProfiles.filter((p) => p.id !== body.profileId);
      if (remaining.length > 0 && remaining[0]) {
        await supabase
          .from("profiles")
          .update({ is_primary: true })
          .eq("id", remaining[0].id)
          .eq("user_id", session.discordId);
      }
    }

    const { error: deleteError } = await supabase
      .from("profiles")
      .delete()
      .eq("id", body.profileId)
      .eq("user_id", session.discordId);

    if (deleteError) {
      console.error("[Profiles Routes] Erreur suppression profil:", deleteError);
      return errorResponse("Impossible de supprimer le profil", 500, {
        error: deleteError.message,
      });
    }

    logSiteActivity({
      category: "profile",
      level: "warning",
      eventType: "profile:delete",
      userId: session.discordId,
      username: session.username,
      path: "/api/profiles",
      method: "DELETE",
      statusCode: 200,
      details: `Profil supprimé (${body.profileId})`,
      metadata: { profileId: body.profileId },
    });

    return jsonResponse({ ok: true, deleted: true });
  } catch (err) {
    console.error("[Profiles Routes] Erreur inattendue DELETE /api/profiles:", err);
    return errorResponse("Erreur interne", 500, { error: String(err) });
  }
}

/* ------------------------------------------------------------------ */
/*  Router principal pour /api/profiles                                */
/* ------------------------------------------------------------------ */

export async function handleProfilesRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (!path.startsWith("/api/profiles")) return null;

  const session = getSessionFromRequest(request);
  if (session) {
    const authSupabase = getOptionalSupabaseServer();
    if (!authSupabase) return errorResponse("Base de données non configurée", 503);
    const { data: sessionUser } = await authSupabase
      .from("users")
      .select("is_banned, force_logout_at")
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
    if (session.discordId !== "1409981197043372164") {
      if (sessionUser?.is_banned) {
        return errorResponse("ACCOUNT_BANNED", 403);
      }
    }
  }

  try {
    switch (request.method) {
      case "GET":
        if (path === "/api/profiles") return handleGetProfiles(request);
        break;
      case "POST":
        if (path === "/api/profiles") return handleCreateProfile(request);
        break;
      case "PATCH":
        if (path === "/api/profiles") return handleUpdateProfile(request);
        break;
      case "DELETE":
        if (path === "/api/profiles") return handleDeleteProfile(request);
        break;
    }
  } catch (err) {
    console.error("[Profiles Routes] Erreur inattendue:", err);
    return jsonResponse({ error: "Erreur interne" }, 500);
  }

  return jsonResponse({ error: "Méthode non autorisée" }, 405);
}
