/* ============================================================================
  Authentification Discord OAuth2 — CÔTÉ SERVEUR UNIQUEMENT
  - Échange de code OAuth2 avec Discord
  - Cookie de session signé HMAC-SHA256 (HttpOnly, Secure, SameSite=Lax)
  - Upsert utilisateur dans Supabase (table `users`)
============================================================================ */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "crypto";
import { getOptionalSupabaseServer } from "./supabase.server";
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "./discord-avatar";
import { isTimedSuspensionExpired } from "./moderation-bot";

/* ------------------------------------------------------------------ */
/*  Configuration (variables d'environnement nettoyées)               */
/* ------------------------------------------------------------------ */

const DISCORD_CLIENT_ID = (process.env["DISCORD_CLIENT_ID"] ?? "").trim();
const DISCORD_CLIENT_SECRET = (process.env["DISCORD_CLIENT_SECRET"] ?? "").trim();
const DISCORD_REDIRECT_URI = (process.env["DISCORD_REDIRECT_URI"] ?? "").trim();

const globalSecretStore = globalThis as typeof globalThis & {
  __nocturiaEphemeralSessionSecret?: string;
};

function getSessionSecret(): string {
  const configured = (process.env["SESSION_SECRET"] ?? "").trim();
  if (configured) return configured;
  if (!globalSecretStore.__nocturiaEphemeralSessionSecret) {
    globalSecretStore.__nocturiaEphemeralSessionSecret = randomBytes(32).toString("hex");
  }
  return globalSecretStore.__nocturiaEphemeralSessionSecret;
}

const IS_PROD = process.env["NODE_ENV"] === "production";

if (!DISCORD_CLIENT_ID) console.warn("[Auth Server] ⚠️ DISCORD_CLIENT_ID manquant");
if (!DISCORD_CLIENT_SECRET) console.warn("[Auth Server] ⚠️ DISCORD_CLIENT_SECRET manquant");
if (!DISCORD_REDIRECT_URI) console.warn("[Auth Server] ⚠️ DISCORD_REDIRECT_URI manquant");
if (!(process.env["SESSION_SECRET"] ?? "").trim()) {
  console.warn("[Auth Server] ⚠️ SESSION_SECRET absent — secret éphémère en mémoire utilisé");
}

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface DiscordUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
  banner?: string | null;
  banner_color?: string | null;
  accent_color?: number | null;
  verified: boolean;
  locale: string;
  mfa_enabled: boolean;
}

function resolveDiscordBannerColor(
  user: Pick<DiscordUser, "banner_color" | "accent_color">,
): string | null {
  if (typeof user.banner_color === "string" && /^#[0-9a-fA-F]{6}$/.test(user.banner_color.trim())) {
    return user.banner_color.trim();
  }
  if (
    typeof user.accent_color === "number" &&
    Number.isFinite(user.accent_color) &&
    user.accent_color >= 0
  ) {
    return `#${(user.accent_color & 0xffffff).toString(16).padStart(6, "0")}`;
  }
  return null;
}

export interface SessionPayload {
  discordId: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  banner?: string | null;
  bannerColor?: string | null;
  iat: number; // issued at (unix milliseconds)
  exp: number; // expires at (unix seconds)
  role?: "founder" | "staff" | "user";
  isBanned?: boolean;
  banReason?: string | null;
  bannedAt?: string | null;
  discordPresenceAuthorized?: boolean;
  canAccessAdmin?: boolean;
  permissions?: {
    canLockSite: boolean;
    canManageRoles: boolean;
    canViewSensitiveInfo: boolean;
    canBanUsers: boolean;
    canKickUsers: boolean;
    canViewAccountInfo: boolean;
  };
}

export interface DiscordOAuthTokenRecord {
  discordId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix milliseconds
  scope: string;
  headlessSessionToken?: string | undefined;
}

export interface AuthResult {
  user: SessionPayload | null;
  error?: string;
}

/* ------------------------------------------------------------------ */
/*  Constantes                                                         */
/* ------------------------------------------------------------------ */

const SESSION_COOKIE_NAME = "nocturia_session";
const DISCORD_OAUTH_COOKIE_NAME = "nocturia_discord_oauth";
const STATE_COOKIE_NAME = "nocturia_oauth_state";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 jours
const STATE_TTL_SECONDS = 60 * 10; // 10 minutes
export const DISCORD_OAUTH_DEFAULT_SCOPES = "identify openid sdk.social_layer_presence";

/* ------------------------------------------------------------------ */
/*  Helpers crypto (HMAC-SHA256)                                       */
/* ------------------------------------------------------------------ */

/** Signe un payload JSON avec HMAC-SHA256.
 * Le payload est encodé en base64url AVANT signature pour éviter les problèmes
 * de caractères spéciaux dans les cookies (RFC 6265). */
function signPayload(payload: object): string {
  const data = JSON.stringify(payload);
  // Encoder le JSON en base64url pour le transport dans le cookie
  const dataB64 = Buffer.from(data, "utf8").toString("base64url");
  const hmac = createHmac("sha256", getSessionSecret()).update(dataB64).digest("base64url");
  return `${dataB64}.${hmac}`;
}

/** Vérifie et décode un payload signé. Retourne null si invalide/expiré. */
function verifyPayload<T>(signed: string): T | null {
  const secret = getSessionSecret();
  const [dataB64, sig] = signed.split(".");
  if (!dataB64 || !sig) {
    console.log("[Auth Server] 🔍 Cookie malformé (pas de point séparateur)", {
      signedPrefix: signed.substring(0, 30),
    });
    return null;
  }

  const expectedSig = createHmac("sha256", secret).update(dataB64).digest("base64url");

  // Décoder correctement la signature reçue (base64url) et comparer de manière sûre
  let sigBuf: Buffer;
  let expectedBuf: Buffer;
  try {
    sigBuf = Buffer.from(sig, "base64url");
    expectedBuf = Buffer.from(expectedSig, "base64url");
  } catch {
    console.log("[Auth Server] 🔍 Signature malformée (base64url invalide)");
    return null; // signature malformée
  }

  // timingSafeEqual nécessite des buffers de même longueur
  if (sigBuf.length !== expectedBuf.length || sigBuf.length === 0) {
    console.log("[Auth Server] 🔍 Longueur de signature invalide");
    return null;
  }

  if (!timingSafeEqual(sigBuf, expectedBuf)) {
    console.log("[Auth Server] 🔍 Signature HMAC invalide (secret différent ou cookie corrompu)");
    return null;
  }

  // Décoder le payload JSON depuis base64url
  let data: string;
  try {
    data = Buffer.from(dataB64, "base64url").toString("utf8");
  } catch {
    console.log("[Auth Server] 🔍 Échec décodage base64url du payload");
    return null;
  }

  try {
    const payload = JSON.parse(data) as T;
    // Vérifier expiration
    if (payload && typeof payload === "object" && "exp" in payload) {
      const exp = (payload as { exp: number }).exp;
      if (Date.now() / 1000 > exp) {
        console.log("[Auth Server] 🔍 Cookie expiré", { exp: new Date(exp * 1000).toISOString() });
        return null; // expiré
      }
    }
    return payload;
  } catch {
    console.log("[Auth Server] 🔍 JSON invalide dans le cookie décodé");
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Cookies                                                            */
/* ------------------------------------------------------------------ */

/** Sérialise un cookie avec options sécurisées */
function serializeCookie(
  name: string,
  value: string,
  options: {
    maxAge?: number;
    path?: string;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: "lax" | "strict" | "none";
  } = {},
): string {
  const parts = [`${name}=${value}`];
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  if (options.path) parts.push(`Path=${options.path}`);
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
  return parts.join("; ");
}

/** Parse le header Cookie en objet */
export function parseCookies(cookieHeader: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name && rest.length) cookies[name] = rest.join("=");
  }
  return cookies;
}

/* ------------------------------------------------------------------ */
/*  Discord OAuth2                                                     */
/* ------------------------------------------------------------------ */

export function getDiscordOAuthScopes(): string {
  const configured = (process.env["DISCORD_OAUTH_SCOPES"] ?? "").trim();
  return configured || DISCORD_OAUTH_DEFAULT_SCOPES;
}

export function hasDiscordPresenceScope(scope: string | null | undefined): boolean {
  if (!scope) return false;
  const tokens = new Set(scope.trim().split(/\s+/).filter(Boolean));
  return (
    tokens.has("sdk.social_layer_presence") ||
    tokens.has("sdk.social_layer") ||
    tokens.has("activities.write")
  );
}

/** Génère l'URL d'autorisation Discord avec state CSRF */
export function getDiscordAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: DISCORD_REDIRECT_URI,
    response_type: "code",
    scope: getDiscordOAuthScopes(),
    state,
    prompt: "consent",
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

/** Génère un state aléatoire pour CSRF */
export function generateState(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Échange le code OAuth2 contre un access_token Discord */
export async function exchangeCodeForToken(code: string): Promise<{
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
} | null> {
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    client_secret: DISCORD_CLIENT_SECRET,
    grant_type: "authorization_code",
    code,
    redirect_uri: DISCORD_REDIRECT_URI,
  });

  const res = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[Auth Server] Erreur échange token Discord:", res.status, text);
    return null;
  }

  return res.json();
}

/** Rafraîchit un access_token Discord expiré côté serveur via refresh_token */
export async function refreshDiscordAccessToken(
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
} | null> {
  const clientId = (process.env["DISCORD_CLIENT_ID"] ?? DISCORD_CLIENT_ID).trim();
  const clientSecret = (process.env["DISCORD_CLIENT_SECRET"] ?? DISCORD_CLIENT_SECRET).trim();
  if (!clientId || !clientSecret || !refreshToken.trim()) return null;

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken.trim(),
  });

  const res = await fetchImpl("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  if (!res.ok) {
    return null;
  }

  return res.json();
}

/** Récupère le profil utilisateur Discord avec l'access_token */
export async function fetchDiscordUser(accessToken: string): Promise<DiscordUser | null> {
  const res = await fetch("https://discord.com/api/v10/users/@me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[Auth Server] Erreur récupération user Discord:", res.status, text);
    return null;
  }

  return res.json();
}

function getOAuthCookieEncryptionKey(): Buffer {
  return createHash("sha256").update(`nocturia-discord-oauth-v1:${getSessionSecret()}`).digest();
}

/** Chiffre un enregistrement OAuth Discord avec AES-256-GCM pour stockage HttpOnly */
export function encryptDiscordTokenRecord(record: DiscordOAuthTokenRecord): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getOAuthCookieEncryptionKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(record), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

/** Déchiffre et valide un enregistrement OAuth Discord lié à l'utilisateur attendu */
export function decryptDiscordTokenRecord(
  encryptedValue: string,
  expectedDiscordId: string,
): DiscordOAuthTokenRecord | null {
  const parts = encryptedValue.split(".");
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) return null;

  try {
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const ciphertext = Buffer.from(dataB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) return null;

    const decipher = createDecipheriv("aes-256-gcm", getOAuthCookieEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      "utf8",
    );
    const parsed = JSON.parse(decrypted) as Partial<DiscordOAuthTokenRecord>;
    if (
      !parsed ||
      typeof parsed.discordId !== "string" ||
      parsed.discordId !== expectedDiscordId ||
      typeof parsed.accessToken !== "string" ||
      typeof parsed.scope !== "string"
    ) {
      return null;
    }
    return {
      discordId: parsed.discordId,
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === "string" ? parsed.refreshToken : "",
      expiresAt: typeof parsed.expiresAt === "number" ? parsed.expiresAt : 0,
      scope: parsed.scope,
      ...(typeof parsed.headlessSessionToken === "string" && parsed.headlessSessionToken
        ? { headlessSessionToken: parsed.headlessSessionToken }
        : {}),
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Session cookie                                                     */
/* ------------------------------------------------------------------ */

function isHttpsRequest(request?: Request): boolean {
  if (!request) return false;
  const xfProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (xfProto === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

function resolveSessionCookieSecurity(request?: Request): {
  secure: boolean;
  sameSite: "lax" | "none";
} {
  const useCrossSite = IS_PROD || isHttpsRequest(request);
  return {
    secure: useCrossSite,
    sameSite: useCrossSite ? "none" : "lax",
  };
}

/** Crée un cookie de session signé pour l'utilisateur Discord */
export function createSessionCookie(
  user: DiscordUser,
  request?: Request,
  options?: { discordPresenceAuthorized?: boolean },
): string {
  const now = Math.floor(Date.now() / 1000);
  const avatarUrl = buildDiscordAvatarUrl(user.id, user.avatar, 256);
  const bannerUrl = buildDiscordBannerUrl(user.id, user.banner, 1024);
  const payload: SessionPayload = {
    discordId: user.id,
    username: user.username,
    globalName: user.global_name,
    avatar: avatarUrl,
    banner: bannerUrl,
    bannerColor: resolveDiscordBannerColor(user),
    discordPresenceAuthorized: Boolean(options?.discordPresenceAuthorized),
    iat: now * 1000,
    exp: now + SESSION_TTL_SECONDS,
  };
  const signed = signPayload(payload);
  const sec = resolveSessionCookieSecurity(request);
  return serializeCookie(SESSION_COOKIE_NAME, signed, {
    maxAge: SESSION_TTL_SECONDS,
    path: "/",
    httpOnly: true,
    secure: sec.secure,
    sameSite: sec.sameSite,
  });
}

/** Crée un cookie HttpOnly chiffré AES-256-GCM contenant le jeton OAuth Discord (côté serveur uniquement) */
export function createDiscordOAuthTokenCookie(
  record: DiscordOAuthTokenRecord,
  request?: Request,
): string {
  const encrypted = encryptDiscordTokenRecord(record);
  const sec = resolveSessionCookieSecurity(request);
  return serializeCookie(DISCORD_OAUTH_COOKIE_NAME, encrypted, {
    maxAge: SESSION_TTL_SECONDS,
    path: "/",
    httpOnly: true,
    secure: sec.secure,
    sameSite: sec.sameSite,
  });
}

/** Supprime le cookie OAuth Discord */
export function createClearDiscordOAuthTokenCookie(request?: Request): string {
  const sec = resolveSessionCookieSecurity(request);
  return serializeCookie(DISCORD_OAUTH_COOKIE_NAME, "", {
    maxAge: 0,
    path: "/",
    httpOnly: true,
    secure: sec.secure,
    sameSite: sec.sameSite,
  });
}

/** Extrait et déchiffre les jetons OAuth Discord depuis le cookie HttpOnly */
export function getDiscordOAuthTokensFromRequest(
  request: Request,
  expectedDiscordId: string,
): DiscordOAuthTokenRecord | null {
  const cookies = parseCookies(request.headers.get("cookie"));
  const raw = cookies[DISCORD_OAUTH_COOKIE_NAME];
  if (!raw) return null;
  return decryptDiscordTokenRecord(raw, expectedDiscordId);
}

/** Crée un cookie de state CSRF temporaire */
export function createStateCookie(state: string): string {
  return serializeCookie(STATE_COOKIE_NAME, state, {
    maxAge: STATE_TTL_SECONDS,
    path: "/",
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
  });
}

/** Supprime le cookie de session (logout) */
export function createClearSessionCookie(request?: Request): string {
  const sec = resolveSessionCookieSecurity(request);
  return serializeCookie(SESSION_COOKIE_NAME, "", {
    maxAge: 0,
    path: "/",
    httpOnly: true,
    secure: sec.secure,
    sameSite: sec.sameSite,
  });
}

/** Supprime le cookie de state */
export function createClearStateCookie(): string {
  return serializeCookie(STATE_COOKIE_NAME, "", {
    maxAge: 0,
    path: "/",
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
  });
}

/** Extrait et vérifie le cookie de session depuis la requête */
export function getSessionFromRequest(request: Request): SessionPayload | null {
  const cookieHeader = request.headers.get("cookie");
  const cookies = parseCookies(cookieHeader);
  const sessionCookie = cookies[SESSION_COOKIE_NAME];

  if (!sessionCookie) {
    console.log("[Auth Server] 🔍 Cookie de session absent", {
      hasCookieHeader: !!cookieHeader,
      cookieNames: Object.keys(cookies),
      path: new URL(request.url).pathname,
    });
    return null;
  }

  const payload = verifyPayload<SessionPayload>(sessionCookie);
  if (!payload) {
    console.log("[Auth Server] 🔍 Cookie de session invalide ou expiré", {
      cookiePrefix: sessionCookie.substring(0, 20) + "...",
      path: new URL(request.url).pathname,
    });
    return null;
  }

  console.log("[Auth Server] ✅ Session valide", {
    discordId: payload.discordId,
    username: payload.username,
    exp: new Date(payload.exp * 1000).toISOString(),
    path: new URL(request.url).pathname,
  });
  return payload;
}

/* ------------------------------------------------------------------ */
/*  Supabase — Upsert utilisateur                                      */
/* ------------------------------------------------------------------ */

/** Upsert l'utilisateur Discord dans la table `users` */
export async function upsertDiscordUser(user: DiscordUser): Promise<{ discord_id: string } | null> {
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return null;

  const avatarUrl = buildDiscordAvatarUrl(user.id, user.avatar, 256);

  const existing = await supabase
    .from("users")
    .select("role")
    .eq("discord_id", user.id)
    .maybeSingle();
  const payload: Record<string, unknown> = {
    discord_id: user.id,
    username: user.username,
    avatar: avatarUrl,
    last_login_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (user.id === "1409981197043372164") payload["role"] = "founder";
  else if (!existing.data) payload["role"] = "user";

  const { data, error } = await supabase
    .from("users")
    .upsert(payload, { onConflict: "discord_id" })
    .select("discord_id")
    .single();

  if (error) {
    console.error("[Auth Server] Erreur upsert user Supabase:", error);
    return null;
  }

  return data;
}

/** Assure qu'un profil par défaut existe pour l'utilisateur Discord.
 * Crée le profil s'il n'existe pas, sinon retourne le profil existant. */
export async function ensureDefaultProfile(
  discordId: string,
  discordUser: DiscordUser,
): Promise<{ id: string } | null> {
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return null;

  // Vérifier si un profil existe déjà pour cet utilisateur
  const { data: existingProfile, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", discordId)
    .maybeSingle();

  if (profileError) {
    console.error("[Auth Server] Erreur recherche profil:", profileError);
    return null;
  }

  if (existingProfile) {
    // Synchronise automatiquement la bannière et l'avatar Discord des profils liés à Discord
    const freshBannerUrl = buildDiscordBannerUrl(discordUser.id, discordUser.banner, 1024);
    const freshAvatarUrl = buildDiscordAvatarUrl(discordUser.id, discordUser.avatar, 256);
    if (freshBannerUrl) {
      await supabase
        .from("profiles")
        .update({ banner_url: freshBannerUrl })
        .eq("user_id", discordId)
        .eq("banner_source", "discord");
    }
    if (freshAvatarUrl) {
      await supabase
        .from("profiles")
        .update({ avatar_url: freshAvatarUrl })
        .eq("user_id", discordId)
        .eq("avatar_source", "discord");
    }
    return existingProfile;
  }

  // Créer un profil par défaut
  const profileName = discordUser.global_name ?? discordUser.username ?? "Nouveau profil";
  const avatarUrl = buildDiscordAvatarUrl(discordUser.id, discordUser.avatar, 256);
  const bannerUrl = buildDiscordBannerUrl(discordUser.id, discordUser.banner, 1024);

  const { data: newProfile, error: createError } = await supabase
    .from("profiles")
    .insert({
      user_id: discordId,
      name: profileName,
      bio: "",
      is_primary: true,
      avatar_source: "discord",
      avatar_url: avatarUrl,
      banner_source: bannerUrl ? "discord" : "gradient",
      banner_url: bannerUrl,
      accent_gradient: "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
    })
    .select("id")
    .single();

  if (createError) {
    console.error("[Auth Server] Erreur création profil par défaut:", createError);
    return null;
  }

  // Créer aussi les user_settings par défaut
  const { error: settingsError } = await supabase.from("user_settings").upsert(
    {
      user_id: discordId,
      preferred_language: "VOSTFR",
      autoplay: true,
      theme: "violet",
    },
    { onConflict: "user_id" },
  );

  if (settingsError) {
    console.warn("[Auth Server] Erreur création user_settings par défaut:", settingsError);
  }

  return newProfile;
}

/* ------------------------------------------------------------------ */
/*  API publique                                                       */
/* ------------------------------------------------------------------ */

/** Vérifie la session et retourne l'utilisateur (pour /api/auth/me) */
export function isSessionKicked(session: { iat?: number }, forceLogoutAt?: string | null): boolean {
  if (!forceLogoutAt) return false;
  const kickedMs = Date.parse(forceLogoutAt);
  if (!Number.isFinite(kickedMs)) return false;
  const sessionIat = typeof session.iat === "number" ? session.iat : 0;
  return kickedMs > sessionIat;
}

export function sanitizeSessionPayload(session: SessionPayload): SessionPayload {
  const safeSession = { ...session };
  Reflect.deleteProperty(safeSession, "email");
  return safeSession;
}

export async function getCurrentUser(request: Request): Promise<AuthResult> {
  const sessionPayload = getSessionFromRequest(request);
  if (!sessionPayload) return { user: null };
  const session = sanitizeSessionPayload(sessionPayload);

  // Optionnel: recharger le profil frais depuis Supabase
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return { user: session };
  const { data: dbUser } = await supabase
    .from("users")
    .select(
      "discord_id, username, avatar, role, last_login_at, is_banned, ban_reason, banned_at, force_logout_at",
    )
    .eq("discord_id", session.discordId)
    .single();

  if (dbUser) {
    if (isSessionKicked(session, dbUser.force_logout_at)) {
      return { user: null, error: "KICKED" };
    }
    if (dbUser.is_banned && session.discordId !== "1409981197043372164") {
      if (isTimedSuspensionExpired(dbUser.ban_reason)) {
        const nowIso = new Date().toISOString();
        await supabase
          .from("users")
          .update({
            is_banned: false,
            ban_reason: null,
            banned_at: null,
            banned_by: null,
            force_logout_at: null,
            updated_at: nowIso,
          })
          .eq("discord_id", session.discordId);
        dbUser.is_banned = false;
        dbUser.ban_reason = null;
        dbUser.banned_at = null;
      } else {
        return { user: null, error: "ACCOUNT_BANNED" };
      }
    }
    const role =
      session.discordId === "1409981197043372164"
        ? "founder"
        : dbUser["role"] === "founder" || dbUser["role"] === "staff"
          ? dbUser["role"]
          : "user";
    return {
      user: {
        ...session,
        username: dbUser.username,
        globalName: session.globalName,
        avatar: buildDiscordAvatarUrl(dbUser.discord_id, dbUser.avatar ?? session.avatar, 256),
        banner: buildDiscordBannerUrl(dbUser.discord_id, session.banner, 1024),
        bannerColor: session.bannerColor ?? null,
        role,
        iat: session.iat,
        isBanned: Boolean(dbUser.is_banned),
        banReason: dbUser.ban_reason,
        bannedAt: dbUser.banned_at,
        canAccessAdmin: role === "founder" || role === "staff",
        permissions: {
          canLockSite: role === "founder",
          canManageRoles: role === "founder",
          canViewSensitiveInfo: role === "founder",
          canBanUsers: role === "founder" || role === "staff",
          canKickUsers: role === "founder" || role === "staff",
          canViewAccountInfo: role === "founder" || role === "staff",
        },
      },
    };
  }

  return { user: session };
}

/** Déconnexion — supprime le cookie */
export function logout(): { headers: Headers } {
  const headers = new Headers();
  headers.append("Set-Cookie", createClearSessionCookie());
  return { headers };
}
