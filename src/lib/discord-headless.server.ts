/* ============================================================================
  Discord Social SDK — Headless Rich Presence (100 % CÔTÉ SERVEUR)
  - Publie automatiquement l'activité "Regarde <Animé>" sur le profil Discord
    de l'utilisateur via l'API Discord Headless Sessions (`sdk.social_layer_presence`)
  - Résout les pochettes externes en assets Discord (`mp:external/...`) avec cache
  - Rafraîchit automatiquement l'access_token Discord expiré côté serveur
  - Supprime immédiatement la session headless à la pause, fermeture ou déconnexion
============================================================================ */

import {
  refreshDiscordAccessToken,
  hasDiscordPresenceScope,
  type DiscordOAuthTokenRecord,
} from "./auth.server";
import type { DiscordRichPresenceActivity } from "./discord-presence";

const DISCORD_API_BASE = "https://discord.com/api/v10";
const EXTERNAL_ASSET_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h
const EXTERNAL_ASSET_CACHE_MAX = 500;
const TOKEN_REFRESH_MARGIN_MS = 60_000;

export interface DiscordHeadlessActivityPayload {
  application_id: string;
  name: string;
  type: 3;
  platform: "desktop";
  details: string;
  state?: string | undefined;
  timestamps?: {
    start?: number | undefined;
    end?: number | undefined;
  };
  assets: {
    large_image?: string | undefined;
    large_text: string;
    small_text: string;
  };
}

export interface DiscordServerSyncResult {
  synced: boolean;
  reason: "ok" | "not_configured" | "no_oauth_token" | "scope_required" | "discord_error";
  status?: number | undefined;
  headlessToken?: string | undefined;
  updatedTokenRecord?: DiscordOAuthTokenRecord | undefined;
}

interface CachedExternalAsset {
  value: string;
  expiresAt: number;
}

const globalHeadlessStore = globalThis as typeof globalThis & {
  __nocturiaDiscordOAuthVault?: Map<string, DiscordOAuthTokenRecord>;
  __nocturiaDiscordExternalAssets?: Map<string, CachedExternalAsset>;
};

function getTokenVault(): Map<string, DiscordOAuthTokenRecord> {
  if (!globalHeadlessStore.__nocturiaDiscordOAuthVault) {
    globalHeadlessStore.__nocturiaDiscordOAuthVault = new Map();
  }
  return globalHeadlessStore.__nocturiaDiscordOAuthVault;
}

function getExternalAssetCache(): Map<string, CachedExternalAsset> {
  if (!globalHeadlessStore.__nocturiaDiscordExternalAssets) {
    globalHeadlessStore.__nocturiaDiscordExternalAssets = new Map();
  }
  return globalHeadlessStore.__nocturiaDiscordExternalAssets;
}

export function rememberDiscordOAuthToken(record: DiscordOAuthTokenRecord): void {
  const vault = getTokenVault();
  const existing = vault.get(record.discordId);
  vault.set(record.discordId, {
    ...record,
    headlessSessionToken: record.headlessSessionToken ?? existing?.headlessSessionToken,
  });
}

export function getRememberedDiscordOAuthToken(discordId: string): DiscordOAuthTokenRecord | null {
  return getTokenVault().get(discordId) ?? null;
}

export function forgetDiscordOAuthToken(discordId: string): void {
  getTokenVault().delete(discordId);
}

/**
 * Construit le payload conforme à `POST /api/v10/users/@me/headless-sessions`.
 * Les timestamps Discord Headless Sessions sont exprimés en millisecondes.
 */
export function buildDiscordHeadlessActivityPayload(
  activity: DiscordRichPresenceActivity,
  options: {
    applicationId: string;
    resolvedLargeImage?: string | null | undefined;
  },
): DiscordHeadlessActivityPayload {
  const startMs =
    typeof activity.timestamps?.start === "number" && Number.isFinite(activity.timestamps.start)
      ? Math.floor(activity.timestamps.start * 1000)
      : undefined;
  const endMs =
    typeof activity.timestamps?.end === "number" && Number.isFinite(activity.timestamps.end)
      ? Math.floor(activity.timestamps.end * 1000)
      : undefined;

  const largeImage = options.resolvedLargeImage ?? activity.assets.large_image ?? undefined;

  return {
    application_id: options.applicationId,
    name: activity.name,
    type: 3,
    platform: "desktop",
    details: activity.details,
    ...(activity.state ? { state: activity.state } : {}),
    ...(startMs !== undefined
      ? {
          timestamps: {
            start: startMs,
            ...(endMs !== undefined && endMs > startMs ? { end: endMs } : {}),
          },
        }
      : {}),
    assets: {
      ...(largeImage ? { large_image: largeImage } : {}),
      large_text: activity.assets.large_text,
      small_text: activity.assets.small_text,
    },
  };
}

/**
 * Convertit une URL de jaquette HTTPS en asset proxifié Discord (`mp:external/...`)
 * pour un affichage fiable dans la carte Rich Presence de Discord.
 */
export async function resolveDiscordExternalAsset(params: {
  applicationId: string;
  accessToken: string;
  imageUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<string | null> {
  const cleanUrl = params.imageUrl.trim();
  if (!cleanUrl) return null;

  const cache = getExternalAssetCache();
  const cacheKey = `${params.applicationId}:${cleanUrl}`;
  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const doFetch = params.fetchImpl ?? fetch;
  try {
    const res = await doFetch(
      `${DISCORD_API_BASE}/applications/${encodeURIComponent(params.applicationId)}/external-assets`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ urls: [cleanUrl] }),
      },
    );

    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ external_asset_path?: string }>;
    const assetPath = data?.[0]?.external_asset_path?.trim();
    if (!assetPath) return null;

    const formatted = assetPath.startsWith("mp:") ? assetPath : `mp:${assetPath}`;
    if (cache.size >= EXTERNAL_ASSET_CACHE_MAX) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }
    cache.set(cacheKey, { value: formatted, expiresAt: now + EXTERNAL_ASSET_CACHE_TTL_MS });
    return formatted;
  } catch {
    return null;
  }
}

async function ensureFreshTokenRecord(
  record: DiscordOAuthTokenRecord,
  options?: {
    forceRefresh?: boolean;
    fetchImpl?: typeof fetch;
  },
): Promise<{ record: DiscordOAuthTokenRecord; refreshed: boolean } | null> {
  const now = Date.now();
  const needsRefresh =
    options?.forceRefresh ||
    !record.accessToken ||
    record.expiresAt <= now + TOKEN_REFRESH_MARGIN_MS;

  if (!needsRefresh) {
    return { record, refreshed: false };
  }
  if (!record.refreshToken) {
    return record.accessToken && !options?.forceRefresh ? { record, refreshed: false } : null;
  }

  const refreshedTokens = await refreshDiscordAccessToken(record.refreshToken, options?.fetchImpl);
  if (!refreshedTokens) {
    return null;
  }

  const nextRecord: DiscordOAuthTokenRecord = {
    discordId: record.discordId,
    accessToken: refreshedTokens.access_token,
    refreshToken: refreshedTokens.refresh_token || record.refreshToken,
    expiresAt: Date.now() + Math.max(60, refreshedTokens.expires_in) * 1000,
    scope: refreshedTokens.scope || record.scope,
    headlessSessionToken: record.headlessSessionToken,
  };
  rememberDiscordOAuthToken(nextRecord);
  return { record: nextRecord, refreshed: true };
}

/**
 * Envoie ou met à jour la Rich Presence directement côté serveur sur le profil Discord
 * de l'utilisateur via `POST /api/v10/users/@me/headless-sessions`.
 */
export async function pushDiscordHeadlessPresence(params: {
  discordId: string;
  activity: DiscordRichPresenceActivity;
  tokenRecord: DiscordOAuthTokenRecord | null;
  applicationId?: string | undefined;
  fetchImpl?: typeof fetch;
}): Promise<DiscordServerSyncResult> {
  const applicationId = (params.applicationId ?? process.env["DISCORD_CLIENT_ID"] ?? "").trim();
  if (!applicationId) {
    return { synced: false, reason: "not_configured" };
  }

  const vaultRecord = getRememberedDiscordOAuthToken(params.discordId);
  const baseRecord = params.tokenRecord
    ? {
        ...params.tokenRecord,
        headlessSessionToken:
          params.tokenRecord.headlessSessionToken ?? vaultRecord?.headlessSessionToken,
      }
    : vaultRecord;

  if (!baseRecord) {
    return { synced: false, reason: "no_oauth_token" };
  }

  if (!hasDiscordPresenceScope(baseRecord.scope)) {
    return { synced: false, reason: "scope_required" };
  }

  const doFetch = params.fetchImpl ?? fetch;
  const fresh = await ensureFreshTokenRecord(baseRecord, { fetchImpl: doFetch });
  if (!fresh) {
    return { synced: false, reason: "no_oauth_token" };
  }

  let activeRecord = fresh.record;
  let tokenChanged = fresh.refreshed;

  const sendHeadlessRequest = async (record: DiscordOAuthTokenRecord) => {
    const resolvedLargeImage = params.activity.assets.large_image
      ? await resolveDiscordExternalAsset({
          applicationId,
          accessToken: record.accessToken,
          imageUrl: params.activity.assets.large_image,
          fetchImpl: doFetch,
        })
      : null;

    const headlessActivity = buildDiscordHeadlessActivityPayload(params.activity, {
      applicationId,
      resolvedLargeImage,
    });

    const bodyPayload: Record<string, unknown> = {
      activities: [headlessActivity],
    };
    if (record.headlessSessionToken) {
      bodyPayload["token"] = record.headlessSessionToken;
    }

    return doFetch(`${DISCORD_API_BASE}/users/@me/headless-sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${record.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload),
    });
  };

  try {
    let res = await sendHeadlessRequest(activeRecord);

    // Si le token a expiré côté Discord, tenter un seul rafraîchissement transparent
    if (res.status === 401 && activeRecord.refreshToken) {
      const retried = await ensureFreshTokenRecord(activeRecord, {
        forceRefresh: true,
        fetchImpl: doFetch,
      });
      if (retried) {
        activeRecord = retried.record;
        tokenChanged = true;
        res = await sendHeadlessRequest(activeRecord);
      }
    }

    if (res.status === 403 || res.status === 401) {
      return { synced: false, reason: "scope_required", status: res.status };
    }

    if (!res.ok) {
      return { synced: false, reason: "discord_error", status: res.status };
    }

    const data = (await res.json().catch(() => ({}))) as { token?: string };
    const returnedToken =
      typeof data.token === "string" && data.token.trim().length > 0
        ? data.token.trim()
        : activeRecord.headlessSessionToken;

    if (returnedToken && returnedToken !== activeRecord.headlessSessionToken) {
      activeRecord = { ...activeRecord, headlessSessionToken: returnedToken };
      tokenChanged = true;
    }

    rememberDiscordOAuthToken(activeRecord);

    return {
      synced: true,
      reason: "ok",
      status: res.status,
      headlessToken: returnedToken,
      ...(tokenChanged ? { updatedTokenRecord: activeRecord } : {}),
    };
  } catch {
    return { synced: false, reason: "discord_error" };
  }
}

/**
 * Supprime immédiatement la session headless active sur le profil Discord de l'utilisateur
 * via `POST /api/v10/users/@me/headless-sessions/delete`.
 */
export async function deleteDiscordHeadlessPresence(params: {
  discordId: string;
  tokenRecord: DiscordOAuthTokenRecord | null;
  fetchImpl?: typeof fetch;
}): Promise<{ cleared: boolean; updatedTokenRecord?: DiscordOAuthTokenRecord }> {
  const vaultRecord = getRememberedDiscordOAuthToken(params.discordId);
  const baseRecord = params.tokenRecord
    ? {
        ...params.tokenRecord,
        headlessSessionToken:
          params.tokenRecord.headlessSessionToken ?? vaultRecord?.headlessSessionToken,
      }
    : vaultRecord;

  const headlessToken = baseRecord?.headlessSessionToken;
  if (!baseRecord || !headlessToken) {
    return { cleared: true };
  }

  const doFetch = params.fetchImpl ?? fetch;
  const fresh = await ensureFreshTokenRecord(baseRecord, { fetchImpl: doFetch });
  const activeRecord = fresh?.record ?? baseRecord;

  try {
    await doFetch(`${DISCORD_API_BASE}/users/@me/headless-sessions/delete`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${activeRecord.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token: headlessToken }),
    });
  } catch {
    // ignore transient network errors on cleanup
  }

  const cleanedRecord: DiscordOAuthTokenRecord = {
    discordId: activeRecord.discordId,
    accessToken: activeRecord.accessToken,
    refreshToken: activeRecord.refreshToken,
    expiresAt: activeRecord.expiresAt,
    scope: activeRecord.scope,
  };
  rememberDiscordOAuthToken(cleanedRecord);

  return { cleared: true, updatedTokenRecord: cleanedRecord };
}
