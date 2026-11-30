/* ============================================================================
  Routes Paramètres Utilisateur (GET/PUT/PATCH /api/settings) — Handlers HTTP purs
  Toutes les routes valident le cookie Discord via getSessionFromRequest
  et utilisent supabaseServer (SUPABASE_SERVICE_ROLE_KEY).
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
  console.error(`[Settings Routes] ${status} - ${message}`, details ?? "");
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Valide qu'une chaîne est un UUID valide, sinon retourne null. */
function validateUuid(value: string | null | undefined): string | null {
  if (!value) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(value) ? value : null;
}

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface DbUserSettings {
  user_id: string;
  default_language: string;
  muted_by_default: boolean;
  background_trailers: boolean;
  theme: string;
  active_profile_id: string | null;
  preferences: Record<string, unknown>;
  updated_at: string;
}

interface SettingsBody {
  default_language?: "VOSTFR" | "VF";
  muted_by_default?: boolean;
  background_trailers?: boolean;
  theme?: string;
  active_profile_id?: string | null;
  preferences?: Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/*  Valeurs par défaut                                                 */
/* ------------------------------------------------------------------ */

const DEFAULT_SETTINGS: DbUserSettings = {
  user_id: "",
  default_language: "VOSTFR",
  muted_by_default: false,
  background_trailers: true,
  theme: "violet",
  active_profile_id: null,
  preferences: {},
  updated_at: new Date().toISOString(),
};

/* ------------------------------------------------------------------ */
/*  GET /api/settings — Lire les paramètres utilisateur                */
/* ------------------------------------------------------------------ */

export async function handleGetSettings(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    console.log("[Settings Routes] GET /api/settings - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getSupabaseServer();

  try {
    const { data, error } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", session.discordId)
      .maybeSingle();

    if (error) {
      console.error("[Settings Routes] Erreur lecture user_settings:", error);
      return errorResponse("Erreur lecture paramètres", 500, { error: error.message });
    }

    if (!data) {
      // Aucune ligne existante : retourne les valeurs par défaut
      return jsonResponse({
        ok: true,
        settings: {
          default_language: DEFAULT_SETTINGS.default_language,
          muted_by_default: DEFAULT_SETTINGS.muted_by_default,
          background_trailers: DEFAULT_SETTINGS.background_trailers,
          theme: DEFAULT_SETTINGS.theme,
          active_profile_id: DEFAULT_SETTINGS.active_profile_id,
          preferences: DEFAULT_SETTINGS.preferences,
        },
      });
    }

    const settings = {
      default_language: data.default_language,
      muted_by_default: data.muted_by_default,
      background_trailers: data.background_trailers,
      theme: data.theme,
      active_profile_id: data.active_profile_id,
      preferences: data.preferences ?? {},
    };

    return jsonResponse({ ok: true, settings });
  } catch (err) {
    console.error("[Settings Routes] Erreur inattendue GET /api/settings:", err);
    return errorResponse("Erreur interne", 500, { error: String(err) });
  }
}

/* ------------------------------------------------------------------ */
/*  PUT /api/settings — Enregistrer / fusionner les paramètres         */
/* ------------------------------------------------------------------ */

export async function handlePutSettings(request: Request): Promise<Response> {
  return handleUpsertSettings(request);
}

/* ------------------------------------------------------------------ */
/*  PATCH /api/settings — Fusion partielle des paramètres              */
/* ------------------------------------------------------------------ */

export async function handlePatchSettings(request: Request): Promise<Response> {
  return handleUpsertSettings(request);
}

/* ------------------------------------------------------------------ */
/*  Upsert commun (PUT et PATCH)                                       */
/* ------------------------------------------------------------------ */

async function handleUpsertSettings(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    console.log("[Settings Routes] PUT/PATCH /api/settings - 401: Aucune session valide");
    return errorResponse("Non authentifié", 401);
  }

  const supabase = getSupabaseServer();

  let body: SettingsBody;
  try {
    body = await request.json();
  } catch (e) {
    return errorResponse("Body JSON invalide", 400, { parseError: String(e) });
  }

  try {
    // Récupérer les paramètres existants pour fusion (PATCH)
    const { data: existing, error: readError } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", session.discordId)
      .maybeSingle();

    if (readError) {
      console.error("[Settings Routes] Erreur lecture paramètres existants:", readError);
      return errorResponse("Erreur lecture paramètres", 500, { error: readError.message });
    }

    const now = new Date().toISOString();

    const preferences = existing?.preferences
      ? { ...existing.preferences, ...(body.preferences ?? {}) }
      : body.preferences ?? {};

    const upsertPayload = {
      user_id: session.discordId,
      default_language: body.default_language ?? existing?.default_language ?? DEFAULT_SETTINGS.default_language,
      muted_by_default: body.muted_by_default ?? existing?.muted_by_default ?? DEFAULT_SETTINGS.muted_by_default,
      background_trailers:
        body.background_trailers ?? existing?.background_trailers ?? DEFAULT_SETTINGS.background_trailers,
      theme: body.theme ?? existing?.theme ?? DEFAULT_SETTINGS.theme,
      active_profile_id: validateUuid(body.active_profile_id ?? existing?.active_profile_id ?? DEFAULT_SETTINGS.active_profile_id),
      preferences,
      updated_at: now,
    };

    const { error: upsertError } = await supabase
      .from("user_settings")
      .upsert(upsertPayload, { onConflict: "user_id" });

    if (upsertError) {
      console.error("[Settings Routes] Erreur upsert user_settings:", {
        code: upsertError.code,
        message: upsertError.message,
        details: upsertError.details,
        upsertPayload,
      });
      return errorResponse("Erreur sauvegarde paramètres", 500, {
        error: upsertError.message,
        details: upsertError.details,
      });
    }

    return jsonResponse({ ok: true, settings: upsertPayload });
  } catch (err) {
    console.error("[Settings Routes] Erreur inattendue PUT/PATCH /api/settings:", err);
    return errorResponse("Erreur interne", 500, { error: String(err) });
  }
}

/* ------------------------------------------------------------------ */
/*  Router principal pour /api/settings                                */
/* ------------------------------------------------------------------ */

export async function handleSettingsRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (!path.startsWith("/api/settings")) return null;

  try {
    switch (request.method) {
      case "GET":
        if (path === "/api/settings") return handleGetSettings(request);
        break;
      case "PUT":
        if (path === "/api/settings") return handlePutSettings(request);
        break;
      case "PATCH":
        if (path === "/api/settings") return handlePatchSettings(request);
        break;
    }
  } catch (err) {
    console.error("[Settings Routes] Erreur inattendue:", err);
    return jsonResponse({ error: "Erreur interne" }, 500);
  }

  return jsonResponse({ error: "Méthode non autorisée" }, 405);
}