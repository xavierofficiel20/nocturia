import type { TierKey, TierRow } from "./nocturia-tools";

const MAX_SHARE_TOKEN_LEN = 8192;
const VALID_TIER_KEYS: readonly TierKey[] = ["S", "A", "B", "C", "D"];

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(token: string): Uint8Array | null {
  if (!token || token.length > MAX_SHARE_TOKEN_LEN) return null;
  if (!/^[A-Za-z0-9\-_]+$/.test(token)) return null;
  try {
    const padded =
      token.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((token.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function safeShareImageUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return "";
  try {
    const u = new URL(trimmed);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

export interface SharedTierListPayload {
  title: string;
  author?: string;
  tiers: {
    key: TierKey;
    items: { id: number; title: string; coverImage: string }[];
  }[];
}

export function encodeTierListShare(payload: {
  title: string;
  author?: string;
  tiers: TierRow[];
}): string {
  const compact: SharedTierListPayload = {
    title: payload.title.trim().slice(0, 80) || "Tier List Nocturia",
    ...(payload.author ? { author: payload.author.trim().slice(0, 40) } : {}),
    tiers: payload.tiers.map((row) => ({
      key: row.key,
      items: row.items.slice(0, 12).map((it) => ({
        id: it.id,
        title: it.title.trim().slice(0, 80),
        coverImage: safeShareImageUrl(it.coverImage),
      })),
    })),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  return toBase64Url(bytes);
}

export function decodeTierListShare(token: string): SharedTierListPayload | null {
  const bytes = fromBase64Url(token);
  if (!bytes) return null;
  try {
    const raw = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SharedTierListPayload>;
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.tiers)) return null;
    const tiers: SharedTierListPayload["tiers"] = [];
    for (const row of raw.tiers) {
      if (!row || typeof row !== "object") continue;
      if (!VALID_TIER_KEYS.includes(row.key as TierKey)) continue;
      const items = Array.isArray(row.items)
        ? row.items
            .slice(0, 16)
            .filter(
              (it: {
                id?: unknown;
                title?: unknown;
                coverImage?: unknown;
              }): it is { id: number; title: string; coverImage?: string } =>
                Boolean(it) &&
                typeof it === "object" &&
                typeof it.id === "number" &&
                Number.isSafeInteger(it.id) &&
                it.id > 0 &&
                typeof it.title === "string" &&
                it.title.trim().length > 0,
            )
            .map((it) => ({
              id: it.id,
              title: it.title.trim().slice(0, 80),
              coverImage: safeShareImageUrl(it.coverImage),
            }))
        : [];
      tiers.push({ key: row.key as TierKey, items });
    }
    if (tiers.length === 0) return null;
    return {
      title:
        typeof raw.title === "string" && raw.title.trim()
          ? raw.title.trim().slice(0, 80)
          : "Tier List partagée",
      ...(typeof raw.author === "string" && raw.author.trim()
        ? { author: raw.author.trim().slice(0, 40) }
        : {}),
      tiers,
    };
  } catch {
    return null;
  }
}

export interface SharedCollectionPayload {
  name: string;
  author?: string;
  animeIds: number[];
  items?: { id: number; title: string; coverImage: string }[];
}

export function encodeCollectionShare(payload: SharedCollectionPayload): string {
  const cleanIds = Array.from(
    new Set(
      payload.animeIds.filter((id) => typeof id === "number" && Number.isSafeInteger(id) && id > 0),
    ),
  ).slice(0, 40);
  const compact: SharedCollectionPayload = {
    name: payload.name.trim().slice(0, 40) || "Collection Nocturia",
    ...(payload.author ? { author: payload.author.trim().slice(0, 40) } : {}),
    animeIds: cleanIds,
    ...(payload.items && payload.items.length > 0
      ? {
          items: payload.items.slice(0, 20).map((it) => ({
            id: it.id,
            title: it.title.trim().slice(0, 80),
            coverImage: safeShareImageUrl(it.coverImage),
          })),
        }
      : {}),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  return toBase64Url(bytes);
}

export function decodeCollectionShare(token: string): SharedCollectionPayload | null {
  const bytes = fromBase64Url(token);
  if (!bytes) return null;
  try {
    const raw = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SharedCollectionPayload>;
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.animeIds)) return null;
    const animeIds = Array.from(
      new Set(
        raw.animeIds.filter(
          (id): id is number => typeof id === "number" && Number.isSafeInteger(id) && id > 0,
        ),
      ),
    ).slice(0, 40);
    if (animeIds.length === 0) return null;
    const items = Array.isArray(raw.items)
      ? raw.items
          .slice(0, 20)
          .filter(
            (it: {
              id?: unknown;
              title?: unknown;
              coverImage?: unknown;
            }): it is { id: number; title: string; coverImage?: string } =>
              Boolean(it) &&
              typeof it === "object" &&
              typeof it.id === "number" &&
              Number.isSafeInteger(it.id) &&
              it.id > 0 &&
              typeof it.title === "string",
          )
          .map((it) => ({
            id: it.id,
            title: it.title.trim().slice(0, 80),
            coverImage: safeShareImageUrl(it.coverImage),
          }))
      : undefined;

    return {
      name:
        typeof raw.name === "string" && raw.name.trim()
          ? raw.name.trim().slice(0, 40)
          : "Collection partagée",
      ...(typeof raw.author === "string" && raw.author.trim()
        ? { author: raw.author.trim().slice(0, 40) }
        : {}),
      animeIds,
      ...(items && items.length > 0 ? { items } : {}),
    };
  } catch {
    return null;
  }
}
