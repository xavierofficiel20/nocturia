/* ============================================================================
  Routes d'authentification Discord — Handlers HTTP purs (pour server.ts)
  Ces fonctions gèrent les endpoints /api/auth/* directement au niveau HTTP.
============================================================================ */

import {
  generateState,
  getDiscordAuthUrl,
  createStateCookie,
  parseCookies,
  createClearStateCookie,
  createSessionCookie,
  createClearSessionCookie,
  exchangeCodeForToken,
  fetchDiscordUser,
  upsertDiscordUser,
  ensureDefaultProfile,
  getSessionFromRequest,
  getCurrentUser,
  sanitizeSessionPayload,
} from "./auth.server";
import { getOptionalSupabaseServer } from "./supabase.server";
import { logSiteActivity } from "./site-logger.server";
import {
  BLOCKED_ADULT_ANIME_IDS,
  BLOCKED_CONTENT_COPY,
  CONTENT_SUSPENSION_DURATION_MS,
  buildServerContentViolationReason,
  isBlockedAdultSearchQuery,
} from "./content-safety";
import { formatTimedBanReason, parseTimedSuspension } from "./moderation-bot";
import { OWNER_DISCORD_ID } from "./admin-features";
import { inspectRequestBanShield, observeUserNetwork, registerBanShield } from "./ip-ban.server";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function redirectResponse(url: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: url });
  for (const cookie of cookies) {
    if (cookie) headers.append("Set-Cookie", cookie);
  }
  return new Response(null, { status: 302, headers });
}

/* ------------------------------------------------------------------ */
/*  GET /api/auth/discord — Initie le flux OAuth2                      */
/* ------------------------------------------------------------------ */

export async function handleDiscordLogin(request: Request): Promise<Response> {
  if (!process.env["DISCORD_CLIENT_ID"]?.trim() || !process.env["DISCORD_CLIENT_SECRET"]?.trim()) {
    console.error("[Auth Routes] Discord OAuth2 non configuré");
    return htmlResponse("<h1>Discord OAuth2 non configuré</h1>", 500);
  }

  const state = generateState();
  const authUrl = getDiscordAuthUrl(state);
  const stateCookie = createStateCookie(state);

  return redirectResponse(authUrl, [stateCookie]);
}

/* ------------------------------------------------------------------ */
/*  GET /api/auth/discord/callback — Callback OAuth2                   */
/* ------------------------------------------------------------------ */

export async function handleDiscordCallback(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");

  if (error) {
    console.error("[Auth Routes] Erreur Discord:", error, errorDescription);
    logSiteActivity({
      category: "auth",
      level: "warning",
      eventType: "auth:oauth_denied",
      path: "/api/auth/discord/callback",
      method: "GET",
      statusCode: 400,
      details: `Autorisation Discord refusée : ${errorDescription || error}`,
    });
    return htmlResponse(
      `<h1>Erreur d'authentification Discord</h1><p>${errorDescription || error}</p><a href="/connexion">Réessayer</a>`,
      400,
    );
  }

  if (!code || !state) {
    console.error("[Auth Routes] Paramètres manquants");
    return htmlResponse(
      `<h1>Paramètres manquants</h1><p>Code ou state OAuth2 absent.</p><a href="/connexion">Réessayer</a>`,
      400,
    );
  }

  // Vérifier le state CSRF
  const cookies = parseCookies(request.headers.get("cookie"));
  const storedState = cookies["nocturia_oauth_state"];
  if (!storedState || storedState !== state) {
    console.error("[Auth Routes] State CSRF invalide");
    logSiteActivity({
      category: "auth",
      level: "warning",
      eventType: "auth:csrf_invalid",
      path: "/api/auth/discord/callback",
      method: "GET",
      statusCode: 400,
      details: "Tentative OAuth avec state CSRF invalide",
    });
    return htmlResponse(
      `<h1>Erreur de sécurité (CSRF)</h1><p>State invalide. Veuillez réessayer.</p><a href="/connexion">Réessayer</a>`,
      400,
    );
  }

  // Échanger le code contre un access_token
  const tokenData = await exchangeCodeForToken(code);
  if (!tokenData) {
    return htmlResponse(
      `<h1>Erreur token</h1><p>Impossible d'obtenir le token d'accès Discord.</p><a href="/connexion">Réessayer</a>`,
      500,
    );
  }

  // Récupérer le profil Discord
  const discordUser = await fetchDiscordUser(tokenData.access_token);
  if (!discordUser) {
    return htmlResponse(
      `<h1>Erreur profil</h1><p>Impossible de récupérer le profil Discord.</p><a href="/connexion">Réessayer</a>`,
      500,
    );
  }

  // Upsert dans Supabase (utilisateur)
  const upsertResult = await upsertDiscordUser(discordUser);
  if (!upsertResult) {
    return htmlResponse(
      `<h1>Erreur utilisateur</h1><p>Impossible de créer/mettre à jour l'utilisateur dans la base de données.</p><a href="/connexion">Réessayer</a>`,
      500,
    );
  }

  // Assurer qu'un profil par défaut existe pour cet utilisateur
  const profileResult = await ensureDefaultProfile(discordUser.id, discordUser);
  if (!profileResult) {
    return htmlResponse(
      `<h1>Erreur profil</h1><p>Impossible de créer le profil par défaut.</p><a href="/connexion">Réessayer</a>`,
      500,
    );
  }

  // Créer le cookie de session
  const sessionCookie = createSessionCookie(discordUser);
  const clearStateCookie = createClearStateCookie();
  const cookiesToSet = [sessionCookie, clearStateCookie];

  if (discordUser.id !== OWNER_DISCORD_ID) {
    await observeUserNetwork(request, discordUser.id);
    const shield = await inspectRequestBanShield(request, { discordId: discordUser.id });
    if (shield.banned && shield.setCookieHeader) {
      cookiesToSet.push(shield.setCookieHeader);
    }
  }

  logSiteActivity({
    category: "auth",
    level: "success",
    eventType: "auth:login",
    userId: discordUser.id,
    username: discordUser.global_name ?? discordUser.username,
    path: "/api/auth/discord/callback",
    method: "GET",
    statusCode: 302,
    details: `Connexion Discord réussie pour ${discordUser.global_name ?? discordUser.username}`,
  });

  // Rediriger vers /profil
  return redirectResponse("/profil", cookiesToSet);
}

/* ------------------------------------------------------------------ */
/*  GET /api/auth/me — Utilisateur actuel                              */
/* ------------------------------------------------------------------ */

export async function handleAuthMe(request: Request): Promise<Response> {
  try {
    const result = await getCurrentUser(request);
    if (result.error === "KICKED") {
      return new Response(JSON.stringify({ authenticated: false, kicked: true, user: null }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "Set-Cookie": createClearSessionCookie(),
        },
      });
    }
    if (result.error === "ACCOUNT_BANNED") {
      const session = getSessionFromRequest(request);
      let banReason: string | null = null;
      let bannedAt: string | null = null;
      if (session) {
        const supabase = getOptionalSupabaseServer();
        if (supabase) {
          const { data } = await supabase
            .from("users")
            .select("ban_reason, banned_at")
            .eq("discord_id", session.discordId)
            .maybeSingle();
          banReason = data?.ban_reason ?? null;
          bannedAt = data?.banned_at ?? null;
        }
        const parsed = parseTimedSuspension(banReason);
        const { cookieHeader } = await registerBanShield({
          discordId: session.discordId,
          username: session.globalName ?? session.username,
          reason: parsed.cleanReason || "Votre compte a été suspendu.",
          bannedBy: "Modération Nocturia",
          startedAt: bannedAt ?? undefined,
          expiresAt: parsed.expiresAt,
          durationLabel: parsed.durationLabel,
          request,
        });
        return jsonResponse(
          {
            authenticated: false,
            banned: true,
            user: {
              ...sanitizeSessionPayload(session),
              role: session.discordId === OWNER_DISCORD_ID ? "founder" : "user",
              isBanned: true,
              banReason,
              bannedAt,
            },
          },
          200,
          cookieHeader ? { "Set-Cookie": cookieHeader, "Cache-Control": "no-store" } : {},
        );
      }
      return jsonResponse({ authenticated: false, banned: true, user: null }, 200, {
        "Cache-Control": "no-store",
      });
    }

    const meHeaders: Record<string, string> = { "Cache-Control": "no-store" };
    if (result.user) {
      if (result.user.role !== "founder" && result.user.discordId !== OWNER_DISCORD_ID) {
        await observeUserNetwork(request, result.user.discordId);
        const shield = await inspectRequestBanShield(request, {
          discordId: result.user.discordId,
        });
        if (shield.banned && shield.record) {
          return jsonResponse(
            {
              authenticated: false,
              banned: true,
              user: {
                ...result.user,
                isBanned: true,
                banReason: shield.record.reason,
                bannedAt: shield.record.startedAt,
              },
            },
            200,
            shield.setCookieHeader
              ? { "Set-Cookie": shield.setCookieHeader, "Cache-Control": "no-store" }
              : { "Cache-Control": "no-store" },
          );
        }
        if (shield.setCookieHeader) {
          meHeaders["Set-Cookie"] = shield.setCookieHeader;
        }
      }
    }

    return jsonResponse({ authenticated: Boolean(result.user), user: result.user }, 200, meHeaders);
  } catch (err) {
    console.error("[Auth Routes] Erreur handleAuthMe:", err);
    // En cas d'erreur inattendue, retourner utilisateur null plutôt que 500
    return jsonResponse({ user: null }, 200, { "Cache-Control": "no-store" });
  }
}

/* ------------------------------------------------------------------ */
/*  POST /api/auth/logout — Déconnexion                                */
/* ------------------------------------------------------------------ */

export async function handleAuthLogout(request?: Request): Promise<Response> {
  const session = request ? getSessionFromRequest(request) : null;
  if (session) {
    logSiteActivity({
      category: "auth",
      level: "info",
      eventType: "auth:logout",
      userId: session.discordId,
      username: session.globalName ?? session.username,
      path: "/api/auth/logout",
      method: "POST",
      statusCode: 200,
      details: `Déconnexion manuelle de ${session.globalName ?? session.username}`,
    });
  }
  const clearSessionCookie = createClearSessionCookie();
  return jsonResponse({ success: true }, 200, { "Set-Cookie": clearSessionCookie });
}

/* ------------------------------------------------------------------ */
/*  POST /api/auth/content-violation — Suspension 1h contenu bloqué    */
/* ------------------------------------------------------------------ */

function isSameOriginOrClientRequest(request: Request): boolean {
  const customHeader = request.headers.get("x-requested-with");
  if (customHeader === "Nocturia-Client") return true;
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function handleContentViolation(request: Request): Promise<Response> {
  if (!isSameOriginOrClientRequest(request)) {
    return jsonResponse({ ok: false, error: "Origine non autorisée" }, 403);
  }

  let body: { query?: unknown; animeId?: unknown; fingerprint?: unknown } = {};
  try {
    body = (await request.json()) as { query?: unknown; animeId?: unknown; fingerprint?: unknown };
  } catch {
    return jsonResponse({ ok: false, error: "Corps JSON invalide" }, 400);
  }

  const query = typeof body.query === "string" ? body.query.trim().slice(0, 120) : "";
  const animeId =
    typeof body.animeId === "number" && Number.isSafeInteger(body.animeId) && body.animeId > 0
      ? body.animeId
      : null;

  const isValidViolation =
    (query.length > 0 && isBlockedAdultSearchQuery(query)) ||
    (animeId !== null && BLOCKED_ADULT_ANIME_IDS.has(animeId));

  if (!isValidViolation) {
    return jsonResponse({ ok: false, error: "Aucune infraction de contenu détectée" }, 400);
  }

  const nowMs = Date.now();
  const startedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + CONTENT_SUSPENSION_DURATION_MS).toISOString();
  const banReason = formatTimedBanReason(
    buildServerContentViolationReason(),
    CONTENT_SUSPENSION_DURATION_MS,
    expiresAt,
  );

  const session = getSessionFromRequest(request);
  let accountSuspended = false;

  if (session && session.discordId !== OWNER_DISCORD_ID) {
    const supabase = getOptionalSupabaseServer();
    if (supabase) {
      const { error } = await supabase
        .from("users")
        .update({
          is_banned: true,
          ban_reason: banReason.slice(0, 300),
          banned_at: startedAt,
          banned_by: "content-safety-bot",
          updated_at: startedAt,
        })
        .eq("discord_id", session.discordId)
        .neq("role", "founder");
      if (!error) {
        accountSuspended = true;
      } else {
        console.error("[Auth Routes] Échec suspension contenu bloqué:", error.message);
      }
    }
    logSiteActivity({
      category: "security",
      level: "warning",
      eventType: "content:adult_suspension",
      userId: session.discordId,
      username: session.globalName ?? session.username,
      path: "/api/auth/content-violation",
      method: "POST",
      statusCode: 200,
      details: `Suspension automatique 1h (${BLOCKED_CONTENT_COPY.suspensionOfficialReason})`,
    });
  }

  // Enregistre toujours le bannissement IP + empreinte matérielle (même sans compte connecté)
  let shieldCookie: string | null = null;
  if (session?.discordId !== OWNER_DISCORD_ID) {
    const shieldReg = await registerBanShield({
      discordId: session?.discordId ?? null,
      username: session ? (session.globalName ?? session.username) : "Visiteur",
      reason: BLOCKED_CONTENT_COPY.suspensionOfficialReason,
      bannedBy: "content-safety-bot",
      startedAt,
      expiresAt,
      durationLabel: BLOCKED_CONTENT_COPY.suspensionDurationLabel,
      request,
      explicitFp: body.fingerprint,
    });
    shieldCookie = shieldReg.cookieHeader;
  }

  const responseHeaders: Record<string, string> = { "Cache-Control": "no-store" };
  if (shieldCookie) {
    responseHeaders["Set-Cookie"] = shieldCookie;
  }

  return jsonResponse(
    {
      ok: true,
      suspended: true,
      accountSuspended,
      startedAt,
      expiresAt,
      durationMs: CONTENT_SUSPENSION_DURATION_MS,
      durationLabel: BLOCKED_CONTENT_COPY.suspensionDurationLabel,
      officialReason: BLOCKED_CONTENT_COPY.suspensionOfficialReason,
    },
    200,
    responseHeaders,
  );
}

/* ------------------------------------------------------------------ */
/*  Router principal pour /api/auth/*                                  */
/* ------------------------------------------------------------------ */

export async function handleAuthRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;

  // Seulement gérer les routes /api/auth/*
  if (!path.startsWith("/api/auth/")) return null;

  const subPath = path.slice("/api/auth".length); // ex: "/discord", "/discord/callback", "/me", "/logout"

  try {
    switch (subPath) {
      case "/discord":
        if (request.method === "GET") return handleDiscordLogin(request);
        break;
      case "/discord/callback":
        if (request.method === "GET") return handleDiscordCallback(request);
        break;
      case "/me":
        if (request.method === "GET") return handleAuthMe(request);
        break;
      case "/logout":
        if (request.method === "POST") return handleAuthLogout(request);
        break;
      case "/content-violation":
        if (request.method === "POST") return handleContentViolation(request);
        break;
    }
  } catch (err) {
    console.error("[Auth Routes] Erreur inattendue:", err);
    return jsonResponse({ error: "Erreur interne" }, 500);
  }

  return jsonResponse({ error: "Méthode non autorisée" }, 405);
}
