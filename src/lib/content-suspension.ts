import { useSyncExternalStore } from "react";
import {
  CONTENT_SUSPENSION_DELAY_MS,
  buildContentSuspensionRecord,
  computePendingCountdownSeconds,
  isContentSuspensionActive,
  type ContentSuspensionRecord,
} from "./content-safety";
import { getDeviceFingerprint } from "./device-fingerprint";

const STORAGE_KEY = "nocturia.content_suspension.v1";

export interface ContentSuspensionSnapshot {
  pendingTriggerAtMs: number | null;
  pendingQuery: string | null;
  pendingAnimeId: number | null;
  activeSuspension: ContentSuspensionRecord | null;
}

const listeners = new Set<() => void>();
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
let snapshot: ContentSuspensionSnapshot = {
  pendingTriggerAtMs: null,
  pendingQuery: null,
  pendingAnimeId: null,
  activeSuspension: null,
};
let hydrated = false;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function readStoredSuspension(): ContentSuspensionRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ContentSuspensionRecord> | null;
    if (!parsed || typeof parsed.expiresAt !== "string" || typeof parsed.startedAt !== "string") {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (!isContentSuspensionActive({ expiresAt: parsed.expiresAt })) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return {
      startedAt: parsed.startedAt,
      expiresAt: parsed.expiresAt,
      durationMs: typeof parsed.durationMs === "number" ? parsed.durationMs : 3_600_000,
      durationLabel: typeof parsed.durationLabel === "string" ? parsed.durationLabel : "1 heure",
      officialReason:
        typeof parsed.officialReason === "string"
          ? parsed.officialReason
          : "Non-respect de l'utilisation du site",
      query: typeof parsed.query === "string" ? parsed.query : null,
      syncedWithServer: parsed.syncedWithServer !== false,
    };
  } catch {
    return null;
  }
}

function writeStoredSuspension(record: ContentSuspensionRecord | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!record) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function scheduleExpiryUnlock(record: ContentSuspensionRecord | null): void {
  if (expiryTimer) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
  if (!record || typeof window === "undefined") return;
  const remainingMs = Date.parse(record.expiresAt) - Date.now();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    clearExpiredSuspension();
    return;
  }
  expiryTimer = setTimeout(
    () => {
      clearExpiredSuspension();
    },
    Math.min(remainingMs + 250, 2_147_483_647),
  );
}

function clearExpiredSuspension(): void {
  if (snapshot.activeSuspension && !isContentSuspensionActive(snapshot.activeSuspension)) {
    writeStoredSuspension(null);
    snapshot = { ...snapshot, activeSuspension: null };
    emit();
  }
}

function ensureHydrated(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  const stored = readStoredSuspension();
  if (stored) {
    snapshot = { ...snapshot, activeSuspension: stored };
    scheduleExpiryUnlock(stored);
  }
}

async function applyAccountSuspensionNow(opts: {
  query?: string | null;
  animeId?: number | null;
}): Promise<void> {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }

  let record = buildContentSuspensionRecord(Date.now(), opts.query);

  try {
    const fingerprint = await getDeviceFingerprint();
    const res = await fetch("/api/auth/content-violation", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "Nocturia-Client",
        ...(fingerprint ? { "X-Nocturia-FP": fingerprint } : {}),
      },
      body: JSON.stringify({
        query: opts.query ?? undefined,
        animeId: opts.animeId ?? undefined,
        fingerprint: fingerprint ?? undefined,
      }),
    });
    if (res.ok) {
      const payload = (await res.json()) as {
        expiresAt?: string;
        startedAt?: string;
        officialReason?: string;
        durationLabel?: string;
        accountSuspended?: boolean;
      };
      if (payload.expiresAt && payload.startedAt) {
        record = {
          ...record,
          startedAt: payload.startedAt,
          expiresAt: payload.expiresAt,
          officialReason: payload.officialReason ?? record.officialReason,
          durationLabel: payload.durationLabel ?? record.durationLabel,
          syncedWithServer: true,
        };
      } else {
        record = { ...record, syncedWithServer: true };
      }
      if (payload.accountSuspended && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("nocturia:content-suspension-applied"));
      }
    }
  } catch {
    // Local 1-hour suspension still applies reliably even if network is offline
  }

  writeStoredSuspension(record);
  snapshot = {
    pendingTriggerAtMs: null,
    pendingQuery: null,
    pendingAnimeId: null,
    activeSuspension: record,
  };
  scheduleExpiryUnlock(record);
  emit();
}

/**
 * Starts the 10-second reading grace period after a blocked hentai search or visit.
 * Once the 10 seconds elapse, suspends the account/session for 1 hour.
 */
export function scheduleContentViolationSuspension(opts: {
  query?: string | null;
  animeId?: number | null;
}): number {
  ensureHydrated();
  if (typeof window === "undefined") return Date.now() + CONTENT_SUSPENSION_DELAY_MS;

  if (snapshot.activeSuspension && isContentSuspensionActive(snapshot.activeSuspension)) {
    return Date.now();
  }

  // If a countdown is already running, keep the existing deadline so it can't be reset/delayed
  if (snapshot.pendingTriggerAtMs && snapshot.pendingTriggerAtMs > Date.now()) {
    return snapshot.pendingTriggerAtMs;
  }

  const triggerAtMs = Date.now() + CONTENT_SUSPENSION_DELAY_MS;
  snapshot = {
    ...snapshot,
    pendingTriggerAtMs: triggerAtMs,
    pendingQuery: opts.query ?? null,
    pendingAnimeId: opts.animeId ?? null,
  };
  emit();

  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    void applyAccountSuspensionNow({
      query: snapshot.pendingQuery,
      animeId: snapshot.pendingAnimeId,
    });
  }, CONTENT_SUSPENSION_DELAY_MS);

  return triggerAtMs;
}

export function clearLocalContentSuspension(options?: { onlyIfSynced?: boolean }): void {
  ensureHydrated();
  if (typeof window === "undefined") return;
  if (
    options?.onlyIfSynced &&
    snapshot.activeSuspension &&
    !snapshot.activeSuspension.syncedWithServer
  ) {
    return;
  }
  if (expiryTimer) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
  writeStoredSuspension(null);
  if (snapshot.activeSuspension !== null) {
    snapshot = { ...snapshot, activeSuspension: null };
    emit();
  }
}

export function getContentSuspensionSnapshot(): ContentSuspensionSnapshot {
  ensureHydrated();
  if (snapshot.activeSuspension && !isContentSuspensionActive(snapshot.activeSuspension)) {
    writeStoredSuspension(null);
    snapshot = { ...snapshot, activeSuspension: null };
  }
  return snapshot;
}

export function subscribeContentSuspension(listener: () => void): () => void {
  ensureHydrated();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const SERVER_SNAPSHOT: ContentSuspensionSnapshot = {
  pendingTriggerAtMs: null,
  pendingQuery: null,
  pendingAnimeId: null,
  activeSuspension: null,
};

export function useContentSuspension(): ContentSuspensionSnapshot & {
  remainingPendingSeconds: number;
} {
  const current = useSyncExternalStore(
    subscribeContentSuspension,
    getContentSuspensionSnapshot,
    () => SERVER_SNAPSHOT,
  );
  return {
    ...current,
    remainingPendingSeconds: computePendingCountdownSeconds(current.pendingTriggerAtMs),
  };
}
