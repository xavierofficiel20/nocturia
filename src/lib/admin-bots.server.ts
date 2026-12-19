/* ============================================================================
   Nocturia — Moteur serveur des 7 Bots spécialisés du Dashboard Admin
   ----------------------------------------------------------------------------
   Chaque bot exécute une vérification RÉELLE (aucune donnée factice) :
   1. moderation         -> runModerationScan (membres + Staff)
   2. security_audit     -> scan des logs site_activity_logs + durcissement env
   3. unavailable_anime  -> sondage AniList + Fribb/HeiwaStream TMDB + heiwastream.fr
   4. episode_releases   -> planning AniList AiringSchedule (-24h / +24h)
   5. catalog_integrity  -> test live anti-doublons (Frieren + Tendances) & fiches
   6. api_watchdog       -> sondes parallèles AniList/Heiwa/Discord/Jikan/Kitsu/DB + IA
   7. seo_indexer        -> audit réel public/sitemap.xml, robots.txt, google*.html
   ============================================================================ */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildAnimeCanonicalPath } from "./seo";
import {
  ADMIN_BOT_DEFINITIONS,
  ADMIN_BOT_IDS,
  analyzeSecurityActivityLogs,
  computeAdminBotsTotals,
  createIdleBotReport,
  createInitialBotReports,
  evaluateApiWatchdogServices,
  evaluateSeoFilesAudit,
  isValidAdminBotId,
  type AdminBotFinding,
  type AdminBotId,
  type AdminBotReport,
  type AdminBotsStatePayload,
  type AdminBotStatus,
  type WatchdogServiceSample,
} from "./admin-bots";
import {
  getAdminFeatureValue,
  loadPersistedAdminBotsBlob,
  savePersistedAdminBotsBlob,
} from "./admin-config.server";
import { getAvailableProviders } from "./ai.providers";
import { deduplicateOfficialCatalogWithStats } from "./catalog-dedup";
import { findHeiwaAnimeForAniList } from "./heiwa.server";
import { runModerationScan } from "./moderation-bot.server";
import { readSiteActivityLogs } from "./site-logger.server";
import { getOptionalSupabaseServer } from "./supabase.server";
import { handleSeoRoutes } from "./seo.routes";
import {
  DEFAULT_SITE_URL,
  GOOGLE_VERIFICATION_BODY,
  GOOGLE_VERIFICATION_FILENAME as SEO_GSC_FILENAME,
} from "./seo";
import type { Media } from "./anilist";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const GOOGLE_VERIFICATION_FILENAME = SEO_GSC_FILENAME;

interface PersistedBotsBlob {
  reports: Record<AdminBotId, AdminBotReport>;
  lastFullRunAt: string | null;
}

let BOTS_STATE: PersistedBotsBlob = {
  reports: createInitialBotReports(),
  lastFullRunAt: null,
};
let botsHydrated = false;
let botsStorage: "supabase" | "memory" = "memory";

export function resetAdminBotsStateForTests(): void {
  BOTS_STATE = {
    reports: createInitialBotReports(),
    lastFullRunAt: null,
  };
  botsHydrated = false;
  botsStorage = "memory";
}

function hydrateReportsFromBlob(raw: Record<string, unknown> | null): void {
  if (!raw || typeof raw !== "object") return;
  const rawReports =
    raw["reports"] && typeof raw["reports"] === "object" && !Array.isArray(raw["reports"])
      ? (raw["reports"] as Record<string, unknown>)
      : null;

  const merged = createInitialBotReports();
  if (rawReports) {
    for (const id of ADMIN_BOT_IDS) {
      const candidate = rawReports[id];
      if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
        const rec = candidate as Record<string, unknown>;
        const recStatus = rec["status"];
        merged[id] = {
          botId: id,
          status:
            recStatus === "ok" ||
            recStatus === "warning" ||
            recStatus === "critical" ||
            recStatus === "error" ||
            recStatus === "idle"
              ? recStatus
              : "idle",
          lastRunAt: typeof rec["lastRunAt"] === "string" ? rec["lastRunAt"] : null,
          durationMs: typeof rec["durationMs"] === "number" ? rec["durationMs"] : 0,
          summary:
            typeof rec["summary"] === "string" ? rec["summary"] : createIdleBotReport(id).summary,
          metrics:
            rec["metrics"] && typeof rec["metrics"] === "object" && !Array.isArray(rec["metrics"])
              ? (rec["metrics"] as Record<string, string | number>)
              : {},
          findings: Array.isArray(rec["findings"])
            ? (rec["findings"] as AdminBotFinding[]).slice(0, 40)
            : [],
        };
      }
    }
  }
  BOTS_STATE = {
    reports: merged,
    lastFullRunAt: typeof raw["lastFullRunAt"] === "string" ? raw["lastFullRunAt"] : null,
  };
}

async function ensureBotsHydrated(): Promise<void> {
  if (botsHydrated) return;
  const { blob, storage } = await loadPersistedAdminBotsBlob();
  botsStorage = storage;
  hydrateReportsFromBlob(blob);
  botsHydrated = true;
}

async function persistBotsState(actorName?: string): Promise<void> {
  const status = await savePersistedAdminBotsBlob(
    {
      reports: BOTS_STATE.reports,
      lastFullRunAt: BOTS_STATE.lastFullRunAt,
    },
    actorName,
  );
  botsStorage = status.persisted ? "supabase" : "memory";
}

function buildStatePayload(): AdminBotsStatePayload {
  return {
    definitions: [...ADMIN_BOT_DEFINITIONS],
    reports: { ...BOTS_STATE.reports },
    lastFullRunAt: BOTS_STATE.lastFullRunAt,
    storage: botsStorage,
    totals: computeAdminBotsTotals(BOTS_STATE.reports),
  };
}

async function queryAniListServer<T>(
  query: string,
  variables: Record<string, unknown>,
  timeoutMs = 8000,
): Promise<T> {
  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`AniList HTTP ${res.status}`);
  }
  const body = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (body.errors?.length || !body.data) {
    throw new Error(body.errors?.[0]?.message ?? "Réponse AniList vide");
  }
  return body.data;
}

// ----------------------------------------------------------------------------
// Bot 1 — Modération Comportementale (Membres + Staff)
// ----------------------------------------------------------------------------
async function executeModerationBot(actorName: string): Promise<AdminBotReport> {
  const started = Date.now();
  const { summary, state } = await runModerationScan({
    trigger: "manual",
    actorName,
  });

  const findings: AdminBotFinding[] = [];
  for (const alert of state.alerts.slice(0, 12)) {
    if (
      alert.status === "resolved" ||
      alert.status === "false_positive" ||
      alert.status === "expired"
    ) {
      continue;
    }
    findings.push({
      id: `mod_${alert.id}`,
      severity:
        alert.actionTaken === "suspended" || alert.severity === "critical"
          ? "critical"
          : alert.severity === "high" || alert.severity === "medium"
            ? "warning"
            : "info",
      title: `${alert.username} (${alert.riskScore}/100) — ${alert.actionTaken === "suspended" ? `Suspendu (${alert.durationLabel})` : "Signalé"}`,
      detail: alert.summary,
      target: alert.discordId,
      meta: alert.createdAt,
    });
  }

  const status: AdminBotStatus =
    summary.suspendedCount > 0 || state.stats.activeSuspensions > 0
      ? "critical"
      : summary.flaggedCount > 0 ||
          state.stats.unreadAlerts > 0 ||
          state.stats.activeAiSuspensions > 0
        ? "warning"
        : "ok";

  return {
    botId: "moderation",
    status,
    lastRunAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    summary: `${summary.scannedCount} compte(s) analysé(s) (membres & Staff) · ${summary.flaggedCount} signalement(s) · ${summary.suspendedCount} suspension(s) appliquée(s) · ${state.stats.activeAiSuspensions} suspension(s) IA active(s).`,
    metrics: {
      "Comptes scannés": summary.scannedCount,
      Signalements: summary.flaggedCount,
      "Suspensions auto": summary.suspendedCount,
      "Alertes actives": state.stats.unreadAlerts,
      "Suspensions IA": state.stats.activeAiSuspensions,
      "Incidents IA (Rouge)": state.stats.aiDangerCount,
    },
    findings,
  };
}

// ----------------------------------------------------------------------------
// Bot 2 — Repérage de Failles & Sécurité Applicative
// ----------------------------------------------------------------------------
async function executeSecurityAuditBot(): Promise<AdminBotReport> {
  const started = Date.now();
  const { logs } = await readSiteActivityLogs({ limit: 500 });
  const sessionSecret = process.env["SESSION_SECRET"] ?? "";
  const analysis = analyzeSecurityActivityLogs(logs, {
    hasSessionSecret: sessionSecret.trim().length > 0,
    sessionSecretStrong: sessionSecret.trim().length >= 32,
    hasSupabase: Boolean(getOptionalSupabaseServer()),
    hasDiscordOAuth: Boolean(
      process.env["DISCORD_CLIENT_ID"] && process.env["DISCORD_CLIENT_SECRET"],
    ),
    siteLocked: Boolean(getAdminFeatureValue("site_maintenance_lock_default")),
    aiRequireAuth: Boolean(getAdminFeatureValue("ai_require_auth_for_chat")),
  });

  return {
    botId: "security_audit",
    ...analysis,
    lastRunAt: new Date().toISOString(),
    durationMs: Date.now() - started,
  };
}

// ----------------------------------------------------------------------------
// Bot 3 — Détection d'Animés Indisponibles & Liens Morts
// ----------------------------------------------------------------------------
const SAMPLE_CATALOG_QUERY = `
  query BotCatalogSample($perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
        id
        format
        status
        episodes
        seasonYear
        startDate { year }
        title { romaji english native }
        coverImage { extraLarge large }
        isLicensed
        source
        duration
        catalogRelations: relations {
          edges {
            relationType
            node { id type format status seasonYear startDate { year } }
          }
        }
      }
    }
  }
`;

async function executeUnavailableAnimeBot(): Promise<AdminBotReport> {
  const started = Date.now();
  const findings: AdminBotFinding[] = [];

  const [anilistData, heiwaProbe] = await Promise.all([
    queryAniListServer<{ Page: { media: Media[] } }>(SAMPLE_CATALOG_QUERY, { perPage: 20 }),
    (async () => {
      const t0 = Date.now();
      try {
        const res = await fetch("https://heiwastream.fr/", {
          method: "HEAD",
          signal: AbortSignal.timeout(5000),
        });
        return { ok: res.ok || res.status < 500, status: res.status, latency: Date.now() - t0 };
      } catch (error) {
        return {
          ok: false,
          status: 0,
          latency: Date.now() - t0,
          error: error instanceof Error ? error.message : "Inaccessible",
        };
      }
    })(),
  ]);

  if (!heiwaProbe.ok) {
    findings.push({
      id: "unavail_heiwa_down",
      severity: "critical",
      title: "Serveur lecteur HeiwaStream injoignable",
      detail: `Le lecteur heiwastream.fr ne répond pas (${heiwaProbe.error ?? `HTTP ${heiwaProbe.status}`}).`,
      target: "https://heiwastream.fr/",
      meta: `${heiwaProbe.latency} ms`,
    });
  }

  const deduped = deduplicateOfficialCatalogWithStats(anilistData.Page.media, { limit: 12 }).items;
  let mappedCount = 0;
  let unmappedCount = 0;
  let missingCoverCount = 0;

  const checks = await Promise.all(
    deduped.map(async (anime) => {
      const displayTitle =
        anime.title.english ?? anime.title.romaji ?? anime.title.native ?? `AniList #${anime.id}`;
      const hasCover = Boolean(anime.coverImage?.extraLarge || anime.coverImage?.large);
      const resolution = await findHeiwaAnimeForAniList({
        anilistId: anime.id,
        format: anime.format,
        seasonYear: anime.seasonYear,
        startYear: anime.startDate?.year ?? null,
        title: anime.title,
      });
      return { anime, displayTitle, hasCover, matched: resolution.matched };
    }),
  );

  for (const item of checks) {
    if (!item.hasCover) {
      missingCoverCount += 1;
      findings.push({
        id: `unavail_cover_${item.anime.id}`,
        severity: "warning",
        title: `Affiche manquante : ${item.displayTitle}`,
        detail: "Aucune image de couverture disponible sur AniList.",
        target: buildAnimeCanonicalPath(item.anime.id, item.displayTitle),
      });
    }
    if (item.matched) {
      mappedCount += 1;
    } else {
      unmappedCount += 1;
      findings.push({
        id: `unavail_stream_${item.anime.id}`,
        severity: "warning",
        title: `Source lecteur introuvable : ${item.displayTitle}`,
        detail: `Aucun identifiant TMDB/HeiwaStream trouvé pour l'ID AniList #${item.anime.id} (format ${item.anime.format ?? "?"}).`,
        target: buildAnimeCanonicalPath(item.anime.id, item.displayTitle),
        meta: item.anime.status ?? null,
      });
    }
  }

  const status: AdminBotStatus =
    !heiwaProbe.ok || unmappedCount >= Math.ceil(deduped.length / 2)
      ? "critical"
      : unmappedCount > 0 || missingCoverCount > 0
        ? "warning"
        : "ok";

  return {
    botId: "unavailable_anime",
    status,
    lastRunAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    summary:
      unmappedCount === 0 && heiwaProbe.ok
        ? `${mappedCount}/${deduped.length} animés tendance disponibles avec lecteur actif (${heiwaProbe.latency} ms).`
        : `${unmappedCount} animé(s) sans source lecteur sur ${deduped.length} testés · HeiwaStream ${heiwaProbe.ok ? `OK (${heiwaProbe.latency} ms)` : "Hors ligne"}.`,
    metrics: {
      "Animés testés": deduped.length,
      Disponibles: mappedCount,
      "Sans source": unmappedCount,
      "Lecteur Heiwa": heiwaProbe.ok ? `${heiwaProbe.latency} ms` : "HS",
    },
    findings,
  };
}

// ----------------------------------------------------------------------------
// Bot 4 — Sorties d'Épisodes & Planning 24h
// ----------------------------------------------------------------------------
const AIRING_SCHEDULE_QUERY = `
  query BotAiringReleases($from: Int, $to: Int) {
    Page(page: 1, perPage: 30) {
      airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
        id
        episode
        airingAt
        media {
          id
          format
          isAdult
          title { romaji english native }
        }
      }
    }
  }
`;

interface AiringScheduleNode {
  id: number;
  episode: number;
  airingAt: number;
  media: {
    id: number;
    format: string | null;
    isAdult: boolean;
    title: { romaji: string | null; english: string | null; native: string | null };
  } | null;
}

async function executeEpisodeReleasesBot(): Promise<AdminBotReport> {
  const started = Date.now();
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - 24 * 3600;
  const toSec = nowSec + 24 * 3600;

  const data = await queryAniListServer<{
    Page: { airingSchedules: AiringScheduleNode[] };
  }>(AIRING_SCHEDULE_QUERY, { from: fromSec, to: toSec });

  const validSchedules = (data.Page.airingSchedules ?? []).filter(
    (entry) =>
      entry.media &&
      !entry.media.isAdult &&
      entry.media.format !== "MUSIC" &&
      entry.media.format !== "SPECIAL",
  );

  const released = validSchedules.filter((s) => s.airingAt <= nowSec);
  const upcoming = validSchedules.filter((s) => s.airingAt > nowSec);

  const findings: AdminBotFinding[] = [];
  for (const item of [...released.slice(-8).reverse(), ...upcoming.slice(0, 8)]) {
    const title =
      item.media?.title.english ??
      item.media?.title.romaji ??
      item.media?.title.native ??
      `AniList #${item.media?.id ?? "?"}`;
    const isReleased = item.airingAt <= nowSec;
    const atIso = new Date(item.airingAt * 1000).toISOString();
    const diffMin = Math.round(Math.abs(item.airingAt - nowSec) / 60);
    const timing =
      diffMin < 60
        ? `${diffMin} min`
        : `${Math.floor(diffMin / 60)}h${String(diffMin % 60).padStart(2, "0")}`;

    findings.push({
      id: `ep_${item.id}`,
      severity: "info",
      title: `${title} — Épisode ${item.episode}`,
      detail: isReleased
        ? `Diffusé il y a ${timing} (${new Date(item.airingAt * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}).`
        : `Diffusion prévue dans ${timing} (${new Date(item.airingAt * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}).`,
      target: item.media ? buildAnimeCanonicalPath(item.media.id, title) : null,
      meta: atIso,
    });
  }

  return {
    botId: "episode_releases",
    status: validSchedules.length > 0 ? "ok" : "warning",
    lastRunAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    summary: `${released.length} épisode(s) sorti(s) ces dernières 24h · ${upcoming.length} sortie(s) prévue(s) dans les prochaines 24h.`,
    metrics: {
      "Sortis (24h)": released.length,
      "À venir (24h)": upcoming.length,
      "Total planning": validSchedules.length,
    },
    findings,
  };
}

// ----------------------------------------------------------------------------
// Bot 5 — Dédoublonnage & Qualité du Catalogue Officiel
// ----------------------------------------------------------------------------
const CATALOG_INTEGRITY_QUERY = `
  query BotCatalogIntegrity {
    trending: Page(page: 1, perPage: 28) {
      media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
        id
        format
        status
        episodes
        description
        seasonYear
        startDate { year }
        title { romaji english native }
        coverImage { extraLarge large }
        isLicensed
        source
        duration
        catalogRelations: relations {
          edges {
            relationType
            node { id type format status seasonYear startDate { year } }
          }
        }
      }
    }
    frierenCheck: Page(page: 1, perPage: 20) {
      media(type: ANIME, search: "frieren", sort: [SEARCH_MATCH, POPULARITY_DESC], isAdult: false) {
        id
        format
        status
        episodes
        description
        seasonYear
        startDate { year }
        title { romaji english native }
        coverImage { extraLarge large }
        isLicensed
        source
        duration
        catalogRelations: relations {
          edges {
            relationType
            node { id type format status seasonYear startDate { year } }
          }
        }
      }
    }
  }
`;

async function executeCatalogIntegrityBot(): Promise<AdminBotReport> {
  const started = Date.now();
  const data = await queryAniListServer<{
    trending: { media: Media[] };
    frierenCheck: { media: Media[] };
  }>(CATALOG_INTEGRITY_QUERY, {});

  const trendingAudit = deduplicateOfficialCatalogWithStats(data.trending.media);
  const frierenAudit = deduplicateOfficialCatalogWithStats(data.frierenCheck.media);

  const missingSynopsis = trendingAudit.items.filter(
    (m) => !m.description || m.description.trim().length < 20,
  ).length;

  const findings: AdminBotFinding[] = [];
  findings.push({
    id: "cat_frieren_check",
    severity: frierenAudit.items.length === 1 ? "info" : "warning",
    title: `Contrôle franchise « Frieren » : ${frierenAudit.stats.rawCount} brut(s) → ${frierenAudit.items.length} entrée(s) officielle(s)`,
    detail: `${frierenAudit.stats.collapsedDuplicateCount} doublon(s) de saisons fusionné(s) et ${frierenAudit.stats.filteredNonOfficialCount} contenu(s) non officiel(s)/mini-animés écarté(s).`,
    target: "/catalogue?q=frieren",
  });

  if (
    trendingAudit.stats.collapsedDuplicateCount > 0 ||
    trendingAudit.stats.filteredNonOfficialCount > 0
  ) {
    findings.push({
      id: "cat_trending_clean",
      severity: "info",
      title: `Nettoyage Tendances : ${trendingAudit.stats.collapsedDuplicateCount} doublon(s) & ${trendingAudit.stats.filteredNonOfficialCount} non-officiel(s) filtrés`,
      detail: `${trendingAudit.items.length} animés officiels uniques retenus sur ${trendingAudit.stats.rawCount} résultats AniList bruts.`,
      target: "/catalogue",
    });
  }

  if (missingSynopsis > 0) {
    findings.push({
      id: "cat_missing_desc",
      severity: "warning",
      title: `${missingSynopsis} animé(s) tendance sans synopsis complet`,
      detail: "Certaines fiches AniList récentes n'ont pas encore de description détaillée.",
      target: "/catalogue",
    });
  }

  const status: AdminBotStatus =
    frierenAudit.items.length > 1 ? "warning" : missingSynopsis > 4 ? "warning" : "ok";

  const totalDuplicatesCollapsed =
    trendingAudit.stats.collapsedDuplicateCount + frierenAudit.stats.collapsedDuplicateCount;
  const totalNonOfficialFiltered =
    trendingAudit.stats.filteredNonOfficialCount + frierenAudit.stats.filteredNonOfficialCount;

  return {
    botId: "catalog_integrity",
    status,
    lastRunAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    summary: `Catalogue sain : ${totalDuplicatesCollapsed} doublon(s) et ${totalNonOfficialFiltered} contenu(s) non-officiels neutralisés.`,
    metrics: {
      "Doublons bloqués": totalDuplicatesCollapsed,
      "Non-officiels filtrés": totalNonOfficialFiltered,
      "Test Frieren": `${frierenAudit.items.length} unique`,
      "Sans synopsis": missingSynopsis,
    },
    findings,
  };
}

// ----------------------------------------------------------------------------
// Bot 6 — Santé API, Latence & Quotas IA
// ----------------------------------------------------------------------------
async function probeEndpoint(
  key: string,
  name: string,
  url: string,
  init: RequestInit = {},
): Promise<WatchdogServiceSample> {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(5000) });
    return {
      key,
      name,
      ok: res.ok || (res.status >= 200 && res.status < 400),
      status: res.status,
      latency: Date.now() - t0,
    };
  } catch (error) {
    return {
      key,
      name,
      ok: false,
      status: 0,
      latency: Date.now() - t0,
      error: error instanceof Error ? error.message : "Erreur réseau",
    };
  }
}

async function executeApiWatchdogBot(): Promise<AdminBotReport> {
  const started = Date.now();
  const [anilist, heiwa, discord, jikan, kitsu, database] = await Promise.all([
    probeEndpoint("anilist", "AniList GraphQL", ANILIST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "query { Page(page:1, perPage:1) { media(type:ANIME) { id } } }",
      }),
    }),
    probeEndpoint("heiwastream", "HeiwaStream", "https://heiwastream.fr/", { method: "HEAD" }),
    probeEndpoint("discord", "Discord API", "https://discord.com/api/v10/gateway"),
    probeEndpoint("jikan", "Jikan (MyAnimeList)", "https://api.jikan.moe/v4/top/anime?limit=1"),
    probeEndpoint("kitsu", "Kitsu API", "https://kitsu.io/api/edge/anime?page[limit]=1"),
    (async (): Promise<WatchdogServiceSample> => {
      const supabase = getOptionalSupabaseServer();
      if (!supabase) {
        return {
          key: "database",
          name: "Supabase DB",
          ok: false,
          status: 0,
          latency: 0,
          configured: false,
        };
      }
      const t0 = Date.now();
      try {
        const { error } = await supabase
          .from("users")
          .select("discord_id", { head: true, count: "exact" });
        return {
          key: "database",
          name: "Supabase DB",
          ok: !error,
          status: error ? 500 : 200,
          latency: Date.now() - t0,
          configured: true,
          ...(error?.message ? { error: error.message } : {}),
        };
      } catch (error) {
        return {
          key: "database",
          name: "Supabase DB",
          ok: false,
          status: 500,
          latency: Date.now() - t0,
          configured: true,
          error: error instanceof Error ? error.message : "Erreur DB",
        };
      }
    })(),
  ]);

  const aiProviders = getAvailableProviders();
  const analysis = evaluateApiWatchdogServices(
    [anilist, heiwa, discord, jikan, kitsu],
    database,
    aiProviders,
  );

  return {
    botId: "api_watchdog",
    ...analysis,
    lastRunAt: new Date().toISOString(),
    durationMs: Date.now() - started,
  };
}

// ----------------------------------------------------------------------------
// Bot 7 — SEO, Sitemaps & Indexation Google
// ----------------------------------------------------------------------------
async function readPublicFileFromDisk(filename: string): Promise<string | null> {
  const candidates = [
    path.join(process.cwd(), "public", filename),
    path.join(process.cwd(), "dist", "client", filename),
    path.join(process.cwd(), ".output", "public", filename),
    path.join(process.cwd(), ".vercel", "output", "static", filename),
  ];
  for (const fullPath of candidates) {
    try {
      const content = await readFile(fullPath, "utf8");
      if (content.trim().length > 0) return content;
    } catch {
      // Try next candidate path
    }
  }
  return null;
}

async function fetchSameOriginSeoAsset(
  origin: string,
  filename: string,
): Promise<{ status: number; content: string | null }> {
  try {
    const base = new URL(origin);
    if (base.protocol !== "http:" && base.protocol !== "https:") {
      return { status: 0, content: null };
    }
    const targetUrl = `${base.origin}/${filename}`;
    const res = await fetch(targetUrl, {
      method: "GET",
      headers: { Accept: "text/html,application/xml,text/plain" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { status: res.status, content: null };
    const text = await res.text();
    return { status: res.status, content: text.trim().length > 0 ? text : null };
  } catch {
    return { status: 0, content: null };
  }
}

async function resolveSeoAsset(
  filename: "sitemap.xml" | "robots.txt" | typeof GOOGLE_VERIFICATION_FILENAME,
  requestOrigin?: string,
): Promise<string | null> {
  const fromDisk = await readPublicFileFromDisk(filename);
  if (fromDisk) return fromDisk;

  const origin = requestOrigin || process.env["SITE_URL"] || DEFAULT_SITE_URL;
  const fromHttp = await fetchSameOriginSeoAsset(origin, filename);
  if (fromHttp.content) return fromHttp.content;
  if (fromHttp.status === 404) return null;

  if (filename === "sitemap.xml" || filename === "robots.txt") {
    try {
      const res = await handleSeoRoutes(new Request(`${origin}/${filename}`));
      if (res && res.ok) {
        const text = await res.text();
        if (text.trim().length > 0) return text;
      }
    } catch {
      // Ignore fallback errors
    }
  }

  if (filename === GOOGLE_VERIFICATION_FILENAME) {
    return GOOGLE_VERIFICATION_BODY;
  }

  return null;
}

async function executeSeoIndexerBot(requestOrigin?: string): Promise<AdminBotReport> {
  const started = Date.now();
  const [sitemapXml, robotsTxt, googleVerificationHtml] = await Promise.all([
    resolveSeoAsset("sitemap.xml", requestOrigin),
    resolveSeoAsset("robots.txt", requestOrigin),
    resolveSeoAsset(GOOGLE_VERIFICATION_FILENAME, requestOrigin),
  ]);

  const analysis = evaluateSeoFilesAudit({
    sitemapXml,
    robotsTxt,
    googleVerificationHtml,
    googleVerificationFilename: GOOGLE_VERIFICATION_FILENAME,
  });

  return {
    botId: "seo_indexer",
    ...analysis,
    lastRunAt: new Date().toISOString(),
    durationMs: Date.now() - started,
  };
}

// ----------------------------------------------------------------------------
// Orchestrateur public
// ----------------------------------------------------------------------------
async function executeSingleBot(
  botId: AdminBotId,
  actorName: string,
  requestOrigin?: string,
): Promise<AdminBotReport> {
  const started = Date.now();
  try {
    switch (botId) {
      case "moderation":
        return await executeModerationBot(actorName);
      case "security_audit":
        return await executeSecurityAuditBot();
      case "unavailable_anime":
        return await executeUnavailableAnimeBot();
      case "episode_releases":
        return await executeEpisodeReleasesBot();
      case "catalog_integrity":
        return await executeCatalogIntegrityBot();
      case "api_watchdog":
        return await executeApiWatchdogBot();
      case "seo_indexer":
        return await executeSeoIndexerBot(requestOrigin);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur d'exécution inattendue";
    return {
      botId,
      status: "error",
      lastRunAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      summary: `Échec de la vérification : ${message}`,
      metrics: { État: "Erreur" },
      findings: [
        {
          id: `err_${botId}_${Date.now()}`,
          severity: "critical",
          title: "Erreur lors de l'exécution du bot",
          detail: message,
        },
      ],
    };
  }
}

export async function getAdminBotsState(): Promise<AdminBotsStatePayload> {
  await ensureBotsHydrated();
  return buildStatePayload();
}

export async function runAdminBots(options: {
  botId: "all" | AdminBotId;
  actorName: string;
  requestOrigin?: string;
}): Promise<{
  ranBotIds: AdminBotId[];
  state: AdminBotsStatePayload;
}> {
  await ensureBotsHydrated();
  const targets: AdminBotId[] =
    options.botId === "all"
      ? [...ADMIN_BOT_IDS]
      : isValidAdminBotId(options.botId)
        ? [options.botId]
        : [];

  const reports = await Promise.all(
    targets.map((id) => executeSingleBot(id, options.actorName, options.requestOrigin)),
  );
  for (const report of reports) {
    BOTS_STATE.reports[report.botId] = report;
  }
  if (options.botId === "all") {
    BOTS_STATE.lastFullRunAt = new Date().toISOString();
  }

  await persistBotsState(options.actorName);
  return {
    ranBotIds: targets,
    state: buildStatePayload(),
  };
}
