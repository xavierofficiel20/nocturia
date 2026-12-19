import "./lib/error-capture";

import { consumeLastCapturedError, isClientAbortError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { handleAuthRoutes } from "./lib/auth.routes";
import { handleWatchRoutes } from "./lib/watch.routes";
import { handleProfilesRoutes } from "./lib/profiles.routes";
import { handleSettingsRoutes } from "./lib/settings.routes";
import { handleAdminRoutes } from "./lib/admin.routes";
import { handleAiRoutes } from "./lib/ai.routes";
import { handleExtrasRoutes } from "./lib/extras.routes";
import { handleCommunityHubRoutes } from "./lib/community-hub.routes";
import { handleExternalHubRoutes } from "./lib/external-apis.routes";
import { handleProFeaturesRoutes } from "./lib/pro-features.routes";
import { handleSeoRoutes } from "./lib/seo.routes";
import { GOOGLE_VERIFICATION_BODY, GOOGLE_VERIFICATION_FILENAME } from "./lib/seo";
import { logSiteActivity } from "./lib/site-logger.server";
import { getSessionFromRequest } from "./lib/auth.server";
import { OWNER_DISCORD_ID } from "./lib/admin-features";
import { handleSecurityRoutes, inspectRequestBanShield } from "./lib/ip-ban.server";
import { handleDiscordPresenceRoutes } from "./lib/discord-presence.routes";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
  request: Request,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  const captured = consumeLastCapturedError();
  if (request.signal.aborted || isClientAbortError(captured)) {
    return new Response(null, { status: 499 });
  }

  const err = captured ?? new Error(`h3 swallowed SSR error: ${body}`);
  console.error(err);
  logSiteActivity({
    category: "error",
    level: "error",
    eventType: "server:ssr_error",
    statusCode: 500,
    details: err instanceof Error ? err.message : String(err),
  });
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

function isExemptFromApiBanGate(pathname: string): boolean {
  if (!pathname.startsWith("/api/")) return true;
  if (pathname === "/api/security/shield") return true;
  if (pathname.startsWith("/api/auth/")) return true;
  if (pathname === "/api/site/status" || pathname === "/api/site/config") return true;
  if (pathname.startsWith("/api/admin/")) return true;
  return false;
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      // 0. Fichier de vérification Google Search Console (servi tel quel, sans interception SPA)
      const url = new URL(request.url);
      if (url.pathname === `/${GOOGLE_VERIFICATION_FILENAME}`) {
        return new Response(request.method === "HEAD" ? null : GOOGLE_VERIFICATION_BODY, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }

      // 0a. Bouclier anti-contournement IP / VPN / empreinte (/api/security/shield)
      const securityResponse = await handleSecurityRoutes(request);
      if (securityResponse) return securityResponse;

      // 0a-bis. Blocage strict des routes API métier pour toute IP ou empreinte bannie
      if (!isExemptFromApiBanGate(url.pathname)) {
        const session = getSessionFromRequest(request);
        const isOwner = session?.discordId === OWNER_DISCORD_ID;
        if (!isOwner) {
          const shield = await inspectRequestBanShield(request, {
            discordId: session?.discordId ?? null,
          });
          if (shield.banned && shield.record) {
            const headers: Record<string, string> = {
              "Content-Type": "application/json",
              "Cache-Control": "no-store",
            };
            if (shield.setCookieHeader) {
              headers["Set-Cookie"] = shield.setCookieHeader;
            }
            return new Response(
              JSON.stringify({
                ok: false,
                banned: true,
                error: "Accès suspendu",
                reason: shield.record.reason,
                expiresAt: shield.record.expiresAt,
              }),
              { status: 403, headers },
            );
          }
        }
      }

      // 0b. Routes SEO : robots.txt, sitemap.xml, sitemap-pages.xml, sitemap-animes-N.xml
      const seoResponse = await handleSeoRoutes(request);
      if (seoResponse) return seoResponse;

      // 1. Intercepter les routes d'authentification AVANT le handler TanStack Start
      const authResponse = await handleAuthRoutes(request);
      if (authResponse) return authResponse;

      // 1b. Intercepter les routes Discord Rich Presence (/api/discord/presence*)
      const discordPresenceResponse = await handleDiscordPresenceRoutes(request);
      if (discordPresenceResponse) return discordPresenceResponse;

      // 2. Intercepter les routes profils (GET/POST/PATCH/DELETE /api/profiles)
      const profilesResponse = await handleProfilesRoutes(request);
      if (profilesResponse) return profilesResponse;

      // 3. Intercepter les routes paramètres (GET/PUT/PATCH /api/settings)
      const settingsResponse = await handleSettingsRoutes(request);
      if (settingsResponse) return settingsResponse;

      // 4. Intercepter les routes watch (progression, historique, liste)
      const watchResponse = await handleWatchRoutes(request);
      if (watchResponse) return watchResponse;

      // 4b. Intercepter les routes extras, notes et sondages synchronisés (Supabase)
      const extrasResponse = await handleExtrasRoutes(request);
      if (extrasResponse) return extrasResponse;

      // 6. Assistant IA (chat en streaming + état du service)
      const aiResponse = await handleAiRoutes(request);
      if (aiResponse) return aiResponse;

      // 6b. Classement Arcade & profils publics Nocturia
      const communityHubResponse = await handleCommunityHubRoutes(request);
      if (communityHubResponse) return communityHubResponse;

      // 6c. Hub API externes (trace.moe, iTunes OP/ED, AniList, Kitsu, AniZip, Wikipedia, Actus FR)
      const externalHubResponse = await handleExternalHubRoutes(request);
      if (externalHubResponse) return externalHubResponse;

      // 6d. Fonctionnalités Pro (Avis communauté, Synchro AniList, Vitrine Profil)
      const proFeaturesResponse = await handleProFeaturesRoutes(request);
      if (proFeaturesResponse) return proFeaturesResponse;

      // 7. API publiques/admin et verrouillage global
      const adminResponse = await handleAdminRoutes(request);
      if (adminResponse) return adminResponse;

      // 3. Sinon, déléguer au handler TanStack Start (SSR + server functions)
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response, request);
    } catch (error) {
      if (request.signal.aborted || isClientAbortError(error)) {
        return new Response(null, { status: 499 });
      }
      console.error(error);
      logSiteActivity({
        category: "error",
        level: "error",
        eventType: "server:unhandled_error",
        path: new URL(request.url).pathname,
        method: request.method,
        statusCode: 500,
        details: error instanceof Error ? error.message : String(error),
      });
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
