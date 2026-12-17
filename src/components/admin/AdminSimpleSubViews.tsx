import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Download,
  FileCode2,
  Fingerprint,
  Globe,
  HardDrive,
  Hash,
  History,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  computeAccountFunnel,
  computeApiLatencyBenchmark,
  computeBreakdownDonut,
  computePlatformRadarData,
  computeTimelineInsights,
  computeWeekdayActivity,
  type BreakdownDimension,
} from "@/lib/admin-analytics-charts";
import { ADMIN_BOT_DEFINITIONS, type AdminBotId } from "@/lib/admin-bots";
import {
  ADMIN_DOMAINS,
  ADMIN_FEATURES,
  ADMIN_PRESETS,
  decodeDiscordSnowflake,
  diffFeatureConfigs,
  filterAdminFeatures,
  type AdminDomainId,
  type AdminFeatureValue,
  type AdminRole,
} from "@/lib/admin-features";
import {
  computeBotFleetSummary,
  computeMemoryUsage,
  computeTopAnimeBars,
  type SimpleAdminSectionId,
} from "@/lib/admin-visuals";
import {
  REASON_LABELS,
  formatDate,
  formatNum,
  formatRelative,
  formatUptime,
  roleLabel,
  type AdminBotsStatePayload,
  type AdminConfigState,
  type AdminUserDetails,
  type AdminUserRow,
  type AnalyticsPayload,
  type AuditEntry,
  type BanShieldRecord,
  type HealthPayload,
  type ModerationBotConfig,
  type ModerationBotStatePayload,
  type ModerationSensitivity,
  type ReasonType,
  type SiteActivityLogEntry,
  type SiteStatusState,
  type StatsPayload,
} from "./admin-types";
import { AreaSparkline, HorizontalMeter, RadialGauge } from "./AdminVisualPrimitives";
import { MultiAgentControlCenter } from "./MultiAgentControlCenter";

export interface AdminSimpleSubViewProps {
  section: Exclude<SimpleAdminSectionId, "essential">;
  currentUserId: string;
  isFounder: boolean;
  stats: StatsPayload | null;
  analytics: AnalyticsPayload | null;
  analyticsDays: number;
  health: HealthPayload | null;
  users: AdminUserRow[];
  banShieldRecords: BanShieldRecord[];
  selectedDetailsId: string | null;
  selectedDetails: AdminUserDetails | null;
  moderation: ModerationBotStatePayload | null;
  botsState: AdminBotsStatePayload | null;
  runningBotId: AdminBotId | "all" | null;
  siteStatus: SiteStatusState;
  configState: AdminConfigState;
  audit: AuditEntry[];
  siteLogs: SiteActivityLogEntry[];
  siteLogsSource: "supabase" | "memory";
  loading: boolean;
  savingSite: boolean;
  scanningModeration: boolean;
  busyAlertId: string | null;
  onChangeDays: (days: number) => void;
  onProbeService: (serviceKey?: string) => void;
  onRunBot: (botId?: AdminBotId) => void;
  onRunModerationScan: (discordId?: string) => void;
  onMarkAllModerationRead: () => void;
  onUpdateModerationConfig: (patch: Partial<ModerationBotConfig>) => void;
  onResolveAlert: (alertId: string, action: "resolve" | "false_positive") => void;
  onUnsuspendUser: (discordId: string) => void;
  onLiftAiSuspension: (params: { suspensionId?: string; discordId?: string; ip?: string }) => void;
  onSelectUser: (discordId: string | null) => void;
  onRequestBanUser: (user: AdminUserRow) => void;
  onRequestKickUser: (user: AdminUserRow) => void;
  onRequestRoleChange: (user: AdminUserRow, role: AdminRole) => void;
  onUnbanUser: (discordId: string) => void;
  onBanIp: (params: {
    ip?: string;
    discordId?: string;
    reason?: string;
    durationHours?: number | null;
  }) => Promise<void> | void;
  onLiftBanShield: (params: {
    recordId?: string;
    discordId?: string | null;
    ip?: string;
  }) => Promise<void> | void;
  onExportUsersCsv: (rows: AdminUserRow[]) => void;
  onExportUsersJson: (rows: AdminUserRow[]) => void;
  onChangeSiteStatus: (next: SiteStatusState) => void;
  onSaveSiteStatus: (override?: Partial<SiteStatusState>) => void;
  onUpdateConfigPatch: (patch: Record<string, AdminFeatureValue>) => void;
  onApplyPreset: (presetId: string) => void;
  onRunAction: (actionId: string) => void;
  onClearAudit: () => void;
  onClearSiteLogs: () => void;
  onRefreshSiteLogs: () => void;
  onExportAuditCsv: () => void;
  onExportSiteLogsCsv: () => void;
  onNotify: (message: string, type?: "success" | "error") => void;
}

/* ============================================================================
   1. MEMBRES, RÔLES & BOUCLIER IP (Simplifié & Complet)
   ============================================================================ */
function SimpleUsersView({
  currentUserId,
  isFounder,
  users,
  banShieldRecords,
  selectedDetailsId,
  selectedDetails,
  onSelectUser,
  onRequestBanUser,
  onRequestKickUser,
  onRequestRoleChange,
  onUnbanUser,
  onBanIp,
  onLiftBanShield,
  onExportUsersCsv,
  onExportUsersJson,
}: Pick<
  AdminSimpleSubViewProps,
  | "currentUserId"
  | "isFounder"
  | "users"
  | "banShieldRecords"
  | "selectedDetailsId"
  | "selectedDetails"
  | "onSelectUser"
  | "onRequestBanUser"
  | "onRequestKickUser"
  | "onRequestRoleChange"
  | "onUnbanUser"
  | "onBanIp"
  | "onLiftBanShield"
  | "onExportUsersCsv"
  | "onExportUsersJson"
>) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "active" | "staff" | "banned" | "ip">("all");
  const [ipInput, setIpInput] = useState("");
  const [ipReason, setIpReason] = useState("");
  const [ipDuration, setIpDuration] = useState<string>("24");
  const [submittingIp, setSubmittingIp] = useState(false);

  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (tab === "banned" && !u.isBanned) return false;
        if (tab === "staff" && u.role === "user") return false;
        if (tab === "active") {
          const ts = u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0;
          if (ts < dayAgo) return false;
        }
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          u.discordId.toLowerCase().includes(q) ||
          (u.lastWatched?.title ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
        const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
        return tb - ta;
      });
  }, [users, query, tab, dayAgo]);

  const canModerate = (target: AdminUserRow) => {
    if (target.isOwner || target.discordId === currentUserId) return false;
    if (!isFounder && target.role !== "user") return false;
    return true;
  };

  const bannedCount = users.filter((u) => u.isBanned).length;
  const staffCount = users.filter((u) => u.role !== "user").length;
  const activeCount = users.filter(
    (u) => u.lastLoginAt && new Date(u.lastLoginAt).getTime() >= dayAgo,
  ).length;

  const handleIpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIp = ipInput.trim();
    if (!cleanIp) return;
    setSubmittingIp(true);
    try {
      const hours = ipDuration === "permanent" ? null : Number(ipDuration);
      await onBanIp({
        ip: cleanIp,
        reason: ipReason.trim() || "Blocage manuel depuis le panel simplifié",
        durationHours: Number.isFinite(hours) ? hours : null,
      });
      setIpInput("");
      setIpReason("");
    } finally {
      setSubmittingIp(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-white">Membres, rôles & bouclier IP</h2>
            <p className="mt-0.5 text-sm text-zinc-400">
              Gérez les comptes, attribuez les rôles et contrôlez les blocages réseau en toute
              simplicité.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onExportUsersCsv(filtered)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 hover:border-white/20 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onExportUsersJson(filtered)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 hover:border-white/20 hover:text-white"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Filtres visuels épurés */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `Tous (${users.length})` },
              { id: "active", label: `Actifs 24 h (${activeCount})` },
              { id: "staff", label: `Équipe (${staffCount})` },
              { id: "banned", label: `Suspendus (${bannedCount})` },
              { id: "ip", label: `Bouclier IP (${banShieldRecords.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-9 rounded-xl px-3.5 text-xs font-medium transition-colors ${
                tab === item.id
                  ? "bg-white text-zinc-950"
                  : "border border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:border-white/20 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== "ip" ? (
          <>
            <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-[#090a0f] px-4 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher par pseudo, identifiant Discord ou animé…"
                className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Effacer"
                  className="text-zinc-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            {filtered.length > 0 ? (
              <ul className="mt-5 divide-y divide-white/[0.06]">
                {filtered.slice(0, 40).map((member) => {
                  const moderatable = canModerate(member);
                  const isExpanded = selectedDetailsId === member.discordId;
                  return (
                    <li key={member.discordId} className="py-3.5 first:pt-1 last:pb-0">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/[0.06] text-sm font-semibold text-zinc-200">
                            {member.avatar ? (
                              <img
                                src={member.avatar}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              member.username.slice(0, 1).toUpperCase()
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-semibold text-white">
                                {member.username}
                              </p>
                              <span
                                className={`text-xs font-medium ${
                                  member.role === "founder"
                                    ? "text-amber-300"
                                    : member.role === "staff"
                                      ? "text-primary"
                                      : "text-zinc-500"
                                }`}
                              >
                                {roleLabel(member.role)}
                              </span>
                              {member.isBanned ? (
                                <span className="text-xs font-medium text-red-400">· Suspendu</span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-zinc-500">
                              {member.profilesCount} profil{member.profilesCount > 1 ? "s" : ""} ·{" "}
                              {formatNum(member.historyCount)} ép. ·{" "}
                              {member.lastWatched?.title
                                ? `Dernier : ${member.lastWatched.title}`
                                : `Visite : ${formatRelative(member.lastLoginAt)}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectUser(isExpanded ? null : member.discordId)}
                            className={`h-8 rounded-xl border px-3 text-xs font-medium transition-colors ${
                              isExpanded
                                ? "border-primary/40 bg-primary/15 text-primary"
                                : "border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:border-white/20 hover:text-white"
                            }`}
                          >
                            {isExpanded ? "Fermer" : "Détails"}
                          </button>

                          {isFounder && moderatable ? (
                            <select
                              aria-label={`Rôle de ${member.username}`}
                              value={member.role}
                              onChange={(e) =>
                                onRequestRoleChange(member, e.target.value as AdminRole)
                              }
                              className="h-8 rounded-xl border border-white/[0.09] bg-[#090a0f] px-2.5 text-xs text-zinc-200 focus:border-primary focus:outline-none"
                            >
                              <option value="user">Membre</option>
                              <option value="staff">Staff</option>
                              <option value="founder">Fondateur</option>
                            </select>
                          ) : null}

                          {moderatable && !member.isBanned ? (
                            <button
                              type="button"
                              onClick={() => onRequestKickUser(member)}
                              title="Déconnecter sa session active"
                              className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/[0.08] px-2.5 text-xs text-zinc-300 hover:border-amber-400/40 hover:text-amber-300"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              <span className="hidden md:inline">Déconnecter</span>
                            </button>
                          ) : null}

                          {member.isBanned ? (
                            <button
                              type="button"
                              disabled={!moderatable}
                              onClick={() => onUnbanUser(member.discordId)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              <span>Réactiver</span>
                            </button>
                          ) : moderatable ? (
                            <button
                              type="button"
                              onClick={() => onRequestBanUser(member)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 text-xs font-medium text-zinc-200 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspendre</span>
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {isExpanded ? (
                        <div className="mt-3 grid gap-3 border-t border-white/[0.06] pt-3 text-xs text-zinc-300 sm:grid-cols-3">
                          <div>
                            <p className="text-zinc-500">Identifiant Discord</p>
                            <p className="mt-0.5 font-mono text-zinc-200">{member.discordId}</p>
                            <p className="mt-1 text-zinc-500">
                              Inscrit le {formatDate(member.createdAt)}
                            </p>
                          </div>
                          <div>
                            <p className="text-zinc-500">Activité & préférences</p>
                            <p className="mt-0.5 text-zinc-200">
                              {member.watchListCount} animé(s) en liste ·{" "}
                              {selectedDetails?.user.discordId === member.discordId
                                ? `${selectedDetails.profiles.length} profil(s) chargés`
                                : `${member.profilesCount} profil(s)`}
                            </p>
                            {selectedDetails?.user.discordId === member.discordId &&
                            selectedDetails.settings ? (
                              <p className="mt-1 text-zinc-400">
                                Langue : {selectedDetails.settings.preferred_language ?? "VOSTFR"} ·
                                Thème : {selectedDetails.settings.theme ?? "Sombre"}
                              </p>
                            ) : null}
                          </div>
                          <div>
                            <p className="text-zinc-500">Statut d&apos;accès</p>
                            <p className="mt-0.5 text-zinc-200">
                              {member.isBanned
                                ? member.banCleanReason || member.banReason || "Compte suspendu"
                                : "Compte en règle"}
                            </p>
                            {member.banDurationLabel ? (
                              <p className="mt-1 text-red-300">Durée : {member.banDurationLabel}</p>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-10 text-center text-sm text-zinc-500">
                Aucun membre trouvé pour ce filtre.
              </p>
            )}
          </>
        ) : (
          /* Bouclier IP simplifié */
          <div className="mt-6 space-y-5">
            {isFounder ? (
              <form
                onSubmit={(e) => void handleIpSubmit(e)}
                className="grid gap-3 border-b border-white/[0.07] pb-5 sm:grid-cols-12"
              >
                <input
                  value={ipInput}
                  onChange={(e) => setIpInput(e.target.value)}
                  placeholder="Adresse IP (ex : 203.0.113.42)"
                  className="h-10 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none sm:col-span-4"
                />
                <input
                  value={ipReason}
                  onChange={(e) => setIpReason(e.target.value)}
                  placeholder="Motif du blocage"
                  className="h-10 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none sm:col-span-4"
                />
                <select
                  value={ipDuration}
                  onChange={(e) => setIpDuration(e.target.value)}
                  className="h-10 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3 text-xs text-zinc-200 focus:border-primary focus:outline-none sm:col-span-2"
                >
                  <option value="24">24 heures</option>
                  <option value="168">7 jours</option>
                  <option value="720">30 jours</option>
                  <option value="permanent">Permanent</option>
                </select>
                <button
                  type="submit"
                  disabled={submittingIp || !ipInput.trim()}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-red-500 px-4 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-40 sm:col-span-2"
                >
                  {submittingIp ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Fingerprint className="h-3.5 w-3.5" />
                  )}
                  <span>Bloquer</span>
                </button>
              </form>
            ) : null}

            {banShieldRecords.length > 0 ? (
              <ul className="divide-y divide-white/[0.06]">
                {banShieldRecords.map((rec) => (
                  <li
                    key={rec.id}
                    className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        {rec.username || rec.ips[0] || rec.discordId || "Blocage réseau"}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {rec.ips.length > 0 ? `IP : ${rec.ips.join(", ")} · ` : ""}
                        {rec.reason || "Protection automatique"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void onLiftBanShield({
                          recordId: rec.id,
                          discordId: rec.discordId,
                          ...(rec.ips[0] ? { ip: rec.ips[0] } : {}),
                        })
                      }
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>Lever le blocage</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-zinc-500">
                Aucune adresse IP n&apos;est bloquée actuellement.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* ============================================================================
   2. SÉCURITÉ, 7 BOTS, MODÉRATION & INCIDENTS IA
   ============================================================================ */
function SimpleSecurityView({
  isFounder,
  moderation,
  botsState,
  runningBotId,
  scanningModeration,
  busyAlertId,
  onRunBot,
  onRunModerationScan,
  onMarkAllModerationRead,
  onUpdateModerationConfig,
  onResolveAlert,
  onUnsuspendUser,
  onLiftAiSuspension,
}: Pick<
  AdminSimpleSubViewProps,
  | "isFounder"
  | "moderation"
  | "botsState"
  | "runningBotId"
  | "scanningModeration"
  | "busyAlertId"
  | "onRunBot"
  | "onRunModerationScan"
  | "onMarkAllModerationRead"
  | "onUpdateModerationConfig"
  | "onResolveAlert"
  | "onUnsuspendUser"
  | "onLiftAiSuspension"
>) {
  const [expandedBotId, setExpandedBotId] = useState<AdminBotId | null>(null);
  const fleet = useMemo(() => computeBotFleetSummary(botsState, 7), [botsState]);
  const activeAlerts = useMemo(
    () => (moderation?.alerts ?? []).filter((a) => a.status === "active"),
    [moderation],
  );
  const activeSuspensions = moderation?.activeSuspensions ?? [];
  const activeAiSuspensions = moderation?.activeAiSuspensions ?? [];
  const sensitivity: ModerationSensitivity = moderation?.config?.sensitivity ?? "balanced";
  const modEnabled = moderation?.config?.enabled ?? true;

  return (
    <div className="space-y-6">
      {/* En-tête visuel de la flotte des 7 bots */}
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-5">
            <RadialGauge
              value={fleet.scorePct}
              size={84}
              strokeWidth={7}
              tone={fleet.critical > 0 ? "critical" : fleet.warning > 0 ? "warning" : "healthy"}
              valueText={`${fleet.ok}/${fleet.total}`}
              sublabel="bots sains"
            />
            <div>
              <h2 className="text-lg font-semibold text-white">Protection & 7 bots automatiques</h2>
              <p className="mt-1 max-w-lg text-sm text-zinc-400">
                Surveillance continue des comptes, des failles de sécurité, du catalogue, des
                épisodes, des API et du SEO.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={runningBotId !== null}
              onClick={() => onRunBot(undefined)}
              className="inline-flex h-10 items-center gap-2 rounded-2xl bg-white px-4 text-xs font-semibold text-zinc-950 hover:opacity-90 disabled:opacity-50"
            >
              {runningBotId === "all" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Lancer les 7 bots</span>
            </button>
            <button
              type="button"
              disabled={scanningModeration}
              onClick={() => onRunModerationScan()}
              className="inline-flex h-10 items-center gap-2 rounded-2xl border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-medium text-white hover:bg-white/[0.08] disabled:opacity-50"
            >
              {scanningModeration ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-primary" />
              )}
              <span>Scanner les comptes</span>
            </button>
          </div>
        </div>

        {/* Grille visuelle épurée des 7 bots */}
        <div className="mt-6 grid gap-3 border-t border-white/[0.07] pt-6 sm:grid-cols-2">
          {ADMIN_BOT_DEFINITIONS.map((def, idx) => {
            const report = botsState?.reports?.[def.id];
            const status = report?.status ?? "idle";
            const isRunning = runningBotId === def.id || runningBotId === "all";
            const findingsCount = report?.findings?.length ?? 0;
            const isOpen = expandedBotId === def.id;
            const spanLastOdd =
              ADMIN_BOT_DEFINITIONS.length % 2 === 1 && idx === ADMIN_BOT_DEFINITIONS.length - 1;

            const dotClass =
              status === "critical" || status === "error"
                ? "bg-red-400"
                : status === "warning"
                  ? "bg-amber-400"
                  : status === "ok"
                    ? "bg-emerald-400"
                    : "bg-zinc-500";

            const statusLabel =
              status === "critical"
                ? "Critique"
                : status === "error"
                  ? "Erreur"
                  : status === "warning"
                    ? "Attention"
                    : status === "ok"
                      ? "Sain"
                      : "Prêt";

            return (
              <div
                key={def.id}
                className={`flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0a0b10] p-4 ${
                  spanLastOdd ? "sm:col-span-2" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                      <p className="truncate text-sm font-semibold text-white">{def.shortName}</p>
                      <span className="text-[11px] text-zinc-500">· {statusLabel}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                      {report?.summary || def.roleSummary}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => onRunBot(def.id)}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 hover:border-white/25 hover:text-white disabled:opacity-40"
                  >
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    <span>Lancer</span>
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
                  <span>
                    {report?.lastRunAt
                      ? `Vérifié ${formatRelative(report.lastRunAt)}`
                      : "En attente d'analyse"}
                  </span>
                  {findingsCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setExpandedBotId(isOpen ? null : def.id)}
                      className="font-medium text-primary hover:underline"
                    >
                      {isOpen
                        ? "Masquer les détails"
                        : `${findingsCount} point${findingsCount > 1 ? "s" : ""} détecté${findingsCount > 1 ? "s" : ""}`}
                    </button>
                  ) : (
                    <span>Aucune anomalie</span>
                  )}
                </div>

                {isOpen && report?.findings && report.findings.length > 0 ? (
                  <ul className="mt-3 space-y-2 border-t border-white/[0.06] pt-3 text-xs">
                    {report.findings.slice(0, 5).map((f) => (
                      <li key={f.id} className="text-zinc-300">
                        <span
                          className={
                            f.severity === "critical"
                              ? "font-semibold text-red-300"
                              : f.severity === "warning"
                                ? "font-semibold text-amber-300"
                                : "font-medium text-zinc-200"
                          }
                        >
                          {f.title}
                        </span>
                        <p className="text-[11px] text-zinc-400">{f.detail}</p>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Réglages simples de la modération + Alertes & Suspensions */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="nx-admin-simple-card rounded-3xl p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">Modération automatique</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Sensibilité du bot sur les comptes suspects
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={modEnabled}
              aria-label="Modération automatique"
              disabled={!isFounder}
              onClick={() => onUpdateModerationConfig({ enabled: !modEnabled })}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-40 ${
                modEnabled ? "border-primary/60 bg-primary" : "border-white/[0.14] bg-white/[0.07]"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  modEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2">
            {(
              [
                { id: "lenient", label: "Souple" },
                { id: "balanced", label: "Équilibré" },
                { id: "strict", label: "Strict" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={!isFounder}
                onClick={() => onUpdateModerationConfig({ sensitivity: opt.id })}
                className={`h-10 rounded-2xl text-xs font-semibold transition-colors disabled:opacity-40 ${
                  sensitivity === opt.id
                    ? "bg-white text-zinc-950"
                    : "border border-white/[0.08] bg-[#0a0b10] text-zinc-300 hover:border-white/20"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="mt-5 space-y-2 border-t border-white/[0.07] pt-4 text-xs text-zinc-400">
            <div className="flex items-center justify-between">
              <span>Alertes actives</span>
              <span className="font-mono tabular-nums text-white">{activeAlerts.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Suspensions automatiques actives</span>
              <span className="font-mono tabular-nums text-white">{activeSuspensions.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Restrictions Assistant IA</span>
              <span className="font-mono tabular-nums text-white">
                {activeAiSuspensions.length}
              </span>
            </div>
          </div>
        </section>

        <section className="nx-admin-simple-card rounded-3xl p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-white">Alertes & restrictions</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Traitez les signalements et réactivez les accès si nécessaire
              </p>
            </div>
            {activeAlerts.length > 0 ? (
              <button
                type="button"
                onClick={onMarkAllModerationRead}
                className="text-xs font-medium text-zinc-400 hover:text-white"
              >
                Tout marquer lu
              </button>
            ) : null}
          </div>

          {activeAlerts.length === 0 &&
          activeSuspensions.length === 0 &&
          activeAiSuspensions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-7 w-7 text-emerald-400" />
              <p className="mt-2.5 text-sm font-medium text-white">Aucune alerte en attente</p>
              <p className="mt-1 text-xs text-zinc-500">
                La plateforme est calme et aucune suspension automatique n&apos;est active.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-white/[0.06]">
              {activeAlerts.slice(0, 5).map((alert) => (
                <li
                  key={alert.id}
                  className="flex flex-col justify-between gap-2.5 py-3 first:pt-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{alert.username}</p>
                    <p className="truncate text-xs text-zinc-400">{alert.summary}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyAlertId === alert.id}
                      onClick={() => onResolveAlert(alert.id, "false_positive")}
                      className="h-8 rounded-xl border border-white/[0.1] px-2.5 text-xs text-emerald-300 hover:bg-emerald-500/10"
                    >
                      Réactiver
                    </button>
                    <button
                      type="button"
                      disabled={busyAlertId === alert.id}
                      onClick={() => onResolveAlert(alert.id, "resolve")}
                      className="h-8 rounded-xl bg-red-500/20 px-2.5 text-xs font-medium text-red-200 hover:bg-red-500/30"
                    >
                      Classer
                    </button>
                  </div>
                </li>
              ))}

              {activeSuspensions.map((s) => (
                <li
                  key={`susp-${s.discordId}`}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{s.username}</p>
                    <p className="truncate text-xs text-amber-300/80">
                      Suspension bot · {s.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnsuspendUser(s.discordId)}
                    className="h-8 shrink-0 rounded-xl bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    Lever
                  </button>
                </li>
              ))}

              {activeAiSuspensions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {s.username || s.discordId || "Visiteur IA"}
                    </p>
                    <p className="truncate text-xs text-red-300/80">Accès IA bloqué · {s.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLiftAiSuspension({ suspensionId: s.id })}
                    className="h-8 shrink-0 rounded-xl bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    Réactiver l&apos;IA
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
   3. ANALYTIQUE & GRAPHIQUES VISUELS
   ============================================================================ */
type SimpleChartMode = "area" | "composed" | "bar" | "cumulative";

const SIMPLE_DONUT_COLORS = ["#818cf8", "#34d399", "#38bdf8", "#f59e0b", "#f472b6", "#a78bfa"];

const SIMPLE_TOOLTIP_STYLE = {
  backgroundColor: "#0e1017",
  borderColor: "rgba(255,255,255,0.1)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "#f4f4f5",
};

function SimpleAnalyticsView({
  stats,
  analytics,
  analyticsDays,
  health,
  onChangeDays,
}: Pick<
  AdminSimpleSubViewProps,
  "stats" | "analytics" | "analyticsDays" | "health" | "onChangeDays"
>) {
  const [chartMode, setChartMode] = useState<SimpleChartMode>("composed");
  const [showRadarTarget, setShowRadarTarget] = useState(true);
  const [donutDim, setDonutDim] = useState<BreakdownDimension>("status");

  const insights = useMemo(
    () => computeTimelineInsights(analytics?.timeline),
    [analytics?.timeline],
  );
  const radarData = useMemo(
    () => computePlatformRadarData(analytics, stats, health),
    [analytics, stats, health],
  );
  const funnelStages = useMemo(() => computeAccountFunnel(analytics, stats), [analytics, stats]);
  const weekdayData = useMemo(
    () => computeWeekdayActivity(analytics?.timeline),
    [analytics?.timeline],
  );
  const donutData = useMemo(
    () => computeBreakdownDonut(analytics, donutDim),
    [analytics, donutDim],
  );
  const latencyData = useMemo(() => computeApiLatencyBenchmark(health), [health]);
  const topWatched = useMemo(
    () => computeTopAnimeBars(analytics?.topWatchedAnime, 6),
    [analytics?.topWatchedAnime],
  );

  const eng = analytics?.engagement;
  const acc = analytics?.accountHealth;
  const peakWeekday = useMemo(() => {
    if (weekdayData.length === 0) return null;
    return weekdayData.reduce((best, cur) => (cur.avgWatches > best.avgWatches ? cur : best));
  }, [weekdayData]);

  return (
    <div className="space-y-6">
      {/* Graphique principal multi-modes */}
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold text-white">Activité & audience</h2>
              {insights.points.length >= 2 ? (
                <span
                  className={`font-mono text-xs font-medium tabular-nums ${
                    insights.trendPct >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {insights.trendPct >= 0 ? `+${insights.trendPct}%` : `${insights.trendPct}%`} sur
                  la période
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-sm text-zinc-400">
              Changez de mode graphique pour analyser tendance, moyenne mobile ou cumul.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#090a0f] p-1 text-xs">
              {(
                [
                  { id: "composed", label: "Combiné" },
                  { id: "area", label: "Aires" },
                  { id: "bar", label: "Barres" },
                  { id: "cumulative", label: "Cumulatif" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`simple-chart-mode-${m.id}`}
                  onClick={() => setChartMode(m.id)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                    chartMode === m.id
                      ? "bg-white text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#090a0f] p-1 text-xs">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeDays(d)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                    analyticsDays === d
                      ? "bg-white/[0.12] text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {d} j
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 h-64 w-full">
          {insights.points.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === "composed" ? (
                <ComposedChart
                  data={insights.points}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.05)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                  {insights.avgDailyWatches > 0 ? (
                    <ReferenceLine
                      y={insights.avgDailyWatches}
                      stroke="rgba(129,140,248,0.45)"
                      strokeDasharray="4 4"
                    />
                  ) : null}
                  <Bar
                    dataKey="watches"
                    name="Épisodes lancés"
                    fill="#6366f1"
                    fillOpacity={0.75}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="watchesMovingAvg"
                    name="Moy. mobile 3 j"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="active"
                    name="Membres actifs"
                    stroke="#34d399"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              ) : chartMode === "area" ? (
                <AreaChart
                  data={insights.points}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="simpleWatchesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#818cf8" stopOpacity={0.34} />
                      <stop offset="100%" stopColor="#818cf8" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="simpleActiveFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#34d399" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#34d399" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.05)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="watches"
                    name="Épisodes lancés"
                    stroke="#818cf8"
                    strokeWidth={2}
                    fill="url(#simpleWatchesFill)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="active"
                    name="Membres actifs"
                    stroke="#34d399"
                    strokeWidth={2}
                    fill="url(#simpleActiveFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              ) : chartMode === "bar" ? (
                <BarChart
                  data={insights.points}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.05)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                  <Bar
                    dataKey="watches"
                    name="Épisodes lancés"
                    fill="#818cf8"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="active"
                    name="Membres actifs"
                    fill="#34d399"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="signups"
                    name="Inscriptions"
                    fill="#38bdf8"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              ) : (
                <AreaChart
                  data={insights.points}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="simpleCumFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.34} />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.05)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="cumulativeWatches"
                    name="Cumul visionnages"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#simpleCumFill)"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="cumulativeSignups"
                    name="Cumul inscriptions"
                    stroke="#f472b6"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div className="grid h-full place-items-center text-sm text-zinc-500">
              Chargement des courbes d&apos;activité…
            </div>
          )}
        </div>

        {/* Synthèse de la période */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/[0.07] pt-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-zinc-500">Total visionnages</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
              {formatNum(insights.totalWatches)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Moyenne / jour</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
              {formatNum(insights.avgDailyWatches)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Jour record</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-indigo-300">
              {insights.peakDayLabel
                ? `${insights.peakDayLabel} (${formatNum(insights.peakDayWatches)})`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Nouvelles inscriptions</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-300">
              +{formatNum(insights.totalSignups)}
            </p>
          </div>
        </div>
      </section>

      {/* 3 jauges visuelles d'engagement */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="nx-admin-simple-card flex items-center gap-4 rounded-3xl p-5">
          <RadialGauge
            value={eng?.retention7dPct ?? 0}
            size={68}
            strokeWidth={6}
            tone="primary"
            valueText={`${eng?.retention7dPct ?? 0}%`}
          />
          <div>
            <p className="text-sm font-semibold text-white">Rétention 7 jours</p>
            <p className="mt-0.5 text-xs text-zinc-400">Membres revenus cette semaine</p>
          </div>
        </div>
        <div className="nx-admin-simple-card flex items-center gap-4 rounded-3xl p-5">
          <RadialGauge
            value={eng?.retention30dPct ?? 0}
            size={68}
            strokeWidth={6}
            tone="healthy"
            valueText={`${eng?.retention30dPct ?? 0}%`}
          />
          <div>
            <p className="text-sm font-semibold text-white">Rétention 30 jours</p>
            <p className="mt-0.5 text-xs text-zinc-400">Membres fidèles sur le mois</p>
          </div>
        </div>
        <div className="nx-admin-simple-card flex items-center gap-4 rounded-3xl p-5">
          <RadialGauge
            value={eng?.completionRatePct ?? 0}
            size={68}
            strokeWidth={6}
            tone="primary"
            valueText={`${eng?.completionRatePct ?? 0}%`}
          />
          <div>
            <p className="text-sm font-semibold text-white">Complétion</p>
            <p className="mt-0.5 text-xs text-zinc-400">
              Moyenne : {eng?.avgEpisodesPerUser ?? 0} ép. / membre
            </p>
          </div>
        </div>
      </div>

      {/* Radar d'équilibre & Entonnoir de rétention */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="nx-admin-simple-card rounded-3xl p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">Radar d&apos;équilibre</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Vue synthétique sur 6 indicateurs clés (0 à 100)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRadarTarget((v) => !v)}
              className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                showRadarTarget
                  ? "border-indigo-400/40 bg-indigo-500/15 text-indigo-200"
                  : "border-white/[0.08] bg-[#090a0f] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Objectif
            </button>
          </div>

          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="rgba(255,255,255,0.08)" />
                <PolarAngleAxis dataKey="axis" tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                {showRadarTarget ? (
                  <Radar
                    name="Objectif"
                    dataKey="target"
                    stroke="#71717a"
                    strokeDasharray="4 3"
                    fill="#71717a"
                    fillOpacity={0.08}
                    isAnimationActive={false}
                  />
                ) : null}
                <Radar
                  name="Score actuel"
                  dataKey="score"
                  stroke="#818cf8"
                  strokeWidth={2}
                  fill="#818cf8"
                  fillOpacity={0.28}
                  isAnimationActive={false}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="nx-admin-simple-card rounded-3xl p-6">
          <h3 className="text-base font-semibold text-white">Entonnoir des membres</h3>
          <p className="mt-0.5 text-xs text-zinc-400">
            Passage des comptes inscrits jusqu&apos;à l&apos;activité du jour
          </p>

          <div className="mt-5 space-y-3.5">
            {funnelStages.map((stage, idx) => (
              <div key={stage.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-200">{stage.label}</span>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    {idx > 0 ? (
                      <span className="text-zinc-500">{stage.stepConversionPct}% étape</span>
                    ) : null}
                    <span className="font-semibold text-white">
                      {formatNum(stage.count)} ({stage.pctOfTotal}%)
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(stage.count > 0 ? 4 : 0, stage.pctOfTotal)}%`,
                      backgroundColor: stage.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {acc ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4 text-xs text-zinc-400">
              <span>
                Inactifs (+30 j) :{" "}
                <strong className="font-mono tabular-nums text-zinc-200">
                  {formatNum(acc.inactive30d)}
                </strong>
              </span>
              <span>
                Suspendus :{" "}
                <strong className="font-mono tabular-nums text-rose-400">
                  {formatNum(acc.banned)}
                </strong>
              </span>
            </div>
          ) : null}
        </section>
      </div>

      {/* Rythme par jour de semaine & Répartition interactive */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="nx-admin-simple-card rounded-3xl p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">Rythme de la semaine</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Moyenne des épisodes lancés par jour (Lun – Dim)
              </p>
            </div>
            {peakWeekday && peakWeekday.avgWatches > 0 ? (
              <span className="whitespace-nowrap font-mono text-xs tabular-nums text-indigo-300">
                Pic : {peakWeekday.day}
              </span>
            ) : null}
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdayData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "#a1a1aa", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fill: "#71717a", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                <Bar
                  dataKey="avgWatches"
                  name="Moy. visionnages"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                >
                  {weekdayData.map((entry) => (
                    <Cell
                      key={entry.day}
                      fill={peakWeekday && entry.day === peakWeekday.day ? "#818cf8" : "#3f3f46"}
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="avgActive"
                  name="Moy. actifs"
                  fill="#34d399"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="nx-admin-simple-card rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">Répartition interactive</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Explorez listes, langues ou thèmes en un clic
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#090a0f] p-1 text-xs">
              {(
                [
                  { id: "status", label: "Ma Liste" },
                  { id: "language", label: "Langues" },
                  { id: "theme", label: "Thèmes" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`simple-donut-${tab.id}`}
                  onClick={() => setDonutDim(tab.id)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    donutDim === tab.id
                      ? "bg-white text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {donutData.length > 0 ? (
            <div className="mt-4 grid items-center gap-4 sm:grid-cols-[160px_1fr]">
              <div className="mx-auto h-44 w-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="label"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={3}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {donutData.map((slice, idx) => (
                        <Cell
                          key={slice.id}
                          fill={SIMPLE_DONUT_COLORS[idx % SIMPLE_DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {donutData.map((slice, idx) => (
                  <div key={slice.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: SIMPLE_DONUT_COLORS[idx % SIMPLE_DONUT_COLORS.length],
                        }}
                      />
                      <span className="truncate text-zinc-200">{slice.label}</span>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-zinc-400">
                      {slice.pct}% · {formatNum(slice.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="py-12 text-center text-xs text-zinc-500">Aucune donnée disponible.</p>
          )}
        </section>
      </div>

      {/* Top animés & Benchmark latence API */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="nx-admin-simple-card rounded-3xl p-6">
          <h3 className="text-base font-semibold text-white">Animés les plus regardés</h3>
          <p className="mt-0.5 text-xs text-zinc-400">Classement basé sur les lectures récentes</p>
          <div className="mt-5 space-y-4">
            {topWatched.length > 0 ? (
              topWatched.map((anime, idx) => (
                <div key={anime.animeId} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-white">
                      {idx + 1}. {anime.title}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-zinc-400">
                      {formatNum(anime.value)} vues
                    </span>
                  </div>
                  <HorizontalMeter pct={anime.pct} tone={idx === 0 ? "primary" : "sky"} />
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-xs text-zinc-500">Aucune donnée disponible.</p>
            )}
          </div>
        </section>

        <section className="nx-admin-simple-card rounded-3xl p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">Latence API (Actuel vs P95)</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Temps de réponse en millisecondes · seuil SLA 200 ms
              </p>
            </div>
          </div>

          <div className="mt-4 h-56 w-full">
            {latencyData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.05)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="shortName"
                    tick={{ fill: "#a1a1aa", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="ms"
                  />
                  <Tooltip contentStyle={SIMPLE_TOOLTIP_STYLE} />
                  <ReferenceLine y={200} stroke="rgba(244,63,94,0.55)" strokeDasharray="4 4" />
                  <Bar
                    dataKey="current"
                    name="Actuel (ms)"
                    fill="#34d399"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="p95"
                    name="P95 (ms)"
                    fill="#f59e0b"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-zinc-500">
                En attente des mesures de santé API…
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
   4. SERVEUR, MÉMOIRE & SONDES API
   ============================================================================ */
function SimpleHealthView({
  stats,
  health,
  loading,
  onProbeService,
}: Pick<AdminSimpleSubViewProps, "stats" | "health" | "loading" | "onProbeService">) {
  const mem = useMemo(() => computeMemoryUsage(stats, health), [stats, health]);
  const allServices = useMemo(
    () => (health ? [health.database, ...health.services] : []),
    [health],
  );
  const onlineCount = allServices.filter((s) => s.ok).length;
  const uptimePct =
    allServices.length > 0 ? Math.round((onlineCount / allServices.length) * 100) : 100;

  return (
    <div className="space-y-6">
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-white">Serveur & services externes</h2>
            <p className="mt-0.5 text-sm text-zinc-400">
              Runtime {health?.server.node ?? stats?.server.node ?? "Node.js"} · En ligne depuis{" "}
              {formatUptime(health?.server.uptimeSeconds ?? stats?.server.uptimeSeconds)}
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => onProbeService(undefined)}
            className="inline-flex h-10 items-center gap-2 rounded-2xl bg-white px-4 text-xs font-semibold text-zinc-950 hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Tester tous les services</span>
          </button>
        </div>

        <div className="mt-6 grid gap-4 border-t border-white/[0.07] pt-6 sm:grid-cols-3">
          <div className="flex items-center gap-4">
            <RadialGauge
              value={uptimePct}
              size={72}
              strokeWidth={6}
              tone={uptimePct === 100 ? "healthy" : uptimePct >= 75 ? "warning" : "critical"}
              valueText={`${onlineCount}/${allServices.length}`}
            />
            <div>
              <p className="text-sm font-semibold text-white">Disponibilité</p>
              <p className="text-xs text-zinc-400">Base & API connectées</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <RadialGauge
              value={mem.heapPct}
              size={72}
              strokeWidth={6}
              tone={mem.tone}
              valueText={`${mem.heapPct}%`}
            />
            <div>
              <p className="text-sm font-semibold text-white">Mémoire Heap</p>
              <p className="text-xs text-zinc-400">
                {mem.heapUsedMb} Mo / {mem.heapTotalMb} Mo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <RadialGauge
              value={mem.rssPct}
              size={72}
              strokeWidth={6}
              tone={mem.tone}
              valueText={`${mem.rssMb}`}
              sublabel="Mo RSS"
            />
            <div>
              <p className="text-sm font-semibold text-white">Mémoire totale</p>
              <p className="text-xs text-zinc-400">Processus serveur actif</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        {allServices.map((svc) => (
          <div
            key={svc.key}
            className="nx-admin-simple-card flex flex-col justify-between gap-4 rounded-3xl p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      svc.ok ? "bg-emerald-400" : "bg-red-400"
                    }`}
                  />
                  <h3 className="truncate text-sm font-semibold text-white">{svc.name}</h3>
                </div>
                <p className="mt-1 text-xs text-zinc-400">
                  {svc.ok
                    ? `En ligne · Dispo ${svc.stats?.uptime ?? 100} %`
                    : svc.error || "Service indisponible"}
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => onProbeService(svc.key)}
                className="h-8 shrink-0 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 hover:border-white/25 hover:text-white disabled:opacity-40"
              >
                Tester
              </button>
            </div>

            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-white">
                  {svc.latency} <span className="text-xs font-normal text-zinc-500">ms</span>
                </p>
                <p className="text-[11px] text-zinc-500">
                  Moy. {svc.stats?.avg ?? svc.latency} ms · P95 {svc.stats?.p95 ?? svc.latency} ms
                </p>
              </div>
              <AreaSparkline
                values={svc.history?.length ? svc.history : [svc.latency, svc.latency]}
                width={136}
                height={38}
                color={svc.ok ? "#10b981" : "#f87171"}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   5. SITE, MAINTENANCE, ANNONCE & PROFILS RAPIDES
   ============================================================================ */
function SimpleSiteControlView({
  isFounder,
  siteStatus,
  savingSite,
  configState,
  onChangeSiteStatus,
  onSaveSiteStatus,
  onUpdateConfigPatch,
  onApplyPreset,
}: Pick<
  AdminSimpleSubViewProps,
  | "isFounder"
  | "siteStatus"
  | "savingSite"
  | "configState"
  | "onChangeSiteStatus"
  | "onSaveSiteStatus"
  | "onUpdateConfigPatch"
  | "onApplyPreset"
>) {
  const [titleDraft, setTitleDraft] = useState(
    String(configState.values["comm_announcement_title"] ?? "Information Nocturia"),
  );
  const [bodyDraft, setBodyDraft] = useState(
    String(configState.values["comm_announcement_body"] ?? ""),
  );
  const [severityDraft, setSeverityDraft] = useState(
    String(configState.values["comm_announcement_severity"] ?? "info"),
  );
  const announcementEnabled = Boolean(configState.values["comm_announcement_enabled"]);

  const reasons: ReasonType[] = ["maintenance", "technical_issue", "update", "security", "custom"];

  return (
    <div className="space-y-6">
      {/* Ouverture / Maintenance */}
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-white">Accès public au site</h2>
            <p className="mt-0.5 text-sm text-zinc-400">
              {siteStatus.isLocked
                ? "Nocturia est actuellement fermé aux visiteurs. Seule l'équipe peut naviguer."
                : "Nocturia est ouvert et accessible à tous les visiteurs."}
            </p>
          </div>
          <button
            type="button"
            disabled={!isFounder || savingSite}
            onClick={() => onSaveSiteStatus({ isLocked: !siteStatus.isLocked })}
            className={
              siteStatus.isLocked
                ? "inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 hover:opacity-90 disabled:opacity-40"
                : "inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-amber-400 px-5 text-sm font-semibold text-zinc-950 hover:opacity-90 disabled:opacity-40"
            }
          >
            {savingSite ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : siteStatus.isLocked ? (
              <Unlock className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            <span>{siteStatus.isLocked ? "Rouvrir le site" : "Fermer le site"}</span>
          </button>
        </div>

        <div className="mt-6 space-y-4 border-t border-white/[0.07] pt-5">
          <p className="text-xs font-medium text-zinc-400">Motif affiché sur la page de pause</p>
          <div className="flex flex-wrap gap-2">
            {reasons.map((r) => (
              <button
                key={r}
                type="button"
                disabled={!isFounder}
                onClick={() => onChangeSiteStatus({ ...siteStatus, reasonType: r })}
                className={`h-9 rounded-xl px-3.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                  siteStatus.reasonType === r
                    ? "bg-white text-zinc-950"
                    : "border border-white/[0.08] bg-[#0a0b10] text-zinc-300 hover:border-white/20"
                }`}
              >
                {REASON_LABELS[r]}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              disabled={!isFounder}
              value={siteStatus.reasonTitle}
              onChange={(e) => onChangeSiteStatus({ ...siteStatus, reasonTitle: e.target.value })}
              placeholder="Titre de la page de maintenance"
              className="h-10 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none disabled:opacity-40"
            />
            <input
              disabled={!isFounder}
              value={siteStatus.reasonMessage}
              onChange={(e) => onChangeSiteStatus({ ...siteStatus, reasonMessage: e.target.value })}
              placeholder="Message rassurant pour les visiteurs"
              className="h-10 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none disabled:opacity-40"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!isFounder || savingSite}
              onClick={() => onSaveSiteStatus()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-white hover:bg-white/[0.09] disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Enregistrer le texte</span>
            </button>
          </div>
        </div>
      </section>

      {/* Studio d'annonce globale */}
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">Bandeau d&apos;annonce public</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Affiché en haut de toutes les pages pour prévenir la communauté
            </p>
          </div>
          <span
            className={`text-xs font-medium ${
              announcementEnabled ? "text-emerald-400" : "text-zinc-500"
            }`}
          >
            {announcementEnabled ? "Visible sur le site" : "Masqué"}
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <input
            disabled={!isFounder}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            placeholder="Titre court"
            className="h-10 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none disabled:opacity-40 sm:col-span-2"
          />
          <select
            disabled={!isFounder}
            value={severityDraft}
            onChange={(e) => setSeverityDraft(e.target.value)}
            className="h-10 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3 text-xs text-zinc-200 focus:border-primary focus:outline-none disabled:opacity-40"
          >
            <option value="info">Information</option>
            <option value="warning">Attention</option>
            <option value="critical">Urgent</option>
          </select>
        </div>

        <textarea
          disabled={!isFounder}
          value={bodyDraft}
          onChange={(e) => setBodyDraft(e.target.value)}
          placeholder="Message affiché dans le bandeau…"
          className="mt-3 min-h-[96px] w-full rounded-2xl border border-white/[0.09] bg-[#090a0f] p-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none disabled:opacity-40"
        />

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {announcementEnabled ? (
            <button
              type="button"
              disabled={!isFounder}
              onClick={() => onUpdateConfigPatch({ comm_announcement_enabled: false })}
              className="h-9 rounded-xl border border-white/[0.1] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
            >
              Masquer le bandeau
            </button>
          ) : null}
          <button
            type="button"
            disabled={!isFounder || !bodyDraft.trim()}
            onClick={() =>
              onUpdateConfigPatch({
                comm_announcement_title: titleDraft.trim() || "Information Nocturia",
                comm_announcement_body: bodyDraft.trim(),
                comm_announcement_severity: severityDraft,
                comm_announcement_enabled: true,
              })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            <Megaphone className="h-3.5 w-3.5" />
            <span>{announcementEnabled ? "Mettre à jour" : "Publier le bandeau"}</span>
          </button>
        </div>
      </section>

      {/* Profils de configuration en 1 clic */}
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <h3 className="text-base font-semibold text-white">Profils rapides de configuration</h3>
        <p className="mt-0.5 text-xs text-zinc-400">
          Appliquez un ensemble cohérent de réglages en un seul clic (profil actif :{" "}
          <span className="text-zinc-200">{configState.preset}</span>)
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ADMIN_PRESETS.map((preset) => {
            const active = configState.preset === preset.id;
            return (
              <div
                key={preset.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 ${
                  active
                    ? "border-primary/45 bg-primary/[0.08]"
                    : "border-white/[0.07] bg-[#0a0b10]"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-white">{preset.label}</p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{preset.description}</p>
                </div>
                <button
                  type="button"
                  disabled={!isFounder}
                  onClick={() => onApplyPreset(preset.id)}
                  className={`mt-4 h-9 w-full rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-white/[0.1] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.09]"
                  }`}
                >
                  {active ? "Profil actif" : "Appliquer"}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
   6. TOUS LES 300 RÉGLAGES (Interface ultra-simple et claire)
   ============================================================================ */
function SimpleFeaturesView({
  isFounder,
  configState,
  onUpdateConfigPatch,
  onRunAction,
}: Pick<
  AdminSimpleSubViewProps,
  "isFounder" | "configState" | "onUpdateConfigPatch" | "onRunAction"
>) {
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState<AdminDomainId | "all">("all");
  const [onlyModified, setOnlyModified] = useState(false);

  const visibleFeatures = useMemo(
    () =>
      filterAdminFeatures(ADMIN_FEATURES, {
        query,
        domain,
        modifiedOnly: onlyModified,
        values: configState.values,
      }),
    [configState.values, query, domain, onlyModified],
  );

  return (
    <div className="space-y-6">
      <section className="nx-admin-simple-card rounded-3xl p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Tous les réglages ({ADMIN_FEATURES.length})
            </h2>
            <p className="mt-0.5 text-sm text-zinc-400">
              {configState.modifiedCount} réglage{configState.modifiedCount > 1 ? "s" : ""}{" "}
              personnalisé{configState.modifiedCount > 1 ? "s" : ""} · Recherchez simplement par mot
              clé ou catégorie.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOnlyModified((v) => !v)}
            className={`h-9 shrink-0 rounded-xl px-3.5 text-xs font-medium transition-colors ${
              onlyModified
                ? "bg-primary text-primary-foreground"
                : "border border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:text-white"
            }`}
          >
            Modifiés uniquement ({configState.modifiedCount})
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-[#090a0f] px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Chercher un réglage (ex : IA, sécurité, thème, lecture, Discord)…"
            className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Effacer"
              className="text-zinc-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Catégories simples */}
        <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setDomain("all")}
            className={`h-8 shrink-0 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              domain === "all"
                ? "bg-white text-zinc-950"
                : "border border-white/[0.08] bg-[#0a0b10] text-zinc-400 hover:text-white"
            }`}
          >
            Tout ({ADMIN_FEATURES.length})
          </button>
          {ADMIN_DOMAINS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDomain(d.id)}
              className={`h-8 shrink-0 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                domain === d.id
                  ? "bg-white text-zinc-950"
                  : "border border-white/[0.08] bg-[#0a0b10] text-zinc-400 hover:text-white"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Liste claire des réglages */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {visibleFeatures.slice(0, 80).map((feat) => {
            const val = configState.values[feat.key] ?? feat.defaultValue;
            const isModified = val !== feat.defaultValue;
            const disabled = !isFounder && feat.tier === "founder";

            return (
              <div
                key={feat.key}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${
                  isModified
                    ? "border-primary/35 bg-primary/[0.05]"
                    : "border-white/[0.07] bg-[#0a0b10]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{feat.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{feat.description}</p>
                  </div>

                  {feat.kind === "toggle" ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(val)}
                      aria-label={feat.title}
                      disabled={disabled}
                      onClick={() => onUpdateConfigPatch({ [feat.key]: !val })}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-40 ${
                        val ? "border-primary/60 bg-primary" : "border-white/[0.14] bg-white/[0.07]"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                          val ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  ) : null}
                </div>

                {feat.kind === "select" && feat.options ? (
                  <select
                    disabled={disabled}
                    value={String(val)}
                    onChange={(e) => onUpdateConfigPatch({ [feat.key]: e.target.value })}
                    className="h-9 w-full rounded-xl border border-white/[0.09] bg-[#090a0f] px-3 text-xs text-zinc-200 focus:border-primary focus:outline-none disabled:opacity-40"
                  >
                    {feat.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : null}

                {feat.kind === "number" ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      disabled={disabled}
                      min={feat.min}
                      max={feat.max}
                      step={feat.step ?? 1}
                      value={Number(val)}
                      onChange={(e) => onUpdateConfigPatch({ [feat.key]: Number(e.target.value) })}
                      className="h-9 w-28 rounded-xl border border-white/[0.09] bg-[#090a0f] px-3 font-mono text-xs text-white focus:border-primary focus:outline-none disabled:opacity-40"
                    />
                    {feat.unit ? <span className="text-xs text-zinc-500">{feat.unit}</span> : null}
                  </div>
                ) : null}

                {feat.kind === "text" ? (
                  <input
                    type="text"
                    disabled={disabled}
                    value={String(val)}
                    onChange={(e) => onUpdateConfigPatch({ [feat.key]: e.target.value })}
                    className="h-9 w-full rounded-xl border border-white/[0.09] bg-[#090a0f] px-3 text-xs text-white focus:border-primary focus:outline-none disabled:opacity-40"
                  />
                ) : null}

                {feat.kind === "action" && feat.actionKind ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRunAction(feat.actionKind!)}
                    className="inline-flex h-9 w-fit items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-white hover:bg-white/[0.09] disabled:opacity-40"
                  >
                    <Play className="h-3 w-3 text-primary" />
                    <span>Exécuter</span>
                  </button>
                ) : null}

                {isModified && feat.kind !== "action" ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onUpdateConfigPatch({ [feat.key]: feat.defaultValue })}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white disabled:opacity-40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Rétablir par défaut</span>
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {visibleFeatures.length > 80 ? (
          <p className="mt-4 text-center text-xs text-zinc-500">
            Affichage des 80 premiers résultats sur {visibleFeatures.length}. Utilisez la barre de
            recherche ou les catégories pour affiner.
          </p>
        ) : null}
        {visibleFeatures.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Aucun réglage ne correspond à votre recherche.
          </p>
        ) : null}
      </section>
    </div>
  );
}

/* ============================================================================
   7. JOURNAUX, COMPARATEUR CONFIG, SNOWFLAKE & EXPORTS
   ============================================================================ */
function SimpleAuditToolsView({
  isFounder,
  audit,
  siteLogs,
  siteLogsSource,
  configState,
  users,
  onUpdateConfigPatch,
  onRunAction,
  onClearAudit,
  onClearSiteLogs,
  onRefreshSiteLogs,
  onExportAuditCsv,
  onExportSiteLogsCsv,
  onExportUsersCsv,
  onExportUsersJson,
}: Pick<
  AdminSimpleSubViewProps,
  | "isFounder"
  | "audit"
  | "siteLogs"
  | "siteLogsSource"
  | "configState"
  | "users"
  | "onUpdateConfigPatch"
  | "onRunAction"
  | "onClearAudit"
  | "onClearSiteLogs"
  | "onRefreshSiteLogs"
  | "onExportAuditCsv"
  | "onExportSiteLogsCsv"
  | "onExportUsersCsv"
  | "onExportUsersJson"
>) {
  const [subTab, setSubTab] = useState<"audit" | "site_logs" | "diff" | "snowflake" | "exports">(
    "audit",
  );
  const [logQuery, setLogQuery] = useState("");
  const [snowflakeInput, setSnowflakeInput] = useState("");

  const diffs = useMemo(() => diffFeatureConfigs(configState.values), [configState.values]);
  const decodedSnowflake = useMemo(
    () => (snowflakeInput.trim() ? decodeDiscordSnowflake(snowflakeInput.trim()) : null),
    [snowflakeInput],
  );

  const filteredAudit = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    if (!q) return audit;
    return audit.filter(
      (a) =>
        a.actorName.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        (a.target ?? "").toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q),
    );
  }, [audit, logQuery]);

  const filteredSiteLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    if (!q) return siteLogs;
    return siteLogs.filter(
      (l) =>
        l.details.toLowerCase().includes(q) ||
        l.eventType.toLowerCase().includes(q) ||
        (l.username ?? "").toLowerCase().includes(q) ||
        (l.path ?? "").toLowerCase().includes(q),
    );
  }, [siteLogs, logQuery]);

  return (
    <section className="nx-admin-simple-card rounded-3xl p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Journaux & boîte à outils</h2>
          <p className="mt-0.5 text-sm text-zinc-400">
            Historique d&apos;audit, logs du site, réglages modifiés, décodeur Discord et exports.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {(
          [
            { id: "audit", label: `Audit (${audit.length})` },
            { id: "site_logs", label: `Logs du site (${siteLogs.length})` },
            { id: "diff", label: `Comparateur (${diffs.length})` },
            { id: "snowflake", label: "ID Discord" },
            { id: "exports", label: "Exports" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`h-9 rounded-xl px-3.5 text-xs font-medium transition-colors ${
              subTab === t.id
                ? "bg-white text-zinc-950"
                : "border border-white/[0.08] bg-[#0a0b10] text-zinc-300 hover:border-white/20"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "audit" || subTab === "site_logs" ? (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#090a0f] px-3.5 py-2">
              <Search className="h-4 w-4 text-zinc-500" />
              <input
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="Filtrer les journaux…"
                className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              {subTab === "site_logs" ? (
                <button
                  type="button"
                  onClick={onRefreshSiteLogs}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 text-xs text-zinc-200 hover:border-white/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Actualiser</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={subTab === "audit" ? onExportAuditCsv : onExportSiteLogsCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 text-xs text-zinc-200 hover:border-white/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              {isFounder ? (
                <button
                  type="button"
                  onClick={subTab === "audit" ? onClearAudit : onClearSiteLogs}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3 text-xs text-red-300 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Purger</span>
                </button>
              ) : null}
            </div>
          </div>

          {subTab === "site_logs" ? (
            <p className="text-xs text-zinc-500">
              Source active : {siteLogsSource === "supabase" ? "Supabase" : "Mémoire locale"}
            </p>
          ) : null}

          {subTab === "audit" ? (
            filteredAudit.length > 0 ? (
              <ul className="divide-y divide-white/[0.06]">
                {filteredAudit.slice(0, 40).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col justify-between gap-1 py-3 first:pt-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        {entry.actorName}{" "}
                        <span className="font-normal text-zinc-400">· {entry.action}</span>
                      </p>
                      {entry.details || entry.target ? (
                        <p className="truncate text-xs text-zinc-500">
                          {entry.target ? `${entry.target} — ` : ""}
                          {entry.details}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs text-zinc-500">
                      {formatRelative(entry.at)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-zinc-500">Aucune entrée d&apos;audit.</p>
            )
          ) : filteredSiteLogs.length > 0 ? (
            <ul className="divide-y divide-white/[0.06]">
              {filteredSiteLogs.slice(0, 40).map((log) => (
                <li
                  key={log.id}
                  className="flex flex-col justify-between gap-1 py-3 first:pt-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{log.details || log.eventType}</p>
                    <p className="truncate text-xs text-zinc-500">
                      {log.username ? `${log.username} · ` : ""}
                      {log.method ? `${log.method} ` : ""}
                      {log.path || log.category}
                      {log.statusCode ? ` (${log.statusCode})` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-zinc-500">
                    {formatRelative(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-zinc-500">Aucun log enregistré.</p>
          )}
        </div>
      ) : null}

      {subTab === "diff" ? (
        <div className="mt-5">
          {diffs.length > 0 ? (
            <ul className="divide-y divide-white/[0.06]">
              {diffs.map((d) => (
                <li
                  key={d.key}
                  className="flex flex-col justify-between gap-3 py-3 first:pt-0 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{d.title}</p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Défaut :{" "}
                      <span className="font-mono text-zinc-300">{String(d.defaultValue)}</span> →
                      Actuel :{" "}
                      <span className="font-mono text-primary">{String(d.currentValue)}</span>
                    </p>
                  </div>
                  {isFounder ? (
                    <button
                      type="button"
                      onClick={() => onUpdateConfigPatch({ [d.key]: d.defaultValue })}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 text-xs text-zinc-200 hover:border-white/25"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Rétablir</span>
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-zinc-500">
              Tous les réglages utilisent actuellement leurs valeurs par défaut.
            </p>
          )}
        </div>
      ) : null}

      {subTab === "snowflake" ? (
        <div className="mt-5 space-y-4">
          <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.09] bg-[#090a0f] px-4 py-2.5">
            <Hash className="h-4 w-4 text-zinc-500" />
            <input
              value={snowflakeInput}
              onChange={(e) => setSnowflakeInput(e.target.value)}
              placeholder="Collez un identifiant Discord (ex : 1409981197043372164)"
              className="w-full bg-transparent font-mono text-sm text-white placeholder:font-sans placeholder:text-zinc-500 focus:outline-none"
            />
          </div>
          {decodedSnowflake ? (
            decodedSnowflake.valid ? (
              <div className="grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0a0b10] p-5 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-zinc-500">Création du compte</p>
                  <p className="mt-1 font-medium text-white">
                    {formatDate(decodedSnowflake.createdAt, true)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Âge estimé</p>
                  <p className="mt-1 font-medium text-white">
                    {formatNum(decodedSnowflake.ageDays)} jours
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Métadonnées techniques</p>
                  <p className="mt-1 font-mono text-xs text-zinc-300">
                    Worker {decodedSnowflake.workerId} · Proc {decodedSnowflake.processId}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-amber-300">
                Identifiant invalide : saisissez un nombre Discord entre 15 et 22 chiffres.
              </p>
            )
          ) : (
            <p className="text-xs text-zinc-500">
              Permet de connaître instantanément la date exacte de création d&apos;un compte
              Discord.
            </p>
          )}
        </div>
      ) : null}

      {subTab === "exports" ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: "Liste des membres (CSV)",
              desc: `${users.length} comptes prêts pour tableur`,
              onClick: () => onExportUsersCsv(users),
            },
            {
              title: "Liste des membres (JSON)",
              desc: "Sauvegarde structurée complète",
              onClick: () => onExportUsersJson(users),
            },
            {
              title: "Journal d'audit (CSV)",
              desc: `${audit.length} actions administrateur`,
              onClick: onExportAuditCsv,
            },
            {
              title: "Logs du site (CSV)",
              desc: `${siteLogs.length} requêtes et événements`,
              onClick: onExportSiteLogsCsv,
            },
            {
              title: "Configuration 300 réglages",
              desc: "Export JSON de votre configuration",
              onClick: () => onRunAction("export_config_json"),
            },
            {
              title: "Pack diagnostic complet",
              desc: "Stats, santé, audit et réglages réunis",
              onClick: () => onRunAction("export_full_bundle"),
            },
          ].map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={card.onClick}
              className="flex flex-col items-start justify-between rounded-2xl border border-white/[0.08] bg-[#0a0b10] p-4 text-left transition-colors hover:border-white/25 hover:bg-white/[0.04]"
            >
              <div>
                <p className="text-sm font-semibold text-white">{card.title}</p>
                <p className="mt-1 text-xs text-zinc-400">{card.desc}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                <Download className="h-3.5 w-3.5" />
                <span>Télécharger</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/* ============================================================================
   AIGUILLEUR PRINCIPAL DES SOUS-VUES SIMPLIFIÉES
   ============================================================================ */
export function AdminSimpleSubViews(props: AdminSimpleSubViewProps) {
  switch (props.section) {
    case "users":
      return <SimpleUsersView {...props} />;
    case "security":
      return <SimpleSecurityView {...props} />;
    case "agents":
      return (
        <div className="space-y-4">
          <section className="nx-admin-simple-card rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Orchestrateur IA — 22 agents autonomes
                </h2>
                <p className="mt-0.5 text-sm text-zinc-400">
                  Lancez des simulations de crise et suivez en direct les échanges et la résolution
                  autonome entre les agents.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                <Sparkles className="h-4 w-4" />
                <span>Résolution autonome active</span>
              </span>
            </div>
          </section>
          <MultiAgentControlCenter onNotify={props.onNotify} />
        </div>
      );
    case "analytics":
      return <SimpleAnalyticsView {...props} />;
    case "health":
      return <SimpleHealthView {...props} />;
    case "site":
      return <SimpleSiteControlView {...props} />;
    case "features":
      return <SimpleFeaturesView {...props} />;
    case "audit":
      return <SimpleAuditToolsView {...props} />;
    default:
      return null;
  }
}

export {
  Activity,
  AlertTriangle,
  Bot,
  Clock,
  Cpu,
  Database,
  Globe,
  HardDrive,
  History,
  Layers,
  Server,
  Shield,
  ShieldAlert,
  Sliders,
  Users,
};
