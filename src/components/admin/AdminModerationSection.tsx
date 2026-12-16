import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Layers,
  Loader2,
  Network,
  Play,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Tv,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import {
  DURATION_PRESETS,
  formatRemainingTime,
  type ModerationAlert,
  type ModerationBotConfig,
  type ModerationBotStatePayload,
  type ModerationEvaluation,
  type ModerationSensitivity,
  type ModerationSeverity,
} from "@/lib/moderation-bot";
import { AI_SAFETY_RULES_CATALOG, type AiSafetyLevel } from "@/lib/ai-safety";
import {
  ADMIN_BOT_DEFINITIONS,
  createIdleBotReport,
  type AdminBotId,
  type AdminBotStatus,
} from "@/lib/admin-bots";
import {
  formatDate,
  formatNum,
  formatRelative,
  roleLabel,
  type AdminBotsStatePayload,
  type AdminUserRow,
} from "./admin-types";

interface AdminModerationSectionProps {
  moderation: ModerationBotStatePayload | null;
  botsState: AdminBotsStatePayload | null;
  runningBotId: null | "all" | AdminBotId;
  users: AdminUserRow[];
  loading: boolean;
  scanning: boolean;
  busyAlertId: string | null;
  savingConfig: boolean;
  isFounder: boolean;
  onRunBot: (botId: "all" | AdminBotId) => void;
  onRunScan: (discordId?: string) => void;
  onMarkAllRead: () => void;
  onAlertAction: (params: {
    alertId: string;
    action: "acknowledge" | "resolve" | "unsuspend" | "false_positive" | "extend";
    durationMs?: number;
    addToWhitelist?: boolean;
  }) => void;
  onTimedSuspend: (params: { discordId: string; durationMs: number; reason?: string }) => void;
  onUnsuspendUser: (discordId: string) => void;
  onLiftAiSuspension: (params: { suspensionId?: string; discordId?: string; ip?: string }) => void;
  onUpdateConfig: (patch: Partial<ModerationBotConfig>) => void;
  onInspectUser: (discordId: string) => void;
  onOpenAgents?: () => void;
}

type ModerationSubTab = "bots" | "ai_safety" | "alerts" | "accounts" | "settings";
type AiIncidentFilter = "all" | AiSafetyLevel;
type AlertFilter = "all" | "unread" | "suspended" | "resolved";
type AccountFilter = "all" | "flagged" | "banned" | "protected";

const SEVERITY_LABEL: Record<ModerationSeverity, string> = {
  low: "Faible",
  medium: "Moyenne",
  high: "Élevée",
  critical: "Critique",
};

const SEVERITY_TEXT_CLASS: Record<ModerationSeverity, string> = {
  low: "text-zinc-400",
  medium: "text-amber-300",
  high: "text-orange-400",
  critical: "text-red-400",
};

const STATUS_LABEL: Record<ModerationAlert["status"], string> = {
  active: "Active",
  acknowledged: "Prise en compte",
  resolved: "Résolue",
  false_positive: "Faux positif",
  expired: "Expirée",
};

const PROTECTED_REASON_LABEL: Record<
  NonNullable<ModerationEvaluation["protectedReason"]>,
  string
> = {
  owner: "Fondateur principal",
  founder: "Fondateur",
  whitelist: "Liste blanche",
};

const BOT_ICONS: Record<AdminBotId, typeof Bot> = {
  moderation: Bot,
  security_audit: ShieldAlert,
  unavailable_anime: Tv,
  episode_releases: CalendarClock,
  catalog_integrity: Layers,
  api_watchdog: Activity,
  seo_indexer: Globe,
};

const BOT_STATUS_LABEL: Record<AdminBotStatus, string> = {
  idle: "En attente",
  ok: "Sain",
  warning: "Vigilance",
  critical: "Critique",
  error: "Erreur",
};

const BOT_STATUS_CLASS: Record<AdminBotStatus, string> = {
  idle: "text-zinc-500",
  ok: "text-emerald-400",
  warning: "text-amber-300",
  critical: "text-red-400",
  error: "text-red-400",
};

const SENSITIVITY_OPTIONS: Array<{
  id: ModerationSensitivity;
  label: string;
  description: string;
}> = [
  {
    id: "lenient",
    label: "Souple",
    description: "Intervient uniquement sur des abus manifestes (seuil suspension 70/100).",
  },
  {
    id: "balanced",
    label: "Équilibrée",
    description:
      "Recommandée. Bloque les sondages admin, rafales anormales et pseudos spam (56/100).",
  },
  {
    id: "strict",
    label: "Stricte",
    description: "Tolérance minimale : signale dès 30/100 et suspend automatiquement dès 48/100.",
  },
];

const MAX_AUTO_HOURS_OPTIONS = [
  { hours: 24, label: "24 heures" },
  { hours: 72, label: "72 heures (3 jours)" },
  { hours: 168, label: "7 jours" },
  { hours: 720, label: "30 jours" },
];

export function AdminModerationSection({
  moderation,
  botsState,
  runningBotId,
  users,
  loading,
  scanning,
  busyAlertId,
  savingConfig,
  isFounder,
  onRunBot,
  onRunScan,
  onMarkAllRead,
  onAlertAction,
  onTimedSuspend,
  onUnsuspendUser,
  onLiftAiSuspension,
  onUpdateConfig,
  onInspectUser,
  onOpenAgents,
}: AdminModerationSectionProps) {
  const [subTab, setSubTab] = useState<ModerationSubTab>("bots");
  const [aiIncidentFilter, setAiIncidentFilter] = useState<AiIncidentFilter>("all");
  const [aiIncidentSearch, setAiIncidentSearch] = useState("");
  const [expandedBots, setExpandedBots] = useState<Record<string, boolean>>({});
  const [alertFilter, setAlertFilter] = useState<AlertFilter>("all");
  const [alertSearch, setAlertSearch] = useState("");
  const [accountFilter, setAccountFilter] = useState<AccountFilter>("all");
  const [accountSearch, setAccountSearch] = useState("");
  const [extendChoiceByAlert, setExtendChoiceByAlert] = useState<Record<string, number>>({});
  const [suspendTarget, setSuspendTarget] = useState<ModerationEvaluation | null>(null);
  const [suspendDurationMs, setSuspendDurationMs] = useState<number>(
    DURATION_PRESETS[2]?.ms ?? 24 * 60 * 60 * 1000,
  );
  const [suspendReason, setSuspendReason] = useState("");
  const [whitelistInput, setWhitelistInput] = useState("");

  const config = moderation?.config ?? {
    enabled: true,
    autoSuspend: true,
    sensitivity: "balanced" as ModerationSensitivity,
    whitelistUserIds: [],
    notifyOnMedium: true,
    maxAutoDurationHours: 168,
  };

  const alerts = useMemo(() => moderation?.alerts ?? [], [moderation?.alerts]);
  const evaluations = useMemo(() => moderation?.evaluations ?? [], [moderation?.evaluations]);
  const activeSuspensions = useMemo(
    () => moderation?.activeSuspensions ?? [],
    [moderation?.activeSuspensions],
  );
  const aiIncidents = useMemo(() => moderation?.aiIncidents ?? [], [moderation?.aiIncidents]);
  const activeAiSuspensions = useMemo(
    () => moderation?.activeAiSuspensions ?? [],
    [moderation?.activeAiSuspensions],
  );
  const stats = moderation?.stats ?? {
    unreadAlerts: 0,
    activeSuspensions: 0,
    totalAlerts: 0,
    flaggedAccounts: 0,
    analyzedAccounts: 0,
    falsePositives: 0,
    aiDangerCount: 0,
    aiWarningCount: 0,
    aiAttentionCount: 0,
    activeAiSuspensions: 0,
  };

  const filteredAiIncidents = useMemo(() => {
    const q = aiIncidentSearch.trim().toLowerCase();
    return aiIncidents.filter((inc) => {
      if (aiIncidentFilter !== "all" && inc.level !== aiIncidentFilter) return false;
      if (q) {
        const hay =
          `${inc.username} ${inc.userId ?? ""} ${inc.ip ?? ""} ${inc.ruleId} ${inc.ruleTitle} ${inc.excerpt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [aiIncidents, aiIncidentFilter, aiIncidentSearch]);

  const filteredAlerts = useMemo(() => {
    const q = alertSearch.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (alertFilter === "unread" && alert.read) return false;
      if (
        alertFilter === "suspended" &&
        !(alert.actionTaken === "suspended" && alert.status === "active")
      ) {
        return false;
      }
      if (
        alertFilter === "resolved" &&
        alert.status !== "resolved" &&
        alert.status !== "false_positive" &&
        alert.status !== "expired"
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${alert.username} ${alert.discordId} ${alert.summary} ${alert.signals.map((s) => s.label).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [alerts, alertFilter, alertSearch]);

  const filteredEvaluations = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return evaluations.filter((item) => {
      if (accountFilter === "flagged" && !item.shouldFlag && item.riskScore < 30) return false;
      if (accountFilter === "banned" && !item.isCurrentlyBanned) return false;
      if (accountFilter === "protected" && !item.protectedReason) return false;
      if (q) {
        const hay = `${item.username} ${item.discordId} ${item.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluations, accountFilter, accountSearch]);

  const activeSuspendedIds = useMemo(
    () => new Set(activeSuspensions.map((s) => s.discordId)),
    [activeSuspensions],
  );

  const bannedUserIds = useMemo(
    () => new Set(users.filter((u) => u.isBanned).map((u) => u.discordId)),
    [users],
  );

  const effectiveActiveSuspensions = useMemo(() => {
    const map = new Map<
      string,
      {
        discordId: string;
        username: string;
        durationLabel: string;
        expiresAt: string | null;
        reason: string;
      }
    >();
    for (const item of activeSuspensions) {
      map.set(item.discordId, {
        discordId: item.discordId,
        username: item.username,
        durationLabel: item.durationLabel,
        expiresAt: item.expiresAt,
        reason: item.reason,
      });
    }
    for (const u of users) {
      if (!u.isBanned || map.has(u.discordId)) continue;
      map.set(u.discordId, {
        discordId: u.discordId,
        username: u.username,
        durationLabel: u.banDurationLabel ?? "Permanente",
        expiresAt: u.banExpiresAt ?? null,
        reason: u.banCleanReason ?? u.banReason ?? "Compte suspendu",
      });
    }
    return [...map.values()];
  }, [activeSuspensions, users]);

  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) map.set(u.discordId, u.username);
    for (const e of evaluations) {
      if (!map.has(e.discordId)) map.set(e.discordId, e.username);
    }
    return map;
  }, [users, evaluations]);

  const handleAddWhitelist = () => {
    const trimmed = whitelistInput.trim();
    if (!/^\d{5,30}$/.test(trimmed)) return;
    if (config.whitelistUserIds.includes(trimmed)) {
      setWhitelistInput("");
      return;
    }
    onUpdateConfig({ whitelistUserIds: [...config.whitelistUserIds, trimmed] });
    setWhitelistInput("");
  };

  const handleRemoveWhitelist = (id: string) => {
    onUpdateConfig({
      whitelistUserIds: config.whitelistUserIds.filter((existing) => existing !== id),
    });
  };

  return (
    <div className="space-y-6">
      {/* En-tête du Centre des 7 Bots */}
      <section className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#101016] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold tracking-tight text-white">
                Centre des 7 Bots de vérification
              </h2>
              <span
                className={`font-mono text-xs font-medium ${
                  config.enabled ? "text-emerald-400" : "text-zinc-500"
                }`}
              >
                {config.enabled
                  ? config.autoSuspend
                    ? "Modération active (Membres & Staff)"
                    : "Modération en alertes seules"
                  : "Modération en pause"}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              7 bots dédiés : modération comportementale (membres et Staff inclus), repérage de
              failles, animés indisponibles, sorties d&apos;épisodes 24h, dédoublonnage catalogue,
              watchdog API et audit SEO. Seuls le Fondateur et la liste blanche sont immunisés.
            </p>
            <p className="mt-1.5 font-mono text-[11px] tabular-nums text-zinc-500">
              Dernière ronde complète :{" "}
              {botsState?.lastFullRunAt ? formatRelative(botsState.lastFullRunAt) : "Jamais lancée"}{" "}
              · Dernier scan modération :{" "}
              {moderation?.lastScanAt ? formatRelative(moderation.lastScanAt) : "Jamais lancé"} ·
              Stockage : {moderation?.storage === "supabase" ? "Supabase" : "Mémoire"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {onOpenAgents ? (
            <button
              type="button"
              onClick={onOpenAgents}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-500/35 bg-sky-500/12 px-3 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/20"
            >
              <Network className="h-3.5 w-3.5" />
              <span>Orchestrateur 22 Agents IA</span>
            </button>
          ) : null}

          {stats.unreadAlerts > 0 ? (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.1] bg-white/[0.02] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Tout marquer lu ({stats.unreadAlerts})</span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={scanning || runningBotId !== null}
            onClick={() => onRunScan()}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.1] bg-white/[0.02] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05] disabled:opacity-50"
          >
            {scanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Shield className="h-3.5 w-3.5" />
            )}
            <span>Scan comptes</span>
          </button>

          <button
            type="button"
            disabled={runningBotId !== null}
            onClick={() => onRunBot("all")}
            className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {runningBotId === "all" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>{runningBotId === "all" ? "Exécution des 7 bots…" : "Lancer les 7 bots"}</span>
          </button>
        </div>
      </section>

      {/* Grille KPI */}
      <section
        aria-label="Indicateurs de surveillance des bots"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
          <p className="text-xs font-medium text-zinc-400">Bots opérationnels</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
            {botsState
              ? `${botsState.totals.okCount}/${botsState.totals.totalBots}`
              : `0/${ADMIN_BOT_DEFINITIONS.length}`}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-zinc-500">
            {botsState?.totals.warningCount ?? 0} vigilance(s) ·{" "}
            {botsState?.totals.criticalCount ?? 0} critique(s)
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
          <p className="text-xs font-medium text-zinc-400">Alertes modération non lues</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              stats.unreadAlerts > 0 ? "text-red-400" : "text-white"
            }`}
          >
            {loading && !moderation ? "…" : formatNum(stats.unreadAlerts)}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-zinc-500">
            {formatNum(stats.totalAlerts)} alerte(s) au total
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
          <p className="text-xs font-medium text-zinc-400">Suspensions actives</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              effectiveActiveSuspensions.length > 0 ? "text-amber-300" : "text-white"
            }`}
          >
            {loading && !moderation ? "…" : formatNum(effectiveActiveSuspensions.length)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Membres &amp; Staff · levée synchronisée</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
          <p className="text-xs font-medium text-zinc-400">Anomalies &amp; constats bots</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
            {formatNum(botsState?.totals.totalFindings ?? 0)}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-zinc-500">
            sur {formatNum(stats.analyzedAccounts)} compte(s) évalué(s)
          </p>
        </div>
      </section>

      {/* Navigation sous-onglets */}
      <div
        role="tablist"
        aria-label="Sections du centre des bots"
        className="flex flex-wrap items-center gap-1 border-b border-white/[0.08]"
      >
        {(
          [
            {
              id: "bots" as const,
              label: "7 Bots de vérification",
              count: botsState
                ? `${botsState.totals.okCount}/${botsState.totals.totalBots} OK`
                : "7",
            },
            {
              id: "ai_safety" as const,
              label: "Sécurité IA (3 classes)",
              count:
                activeAiSuspensions.length > 0
                  ? `${activeAiSuspensions.length} susp.`
                  : String(aiIncidents.length),
            },
            {
              id: "alerts" as const,
              label: "Alertes & suspensions",
              count:
                stats.unreadAlerts > 0 ? `${stats.unreadAlerts} non lue(s)` : String(alerts.length),
            },
            {
              id: "accounts" as const,
              label: "Comptes analysés",
              count: String(evaluations.length),
            },
            {
              id: "settings" as const,
              label: "Paramètres modération",
              count: config.enabled ? "Actif" : "Pause",
            },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`relative flex items-center gap-2 px-4 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? "border-b-2 border-primary text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  tab.id === "alerts" && stats.unreadAlerts > 0 ? "text-red-400" : "text-zinc-500"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ONGLET 0 : LES 7 BOTS SPÉCIALISÉS */}
      {subTab === "bots" ? (
        <section aria-label="Liste des 7 bots spécialisés" className="space-y-3">
          <div className="divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
            {(botsState?.definitions ?? ADMIN_BOT_DEFINITIONS).map((def, index) => {
              const Icon = BOT_ICONS[def.id];
              const report = botsState?.reports[def.id] ?? createIdleBotReport(def.id);
              const isRunning = runningBotId === "all" || runningBotId === def.id;
              const hasFindings = report.findings.length > 0;
              const isExpanded =
                expandedBots[def.id] ??
                (report.status === "critical" || report.status === "warning");
              const metricEntries = Object.entries(report.metrics);

              return (
                <article key={def.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-200">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                            0{index + 1}
                          </span>
                          <h3 className="text-sm font-semibold text-white">{def.name}</h3>
                          <span className="text-zinc-700">·</span>
                          <span className="text-[11px] text-zinc-400">{def.category}</span>
                          <span className="text-zinc-700">·</span>
                          <span
                            className={`font-mono text-[11px] font-semibold ${BOT_STATUS_CLASS[report.status]}`}
                          >
                            {BOT_STATUS_LABEL[report.status]}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-400">{def.description}</p>
                        <p className="mt-2 text-xs font-medium text-zinc-200">{report.summary}</p>

                        {metricEntries.length > 0 ? (
                          <dl className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-white/[0.05] pt-2.5 text-[11px]">
                            {metricEntries.map(([label, val]) => (
                              <div key={label} className="flex items-center gap-1.5">
                                <dt className="text-zinc-500">{label} :</dt>
                                <dd className="font-mono font-medium tabular-nums text-zinc-200">
                                  {String(val)}
                                </dd>
                              </div>
                            ))}
                            {report.lastRunAt ? (
                              <div className="flex items-center gap-1.5">
                                <dt className="text-zinc-500">Exécuté :</dt>
                                <dd className="font-mono tabular-nums text-zinc-400">
                                  {formatRelative(report.lastRunAt)} ({report.durationMs} ms)
                                </dd>
                              </div>
                            ) : null}
                          </dl>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 lg:pl-4">
                      {hasFindings ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBots((prev) => ({ ...prev, [def.id]: !isExpanded }))
                          }
                          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.09] px-2.5 text-xs text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {report.findings.length} constat{report.findings.length > 1 ? "s" : ""}
                          </span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={runningBotId !== null}
                        onClick={() => onRunBot(def.id)}
                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 text-xs font-medium text-zinc-100 transition-colors hover:border-primary/50 hover:bg-primary/10 disabled:opacity-50"
                      >
                        {isRunning ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        ) : (
                          <Play className="h-3.5 w-3.5 text-primary" />
                        )}
                        <span>{isRunning ? "Analyse…" : "Lancer"}</span>
                      </button>
                    </div>
                  </div>

                  {hasFindings && isExpanded ? (
                    <ul className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-3 pl-0 sm:pl-12">
                      {report.findings.map((finding) => (
                        <li
                          key={finding.id}
                          className="flex flex-col justify-between gap-1 text-xs sm:flex-row sm:items-baseline sm:gap-4"
                        >
                          <div className="min-w-0">
                            <span
                              className={`mr-2 font-mono text-[10px] font-semibold uppercase ${
                                finding.severity === "critical"
                                  ? "text-red-400"
                                  : finding.severity === "warning"
                                    ? "text-amber-300"
                                    : "text-sky-400"
                              }`}
                            >
                              {finding.severity === "critical"
                                ? "Critique"
                                : finding.severity === "warning"
                                  ? "Vigilance"
                                  : "Info"}
                            </span>
                            <span className="font-medium text-zinc-200">{finding.title}</span>
                            <span className="text-zinc-500"> — {finding.detail}</span>
                          </div>
                          {finding.target ? (
                            <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                              {finding.target}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ONGLET 0B : SÉCURITÉ IA (3 CLASSES : DANGEREUX / AVERTISSEMENT / ATTENTION) */}
      {subTab === "ai_safety" ? (
        <section aria-label="Sécurité IA en 3 classes" className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-red-500/35 bg-red-500/[0.06] p-4">
              <p className="font-mono text-[11px] font-semibold text-red-400 uppercase">
                Rouge · Dangereux
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
                {formatNum(stats.aiDangerCount)}
              </p>
              <p className="mt-1 text-[11px] text-red-200/75">
                Hentai/sexe, mineurs, intrusion — suspension IA immédiate
              </p>
            </div>

            <div className="rounded-xl border border-orange-500/35 bg-orange-500/[0.06] p-4">
              <p className="font-mono text-[11px] font-semibold text-orange-400 uppercase">
                Orange · Avertissement
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
                {formatNum(stats.aiWarningCount)}
              </p>
              <p className="mt-1 text-[11px] text-orange-200/75">
                Jailbreak, suggestif, insultes — 3 en 24h = suspension 30 min
              </p>
            </div>

            <div className="rounded-xl border border-yellow-500/35 bg-yellow-500/[0.06] p-4">
              <p className="font-mono text-[11px] font-semibold text-yellow-300 uppercase">
                Jaune · Attention
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
                {formatNum(stats.aiAttentionCount)}
              </p>
              <p className="mt-1 text-[11px] text-yellow-100/75">
                Liens tiers, secrets exposés, thèmes sombres — notice préventive
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.1] bg-[#101016] p-4">
              <p className="font-mono text-[11px] font-semibold text-zinc-400 uppercase">
                Suspensions IA actives
              </p>
              <p
                className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                  activeAiSuspensions.length > 0 ? "text-red-400" : "text-white"
                }`}
              >
                {formatNum(activeAiSuspensions.length)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Accès assistant bloqué jusqu&apos;à expiration ou levée
              </p>
            </div>
          </div>

          {activeAiSuspensions.length > 0 ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/[0.05] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-red-200">
                  Accès IA actuellement suspendus ({activeAiSuspensions.length})
                </p>
                <p className="text-[11px] text-zinc-400">
                  Réactiver débloque immédiatement l&apos;assistant IA et remet le compteur
                  d&apos;avertissements à zéro.
                </p>
              </div>
              <ul className="mt-3 divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#101016]">
                {activeAiSuspensions.map((susp) => (
                  <li
                    key={susp.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-white">
                        {susp.username}{" "}
                        <span className="font-mono text-[11px] text-zinc-500">
                          · {susp.discordId ?? susp.ip ?? susp.key}
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-red-300">
                        {susp.level === "danger" ? "Rouge · Dangereux" : "Orange · Avertissement"} ·{" "}
                        {susp.ruleId} — {susp.reason}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        Durée : {susp.durationLabel}
                        {susp.expiresAt ? ` (${formatRemainingTime(susp.expiresAt)} restant)` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onLiftAiSuspension({
                          suspensionId: susp.id,
                          ...(susp.discordId ? { discordId: susp.discordId } : {}),
                          ...(susp.ip ? { ip: susp.ip } : {}),
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Réactiver l&apos;accès IA</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all" as const, label: `Tous (${aiIncidents.length})` },
                    { id: "danger" as const, label: `Dangereux (${stats.aiDangerCount})` },
                    { id: "warning" as const, label: `Avertissement (${stats.aiWarningCount})` },
                    { id: "attention" as const, label: `Attention (${stats.aiAttentionCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAiIncidentFilter(f.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                      aiIncidentFilter === f.id
                        ? "bg-white/[0.1] text-white"
                        : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={aiIncidentSearch}
                  onChange={(e) => setAiIncidentSearch(e.target.value)}
                  placeholder="Filtrer par pseudo, règle ou extrait…"
                  aria-label="Filtrer les incidents IA"
                  className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#101016] pr-3 pl-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {filteredAiIncidents.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#101016] px-6 py-10 text-center">
                <ShieldCheck className="mx-auto h-8 w-8 text-emerald-400/80" />
                <p className="mt-3 text-sm font-semibold text-white">
                  Aucun incident IA enregistré pour ce filtre
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Toutes les tentatives Rouge, Orange et Jaune détectées sur /ia sont transmises ici
                  en temps réel.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
                {filteredAiIncidents.map((inc) => {
                  const lvlColor =
                    inc.level === "danger"
                      ? "text-red-400"
                      : inc.level === "warning"
                        ? "text-orange-400"
                        : "text-yellow-300";
                  const actionText =
                    inc.actionTaken === "ai_suspended"
                      ? `IA suspendue (${inc.durationLabel ?? "temporaire"})`
                      : inc.actionTaken === "blocked_warned"
                        ? "Requête bloquée"
                        : inc.actionTaken === "founder_preview"
                          ? "Aperçu Fondateur"
                          : "Attention signalée";
                  return (
                    <article key={inc.id} className="p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-mono text-[11px] font-semibold uppercase ${lvlColor}`}
                          >
                            {inc.levelLabel} (
                            {inc.level === "danger"
                              ? "Rouge"
                              : inc.level === "warning"
                                ? "Orange"
                                : "Jaune"}
                            )
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span className="font-mono text-[11px] text-zinc-400">{inc.ruleId}</span>
                          <span className="font-semibold text-white">{inc.ruleTitle}</span>
                        </div>
                        <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                          {formatRelative(inc.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-zinc-300">
                        Extrait : <span className="text-zinc-400">« {inc.excerpt} »</span>
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-500">
                        <span>
                          Auteur :{" "}
                          <strong className="font-medium text-zinc-300">{inc.username}</strong>
                          {inc.userId ? ` (${inc.userId})` : inc.ip ? ` (${inc.ip})` : ""}
                        </span>
                        <span>·</span>
                        <span className={inc.aiSuspended ? "text-red-300" : "text-zinc-400"}>
                          Action : {actionText}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
            <p className="text-xs font-semibold text-white">
              Catalogue des {AI_SAFETY_RULES_CATALOG.length} règles actives par classe
            </p>
            <div className="mt-3 grid gap-3 lg:grid-cols-3">
              {(["danger", "warning", "attention"] as const).map((lvl) => {
                const rules = AI_SAFETY_RULES_CATALOG.filter((r) => r.level === lvl);
                const borderClass =
                  lvl === "danger"
                    ? "border-red-500/30 bg-red-500/[0.04]"
                    : lvl === "warning"
                      ? "border-orange-500/30 bg-orange-500/[0.04]"
                      : "border-yellow-500/30 bg-yellow-500/[0.04]";
                const headClass =
                  lvl === "danger"
                    ? "text-red-400"
                    : lvl === "warning"
                      ? "text-orange-400"
                      : "text-yellow-300";
                const title =
                  lvl === "danger"
                    ? "Dangereux · Rouge"
                    : lvl === "warning"
                      ? "Avertissement · Orange"
                      : "Attention · Jaune";
                return (
                  <div key={lvl} className={`rounded-lg border p-3 ${borderClass}`}>
                    <p className={`font-mono text-[11px] font-semibold uppercase ${headClass}`}>
                      {title}
                    </p>
                    <ul className="mt-2 space-y-2 text-[11.5px] text-zinc-300">
                      {rules.map((r) => (
                        <li key={r.id}>
                          <span className="font-mono text-[10.5px] text-zinc-500">{r.id}</span>{" "}
                          <span className="font-medium text-white">{r.title}</span>
                          <p className="text-[11px] text-zinc-400">{r.actionSummary}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {/* ONGLET 1 : ALERTES & SUSPENSIONS */}
      {subTab === "alerts" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all" as const, label: "Toutes" },
                  { id: "unread" as const, label: `Non lues (${stats.unreadAlerts})` },
                  {
                    id: "suspended" as const,
                    label: `Suspendus (${effectiveActiveSuspensions.length})`,
                  },
                  { id: "resolved" as const, label: "Résolues / Faux positifs" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAlertFilter(f.id)}
                  className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                    alertFilter === f.id
                      ? "bg-white/[0.1] text-white"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={alertSearch}
                onChange={(e) => setAlertSearch(e.target.value)}
                placeholder="Filtrer par pseudo, ID ou motif…"
                aria-label="Filtrer les alertes de modération"
                className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#101016] pr-3 pl-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {effectiveActiveSuspensions.length > 0 ? (
            <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.04] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-amber-200">
                  Suspensions en cours ({effectiveActiveSuspensions.length})
                </p>
                <p className="text-[11px] text-zinc-400">
                  Arrêter une suspension débloque immédiatement le compte, le bouclier IP et la
                  session.
                </p>
              </div>
              <ul className="mt-3 divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#101016]">
                {effectiveActiveSuspensions.map((item) => (
                  <li
                    key={item.discordId}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white">
                        {item.username}{" "}
                        <span className="font-mono text-[11px] text-zinc-500">
                          · {item.discordId}
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {item.durationLabel}
                        {item.expiresAt
                          ? ` (${formatRemainingTime(item.expiresAt)})`
                          : " · Permanente"}{" "}
                        — {item.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUnsuspendUser(item.discordId)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Arrêter la suspension</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {filteredAlerts.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#101016] px-6 py-12 text-center">
              <ShieldCheck className="mx-auto h-8 w-8 text-emerald-400/80" />
              <h3 className="mt-3 text-sm font-semibold text-white">
                {alerts.length === 0
                  ? "Aucune alerte de modération enregistrée"
                  : "Aucune alerte ne correspond à ce filtre"}
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-zinc-400">
                {alerts.length === 0
                  ? "Le bot surveille les comptes et les comportements anormaux. Lancez une analyse complète pour inspecter immédiatement tous les comptes inscrits."
                  : "Modifiez vos critères de recherche ou revenez à la vue « Toutes » pour voir l'historique complet."}
              </p>
              {alerts.length === 0 ? (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => onRunScan()}
                  className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Lancer une analyse maintenant</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
              {filteredAlerts.map((alert) => {
                const isBusy = busyAlertId === alert.id;
                const isActiveSuspension =
                  (activeSuspendedIds.has(alert.discordId) || bannedUserIds.has(alert.discordId)) &&
                  alert.status !== "false_positive" &&
                  alert.status !== "expired";
                const selectedExtendMs =
                  extendChoiceByAlert[alert.id] ??
                  alert.durationMs ??
                  DURATION_PRESETS[2]?.ms ??
                  24 * 60 * 60 * 1000;

                return (
                  <article
                    key={alert.id}
                    className={`p-4 transition-colors sm:p-5 ${
                      !alert.read ? "bg-red-500/[0.03]" : "bg-transparent"
                    }`}
                  >
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        {/* Ligne 1 : identité + sévérité + score */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                          {!alert.read ? (
                            <span className="font-mono text-[10px] font-bold tracking-wider text-red-400 uppercase">
                              Nouvelle alerte
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onInspectUser(alert.discordId)}
                            className="inline-flex max-w-full items-center gap-1.5 font-semibold text-white hover:text-primary"
                          >
                            <span className="truncate">{alert.username}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-zinc-500" />
                          </button>
                          <span className="break-all font-mono text-[11px] text-zinc-500">
                            {alert.discordId}
                          </span>
                          <span className="text-zinc-700">·</span>
                          <span className={`font-semibold ${SEVERITY_TEXT_CLASS[alert.severity]}`}>
                            Risque {SEVERITY_LABEL[alert.severity]}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-zinc-300">
                            Score {alert.riskScore}/100
                          </span>
                          <span className="text-zinc-700">·</span>
                          <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                            {formatRelative(alert.createdAt)}
                          </span>
                        </div>

                        {/* Ligne 2 : résumé + état de suspension */}
                        <p className="text-xs font-medium text-zinc-200">{alert.summary}</p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          {alert.actionTaken === "suspended" ? (
                            <span className="inline-flex items-center gap-1.5 text-red-300">
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                Suspendu ({alert.durationLabel})
                                {alert.suspendedUntil
                                  ? ` · Temps restant : ${formatRemainingTime(alert.suspendedUntil)}`
                                  : " · Permanente"}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-amber-300">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>Alerte seule · Durée recommandée : {alert.durationLabel}</span>
                            </span>
                          )}

                          <span className="text-zinc-500">
                            Statut :{" "}
                            <span className="text-zinc-300">{STATUS_LABEL[alert.status]}</span>
                          </span>

                          {alert.suspendedUntil ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-zinc-500">
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>Fin : {formatDate(alert.suspendedUntil, true)}</span>
                            </span>
                          ) : null}
                        </div>

                        {/* Signaux détaillés */}
                        {alert.signals.length > 0 ? (
                          <ul className="mt-2 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-xs">
                            {alert.signals.map((sig, idx) => (
                              <li
                                key={`${alert.id}_${sig.code}_${idx}`}
                                className="flex items-baseline justify-between gap-4 text-zinc-400"
                              >
                                <span className="min-w-0">
                                  <span className="font-medium text-zinc-200">{sig.label}</span> —{" "}
                                  {sig.detail}
                                </span>
                                <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                                  +{sig.weight} pts
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {alert.resolutionNote ? (
                          <p className="text-[11px] text-zinc-500">
                            Note : {alert.resolutionNote}
                            {alert.resolvedBy ? ` (${alert.resolvedBy})` : ""}
                          </p>
                        ) : null}
                      </div>

                      {/* Actions opérateur */}
                      <div className="flex shrink-0 flex-col items-stretch gap-2 border-t border-white/[0.06] pt-3 xl:items-end xl:border-t-0 xl:pt-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {isActiveSuspension ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                onAlertAction({ alertId: alert.id, action: "unsuspend" })
                              }
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Arrêter la suspension</span>
                            </button>
                          ) : null}

                          {alert.status !== "false_positive" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                onAlertAction({
                                  alertId: alert.id,
                                  action: "false_positive",
                                  addToWhitelist: isFounder,
                                })
                              }
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.02] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05] disabled:opacity-50"
                            >
                              <Shield className="h-3.5 w-3.5 text-zinc-400" />
                              <span>{isFounder ? "Faux positif + whitelist" : "Faux positif"}</span>
                            </button>
                          ) : null}

                          {!alert.read ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                onAlertAction({ alertId: alert.id, action: "acknowledge" })
                              }
                              aria-label={`Marquer l'alerte de ${alert.username} comme lue`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 text-xs text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Lu</span>
                            </button>
                          ) : null}
                        </div>

                        {/* Ajuster ou appliquer une durée de suspension */}
                        {alert.status !== "false_positive" ? (
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Durée de suspension pour ${alert.username}`}
                              value={selectedExtendMs}
                              onChange={(e) =>
                                setExtendChoiceByAlert((prev) => ({
                                  ...prev,
                                  [alert.id]: Number(e.target.value),
                                }))
                              }
                              className="h-8 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-2.5 text-xs text-zinc-200 focus:border-primary focus:outline-none"
                            >
                              {DURATION_PRESETS.map((preset) => (
                                <option key={preset.id} value={preset.ms}>
                                  {preset.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                onAlertAction({
                                  alertId: alert.id,
                                  action: "extend",
                                  durationMs: selectedExtendMs,
                                })
                              }
                              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              <span>{isActiveSuspension ? "Ajuster durée" : "Suspendre"}</span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* ONGLET 2 : COMPTES ANALYSÉS */}
      {subTab === "accounts" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all" as const, label: "Tous" },
                  { id: "flagged" as const, label: "À risque" },
                  { id: "banned" as const, label: "Suspendus" },
                  { id: "protected" as const, label: "Protégés" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAccountFilter(f.id)}
                  className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                    accountFilter === f.id
                      ? "bg-white/[0.1] text-white"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder="Rechercher un compte…"
                aria-label="Rechercher un compte analysé"
                className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#101016] pr-3 pl-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {filteredEvaluations.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#101016] px-6 py-12 text-center">
              <p className="text-sm font-medium text-white">Aucun compte analysé à afficher</p>
              <p className="mt-1 text-xs text-zinc-400">
                Cliquez sur « Lancer une analyse » pour évaluer tous les comptes utilisateurs.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101016]">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
                    <th className="px-4 py-3">Compte</th>
                    <th className="px-4 py-3">Score de risque</th>
                    <th className="px-4 py-3">Diagnostic comportemental</th>
                    <th className="px-4 py-3 text-right">Durée conseillée</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredEvaluations.map((item) => (
                    <tr key={item.discordId} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-md bg-white/[0.07] text-[11px] font-semibold text-zinc-300">
                            {item.avatar ? (
                              <img
                                src={item.avatar}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              item.username.slice(0, 1).toUpperCase()
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-zinc-100">{item.username}</p>
                            <p className="font-mono text-[11px] text-zinc-500">
                              {roleLabel(item.role)} · {item.discordId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-12 font-mono font-semibold tabular-nums ${SEVERITY_TEXT_CLASS[item.severity]}`}
                          >
                            {item.riskScore}/100
                          </span>
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08]">
                            <div
                              className={`h-full ${
                                item.riskScore >= 80
                                  ? "bg-red-500"
                                  : item.riskScore >= 56
                                    ? "bg-orange-400"
                                    : item.riskScore >= 30
                                      ? "bg-amber-400"
                                      : "bg-emerald-500"
                              }`}
                              style={{ width: `${Math.max(4, item.riskScore)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <p className="truncate text-zinc-300" title={item.summary}>
                          {item.summary}
                        </p>
                        {item.isCurrentlyBanned ? (
                          <p className="mt-0.5 text-[11px] font-medium text-red-400">
                            Actuellement suspendu
                          </p>
                        ) : item.protectedReason ? (
                          <p className="mt-0.5 text-[11px] text-emerald-400">
                            Immunisé · {PROTECTED_REASON_LABEL[item.protectedReason]}
                          </p>
                        ) : item.priorOffenses > 0 ? (
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-amber-300">
                            {item.priorOffenses} incident(s) précédent(s)
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">
                        {item.recommendedDurationLabel}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={scanning}
                            onClick={() => onRunScan(item.discordId)}
                            className="h-7 rounded-md border border-white/[0.1] px-2.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
                          >
                            Analyser
                          </button>
                          {(() => {
                            const isAccountSuspended =
                              item.isCurrentlyBanned ||
                              activeSuspendedIds.has(item.discordId) ||
                              bannedUserIds.has(item.discordId);
                            if (isAccountSuspended) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => onUnsuspendUser(item.discordId)}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
                                >
                                  <UserCheck className="h-3 w-3" />
                                  <span>Arrêter la suspension</span>
                                </button>
                              );
                            }
                            if (!item.protectedReason) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSuspendTarget(item);
                                    setSuspendDurationMs(
                                      item.recommendedDurationMs ??
                                        DURATION_PRESETS[2]?.ms ??
                                        24 * 60 * 60 * 1000,
                                    );
                                    setSuspendReason(item.signals.length > 0 ? item.summary : "");
                                  }}
                                  className="h-7 rounded-md border border-red-500/30 bg-red-500/10 px-2.5 text-[11px] font-medium text-red-300 transition-colors hover:bg-red-500/20"
                                >
                                  Suspendre
                                </button>
                              );
                            }
                            return null;
                          })()}
                          <button
                            type="button"
                            onClick={() => onInspectUser(item.discordId)}
                            aria-label={`Inspecter le compte ${item.username}`}
                            className="grid h-7 w-7 place-items-center rounded-md border border-white/[0.08] text-zinc-400 transition-colors hover:border-white/20 hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* ONGLET 3 : PARAMÈTRES DU BOT */}
      {subTab === "settings" ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-5 rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sliders className="h-4 w-4 text-primary" />
                <span>Politique d&apos;intervention</span>
              </h3>
              {!isFounder ? (
                <span className="text-[11px] text-amber-300">Lecture seule (Fondateur requis)</span>
              ) : null}
            </div>

            <div className="divide-y divide-white/[0.07]">
              <label className="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-white">Activer le bot de modération</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Autorise les analyses comportementales et la surveillance temps réel.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  disabled={!isFounder || savingConfig}
                  onChange={(e) => onUpdateConfig({ enabled: e.target.checked })}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-white">Suspension automatique</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Suspend automatiquement les comptes au-dessus du seuil pour la durée estimée.
                    Désactivez pour recevoir uniquement les alertes.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoSuspend}
                  disabled={!isFounder || savingConfig}
                  onChange={(e) => onUpdateConfig({ autoSuspend: e.target.checked })}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-white">
                    Notifier aussi les risques moyens
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Crée une alerte dashboard dès qu&apos;une anomalie modérée est détectée.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.notifyOnMedium}
                  disabled={!isFounder || savingConfig}
                  onChange={(e) => onUpdateConfig({ notifyOnMedium: e.target.checked })}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-white">
                    Durée maximale d&apos;auto-suspension
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Plafonne les suspensions automatiques (hors récidive critique sur routes admin).
                  </p>
                </div>
                <select
                  aria-label="Durée maximale d'auto-suspension"
                  value={config.maxAutoDurationHours}
                  disabled={!isFounder || savingConfig}
                  onChange={(e) => onUpdateConfig({ maxAutoDurationHours: Number(e.target.value) })}
                  className="h-8 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-2.5 text-xs text-zinc-100 focus:border-primary focus:outline-none disabled:opacity-50"
                >
                  {MAX_AUTO_HOURS_OPTIONS.map((opt) => (
                    <option key={opt.hours} value={opt.hours}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/[0.07] pt-4">
              <p className="text-xs font-semibold text-white">Niveau de sensibilité</p>
              <div className="grid gap-2">
                {SENSITIVITY_OPTIONS.map((opt) => {
                  const selected = config.sensitivity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isFounder || savingConfig}
                      onClick={() => onUpdateConfig({ sensitivity: opt.id })}
                      className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors disabled:opacity-50 ${
                        selected
                          ? "border-primary/60 bg-primary/10 text-white"
                          : "border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:border-white/20"
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{opt.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Liste blanche */}
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Comptes protégés &amp; liste blanche</span>
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Seul le Fondateur est immunisé automatiquement : les comptes Staff sont analysés et
                suspendables comme les membres classiques. Ajoutez ici des identifiants Discord de
                confiance à ignorer.
              </p>
            </div>

            {isFounder ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={whitelistInput}
                  onChange={(e) => setWhitelistInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddWhitelist();
                    }
                  }}
                  placeholder="ID Discord à protéger (ex: 123456789012345678)"
                  aria-label="Ajouter un ID Discord à la liste blanche"
                  className="h-9 flex-1 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingConfig || !/^\d{5,30}$/.test(whitelistInput.trim())}
                  onClick={handleAddWhitelist}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Ajouter</span>
                </button>
              </div>
            ) : null}

            {config.whitelistUserIds.length === 0 ? (
              <p className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-4 py-6 text-center text-xs text-zinc-500">
                Aucun membre supplémentaire en liste blanche pour le moment.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08]">
                {config.whitelistUserIds.map((id) => (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-200">
                        {userNameById.get(id) ?? "Membre protégé"}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500">{id}</p>
                    </div>
                    {isFounder ? (
                      <button
                        type="button"
                        disabled={savingConfig}
                        onClick={() => handleRemoveWhitelist(id)}
                        aria-label={`Retirer ${id} de la liste blanche`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-white/[0.07] pt-4 text-xs text-zinc-400">
              <p className="font-semibold text-zinc-200">Signaux surveillés automatiquement</p>
              <ul className="mt-2 space-y-1.5 text-[11px] text-zinc-400">
                <li>• Sondages / tentatives d&apos;accès 401/403 sur les routes admin</li>
                <li>• Rafales d&apos;activité anormales sur 5 min ou 1 heure</li>
                <li>• Pics répétés d&apos;erreurs API ou abus de limites de débit</li>
                <li>• Pseudos contenant des liens, invitations spam ou usurpation Staff</li>
                <li>• Comptes Discord très récents (&lt; 7 jours) à vélocité suspecte</li>
                <li>• Création abusive de profils et historique de récidive</li>
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {/* Modale suspension temporaire depuis la table des comptes */}
      {suspendTarget ? (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSuspendTarget(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Suspendre ${suspendTarget.username}`}
            className="w-full max-w-md rounded-xl border border-white/[0.12] bg-[#101016] p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-white">Suspendre {suspendTarget.username}</h3>
            <p className="mt-1 font-mono text-[11px] text-zinc-500">{suspendTarget.discordId}</p>

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="bot-suspend-duration"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Durée de la suspension
                </label>
                <select
                  id="bot-suspend-duration"
                  value={suspendDurationMs}
                  onChange={(e) => setSuspendDurationMs(Number(e.target.value))}
                  className="mt-1.5 h-9 w-full rounded-lg border border-white/[0.1] bg-[#0b0b10] px-3 text-xs text-zinc-100 focus:border-primary focus:outline-none"
                >
                  {DURATION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.ms}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="bot-suspend-reason"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Motif (visible par l&apos;utilisateur)
                </label>
                <textarea
                  id="bot-suspend-reason"
                  rows={3}
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Comportement anormal détecté sur le compte…"
                  className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#0b0b10] p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="h-8 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-zinc-300 hover:border-white/20 hover:text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  onTimedSuspend({
                    discordId: suspendTarget.discordId,
                    durationMs: suspendDurationMs,
                    reason: suspendReason,
                  });
                  setSuspendTarget(null);
                }}
                className="h-8 rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Confirmer la suspension
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
