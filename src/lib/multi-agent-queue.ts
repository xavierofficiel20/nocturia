/**
 * Nocturia — Gestionnaire de file d'attente globale & Rate Limiter strict 40 RPM.
 *
 * Garantit qu'à travers les 22 agents IA, le nombre total d'appels sortants
 * vers NVIDIA NIM ne dépasse JAMAIS 40 requêtes par fenêtre glissante de 60s.
 * Inclut :
 *  - Gestion des priorités (`critical` > `high` > `normal` > `low`)
 *  - Cache TTL déterministe pour éliminer les appels redondants
 *  - Pause globale & purge immédiate de la file d'attente
 */

import type { RpmTelemetry } from "./multi-agent-registry";

export type QueuePriority = "critical" | "high" | "normal" | "low";

export const MAX_GLOBAL_RPM = 40;
export const RPM_WINDOW_MS = 60_000;
export const DEFAULT_CACHE_TTL_MS = 90_000;

const PRIORITY_WEIGHT: Record<QueuePriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

export interface QueuedExecutionResult<T> {
  value: T;
  fromCache: boolean;
  waitedMs: number;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

interface QueueItem<T = unknown> {
  id: string;
  agentId: string;
  priority: QueuePriority;
  enqueuedAt: number;
  cacheKey?: string | undefined;
  cacheTtlMs: number;
  execute: () => Promise<T>;
  resolve: (result: QueuedExecutionResult<T>) => void;
  reject: (error: Error) => void;
}

export interface GlobalRpmQueueOptions {
  maxRpm?: number;
  windowMs?: number;
  maxConcurrency?: number;
  now?: () => number;
  onTelemetryChange?: ((telemetry: RpmTelemetry) => void) | undefined;
}

export class GlobalRpmQueueManager {
  private readonly maxRpm: number;
  private readonly windowMs: number;
  private readonly maxConcurrency: number;
  private readonly nowFn: () => number;
  private readonly onTelemetryChange?: ((telemetry: RpmTelemetry) => void) | undefined;

  private requestTimestamps: number[] = [];
  private queue: QueueItem[] = [];
  private cache = new Map<string, CacheEntry>();
  private inFlight = 0;
  private globalPaused = false;
  private cacheHits = 0;
  private cacheMisses = 0;
  private throttledCount = 0;
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: GlobalRpmQueueOptions = {}) {
    this.maxRpm = Math.max(1, Math.min(40, Math.floor(options.maxRpm ?? MAX_GLOBAL_RPM)));
    this.windowMs = Math.max(1_000, Math.floor(options.windowMs ?? RPM_WINDOW_MS));
    this.maxConcurrency = Math.max(1, Math.min(6, Math.floor(options.maxConcurrency ?? 3)));
    this.nowFn = options.now ?? (() => Date.now());
    this.onTelemetryChange = options.onTelemetryChange;
  }

  private pruneTimestamps(now: number): void {
    const cutoff = now - this.windowMs;
    while (this.requestTimestamps.length > 0 && this.requestTimestamps[0]! <= cutoff) {
      this.requestTimestamps.shift();
    }
  }

  private pruneExpiredCache(now: number): void {
    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiresAt <= now) {
        this.cache.delete(key);
      }
    }
  }

  private notify(): void {
    if (this.onTelemetryChange) {
      this.onTelemetryChange(this.getTelemetry());
    }
  }

  public getTelemetry(): RpmTelemetry {
    const now = this.nowFn();
    this.pruneTimestamps(now);
    const rpmUsed = this.requestTimestamps.length;
    const rpmRemaining = Math.max(0, this.maxRpm - rpmUsed);
    const nextSlotInMs =
      rpmUsed >= this.maxRpm && this.requestTimestamps.length > 0
        ? Math.max(0, this.requestTimestamps[0]! + this.windowMs - now)
        : 0;
    const totalCacheLookups = this.cacheHits + this.cacheMisses;
    const cacheHitRatePct =
      totalCacheLookups > 0 ? Math.round((this.cacheHits / totalCacheLookups) * 100) : 0;

    return {
      rpmUsed,
      rpmLimit: this.maxRpm,
      rpmRemaining,
      queueDepth: this.queue.length,
      inFlight: this.inFlight,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      cacheHitRatePct,
      throttledCount: this.throttledCount,
      nextSlotInMs,
      globalPaused: this.globalPaused,
    };
  }

  public isPaused(): boolean {
    return this.globalPaused;
  }

  public setGlobalPaused(paused: boolean): void {
    this.globalPaused = paused;
    if (!paused) {
      this.drain();
    }
    this.notify();
  }

  /**
   * Purge immédiatement toutes les tâches en attente dans la file sans
   * toucher au compteur glissant des 60 dernières secondes (intégrité 40 RPM).
   */
  public purgeQueue(): number {
    const purged = this.queue.length;
    if (purged === 0) return 0;
    const items = this.queue.splice(0, this.queue.length);
    for (const item of items) {
      item.reject(new Error("Tâche annulée : file d'attente purgée par l'administrateur."));
    }
    this.clearTimer();
    this.notify();
    return purged;
  }

  public clearCache(): void {
    this.cache.clear();
  }

  public resetForTests(): void {
    this.purgeQueue();
    this.requestTimestamps = [];
    this.cache.clear();
    this.inFlight = 0;
    this.globalPaused = false;
    this.cacheHits = 0;
    this.cacheMisses = 0;
    this.throttledCount = 0;
    this.clearTimer();
  }

  public enqueue<T>(params: {
    agentId: string;
    priority?: QueuePriority;
    cacheKey?: string;
    cacheTtlMs?: number;
    execute: () => Promise<T>;
  }): Promise<QueuedExecutionResult<T>> {
    const now = this.nowFn();
    this.pruneExpiredCache(now);

    if (params.cacheKey) {
      const hit = this.cache.get(params.cacheKey);
      if (hit && hit.expiresAt > now) {
        this.cacheHits += 1;
        this.notify();
        return Promise.resolve({
          value: hit.value as T,
          fromCache: true,
          waitedMs: 0,
        });
      }
      this.cacheMisses += 1;
    }

    return new Promise<QueuedExecutionResult<T>>((resolve, reject) => {
      const item: QueueItem<T> = {
        id: `q_${++this.seq}_${now}`,
        agentId: params.agentId,
        priority: params.priority ?? "normal",
        enqueuedAt: now,
        cacheKey: params.cacheKey,
        cacheTtlMs: params.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS,
        execute: params.execute,
        resolve,
        reject,
      };

      this.insertByPriority(item as QueueItem);
      this.notify();
      this.drain();
    });
  }

  private insertByPriority(item: QueueItem): void {
    const weight = PRIORITY_WEIGHT[item.priority];
    let index = this.queue.length;
    for (let i = 0; i < this.queue.length; i += 1) {
      if (PRIORITY_WEIGHT[this.queue[i]!.priority] < weight) {
        index = i;
        break;
      }
    }
    this.queue.splice(index, 0, item);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleRetry(delayMs: number): void {
    this.clearTimer();
    const safeDelay = Math.max(25, Math.min(this.windowMs, delayMs));
    this.timer = setTimeout(() => {
      this.timer = null;
      this.drain();
    }, safeDelay);
  }

  private drain(): void {
    if (this.globalPaused) return;
    if (this.queue.length === 0) return;

    while (this.queue.length > 0 && this.inFlight < this.maxConcurrency) {
      const now = this.nowFn();
      this.pruneTimestamps(now);

      // Double-check cache for queued duplicate calls before burning an RPM slot
      const head = this.queue[0]!;
      if (head.cacheKey) {
        const hit = this.cache.get(head.cacheKey);
        if (hit && hit.expiresAt > now) {
          this.queue.shift();
          this.cacheHits += 1;
          head.resolve({
            value: hit.value,
            fromCache: true,
            waitedMs: Math.max(0, now - head.enqueuedAt),
          });
          this.notify();
          continue;
        }
      }

      if (this.requestTimestamps.length >= this.maxRpm) {
        this.throttledCount += 1;
        const waitMs = Math.max(50, this.requestTimestamps[0]! + this.windowMs - now + 10);
        this.scheduleRetry(waitMs);
        this.notify();
        return;
      }

      const next = this.queue.shift()!;
      this.requestTimestamps.push(now);
      this.inFlight += 1;
      this.notify();

      const waitedMs = Math.max(0, now - next.enqueuedAt);
      void next
        .execute()
        .then((value) => {
          if (next.cacheKey && next.cacheTtlMs > 0) {
            this.cache.set(next.cacheKey, {
              value,
              expiresAt: this.nowFn() + next.cacheTtlMs,
            });
          }
          next.resolve({ value, fromCache: false, waitedMs });
        })
        .catch((err) => {
          next.reject(err instanceof Error ? err : new Error(String(err)));
        })
        .finally(() => {
          this.inFlight = Math.max(0, this.inFlight - 1);
          this.notify();
          this.drain();
        });
    }
  }
}
