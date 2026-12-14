/* ============================================================================
   Nocturia — 7 Bots spécialisés de vérification & surveillance Admin (Pur / Isomorphe)
   ----------------------------------------------------------------------------
   1. moderation         — Bot Modération Comportementale (membres + Staff)
   2. security_audit     — Repérage de Failles & Sécurité Applicative
   3. unavailable_anime  — Détection d'Animés Indisponibles & Liens Morts
   4. episode_releases   — Suivi des Sorties d'Épisodes & Planning 24h
   5. catalog_integrity  — Dédoublonnage & Qualité du Catalogue Officiel
   6. api_watchdog       — Santé des APIs, Latence & Quotas IA
   7. seo_indexer        — Vérification SEO, Sitemaps & Indexation Google
   ============================================================================ */

import type { SiteActivityLogEntry } from "./admin-features";

export type AdminBotId =
  | "moderation"
  | "security_audit"
  | "unavailable_anime"
  | "episode_releases"
  | "catalog_integrity"
  | "api_watchdog"
  | "seo_indexer";

export const ADMIN_BOT_IDS: readonly AdminBotId[] = [
  "moderation",
  "security_audit",
  "unavailable_anime",
  "episode_releases",
  "catalog_integrity",
  "api_watchdog",
  "seo_indexer",
] as const;

export type AdminBotStatus = "idle" | "ok" | "warning" | "critical" | "error";
export type AdminBotFindingSeverity = "info" | "warning" | "critical";

export interface AdminBotDefinition {
  id: AdminBotId;
  name: string;
  shortName: string;
  category: string;
  description: string;
  roleSummary: string;
}

export interface AdminBotFinding {
  id: string;
  severity: AdminBotFindingSeverity;
  title: string;
  detail: string;
  target?: string | null;
  meta?: string | null;
}

export interface AdminBotReport {
  botId: AdminBotId;
  status: AdminBotStatus;
  lastRunAt: string | null;
  durationMs: number;
  summary: string;
  metrics: Record<string, string | number>;
  findings: AdminBotFinding[];
}

export interface AdminBotsStatePayload {
  definitions: AdminBotDefinition[];
  reports: Record<AdminBotId, AdminBotReport>;
  lastFullRunAt: string | null;
  storage: "supabase" | "memory";
  totals: {
    totalBots: number;
    okCount: number;
    warningCount: number;
    criticalCount: number;
    idleCount: number;
    totalFindings: number;
  };
}

export const ADMIN_BOT_DEFINITIONS: readonly AdminBotDefinition[] = [
  {
    id: "moderation",
    name: "Bot Modération Comportementale",
    shortName: "Modération",
    category: "Sécurité Comptes",
    description:
      "Analyse tous les comptes (membres et Staff), détecte les abus et applique des suspensions temporaires automatiques.",
    roleSummary: "Analyse comportementale Membres & Staff + auto-suspension",
  },
  {
    id: "security_audit",
    name: "Bot Repérage de Failles & Sécurité",
    shortName: "Failles & Sécurité",
    category: "Cybersécurité",
    description:
      "Scanne les journaux d'activité pour détecter les tentatives d'injection (SQLi/XSS/Path Traversal), pics 401/403 et vérifie le durcissement de la configuration serveur.",
    roleSummary: "Détection SQLi/XSS/Brute-force & audit durcissement serveur",
  },
  {
    id: "unavailable_anime",
    name: "Bot Animés Indisponibles & Liens Morts",
    shortName: "Animés Indisponibles",
    category: "Streaming",
    description:
      "Vérifie la disponibilité réelle des animés tendance sur le catalogue (mapping lecteur HeiwaStream/TMDB, affiches valides et accessibilité du lecteur).",
    roleSummary: "Contrôle des sources vidéo, mappings TMDB et fiches cassées",
  },
  {
    id: "episode_releases",
    name: "Bot Sorties d'Épisodes & Planning",
    shortName: "Sorties Épisodes",
    category: "Diffusion",
    description:
      "Interroge le planning officiel AniList en temps réel pour lister les épisodes sortis ces dernières 24h et ceux qui arrivent dans les prochaines 24h.",
    roleSummary: "Veille en direct des épisodes diffusés (24h) et à venir",
  },
  {
    id: "catalog_integrity",
    name: "Bot Dédoublonnage & Qualité Catalogue",
    shortName: "Qualité Catalogue",
    category: "Catalogue",
    description:
      "Contrôle en direct l'absence de doublons de saisons et de contenus non officiels (ex: Frieren, tendances), ainsi que la complétude des fiches.",
    roleSummary: "Vérification anti-doublons officiels et intégrité des fiches",
  },
  {
    id: "api_watchdog",
    name: "Bot Santé API, Latence & Quotas",
    shortName: "Watchdog API",
    category: "Infrastructure",
    description:
      "Sonde en parallèle AniList, HeiwaStream, Discord OAuth, Jikan, Kitsu, Supabase et les fournisseurs IA pour repérer les pannes et latences > 1 500 ms.",
    roleSummary: "Surveillance temps réel des API externes, DB et latences",
  },
  {
    id: "seo_indexer",
    name: "Bot SEO, Sitemaps & Indexation",
    shortName: "SEO & Indexation",
    category: "Référencement",
    description:
      "Audite sitemap.xml, robots.txt et la balise de vérification Google Search Console pour garantir une indexation optimale des pages et des animés.",
    roleSummary: "Audit sitemap XML, robots.txt et fichier de propriété Google",
  },
] as const;

export function isValidAdminBotId(value: unknown): value is AdminBotId {
  return typeof value === "string" && (ADMIN_BOT_IDS as readonly string[]).includes(value);
}

export function createIdleBotReport(botId: AdminBotId): AdminBotReport {
  return {
    botId,
    status: "idle",
    lastRunAt: null,
    durationMs: 0,
    summary: "En attente d'une première vérification.",
    metrics: {},
    findings: [],
  };
}

export function createInitialBotReports(): Record<AdminBotId, AdminBotReport> {
  return {
    moderation: createIdleBotReport("moderation"),
    security_audit: createIdleBotReport("security_audit"),
    unavailable_anime: createIdleBotReport("unavailable_anime"),
    episode_releases: createIdleBotReport("episode_releases"),
    catalog_integrity: createIdleBotReport("catalog_integrity"),
    api_watchdog: createIdleBotReport("api_watchdog"),
    seo_indexer: createIdleBotReport("seo_indexer"),
  };
}

export function computeAdminBotsTotals(
  reports: Record<AdminBotId, AdminBotReport>,
): AdminBotsStatePayload["totals"] {
  let okCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let idleCount = 0;
  let totalFindings = 0;

  for (const id of ADMIN_BOT_IDS) {
    const r = reports[id] ?? createIdleBotReport(id);
    if (r.status === "ok") okCount += 1;
    else if (r.status === "warning") warningCount += 1;
    else if (r.status === "critical" || r.status === "error") criticalCount += 1;
    else idleCount += 1;
    totalFindings += r.findings.length;
  }

  return {
    totalBots: ADMIN_BOT_IDS.length,
    okCount,
    warningCount,
    criticalCount,
    idleCount,
    totalFindings,
  };
}

// ============================================================================
// Pure Analyzers (unit-tested!)
// ============================================================================

const SQLI_PATTERN =
  /(\bunion\s+select\b|\bor\s+1\s*=\s*1\b|;\s*drop\s+table\b|\bwaitfor\s+delay\b|\bsleep\(\s*\d+\s*\)|--\s*$)/i;
const XSS_PATTERN = /(<script\b|javascript:|onerror\s*=|onload\s*=|<iframe\b|document\.cookie)/i;
const PATH_TRAVERSAL_PATTERN =
  /(\.\.[/\\]|%2e%2e%2f|%2e%2e\\|\/etc\/passwd|wp-login\.php|\.env\b)/i;

export interface SecurityEnvFlags {
  hasSessionSecret: boolean;
  sessionSecretStrong: boolean;
  hasSupabase: boolean;
  hasDiscordOAuth: boolean;
  siteLocked: boolean;
  aiRequireAuth: boolean;
}

export function analyzeSecurityActivityLogs(
  logs: SiteActivityLogEntry[],
  envFlags: SecurityEnvFlags,
): Pick<AdminBotReport, "status" | "summary" | "metrics" | "findings"> {
  const findings: AdminBotFinding[] = [];
  let sqliHits = 0;
  let xssHits = 0;
  let traversalHits = 0;
  let authFailures = 0;
  let adminProbes = 0;
  let serverErrors = 0;

  for (const log of logs) {
    const payload = `${log.path ?? ""} ${log.details ?? ""} ${log.eventType ?? ""}`;
    if (SQLI_PATTERN.test(payload)) {
      sqliHits += 1;
      if (sqliHits <= 3) {
        findings.push({
          id: `sec_sqli_${log.id}`,
          severity: "critical",
          title: "Signature SQL Injection détectée",
          detail: `${log.method ?? "REQ"} ${log.path ?? "/"} — ${log.details.slice(0, 140)}`,
          target: log.username ?? log.userId ?? "Anonyme",
          meta: log.createdAt,
        });
      }
    }
    if (XSS_PATTERN.test(payload)) {
      xssHits += 1;
      if (xssHits <= 3) {
        findings.push({
          id: `sec_xss_${log.id}`,
          severity: "critical",
          title: "Signature XSS détectée dans le trafic",
          detail: `${log.method ?? "REQ"} ${log.path ?? "/"} — ${log.details.slice(0, 140)}`,
          target: log.username ?? log.userId ?? "Anonyme",
          meta: log.createdAt,
        });
      }
    }
    if (PATH_TRAVERSAL_PATTERN.test(payload)) {
      traversalHits += 1;
      if (traversalHits <= 3) {
        findings.push({
          id: `sec_path_${log.id}`,
          severity: "warning",
          title: "Tentative de scan de fichiers / Path Traversal",
          detail: `${log.path ?? log.details.slice(0, 140)}`,
          target: log.username ?? log.userId ?? "Anonyme",
          meta: log.createdAt,
        });
      }
    }
    if (log.statusCode === 401 || log.statusCode === 403) authFailures += 1;
    if (log.eventType === "admin:unauthorized_probe") adminProbes += 1;
    if (typeof log.statusCode === "number" && log.statusCode >= 500) serverErrors += 1;
  }

  if (!envFlags.hasSessionSecret) {
    findings.push({
      id: "sec_env_session_missing",
      severity: "critical",
      title: "Secret de session serveur absent",
      detail:
        "La variable d'environnement SESSION_SECRET n'est pas définie ; les sessions signées doivent reposer sur une clé robuste.",
      target: "Configuration serveur",
    });
  } else if (!envFlags.sessionSecretStrong) {
    findings.push({
      id: "sec_env_session_weak",
      severity: "warning",
      title: "Secret de session court (< 32 caractères)",
      detail:
        "Renforcez SESSION_SECRET avec au moins 32 caractères aléatoires pour une signature HMAC optimale.",
      target: "Configuration serveur",
    });
  }

  if (adminProbes >= 3) {
    findings.push({
      id: "sec_admin_probe_spike",
      severity: adminProbes >= 8 ? "critical" : "warning",
      title: `${adminProbes} tentative(s) non autorisée(s) sur /api/admin`,
      detail:
        "Des comptes non autorisés ont sondé des endpoints d'administration. Vérifiez les alertes du Bot Modération.",
      target: "/api/admin/*",
    });
  }

  if (authFailures >= 10) {
    findings.push({
      id: "sec_auth_spike",
      severity: authFailures >= 25 ? "critical" : "warning",
      title: `Pic de rejets d'authentification (${authFailures} réponses 401/403)`,
      detail:
        "Volume inhabituel d'erreurs d'autorisation dans les journaux récents (possible brute-force ou tokens expirés).",
      target: "Passerelle Auth",
    });
  }

  if (serverErrors >= 5) {
    findings.push({
      id: "sec_5xx_spike",
      severity: "warning",
      title: `${serverErrors} erreur(s) serveur 5xx détectée(s)`,
      detail:
        "Vérifiez les journaux système afin d'éviter toute exposition d'erreur ou dégradation de service.",
      target: "Runtime serveur",
    });
  }

  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;

  const status: AdminBotStatus =
    criticalCount > 0 ? "critical" : warningCount > 0 ? "warning" : "ok";

  const summary =
    criticalCount > 0
      ? `${criticalCount} alerte(s) critique(s) de sécurité détectée(s) sur ${logs.length} journaux.`
      : warningCount > 0
        ? `${warningCount} point(s) de vigilance sécurité détecté(s) sur ${logs.length} journaux.`
        : `Aucune faille ou signature d'attaque détectée sur ${logs.length} journaux analysés.`;

  return {
    status,
    summary,
    metrics: {
      "Logs analysés": logs.length,
      "Alertes SQLi/XSS": sqliHits + xssHits,
      "Sondages admin": adminProbes,
      "Rejets 401/403": authFailures,
      "Erreurs 5xx": serverErrors,
    },
    findings,
  };
}

export interface SeoAuditInput {
  sitemapXml: string | null;
  robotsTxt: string | null;
  googleVerificationHtml: string | null;
  googleVerificationFilename: string;
}

export function evaluateSeoFilesAudit(
  input: SeoAuditInput,
): Pick<AdminBotReport, "status" | "summary" | "metrics" | "findings"> {
  const findings: AdminBotFinding[] = [];
  let urlCount = 0;
  let sitemapValid = false;
  let robotsValid = false;
  let googleValid = false;

  if (!input.sitemapXml || !input.sitemapXml.trim()) {
    findings.push({
      id: "seo_sitemap_missing",
      severity: "critical",
      title: "Fichier sitemap.xml introuvable ou vide",
      detail:
        "Le fichier public/sitemap.xml doit être présent pour l'indexation Google Search Console.",
      target: "/sitemap.xml",
    });
  } else {
    const hasRootTag = /<(urlset|sitemapindex)\b/i.test(input.sitemapXml);
    const locs = input.sitemapXml.match(/<loc>[^<]+<\/loc>/gi) ?? [];
    urlCount = locs.length;
    sitemapValid = hasRootTag && urlCount > 0;
    if (!hasRootTag) {
      findings.push({
        id: "seo_sitemap_invalid_xml",
        severity: "critical",
        title: "Structure XML du sitemap invalide",
        detail: "Balise <urlset> ou <sitemapindex> absente dans public/sitemap.xml.",
        target: "/sitemap.xml",
      });
    } else if (urlCount < 10) {
      findings.push({
        id: "seo_sitemap_low_urls",
        severity: "warning",
        title: `Peu d'URLs recensées dans le sitemap (${urlCount})`,
        detail:
          "Le sitemap contient très peu d'entrées ; regénérez le sitemap catalogue si nécessaire.",
        target: "/sitemap.xml",
      });
    }
  }

  if (!input.robotsTxt || !input.robotsTxt.trim()) {
    findings.push({
      id: "seo_robots_missing",
      severity: "critical",
      title: "Fichier robots.txt manquant",
      detail: "Ajoutez public/robots.txt avec la directive Sitemap vers votre domaine.",
      target: "/robots.txt",
    });
  } else {
    const hasSitemapRef = /^sitemap:\s*https?:\/\//im.test(input.robotsTxt);
    const blocksAll = /disallow:\s*\/\s*$/im.test(input.robotsTxt);
    robotsValid = hasSitemapRef && !blocksAll;
    if (blocksAll) {
      findings.push({
        id: "seo_robots_disallow_all",
        severity: "critical",
        title: "robots.txt bloque l'indexation de tout le site",
        detail: "La directive « Disallow: / » empêche Google d'explorer Nocturia.",
        target: "/robots.txt",
      });
    }
    if (!hasSitemapRef) {
      findings.push({
        id: "seo_robots_no_sitemap",
        severity: "warning",
        title: "Directive Sitemap absente de robots.txt",
        detail: "Déclarez « Sitemap: https://votre-domaine/sitemap.xml » dans robots.txt.",
        target: "/robots.txt",
      });
    }
  }

  if (!input.googleVerificationHtml || !input.googleVerificationHtml.trim()) {
    findings.push({
      id: "seo_google_verify_missing",
      severity: "warning",
      title: "Fichier de validation Google Search Console absent",
      detail: `Le fichier public/${input.googleVerificationFilename} est introuvable.`,
      target: `/${input.googleVerificationFilename}`,
    });
  } else {
    googleValid = input.googleVerificationHtml.includes("google-site-verification:");
    if (!googleValid) {
      findings.push({
        id: "seo_google_verify_invalid",
        severity: "warning",
        title: "Contenu du fichier Google Search Console inattendu",
        detail:
          "La signature « google-site-verification: » n'a pas été trouvée dans le fichier HTML.",
        target: `/${input.googleVerificationFilename}`,
      });
    }
  }

  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  const status: AdminBotStatus =
    criticalCount > 0 ? "critical" : warningCount > 0 ? "warning" : "ok";

  const summary =
    status === "ok"
      ? `SEO valide : sitemap (${urlCount} URLs), robots.txt et vérification Google Search Console prêts.`
      : `${criticalCount} erreur(s) et ${warningCount} avertissement(s) SEO détecté(s).`;

  return {
    status,
    summary,
    metrics: {
      "URLs Sitemap": urlCount,
      Sitemap: sitemapValid ? "Valide" : "Invalide",
      "robots.txt": robotsValid ? "Valide" : "À corriger",
      "Google GSC": googleValid ? "Vérifié" : "Manquant",
    },
    findings,
  };
}

export interface WatchdogServiceSample {
  key: string;
  name: string;
  ok: boolean;
  status: number;
  latency: number;
  configured?: boolean;
  error?: string;
}

export function evaluateApiWatchdogServices(
  services: WatchdogServiceSample[],
  database: WatchdogServiceSample,
  aiProviders: string[],
): Pick<AdminBotReport, "status" | "summary" | "metrics" | "findings"> {
  const findings: AdminBotFinding[] = [];
  const allProbes = [...services, database];
  let onlineCount = 0;
  let slowCount = 0;
  let offlineCount = 0;
  let totalLatency = 0;

  for (const svc of allProbes) {
    totalLatency += svc.latency;
    if (svc.configured === false) {
      findings.push({
        id: `wd_unconf_${svc.key}`,
        severity: "warning",
        title: `${svc.name} non configuré`,
        detail: "Service désactivé faute de variables d'environnement sur cet hôte.",
        target: svc.name,
      });
      continue;
    }

    if (!svc.ok) {
      offlineCount += 1;
      findings.push({
        id: `wd_down_${svc.key}`,
        severity:
          svc.key === "anilist" || svc.key === "heiwastream" || svc.key === "database"
            ? "critical"
            : "warning",
        title: `${svc.name} indisponible`,
        detail: svc.error
          ? `Erreur : ${svc.error} (HTTP ${svc.status}, ${svc.latency} ms)`
          : `Réponse HTTP ${svc.status} en ${svc.latency} ms`,
        target: svc.name,
        meta: `${svc.latency} ms`,
      });
    } else {
      onlineCount += 1;
      if (svc.latency >= 1500) {
        slowCount += 1;
        findings.push({
          id: `wd_slow_${svc.key}`,
          severity: "warning",
          title: `Latence élevée sur ${svc.name} (${svc.latency} ms)`,
          detail: "Temps de réponse supérieur au seuil de 1 500 ms — risque de ralentissement.",
          target: svc.name,
          meta: `${svc.latency} ms`,
        });
      }
    }
  }

  if (aiProviders.length === 0) {
    findings.push({
      id: "wd_ai_none",
      severity: "warning",
      title: "Aucun fournisseur IA configuré",
      detail: "Ni GROQ_API_KEY ni NVIDIA_API_KEY ne sont disponibles sur le serveur.",
      target: "Passerelle IA",
    });
  }

  const avgLatency = allProbes.length > 0 ? Math.round(totalLatency / allProbes.length) : 0;
  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;

  const status: AdminBotStatus =
    criticalCount > 0 ? "critical" : warningCount > 0 ? "warning" : "ok";

  const summary =
    offlineCount > 0
      ? `${offlineCount} service(s) hors ligne · ${onlineCount}/${allProbes.length} opérationnels (moy. ${avgLatency} ms).`
      : slowCount > 0
        ? `Tous les services répondent, mais ${slowCount} dépasse(nt) 1 500 ms (moy. ${avgLatency} ms).`
        : `${onlineCount}/${allProbes.length} services en ligne · latence moyenne ${avgLatency} ms.`;

  return {
    status,
    summary,
    metrics: {
      "Services OK": `${onlineCount}/${allProbes.length}`,
      "Hors ligne": offlineCount,
      "Lents (>1.5s)": slowCount,
      "Latence moy.": `${avgLatency} ms`,
      "Fournisseurs IA": aiProviders.length > 0 ? aiProviders.join(", ").toUpperCase() : "Aucun",
    },
    findings,
  };
}
