/* ============================================================================
  Journalisation centralisée des activités, erreurs et traces du site Nocturia
  - Persiste dans Supabase (`public.site_activity_logs`) quand configuré
  - Conserve un buffer mémoire (500 entrées) en repli local / tests
  - Non-bloquant et résilient (ne fait jamais échouer une requête utilisateur)
  - Nettoie automatiquement les clés sensibles avant écriture
============================================================================ */

import {
  type SiteActivityLogEntry,
  type SiteLogCategory,
  type SiteLogLevel,
} from "./admin-features";
import { getOptionalSupabaseServer } from "./supabase.server";

const MAX_MEMORY_LOGS = 500;
const ALLOWED_CATEGORIES = new Set<SiteLogCategory>([
  "auth",
  "ai",
  "watch",
  "profile",
  "settings",
  "extras",
  "admin",
  "security",
  "system",
  "error",
]);
const ALLOWED_LEVELS = new Set<SiteLogLevel>(["info", "success", "warning", "error"]);
const SENSITIVE_KEY_PATTERN =
  /token|secret|password|cookie|authorization|api[_-]?key|credential|session/i;

let MEMORY_SITE_LOGS: SiteActivityLogEntry[] = [];

export function resetSiteLogsForTests(): void {
  MEMORY_SITE_LOGS = [];
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return Array.from(value.trim())
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join("")
    .slice(0, maxLen);
}

export function sanitizeLogMetadata(
  raw: Record<string, unknown> | undefined | null,
): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw).slice(0, 20)) {
    const safeKey = cleanText(key, 48);
    if (!safeKey || SENSITIVE_KEY_PATTERN.test(safeKey)) continue;
    if (val === null || typeof val === "boolean" || typeof val === "number") {
      if (typeof val === "number" && !Number.isFinite(val)) continue;
      clean[safeKey] = val;
    } else if (typeof val === "string") {
      clean[safeKey] = cleanText(val, 200);
    } else if (Array.isArray(val)) {
      clean[safeKey] = val
        .slice(0, 12)
        .map((item) => (typeof item === "string" ? cleanText(item, 80) : Number(item) || null))
        .filter((item) => item !== null && item !== "");
    }
  }
  return clean;
}

export interface LogSiteActivityInput {
  category: SiteLogCategory;
  level?: SiteLogLevel;
  eventType: string;
  userId?: string | null;
  username?: string | null;
  path?: string | null;
  method?: string | null;
  statusCode?: number | null;
  details: string;
  metadata?: Record<string, unknown>;
}

export function logSiteActivity(input: LogSiteActivityInput): SiteActivityLogEntry {
  const category: SiteLogCategory = ALLOWED_CATEGORIES.has(input.category)
    ? input.category
    : "system";
  const level: SiteLogLevel = input.level && ALLOWED_LEVELS.has(input.level) ? input.level : "info";
  const createdAt = new Date().toISOString();
  const entry: SiteActivityLogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt,
    category,
    level,
    eventType: cleanText(input.eventType, 80) || "site:event",
    userId: input.userId ? cleanText(input.userId, 64) : null,
    username: input.username ? cleanText(input.username, 80) : null,
    path: input.path ? cleanText(input.path, 160) : null,
    method: input.method ? cleanText(input.method, 12).toUpperCase() : null,
    statusCode:
      typeof input.statusCode === "number" && Number.isInteger(input.statusCode)
        ? input.statusCode
        : null,
    details: cleanText(input.details, 400) || "Événement enregistré",
    metadata: sanitizeLogMetadata(input.metadata),
  };

  MEMORY_SITE_LOGS.unshift(entry);
  if (MEMORY_SITE_LOGS.length > MAX_MEMORY_LOGS) {
    MEMORY_SITE_LOGS.length = MAX_MEMORY_LOGS;
  }

  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    void (async () => {
      try {
        await supabase.from("site_activity_logs").insert({
          category: entry.category,
          level: entry.level,
          event_type: entry.eventType,
          user_id: entry.userId,
          username: entry.username,
          path: entry.path,
          method: entry.method,
          status_code: entry.statusCode,
          details: entry.details,
          metadata: entry.metadata,
          created_at: entry.createdAt,
        });
      } catch {
        /* Fallback mémoire conservé si la table n'est pas encore créée */
      }
    })();
  }

  return entry;
}

export interface ReadSiteLogsOptions {
  category?: string | null;
  level?: string | null;
  q?: string | null;
  limit?: number;
}

export async function readSiteActivityLogs(options: ReadSiteLogsOptions = {}): Promise<{
  logs: SiteActivityLogEntry[];
  total: number;
  source: "supabase" | "memory";
}> {
  const limit = Math.min(500, Math.max(10, Number(options.limit ?? 200) || 200));
  const categoryFilter =
    options.category && ALLOWED_CATEGORIES.has(options.category as SiteLogCategory)
      ? (options.category as SiteLogCategory)
      : null;
  const levelFilter =
    options.level && ALLOWED_LEVELS.has(options.level as SiteLogLevel)
      ? (options.level as SiteLogLevel)
      : null;
  const search = (options.q ?? "").trim().toLowerCase();

  const applyFilter = (items: SiteActivityLogEntry[]) =>
    items
      .filter((entry) => {
        if (categoryFilter && entry.category !== categoryFilter) return false;
        if (levelFilter && entry.level !== levelFilter) return false;
        if (search) {
          const hay =
            `${entry.eventType} ${entry.category} ${entry.username ?? ""} ${entry.userId ?? ""} ${entry.path ?? ""} ${entry.details}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .slice(0, limit);

  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    try {
      let query = supabase
        .from("site_activity_logs")
        .select(
          "id, category, level, event_type, user_id, username, path, method, status_code, details, metadata, created_at",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .limit(500);

      if (categoryFilter) query = query.eq("category", categoryFilter);
      if (levelFilter) query = query.eq("level", levelFilter);

      const { data, count, error } = await query;
      if (!error && Array.isArray(data)) {
        const mapped: SiteActivityLogEntry[] = data.map((row) => ({
          id: String(row.id),
          createdAt: String(row.created_at ?? new Date().toISOString()),
          category: ALLOWED_CATEGORIES.has(row.category as SiteLogCategory)
            ? (row.category as SiteLogCategory)
            : "system",
          level: ALLOWED_LEVELS.has(row.level as SiteLogLevel)
            ? (row.level as SiteLogLevel)
            : "info",
          eventType: String(row.event_type ?? "site:event"),
          userId: row.user_id ? String(row.user_id) : null,
          username: row.username ? String(row.username) : null,
          path: row.path ? String(row.path) : null,
          method: row.method ? String(row.method) : null,
          statusCode: typeof row.status_code === "number" ? row.status_code : null,
          details: String(row.details ?? ""),
          metadata:
            row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
              ? (row.metadata as Record<string, unknown>)
              : {},
        }));
        const filtered = applyFilter(mapped);
        return { logs: filtered, total: count ?? mapped.length, source: "supabase" };
      }
    } catch {
      /* Fallback mémoire */
    }
  }

  const filtered = applyFilter(MEMORY_SITE_LOGS);
  return { logs: filtered, total: MEMORY_SITE_LOGS.length, source: "memory" };
}

export async function clearSiteActivityLogs(): Promise<number> {
  const prevCount = MEMORY_SITE_LOGS.length;
  MEMORY_SITE_LOGS = [];

  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    try {
      const { count } = await supabase
        .from("site_activity_logs")
        .select("id", { count: "exact", head: true });
      await supabase
        .from("site_activity_logs")
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (typeof count === "number") return count;
    } catch {
      /* Ignorer si table absente */
    }
  }

  return prevCount;
}
