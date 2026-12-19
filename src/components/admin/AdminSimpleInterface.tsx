import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Ban,
  Download,
  Eye,
  Hash,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  Unlock,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import {
  ADMIN_DOMAINS,
  ADMIN_FEATURES,
  ADMIN_PRESETS,
  buildCsvDocument,
  decodeDiscordSnowflake,
  type AdminDomainId,
  type AdminFeature,
  type AdminFeatureValue,
} from "@/lib/admin-features";
import {
  BAN_DURATION_PRESETS,
  filterAdminMembers,
  summarizeAdminHealth,
  type SimpleMemberFilter,
} from "@/lib/admin-simple";
import {
  formatDate,
  formatNum,
  formatRelative,
  formatUptime,
  REASON_LABELS,
  roleLabel,
  type AdminConfigState,
  type AdminRole,
  type AdminUserDetails,
  type AdminUserRow,
  type AnalyticsPayload,
  type AuditEntry,
  type BanShieldRecord,
  type HealthPayload,
  type ReasonType,
  type SiteActivityLogEntry,
  type SiteStatusState,
  type StatsPayload,
} from "@/components/admin/admin-types";
import { cn } from "@/lib/utils";

type AdminTab = "overview" | "members" | "settings" | "logs";

// Exclure uniquement l'IA (et les actions de raccourci redondantes) des réglages plateforme
const PLATFORM_DOMAINS = ADMIN_DOMAINS.filter((d) => d.id !== "ai");
const PLATFORM_FEATURES: readonly AdminFeature[] = ADMIN_FEATURES.filter(
  (f) => f.domain !== "ai" && f.kind !== "action",
);

export interface AdminSimpleInterfaceProps {
  currentUserRole: AdminRole;
  stats: StatsPayload | null;
  analytics: AnalyticsPayload | null;
  analyticsDays: 7 | 30 | 90;
  users: AdminUserRow[];
  health: HealthPayload | null;
  siteStatus: SiteStatusState;
  bans: BanShieldRecord[];
  config: AdminConfigState | null;
  siteLogs: SiteActivityLogEntry[];
  auditEntries: AuditEntry[];
  refreshing: boolean;
  savingSite: boolean;
  checkingHealth: boolean;
  savingConfigKey: string | null;
  applyingPreset: boolean;
  onRefreshAll: () => void;
  onChangeAnalyticsDays: (days: 7 | 30 | 90) => void;
  onTestHealth: () => void;
  onSaveSiteStatus: (next: Partial<SiteStatusState>) => Promise<void>;
  onChangeRole: (target: AdminUserRow, role: AdminRole) => Promise<void>;
  onModerateUser: (
    discordId: string,
    action: "ban" | "unban" | "kick",
    reason?: string,
    durationMs?: number,
  ) => Promise<void>;
  onInspectUser: (discordId: string) => Promise<AdminUserDetails | null>;
  onAddBanShield: (payload: {
    ip?: string;
    discordId?: string;
    reason: string;
    durationHours?: number | null;
  }) => Promise<boolean>;
  onLiftBanShield: (recordId: string) => Promise<void>;
  onUpdateConfig: (key: string, value: AdminFeatureValue) => Promise<void>;
  onApplyPreset: (presetId: string) => Promise<void>;
  onRefreshLogs: () => void;
  onClearLogs: () => void;
  onRefreshAudit: () => void;
  onClearAudit: () => void;
}

function downloadFile(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminSimpleInterface({
  currentUserRole,
  stats,
  analytics,
  analyticsDays,
  users,
  health,
  siteStatus,
  bans,
  config,
  siteLogs,
  auditEntries,
  refreshing,
  savingSite,
  checkingHealth,
  savingConfigKey,
  applyingPreset,
  onRefreshAll,
  onChangeAnalyticsDays,
  onTestHealth,
  onSaveSiteStatus,
  onChangeRole,
  onModerateUser,
  onInspectUser,
  onAddBanShield,
  onLiftBanShield,
  onUpdateConfig,
  onApplyPreset,
  onRefreshLogs,
  onClearLogs,
  onRefreshAudit,
  onClearAudit,
}: AdminSimpleInterfaceProps) {
  const { preferences } = useThemePreferences();
  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);
  const isFounder = currentUserRole === "founder";

  const [tab, setTab] = useState<AdminTab>("overview");

  // Membres & inspecteur
  const [memberQuery, setMemberQuery] = useState("");
  const [memberFilter, setMemberFilter] = useState<SimpleMemberFilter>("all");
  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banDurationIndex, setBanDurationIndex] = useState(0);
  const [submittingBan, setSubmittingBan] = useState(false);

  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [inspectedUser, setInspectedUser] = useState<AdminUserDetails | null>(null);

  // Bouclier IP
  const [shieldIp, setShieldIp] = useState("");
  const [shieldDiscordId, setShieldDiscordId] = useState("");
  const [shieldReason, setShieldReason] = useState("");
  const [shieldHours, setShieldHours] = useState("");
  const [addingShield, setAddingShield] = useState(false);

  // Site lock draft
  const [reasonType, setReasonType] = useState<ReasonType>(siteStatus.reasonType);
  const [reasonTitle, setReasonTitle] = useState(siteStatus.reasonTitle);
  const [reasonMessage, setReasonMessage] = useState(siteStatus.reasonMessage);
  const [siteDraftDirty, setSiteDraftDirty] = useState(false);

  // Réglages plateforme
  const [configQuery, setConfigQuery] = useState("");
  const [configDomain, setConfigDomain] = useState<AdminDomainId | "all">("catalog");
  const [configModifiedOnly, setConfigModifiedOnly] = useState(false);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});

  // Journal & Audit + Snowflake
  const [journalView, setJournalView] = useState<"site" | "audit">("site");
  const [logQuery, setLogQuery] = useState("");
  const [logLevel, setLogLevel] = useState<"all" | "info" | "success" | "warning" | "error">("all");
  const [snowflakeInput, setSnowflakeInput] = useState("");

  const effectiveReasonType = siteDraftDirty ? reasonType : siteStatus.reasonType;
  const effectiveReasonTitle = siteDraftDirty ? reasonTitle : siteStatus.reasonTitle;
  const effectiveReasonMessage = siteDraftDirty ? reasonMessage : siteStatus.reasonMessage;

  const healthSummary = useMemo(
    () => summarizeAdminHealth(health, siteStatus),
    [health, siteStatus],
  );

  const filteredMembers = useMemo(
    () => filterAdminMembers(users, memberQuery, memberFilter),
    [memberFilter, memberQuery, users],
  );

  const servicesList = useMemo(
    () => (health ? [health.database, ...health.services] : []),
    [health],
  );

  const filteredPlatformFeatures = useMemo(() => {
    const q = configQuery.trim().toLowerCase();
    const values = config?.values ?? {};
    return PLATFORM_FEATURES.filter((feature) => {
      if (configDomain !== "all" && feature.domain !== configDomain) return false;
      if (configModifiedOnly) {
        const current = values[feature.key] ?? feature.defaultValue;
        if (current === feature.defaultValue) return false;
      }
      if (q) {
        const hay = `${feature.title} ${feature.description} ${feature.key}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [config?.values, configDomain, configModifiedOnly, configQuery]);

  const filteredSiteLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return siteLogs.filter((entry) => {
      if (logLevel !== "all" && entry.level !== logLevel) return false;
      if (q) {
        const hay =
          `${entry.details} ${entry.eventType} ${entry.username ?? ""} ${entry.path ?? ""} ${entry.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logLevel, logQuery, siteLogs]);

  const filteredAuditEntries = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return auditEntries.filter((entry) => {
      if (logLevel !== "all" && entry.severity !== logLevel) return false;
      if (q) {
        const hay =
          `${entry.actorName} ${entry.action} ${entry.target ?? ""} ${entry.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditEntries, logLevel, logQuery]);

  const decodedSnowflake = useMemo(
    () => (snowflakeInput.trim() ? decodeDiscordSnowflake(snowflakeInput) : null),
    [snowflakeInput],
  );

  const handleToggleSiteLock = async () => {
    await onSaveSiteStatus({
      isLocked: !siteStatus.isLocked,
      reasonType: effectiveReasonType,
      reasonTitle: effectiveReasonTitle.trim() || REASON_LABELS[effectiveReasonType],
      reasonMessage: effectiveReasonMessage,
    });
    setSiteDraftDirty(false);
  };

  const handleSaveSiteDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSiteStatus({
      reasonType: effectiveReasonType,
      reasonTitle: effectiveReasonTitle.trim() || REASON_LABELS[effectiveReasonType],
      reasonMessage: effectiveReasonMessage,
    });
    setSiteDraftDirty(false);
  };

  const handleConfirmBan = async () => {
    if (!banTarget) return;
    setSubmittingBan(true);
    try {
      const preset = BAN_DURATION_PRESETS[banDurationIndex];
      await onModerateUser(
        banTarget.discordId,
        "ban",
        banReason.trim() || "Non-respect des règles",
        preset?.durationMs,
      );
      setBanTarget(null);
      setBanReason("");
      setBanDurationIndex(0);
    } finally {
      setSubmittingBan(false);
    }
  };

  const handleOpenInspect = async (discordId: string) => {
    setInspectingId(discordId);
    const details = await onInspectUser(discordId);
    setInspectingId(null);
    if (details) setInspectedUser(details);
  };

  const handleSubmitShieldBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shieldIp.trim() && !shieldDiscordId.trim()) return;
    setAddingShield(true);
    try {
      const parsedHours = shieldHours.trim() ? Number(shieldHours) : null;
      const ok = await onAddBanShield({
        ...(shieldIp.trim() ? { ip: shieldIp.trim() } : {}),
        ...(shieldDiscordId.trim() ? { discordId: shieldDiscordId.trim() } : {}),
        reason: shieldReason.trim() || "Bannissement manuel",
        durationHours:
          parsedHours && Number.isFinite(parsedHours) && parsedHours > 0 ? parsedHours : null,
      });
      if (ok) {
        setShieldIp("");
        setShieldDiscordId("");
        setShieldReason("");
        setShieldHours("");
      }
    } finally {
      setAddingShield(false);
    }
  };

  const handleExportMembersCsv = () => {
    const csv = buildCsvDocument(
      [
        "Discord ID",
        "Pseudo",
        "Rôle",
        "Statut",
        "Profils",
        "Épisodes vus",
        "En liste",
        "Dernière connexion",
      ],
      filteredMembers.map((m) => [
        m.discordId,
        m.username,
        roleLabel(m.role),
        m.isBanned ? "Suspendu" : "Actif",
        m.profilesCount,
        m.historyCount,
        m.watchListCount,
        m.lastLoginAt ?? "",
      ]),
    );
    downloadFile(csv, "text/csv;charset=utf-8", "nocturia-membres.csv");
  };

  const handleExportDiagnosticJson = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      stats,
      analytics,
      health,
      siteStatus,
      configModifiedCount: config?.modifiedCount ?? 0,
    };
    downloadFile(JSON.stringify(bundle, null, 2), "application/json", "nocturia-diagnostic.json");
  };

  const glassSurface = isLightTheme
    ? "border-black/10 bg-white/78"
    : "border-white/14 bg-white/[0.05] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]";

  const glassSubtle = isLightTheme
    ? "border-black/10 bg-black/[0.03]"
    : "border-white/12 bg-white/[0.04]";

  const pillInactive = isLightTheme
    ? "border border-black/10 bg-black/[0.04] font-medium text-foreground/80 hover:bg-black/[0.08]"
    : "border border-white/14 bg-white/[0.06] font-medium text-white/80 backdrop-blur-md hover:border-white/30 hover:bg-white/[0.12] hover:text-white";

  const pillActive = isLightTheme
    ? "bg-foreground font-semibold text-background"
    : "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)]";

  const inputClass = isLightTheme
    ? "border-black/12 bg-white text-foreground placeholder:text-muted-foreground focus:border-foreground/45"
    : "border-white/16 bg-[#0d111d]/70 text-white placeholder:text-white/40 focus:border-white/38";

  const totalLang = (analytics?.languageBreakdown ?? []).reduce((s, x) => s + x.count, 0) || 1;
  const totalTheme = (analytics?.themeBreakdown ?? []).reduce((s, x) => s + x.count, 0) || 1;

  return (
    <div
      data-testid="admin-simple-view"
      className="relative isolate min-h-screen overflow-x-clip pb-28"
      style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
    >
      {/* Atmosphère cinéma */}
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute -top-32 left-[-8%] h-[600px] w-[760px] rounded-full blur-[140px]"
            style={{ background: atmospheric.topGlowRgba }}
          />
          <div
            className="absolute top-[22%] right-[-8%] h-[540px] w-[620px] rounded-full blur-[150px]"
            style={{ background: atmospheric.midGlowRgba }}
          />
          <div
            className="absolute bottom-[-8%] left-[22%] h-[500px] w-[720px] rounded-full blur-[160px]"
            style={{ background: atmospheric.bottomGlowRgba }}
          />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      <div className="mx-auto w-full max-w-[1440px] px-4 pt-10 sm:px-8 sm:pt-12 lg:px-10">
        {/* Barre supérieure avec retour vers le site */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            data-testid="admin-back-link"
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs transition-all active:scale-[0.97]",
              pillInactive,
            )}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour au site</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportDiagnosticJson}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs transition-all active:scale-[0.97]",
                pillInactive,
              )}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Diagnostic JSON</span>
            </button>
            <button
              type="button"
              onClick={onRefreshAll}
              disabled={refreshing}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs transition-all active:scale-[0.97] disabled:opacity-50",
                pillInactive,
              )}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* En-tête minimaliste */}
        <header className="mt-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1
              className={cn(
                "font-display text-4xl font-bold leading-[1.04] tracking-[-0.03em] sm:text-5xl",
                isLightTheme ? "text-foreground" : "text-white",
              )}
            >
              Administration
            </h1>
            <p
              className={cn(
                "mt-2 flex flex-wrap items-center gap-2 text-sm",
                isLightTheme ? "text-muted-foreground" : "text-white/65",
              )}
            >
              <span
                className={cn(
                  "inline-block h-2 w-2 rounded-full",
                  healthSummary.tone === "ok"
                    ? "bg-emerald-400"
                    : healthSummary.tone === "warn"
                      ? "bg-amber-400"
                      : "bg-rose-400",
                )}
              />
              <span>{healthSummary.label}</span>
              <span className="opacity-40">·</span>
              <span>{roleLabel(currentUserRole)}</span>
              {stats?.server ? (
                <>
                  <span className="opacity-40">·</span>
                  <span className="font-mono text-xs tabular-nums">
                    Uptime {formatUptime(stats.server.uptimeSeconds)}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          <button
            type="button"
            data-testid="admin-site-lock-btn"
            disabled={savingSite || !isFounder}
            onClick={() => void handleToggleSiteLock()}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-xs font-semibold transition-all active:scale-[0.97] disabled:opacity-45",
              siteStatus.isLocked
                ? "bg-emerald-400 text-[#0c1410] hover:bg-emerald-300"
                : pillActive,
            )}
          >
            {savingSite ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : siteStatus.isLocked ? (
              <Unlock className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>{siteStatus.isLocked ? "Rouvrir le site" : "Verrouiller le site"}</span>
          </button>
        </header>

        {/* Navigation 4 onglets simplifiés */}
        <div
          role="tablist"
          aria-label="Sections d'administration"
          className="mt-8 flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(
            [
              ["overview", "Aperçu"],
              ["members", `Membres (${users.length})`],
              ["settings", "Site & Réglages"],
              ["logs", "Journal & Audit"],
            ] as const
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                data-testid={`admin-tab-${id}`}
                aria-selected={active}
                onClick={() => setTab(id)}
                className={cn(
                  "h-11 shrink-0 rounded-full px-5 text-xs transition-all active:scale-[0.97]",
                  active ? pillActive : pillInactive,
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* ==================== ONGLET 1 : APERÇU & ANALYTIQUE ==================== */}
        {tab === "overview" ? (
          <div className="mt-8 space-y-6">
            {/* KPI principaux */}
            <section
              className={cn(
                "grid grid-cols-2 divide-y rounded-[26px] border backdrop-blur-xl sm:grid-cols-4 sm:divide-x sm:divide-y-0",
                glassSurface,
                isLightTheme ? "divide-black/[0.08]" : "divide-white/[0.08]",
              )}
            >
              {[
                {
                  label: "Membres",
                  value: formatNum(stats?.counts.users),
                  sub: `+${formatNum(stats?.counts.new7d)} cette semaine`,
                },
                {
                  label: "Actifs 24h",
                  value: formatNum(stats?.counts.active24h),
                  sub: `${stats?.derived.active24hRatePct ?? 0}% des membres`,
                },
                {
                  label: "Profils",
                  value: formatNum(stats?.counts.profiles),
                  sub: `${stats?.derived.avgProfilesPerUser ?? 0} / compte`,
                },
                {
                  label: "Épisodes vus",
                  value: formatNum(stats?.counts.history),
                  sub: `${formatNum(stats?.counts.list)} en liste`,
                },
              ].map((item) => (
                <div key={item.label} className="p-6">
                  <p
                    className={cn(
                      "text-xs font-medium",
                      isLightTheme ? "text-muted-foreground" : "text-white/55",
                    )}
                  >
                    {item.label}
                  </p>
                  <p
                    className={cn(
                      "mt-2 font-display text-3xl font-bold tracking-[-0.03em] tabular-nums",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    {item.value}
                  </p>
                  <p
                    className={cn(
                      "mt-1 font-mono text-[11px] tabular-nums",
                      isLightTheme ? "text-muted-foreground" : "text-white/48",
                    )}
                  >
                    {item.sub}
                  </p>
                </div>
              ))}
            </section>

            {/* Analytique & Engagement */}
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className={cn(
                      "font-display text-xl font-bold tracking-[-0.02em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    Analytique &amp; Audience
                  </h2>
                  <p
                    className={cn(
                      "mt-0.5 text-xs",
                      isLightTheme ? "text-muted-foreground" : "text-white/55",
                    )}
                  >
                    Rétention, habitudes de lecture et animés les plus suivis.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {([7, 30, 90] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChangeAnalyticsDays(d)}
                      className={cn(
                        "h-8 rounded-full px-3.5 font-mono text-[11px] transition-all",
                        analyticsDays === d ? pillActive : pillInactive,
                      )}
                    >
                      {d}j
                    </button>
                  ))}
                </div>
              </div>

              {/* Indicateurs d'engagement */}
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {
                    label: "Rétention 7j",
                    val: `${analytics?.engagement.retention7dPct ?? 0}%`,
                  },
                  {
                    label: "Rétention 30j",
                    val: `${analytics?.engagement.retention30dPct ?? 0}%`,
                  },
                  {
                    label: "Complétion",
                    val: `${analytics?.engagement.completionRatePct ?? 0}%`,
                  },
                  {
                    label: "Favoris",
                    val: `${analytics?.engagement.favoriteRatePct ?? 0}%`,
                  },
                ].map((m) => (
                  <div key={m.label} className={cn("rounded-2xl border p-4", glassSubtle)}>
                    <p
                      className={cn(
                        "text-[11px] font-medium",
                        isLightTheme ? "text-muted-foreground" : "text-white/55",
                      )}
                    >
                      {m.label}
                    </p>
                    <p
                      className={cn(
                        "mt-1 font-display text-2xl font-bold tabular-nums",
                        isLightTheme ? "text-foreground" : "text-white",
                      )}
                    >
                      {m.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Top animés vus + Top animés en liste */}
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <div>
                  <h3
                    className={cn(
                      "text-xs font-semibold uppercase tracking-[0.12em]",
                      isLightTheme ? "text-muted-foreground" : "text-white/55",
                    )}
                  >
                    Animés les plus regardés
                  </h3>
                  {analytics?.topWatchedAnime?.length ? (
                    <ul className="mt-3 space-y-2">
                      {analytics.topWatchedAnime.slice(0, 6).map((item, idx) => (
                        <li
                          key={item.animeId}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5",
                            glassSubtle,
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="font-mono text-xs text-white/45 tabular-nums">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <span
                              className={cn(
                                "truncate text-sm font-medium",
                                isLightTheme ? "text-foreground" : "text-white/92",
                              )}
                            >
                              {item.title}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-white/60 tabular-nums">
                            {formatNum(item.views)} vues
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-white/50">Aucune lecture enregistrée.</p>
                  )}
                </div>

                <div>
                  <h3
                    className={cn(
                      "text-xs font-semibold uppercase tracking-[0.12em]",
                      isLightTheme ? "text-muted-foreground" : "text-white/55",
                    )}
                  >
                    Les plus ajoutés en liste
                  </h3>
                  {analytics?.topListedAnime?.length ? (
                    <ul className="mt-3 space-y-2">
                      {analytics.topListedAnime.slice(0, 6).map((item, idx) => (
                        <li
                          key={item.animeId}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5",
                            glassSubtle,
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="font-mono text-xs text-white/45 tabular-nums">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <span
                              className={cn(
                                "truncate text-sm font-medium",
                                isLightTheme ? "text-foreground" : "text-white/92",
                              )}
                            >
                              {item.title}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-white/60 tabular-nums">
                            {formatNum(item.total)} listes
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-white/50">Aucune liste enregistrée.</p>
                  )}
                </div>
              </div>

              {/* Langues & Thèmes */}
              {analytics?.languageBreakdown?.length || analytics?.themeBreakdown?.length ? (
                <div className="mt-6 grid gap-6 border-t border-white/[0.08] pt-5 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-white/60">Langues préférées</p>
                    <div className="mt-3 space-y-2">
                      {(analytics?.languageBreakdown ?? []).slice(0, 4).map((l) => {
                        const pct = Math.round((l.count / totalLang) * 100);
                        return (
                          <div key={l.language} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-white/85">{l.language}</span>
                              <span className="font-mono text-white/55 tabular-nums">{pct}%</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                              <div
                                className="h-full rounded-full bg-[#f5f0e6]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-white/60">Thèmes utilisés</p>
                    <div className="mt-3 space-y-2">
                      {(analytics?.themeBreakdown ?? []).slice(0, 4).map((t) => {
                        const pct = Math.round((t.count / totalTheme) * 100);
                        return (
                          <div key={t.theme} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="capitalize text-white/85">{t.theme}</span>
                              <span className="font-mono text-white/55 tabular-nums">{pct}%</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                              <div
                                className="h-full rounded-full bg-white/60"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}
            </section>

            {/* Services & Serveur */}
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className={cn(
                      "font-display text-xl font-bold tracking-[-0.02em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    Services &amp; Serveur
                  </h2>
                  {health?.server ? (
                    <p className="mt-0.5 font-mono text-[11px] text-white/52 tabular-nums">
                      Node {health.server.node} · RAM {health.server.memoryMb} Mo (Heap{" "}
                      {health.server.heapUsedMb}/{health.server.heapTotalMb} Mo) · Uptime{" "}
                      {formatUptime(health.server.uptimeSeconds)}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={onTestHealth}
                  disabled={checkingHealth}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs transition-colors disabled:opacity-50",
                    pillInactive,
                  )}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", checkingHealth && "animate-spin")} />
                  <span>Tester les sondes</span>
                </button>
              </div>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {servicesList.map((svc) => (
                  <div
                    key={svc.key}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-2xl border px-4 py-3",
                      glassSubtle,
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          svc.ok ? "bg-emerald-400" : "bg-rose-400",
                        )}
                      />
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "truncate text-sm font-medium",
                            isLightTheme ? "text-foreground" : "text-white/92",
                          )}
                        >
                          {svc.name}
                        </p>
                        <p className="font-mono text-[10px] text-white/45">
                          {svc.category} · {svc.stats?.uptime ?? 100}%
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-white/60 tabular-nums">
                      {svc.ok ? `${svc.latency} ms` : "Hors ligne"}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {/* ==================== ONGLET 2 : MEMBRES & BOUCLIER IP ==================== */}
        {tab === "members" ? (
          <div className="mt-8 space-y-6">
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/50" />
                  <input
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder="Rechercher un membre ou ID Discord…"
                    className={cn(
                      "h-11 w-full rounded-full border pl-11 pr-4 text-xs outline-hidden transition-colors",
                      inputClass,
                    )}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ["all", "Tous"],
                      ["staff", "Staff"],
                      ["banned", "Suspendus"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMemberFilter(id)}
                      className={cn(
                        "h-9 rounded-full px-4 text-xs transition-colors",
                        memberFilter === id ? pillActive : pillInactive,
                      )}
                    >
                      {label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={handleExportMembersCsv}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs transition-colors",
                      pillInactive,
                    )}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="mt-5 divide-y divide-white/[0.08]">
                {filteredMembers.length === 0 ? (
                  <p className="py-10 text-center text-sm text-white/55">Aucun membre trouvé.</p>
                ) : (
                  filteredMembers.map((member) => {
                    const isProtected = member.isOwner || member.role === "founder";
                    return (
                      <div
                        key={member.discordId}
                        className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {member.avatar ? (
                            <img
                              src={member.avatar}
                              alt={member.username}
                              className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                            />
                          ) : (
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.09] font-display text-sm font-bold text-white">
                              {member.username.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p
                                className={cn(
                                  "truncate text-sm font-semibold",
                                  isLightTheme ? "text-foreground" : "text-white",
                                )}
                              >
                                {member.username}
                              </p>
                              <span className="font-mono text-[10px] text-white/48">
                                {roleLabel(member.role)}
                              </span>
                              {member.isBanned ? (
                                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-medium text-rose-200">
                                  Suspendu
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate font-mono text-[11px] text-white/50 tabular-nums">
                              {member.profilesCount} prof. · {member.historyCount} ép. ·{" "}
                              {member.watchListCount} liste · {formatRelative(member.lastLoginAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenInspect(member.discordId)}
                            disabled={inspectingId === member.discordId}
                            className={cn(
                              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs transition-colors",
                              pillInactive,
                            )}
                          >
                            {inspectingId === member.discordId ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Eye className="h-3 w-3" />
                            )}
                            <span>Fiche</span>
                          </button>

                          {isFounder && !member.isOwner ? (
                            <select
                              aria-label={`Rôle de ${member.username}`}
                              value={member.role}
                              onChange={(e) =>
                                void onChangeRole(member, e.target.value as AdminRole)
                              }
                              className="h-8 rounded-full border border-white/16 bg-white/[0.07] px-3 text-xs text-white outline-hidden"
                            >
                              <option value="user" className="bg-[#0e1018]">
                                Membre
                              </option>
                              <option value="staff" className="bg-[#0e1018]">
                                Staff
                              </option>
                              <option value="founder" className="bg-[#0e1018]">
                                Fondateur
                              </option>
                            </select>
                          ) : null}

                          {!isProtected ? (
                            member.isBanned ? (
                              <button
                                type="button"
                                onClick={() => void onModerateUser(member.discordId, "unban")}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Réactiver</span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setBanTarget(member)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25"
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  <span>Suspendre</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onModerateUser(member.discordId, "kick")}
                                  title="Fermer les sessions actives"
                                  className={cn(
                                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs transition-colors",
                                    pillInactive,
                                  )}
                                >
                                  <LogOut className="h-3 w-3" />
                                  <span>Kick</span>
                                </button>
                              </>
                            )
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Bouclier IP & Bannissements */}
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className={cn(
                      "flex items-center gap-2 font-display text-xl font-bold tracking-[-0.02em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    <Shield className="h-4.5 w-4.5 text-[#f5f0e6]" />
                    <span>Bouclier IP &amp; Bannissements ({bans.length})</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-white/55">
                    Bloque une adresse IP ou un compte Discord contre le contournement.
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => void handleSubmitShieldBan(e)}
                className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_110px_auto]"
              >
                <input
                  value={shieldIp}
                  onChange={(e) => setShieldIp(e.target.value)}
                  placeholder="Adresse IP (optionnel)"
                  className={cn("h-10 rounded-full border px-4 text-xs outline-hidden", inputClass)}
                />
                <input
                  value={shieldDiscordId}
                  onChange={(e) => setShieldDiscordId(e.target.value)}
                  placeholder="ID Discord (optionnel)"
                  className={cn("h-10 rounded-full border px-4 text-xs outline-hidden", inputClass)}
                />
                <input
                  value={shieldReason}
                  onChange={(e) => setShieldReason(e.target.value)}
                  placeholder="Motif du bannissement"
                  className={cn("h-10 rounded-full border px-4 text-xs outline-hidden", inputClass)}
                />
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={shieldHours}
                  onChange={(e) => setShieldHours(e.target.value)}
                  placeholder="Heures"
                  className={cn("h-10 rounded-full border px-4 text-xs outline-hidden", inputClass)}
                />
                <button
                  type="submit"
                  disabled={addingShield || (!shieldIp.trim() && !shieldDiscordId.trim())}
                  className={cn(
                    "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-xs transition-all disabled:opacity-45",
                    pillActive,
                  )}
                >
                  {addingShield ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Ban className="h-3.5 w-3.5" />
                  )}
                  <span>Bannir</span>
                </button>
              </form>

              {bans.length > 0 ? (
                <div className="mt-5 divide-y divide-white/[0.08]">
                  {bans.map((record) => (
                    <div
                      key={record.id}
                      className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {record.username ?? record.discordId ?? record.ips[0] ?? "Règle IP"}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-white/55">
                          {record.ips.length > 0 ? `IP: ${record.ips.join(", ")} · ` : ""}
                          {record.reason} · {record.durationLabel ?? "Permanent"}
                          {record.evasionCount > 0 ? ` · ${record.evasionCount} tentatives` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onLiftBanShield(record.id)}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Lever</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-5 text-xs text-white/50">
                  Aucun bannissement actif dans le bouclier.
                </p>
              )}
            </section>
          </div>
        ) : null}

        {/* ==================== ONGLET 3 : SITE & RÉGLAGES ==================== */}
        {tab === "settings" ? (
          <div className="mt-8 space-y-6">
            {/* Contrôle d'accès & Maintenance */}
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className={cn(
                      "font-display text-xl font-bold tracking-[-0.02em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    Accès au site &amp; Maintenance
                  </h2>
                  <p className="mt-0.5 text-xs text-white/55">
                    Personnalise l&apos;écran affiché aux visiteurs lorsque le site est verrouillé.
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-3.5 py-1 text-xs font-medium",
                    siteStatus.isLocked
                      ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                      : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
                  )}
                >
                  {siteStatus.isLocked ? "Verrouillé" : "Ouvert au public"}
                </span>
              </div>

              <form onSubmit={(e) => void handleSaveSiteDraft(e)} className="mt-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(REASON_LABELS) as ReasonType[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      disabled={!isFounder}
                      onClick={() => {
                        setReasonType(key);
                        setReasonTitle(REASON_LABELS[key]);
                        setSiteDraftDirty(true);
                      }}
                      className={cn(
                        "h-9 rounded-full px-4 text-xs transition-colors disabled:opacity-50",
                        effectiveReasonType === key ? pillActive : pillInactive,
                      )}
                    >
                      {REASON_LABELS[key]}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-white/70">Titre affiché</label>
                    <input
                      value={effectiveReasonTitle}
                      disabled={!isFounder}
                      onChange={(e) => {
                        setReasonTitle(e.target.value);
                        setSiteDraftDirty(true);
                      }}
                      placeholder="Maintenance en cours"
                      className={cn(
                        "mt-1.5 h-11 w-full rounded-2xl border px-4 text-sm outline-hidden",
                        inputClass,
                      )}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/70">
                      Message aux visiteurs
                    </label>
                    <input
                      value={effectiveReasonMessage}
                      disabled={!isFounder}
                      onChange={(e) => {
                        setReasonMessage(e.target.value);
                        setSiteDraftDirty(true);
                      }}
                      placeholder="Nous revenons dans quelques minutes…"
                      className={cn(
                        "mt-1.5 h-11 w-full rounded-2xl border px-4 text-sm outline-hidden",
                        inputClass,
                      )}
                    />
                  </div>
                </div>

                {isFounder ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="submit"
                      disabled={savingSite}
                      className={cn(
                        "inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs transition-all disabled:opacity-50",
                        pillActive,
                      )}
                    >
                      {savingSite ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      <span>Enregistrer le message</span>
                    </button>
                  </div>
                ) : null}
              </form>
            </section>

            {/* Réglages de la plateforme (sans bots ni IA) */}
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2
                    className={cn(
                      "font-display text-xl font-bold tracking-[-0.02em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    Réglages de la plateforme
                  </h2>
                  <p className="mt-0.5 text-xs text-white/55">
                    {config?.modifiedCount ?? 0} réglage(s) personnalisé(s) · Profil actif :{" "}
                    {config?.preset ?? "standard"}
                  </p>
                </div>

                {isFounder ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ADMIN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={applyingPreset}
                        onClick={() => void onApplyPreset(preset.id)}
                        className={cn(
                          "h-8 rounded-full px-3.5 text-[11px] transition-colors disabled:opacity-50",
                          config?.preset === preset.id ? pillActive : pillInactive,
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={applyingPreset}
                      onClick={() => void onApplyPreset("defaults")}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] transition-colors disabled:opacity-50",
                        pillInactive,
                      )}
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Réinitialiser</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Recherche + filtres de domaine */}
              <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1 max-w-sm">
                  <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/50" />
                  <input
                    value={configQuery}
                    onChange={(e) => setConfigQuery(e.target.value)}
                    placeholder="Filtrer un réglage…"
                    className={cn(
                      "h-10 w-full rounded-full border pl-11 pr-4 text-xs outline-hidden",
                      inputClass,
                    )}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setConfigModifiedOnly((v) => !v)}
                  className={cn(
                    "h-9 shrink-0 rounded-full px-4 text-xs transition-colors",
                    configModifiedOnly ? pillActive : pillInactive,
                  )}
                >
                  Modifiés uniquement
                </button>
              </div>

              <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setConfigDomain("all")}
                  className={cn(
                    "h-8 shrink-0 rounded-full px-3.5 text-xs transition-colors",
                    configDomain === "all" ? pillActive : pillInactive,
                  )}
                >
                  Tous
                </button>
                {PLATFORM_DOMAINS.map((domain) => (
                  <button
                    key={domain.id}
                    type="button"
                    onClick={() => setConfigDomain(domain.id)}
                    className={cn(
                      "h-8 shrink-0 rounded-full px-3.5 text-xs transition-colors",
                      configDomain === domain.id ? pillActive : pillInactive,
                    )}
                  >
                    {domain.shortLabel}
                  </button>
                ))}
              </div>

              <div className="mt-4 divide-y divide-white/[0.08]">
                {filteredPlatformFeatures.length === 0 ? (
                  <p className="py-8 text-center text-xs text-white/50">
                    Aucun réglage ne correspond à ce filtre.
                  </p>
                ) : (
                  filteredPlatformFeatures.slice(0, 60).map((feature) => {
                    const currentVal = config?.values?.[feature.key] ?? feature.defaultValue;
                    const locked = feature.tier === "founder" && !isFounder;
                    const busy = savingConfigKey === feature.key;

                    return (
                      <div
                        key={feature.key}
                        className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-white/92">{feature.title}</p>
                            {currentVal !== feature.defaultValue ? (
                              <span className="h-1.5 w-1.5 rounded-full bg-[#f5f0e6]" />
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-white/52">{feature.description}</p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {feature.kind === "toggle" ? (
                            <Switch
                              checked={Boolean(currentVal)}
                              disabled={locked || busy}
                              onCheckedChange={(checked) =>
                                void onUpdateConfig(feature.key, checked)
                              }
                            />
                          ) : feature.kind === "select" ? (
                            <select
                              value={String(currentVal)}
                              disabled={locked || busy}
                              onChange={(e) => void onUpdateConfig(feature.key, e.target.value)}
                              className="h-9 rounded-full border border-white/16 bg-white/[0.07] px-3.5 text-xs text-white outline-hidden"
                            >
                              {(feature.options ?? []).map((opt) => (
                                <option key={opt.value} value={opt.value} className="bg-[#0e1018]">
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <input
                                type={feature.kind === "number" ? "number" : "text"}
                                min={feature.min}
                                max={feature.max}
                                step={feature.step}
                                disabled={locked || busy}
                                value={draftValues[feature.key] ?? String(currentVal)}
                                onChange={(e) =>
                                  setDraftValues((prev) => ({
                                    ...prev,
                                    [feature.key]: e.target.value,
                                  }))
                                }
                                className={cn(
                                  "h-9 rounded-full border px-3.5 text-xs outline-hidden",
                                  feature.kind === "number" ? "w-24 text-right font-mono" : "w-52",
                                  inputClass,
                                )}
                              />
                              {feature.unit ? (
                                <span className="font-mono text-[11px] text-white/50">
                                  {feature.unit}
                                </span>
                              ) : null}
                              <button
                                type="button"
                                disabled={locked || busy}
                                onClick={() => {
                                  const raw = draftValues[feature.key] ?? String(currentVal);
                                  const parsed = feature.kind === "number" ? Number(raw) : raw;
                                  void onUpdateConfig(feature.key, parsed);
                                }}
                                className={cn(
                                  "h-9 rounded-full px-3.5 text-xs transition-colors disabled:opacity-45",
                                  pillInactive,
                                )}
                              >
                                {busy ? "…" : "OK"}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        ) : null}

        {/* ==================== ONGLET 4 : JOURNAL & AUDIT ==================== */}
        {tab === "logs" ? (
          <div className="mt-8 space-y-6">
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setJournalView("site")}
                    className={cn(
                      "h-9 rounded-full px-4 text-xs transition-colors",
                      journalView === "site" ? pillActive : pillInactive,
                    )}
                  >
                    Activité du site ({siteLogs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setJournalView("audit")}
                    className={cn(
                      "h-9 rounded-full px-4 text-xs transition-colors",
                      journalView === "audit" ? pillActive : pillInactive,
                    )}
                  >
                    Audit admin ({auditEntries.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={journalView === "site" ? onRefreshLogs : onRefreshAudit}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs transition-colors",
                      pillInactive,
                    )}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Actualiser</span>
                  </button>
                  {isFounder ? (
                    <button
                      type="button"
                      onClick={journalView === "site" ? onClearLogs : onClearAudit}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/12 px-4 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/22"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Vider</span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/50" />
                  <input
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                    placeholder="Filtrer par action, membre ou détail…"
                    className={cn(
                      "h-10 w-full rounded-full border pl-11 pr-4 text-xs outline-hidden",
                      inputClass,
                    )}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(["all", "info", "success", "warning", "error"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLogLevel(lvl)}
                      className={cn(
                        "h-8 rounded-full px-3 text-[11px] capitalize transition-colors",
                        logLevel === lvl ? pillActive : pillInactive,
                      )}
                    >
                      {lvl === "all" ? "Tous" : lvl}
                    </button>
                  ))}
                </div>
              </div>

              {journalView === "site" ? (
                <div className="mt-5 divide-y divide-white/[0.08]">
                  {filteredSiteLogs.length === 0 ? (
                    <p className="py-10 text-center text-sm text-white/55">
                      Aucun événement enregistré.
                    </p>
                  ) : (
                    filteredSiteLogs.slice(0, 80).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              entry.level === "error"
                                ? "bg-rose-400"
                                : entry.level === "warning"
                                  ? "bg-amber-400"
                                  : entry.level === "success"
                                    ? "bg-emerald-400"
                                    : "bg-sky-400",
                            )}
                          />
                          <p className="truncate text-sm text-white/90">{entry.details}</p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-white/48 tabular-nums">
                          {entry.username ? `${entry.username} · ` : ""}
                          {formatRelative(entry.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="mt-5 divide-y divide-white/[0.08]">
                  {filteredAuditEntries.length === 0 ? (
                    <p className="py-10 text-center text-sm text-white/55">
                      Aucune entrée d&apos;audit pour le moment.
                    </p>
                  ) : (
                    filteredAuditEntries.slice(0, 80).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm text-white/92">
                            <span className="font-semibold">{entry.actorName}</span> ·{" "}
                            {entry.details}
                          </p>
                          <p className="font-mono text-[11px] text-white/48">
                            {entry.action}
                            {entry.target ? ` → ${entry.target}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-white/48 tabular-nums">
                          {formatRelative(entry.at)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>

            {/* Utilitaire Décodeur Snowflake Discord */}
            <section
              className={cn("rounded-[26px] border p-6 backdrop-blur-xl sm:p-7", glassSurface)}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                  <Hash className="h-4 w-4 text-[#f5f0e6]" />
                  <span>Décodeur Snowflake Discord</span>
                </h2>
                <input
                  value={snowflakeInput}
                  onChange={(e) => setSnowflakeInput(e.target.value)}
                  placeholder="Coller un ID Discord (17-20 chiffres)…"
                  className={cn(
                    "h-10 w-full max-w-xs rounded-full border px-4 font-mono text-xs outline-hidden",
                    inputClass,
                  )}
                />
              </div>
              {decodedSnowflake ? (
                decodedSnowflake.valid ? (
                  <p className="mt-3 font-mono text-xs text-emerald-200 tabular-nums">
                    Compte créé le {formatDate(decodedSnowflake.createdAt, true)} (âge :{" "}
                    {decodedSnowflake.ageDays} jours)
                  </p>
                ) : (
                  <p className="mt-3 text-xs text-rose-300">Identifiant Discord invalide.</p>
                )
              ) : null}
            </section>
          </div>
        ) : null}
      </div>

      {/* Modale de suspension */}
      <Dialog open={Boolean(banTarget)} onOpenChange={(open) => !open && setBanTarget(null)}>
        <DialogContent className="max-w-md rounded-[28px] border border-white/20 bg-[#121624]/82 p-6 text-white shadow-[0_32px_90px_-18px_rgba(0,0,0,0.8)] backdrop-blur-2xl">
          <DialogTitle className="font-display text-xl font-bold text-white">
            Suspendre {banTarget?.username}
          </DialogTitle>
          <DialogDescription className="text-xs text-white/60">
            Choisis une durée et un motif clair pour cette suspension.
          </DialogDescription>

          <div className="mt-3 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {BAN_DURATION_PRESETS.map((preset, idx) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setBanDurationIndex(idx)}
                  className={cn(
                    "h-8 rounded-full px-3.5 text-xs transition-colors",
                    banDurationIndex === idx ? pillActive : pillInactive,
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <input
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Motif de la suspension…"
              className={cn(
                "h-11 w-full rounded-2xl border px-4 text-sm outline-hidden",
                inputClass,
              )}
            />
          </div>

          <DialogFooter className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setBanTarget(null)}
              className={cn("h-10 rounded-full px-5 text-xs", pillInactive)}
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={submittingBan}
              onClick={() => void handleConfirmBan()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-rose-500 px-5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
            >
              {submittingBan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Confirmer</span>
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modale d'inspection membre */}
      <Dialog
        open={Boolean(inspectedUser)}
        onOpenChange={(open) => !open && setInspectedUser(null)}
      >
        <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto rounded-[28px] border border-white/20 bg-[#121624]/84 p-6 text-white shadow-[0_32px_90px_-18px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DialogTitle className="font-display text-xl font-bold text-white">
                {inspectedUser?.user.username}
              </DialogTitle>
              <DialogDescription className="mt-0.5 font-mono text-[11px] text-white/55">
                ID {inspectedUser?.user.discordId} · {roleLabel(inspectedUser?.user.role)}
              </DialogDescription>
            </div>
            <button
              type="button"
              onClick={() => setInspectedUser(null)}
              aria-label="Fermer"
              className="grid h-8 w-8 place-items-center rounded-full border border-white/16 bg-white/[0.08] text-white/75 hover:bg-white/[0.16] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {inspectedUser ? (
            <div className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className={cn("rounded-2xl border p-3", glassSubtle)}>
                  <p className="text-white/50">Profils</p>
                  <p className="mt-1 font-display text-lg font-bold text-white">
                    {inspectedUser.profiles.length}
                  </p>
                </div>
                <div className={cn("rounded-2xl border p-3", glassSubtle)}>
                  <p className="text-white/50">Historique</p>
                  <p className="mt-1 font-display text-lg font-bold text-white">
                    {inspectedUser.watchHistory.length}
                  </p>
                </div>
                <div className={cn("rounded-2xl border p-3", glassSubtle)}>
                  <p className="text-white/50">Ma Liste</p>
                  <p className="mt-1 font-display text-lg font-bold text-white">
                    {inspectedUser.watchList.length}
                  </p>
                </div>
              </div>

              {inspectedUser.settings ? (
                <div className={cn("rounded-2xl border p-3.5", glassSubtle)}>
                  <p className="font-medium text-white/85">Préférences</p>
                  <p className="mt-1 text-white/60">
                    Thème : {inspectedUser.settings.theme ?? "par défaut"} · Langue :{" "}
                    {inspectedUser.settings.preferred_language ?? "VOSTFR"} · Autoplay :{" "}
                    {inspectedUser.settings.autoplay ? "Oui" : "Non"}
                  </p>
                </div>
              ) : null}

              {inspectedUser.profiles.length > 0 ? (
                <div>
                  <p className="mb-2 font-medium text-white/80">Profils créés</p>
                  <div className="flex flex-wrap gap-2">
                    {inspectedUser.profiles.map((p, idx) => (
                      <span
                        key={String(p["id"] ?? idx)}
                        className="rounded-full border border-white/14 bg-white/[0.06] px-3 py-1 text-white/85"
                      >
                        {String(p["name"] ?? "Profil")}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {inspectedUser.watchHistory.length > 0 ? (
                <div>
                  <p className="mb-2 font-medium text-white/80">Dernières lectures</p>
                  <ul className="space-y-1.5">
                    {inspectedUser.watchHistory.slice(0, 8).map((item, idx) => (
                      <li
                        key={String(item["id"] ?? idx)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl border px-3 py-2",
                          glassSubtle,
                        )}
                      >
                        <span className="truncate text-white/90">
                          {String(item["title"] ?? "Animé")}
                        </span>
                        <span className="shrink-0 font-mono text-white/55">
                          Ép. {String(item["episode"] ?? 1)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
