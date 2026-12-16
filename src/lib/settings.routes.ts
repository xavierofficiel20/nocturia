import { getSessionFromRequest, isSessionKicked, createClearSessionCookie } from "./auth.server";
import { getOptionalSupabaseServer, type getSupabaseServer } from "./supabase.server";
import { logSiteActivity } from "./site-logger.server";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function errorResponse(message: string, status = 500, details?: unknown): Response {
  console.error(`[Settings Routes] ${status} - ${message}`, details ?? "");
  return jsonResponse({ ok: false, error: message, details }, status);
}

function validateUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}

async function ensureUser(
  supabase: ReturnType<typeof getSupabaseServer>,
  session: NonNullable<ReturnType<typeof getSessionFromRequest>>,
) {
  const { error } = await supabase.from("users").upsert(
    {
      discord_id: session.discordId,
      username: session.globalName ?? session.username,
      avatar: session.avatar,
    },
    { onConflict: "discord_id" },
  );
  if (error) throw new Error(`[Settings] Impossible de garantir public.users: ${error.message}`);
}

interface SettingsBody {
  theme?: string;
  preferredLanguage?: "VOSTFR" | "VF";
  preferred_language?: "VOSTFR" | "VF";
  autoplay?: boolean;
  activeProfileId?: string | null;
  active_profile_id?: string | null;
  preferences?: Record<string, unknown>;
  default_language?: "VOSTFR" | "VF";
  muted_by_default?: boolean;
  background_trailers?: boolean;
}

export async function handleGetSettings(request: Request): Promise<Response> {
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
    await ensureUser(supabase, session);
    const { data, error } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", session.discordId)
      .maybeSingle();
    if (error) return errorResponse("Erreur lecture paramètres", 500, { error: error.message });
    const settings = {
      theme: data?.theme ?? "violet",
      preferredLanguage: data?.preferred_language ?? "VOSTFR",
      autoplay: data?.autoplay ?? true,
      activeProfileId: validateUuid(data?.active_profile_id),
      preferences: data?.preferences ?? {},
    };
    return jsonResponse({ ok: true, settings });
  } catch (error) {
    return errorResponse("Erreur interne", 500, { error: String(error) });
  }
}

async function handleUpsertSettings(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) return errorResponse("Non authentifié", 401);
  let body: SettingsBody;
  try {
    body = await request.json();
  } catch (error) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(error) });
  }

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
    await ensureUser(supabase, session);
    const { data: existing, error: readError } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", session.discordId)
      .maybeSingle();
    if (readError)
      return errorResponse("Erreur lecture paramètres", 500, { error: readError.message });

    const preferredLanguage =
      body.preferredLanguage ??
      body.preferred_language ??
      body.default_language ??
      existing?.preferred_language ??
      "VOSTFR";
    const requestedProfileId = validateUuid(body.activeProfileId ?? body.active_profile_id);
    let activeProfileId = validateUuid(existing?.active_profile_id);
    if (requestedProfileId) {
      const { data: ownedProfile } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", requestedProfileId)
        .eq("user_id", session.discordId)
        .maybeSingle();
      if (ownedProfile?.id) {
        activeProfileId = requestedProfileId;
      }
    } else if (body.activeProfileId === null || body.active_profile_id === null) {
      activeProfileId = null;
    }
    const preferences = {
      ...(existing?.preferences ?? {}),
      ...(body.preferences ?? {}),
    };
    const payload = {
      user_id: session.discordId,
      theme: body.theme ?? existing?.theme ?? "violet",
      preferred_language: preferredLanguage,
      autoplay: body.autoplay ?? existing?.autoplay ?? true,
      active_profile_id: activeProfileId,
      preferences,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("user_settings")
      .upsert(payload, { onConflict: "user_id" });
    if (error) return errorResponse("Erreur sauvegarde paramètres", 500, { error: error.message });
    logSiteActivity({
      category: "settings",
      level: "info",
      eventType: "settings:update",
      userId: session.discordId,
      username: session.username,
      path: "/api/settings",
      method: request.method,
      statusCode: 200,
      details: `Préférences mises à jour (thème ${payload.theme}, langue ${payload.preferred_language})`,
      metadata: { theme: payload.theme, preferredLanguage: payload.preferred_language },
    });
    return jsonResponse({
      ok: true,
      settings: {
        theme: payload.theme,
        preferredLanguage: payload.preferred_language,
        autoplay: payload.autoplay,
        activeProfileId: payload.active_profile_id,
        preferences,
      },
    });
  } catch (error) {
    return errorResponse("Erreur interne", 500, { error: String(error) });
  }
}

export function handlePutSettings(request: Request): Promise<Response> {
  return handleUpsertSettings(request);
}

export function handlePatchSettings(request: Request): Promise<Response> {
  return handleUpsertSettings(request);
}

export async function handleSettingsRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path !== "/api/settings") return null;
  const session = getSessionFromRequest(request);
  if (session && session.discordId !== "1409981197043372164") {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return errorResponse("Base de données non configurée", 503);
    const { data: dbUser, error } = await supabase
      .from("users")
      .select("is_banned")
      .eq("discord_id", session.discordId)
      .maybeSingle();
    if (error)
      return errorResponse("Erreur vérification suspension", 500, { error: error.message });
    if (dbUser?.is_banned) return errorResponse("ACCOUNT_BANNED", 403);
  }
  if (request.method === "GET") return handleGetSettings(request);
  if (request.method === "PUT") return handlePutSettings(request);
  if (request.method === "PATCH") return handlePatchSettings(request);
  return jsonResponse({ error: "Méthode non autorisée" }, 405);
}
