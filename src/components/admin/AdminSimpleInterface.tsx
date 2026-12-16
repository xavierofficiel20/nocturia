import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  Command,
  Cpu,
  Gamepad2,
  Globe,
  History,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Music,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Undo2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import type { AdminBotId } from "@/lib/admin-bots";
import { ADMIN_FEATURES, type AdminFeatureValue, type AdminRole } from "@/lib/admin-features";
import {
  SIMPLE_ADMIN_SECTIONS,
  computeBotFleetSummary,
  computeSystemHealthScore,
  type SimpleAdminSectionId,
} from "@/lib/admin-visuals";
import {
  formatNum,
  formatRelative,
  roleLabel,
  type AdminBotsStatePayload,
  type AdminConfigState,
  type AdminUiMode,
  type AdminUserDetails,
  type AdminUserRow,
  type AdminWorkspaceId,
  type AnalyticsPayload,
  type AuditEntry,
  type BanShieldRecord,
  type HealthPayload,
  type ModerationBotConfig,
  type ModerationBotStatePayload,
  type SiteActivityLogEntry,
  type SiteStatusState,
  type StatsPayload,
} from "./admin-types";
import { AdminModeSwitchButton } from "./AdminModeSwitchButton";
import { AdminSimpleSubViews } from "./AdminSimpleSubViews";
import { HorizontalMeter, RadialGauge } from "./AdminVisualPrimitives";

export interface AdminSimpleInterfaceProps {
  mode: AdminUiMode;
  onToggleMode: () => void;
  onOpenExpertWorkspace: (workspace: AdminWorkspaceId) => void;
  onOpenPalette: () => void;
  currentUser: {
    id: string;
    username: string;
    avatar: string | null;
    role: AdminRole;
  };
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
  onRefreshAll: () => void;
  onChangeDays: (days: number) => void;
  onProbeService: (serviceKey?: string) => void;
  onRunBot: (botId?: AdminBotId) => void;
  onRunModerationScan: (discordId?: string) => void;
  onMarkAllModerationRead: () => void;
  onUpdateModerationConfig: (patch: Partial<ModerationBotConfig>) => void;
  onToggleSiteLock: (nextLocked: boolean) => void;
  onChangeSiteStatus: (next: SiteStatusState) => void;
  onSaveSiteStatus: (override?: Partial<SiteStatusState>) => void;
  onUpdateConfigPatch: (patch: Record<string, AdminFeatureValue>) => void;
  onApplyPreset: (presetId: string) => void;
  onRunAction: (actionId: string) => void;
  onToggleModerationBot: (enabled: boolean) => void;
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
  onClearAudit: () => void;
  onClearSiteLogs: () => void;
  onRefreshSiteLogs: () => void;
  onExportAuditCsv: () => void;
  onExportSiteLogsCsv: () => void;
  onNotify: (message: string, type?: "success" | "error") => void;
  onSignOut: () => void;
}

const SECTION_ICONS: Record<SimpleAdminSectionId, typeof Sparkles> = {
  essential: Sparkles,
  users: Users,
  security: ShieldAlert,
  agents: Cpu,
  analytics: Activity,
  health: Server,
  site: Globe,
  features: Sliders,
  audit: History,
};

export function AdminSimpleInterface({
  mode,
  onToggleMode,
  onOpenExpertWorkspace,
  onOpenPalette,
  currentUser,
  isFounder,
  stats,
  analytics,
  analyticsDays,
  health,
  users,
  banShieldRecords,
  selectedDetailsId,
  selectedDetails,
  moderation,
  botsState,
  runningBotId,
  siteStatus,
  configState,
  audit,
  siteLogs,
  siteLogsSource,
  loading,
  savingSite,
  scanningModeration,
  busyAlertId,
  onRefreshAll,
  onChangeDays,
  onProbeService,
  onRunBot,
  onRunModerationScan,
  onMarkAllModerationRead,
  onUpdateModerationConfig,
  onToggleSiteLock,
  onChangeSiteStatus,
  onSaveSiteStatus,
  onUpdateConfigPatch,
  onApplyPreset,
  onRunAction,
  onToggleModerationBot,
  onResolveAlert,
  onUnsuspendUser,
  onLiftAiSuspension,
  onSelectUser,
  onRequestBanUser,
  onRequestKickUser,
  onRequestRoleChange,
  onUnbanUser,
  onBanIp,
  onLiftBanShield,
  onExportUsersCsv,
  onExportUsersJson,
  onClearAudit,
  onClearSiteLogs,
  onRefreshSiteLogs,
  onExportAuditCsv,
  onExportSiteLogsCsv,
  onNotify,
  onSignOut,
}: AdminSimpleInterfaceProps) {
  const [activeSection, setActiveSection] = useState<SimpleAdminSectionId>("essential");
  const [memberQuery, setMemberQuery] = useState("");
  const [onlyBanned, setOnlyBanned] = useState(false);

  const featureValues = configState.values;
  const [announcementDraft, setAnnouncementDraft] = useState(() =>
    String(featureValues["comm_announcement_body"] ?? ""),
  );

  const announcementEnabled = Boolean(featureValues["comm_announcement_enabled"]);
  const currentAnnouncementBody = String(featureValues["comm_announcement_body"] ?? "");

  const healthSummary = useMemo(
    () =>
      computeSystemHealthScore({
        siteStatus,
        health,
        moderation,
        botsState,
      }),
    [siteStatus, health, moderation, botsState],
  );

  const fleetSummary = useMemo(() => computeBotFleetSummary(botsState, 7), [botsState]);

  const unreadAlerts = useMemo(
    () => (moderation?.alerts ?? []).filter((a) => a.status === "active"),
    [moderation],
  );

  const bannedCount = useMemo(
    () => stats?.counts.banned ?? users.filter((u) => u.isBanned).length,
    [stats, users],
  );

  const topAnime = analytics?.topWatchedAnime?.[0];

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (onlyBanned && !u.isBanned) return false;
        if (!q) return true;
        return u.username.toLowerCase().includes(q) || u.discordId.includes(q);
      })
      .sort((a, b) => {
        if (a.isBanned !== b.isBanned && onlyBanned) return a.isBanned ? -1 : 1;
        const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
        const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 5);
  }, [users, memberQuery, onlyBanned]);

  const canModerateMember = (target: AdminUserRow) => {
    if (target.isOwner) return false;
    if (target.discordId === currentUser.id) return false;
    if (!isFounder && target.role !== "user") return false;
    return true;
  };

  const essentialSwitches = [
    {
      id: "simple-switch-ai",
      label: "Assistant IA",
      hint: "Discussion & conseils animés sur /ia",
      icon: Sparkles,
      enabled: featureValues["ai_enabled_global"] !== false,
      disabled: !isFounder,
      onToggle: () =>
        onUpdateConfigPatch({
          ai_enabled_global: !(featureValues["ai_enabled_global"] !== false),
        }),
    },
    {
      id: "simple-switch-bot",
      label: "Protection auto",
      hint: "Détection automatique des comptes abusifs",
      icon: Bot,
      enabled: moderation?.config?.enabled ?? true,
      disabled: !isFounder,
      onToggle: () => onToggleModerationBot(!(moderation?.config?.enabled ?? true)),
    },
    {
      id: "simple-switch-games",
      label: "Espace Mini-jeux",
      hint: "Accès public aux jeux sur /jeux",
      icon: Gamepad2,
      enabled: featureValues["catalog_enable_games_page"] !== false,
      disabled: !isFounder,
      onToggle: () =>
        onUpdateConfigPatch({
          catalog_enable_games_page: !(featureValues["catalog_enable_games_page"] !== false),
        }),
    },
    {
      id: "simple-switch-music",
      label: "Musique d'ambiance",
      hint: "Lecteur audio calme sur le site",
      icon: Music,
      enabled: featureValues["site_enable_ambient_music"] !== false,
      disabled: !isFounder,
      onToggle: () =>
        onUpdateConfigPatch({
          site_enable_ambient_music: !(featureValues["site_enable_ambient_music"] !== false),
        }),
    },
  ];

  const moduleTiles: Array<{
    id: Exclude<SimpleAdminSectionId, "essential">;
    title: string;
    metric: string;
    icon: typeof Users;
  }> = [
    {
      id: "users",
      title: "Membres & IP",
      metric: `${formatNum(stats?.counts.users ?? users.length)} comptes · ${banShieldRecords.length} IP`,
      icon: Users,
    },
    {
      id: "security",
      title: "Sécurité & 7 Bots",
      metric:
        healthSummary.unreadAlerts > 0
          ? `${healthSummary.unreadAlerts} alerte(s) active(s)`
          : `${fleetSummary.ok}/${fleetSummary.total} bots sains`,
      icon: ShieldAlert,
    },
    {
      id: "agents",
      title: "22 Agents IA",
      metric: "Orchestrateur & simulations",
      icon: Cpu,
    },
    {
      id: "analytics",
      title: "Statistiques",
      metric: topAnime ? `N°1 : ${topAnime.title}` : `${analyticsDays} jours d'activité`,
      icon: Activity,
    },
    {
      id: "health",
      title: "Serveur & API",
      metric:
        healthSummary.totalServices > 0
          ? `${healthSummary.onlineServices}/${healthSummary.totalServices} en ligne · ${healthSummary.avgLatencyMs} ms`
          : "Sondes prêtes",
      icon: Server,
    },
    {
      id: "site",
      title: "Site & Annonces",
      metric: siteStatus.isLocked ? "Maintenance active" : "Site ouvert · Profils 1 clic",
      icon: Globe,
    },
    {
      id: "features",
      title: "300 Réglages",
      metric: `${configState.modifiedCount} personnalisé${configState.modifiedCount > 1 ? "s" : ""}`,
      icon: Sliders,
    },
    {
      id: "audit",
      title: "Journaux & Outils",
      metric: `${audit.length} audit${audit.length > 1 ? "s" : ""} · ${siteLogs.length} log${siteLogs.length > 1 ? "s" : ""}`,
      icon: History,
    },
  ];

  const handlePublishAnnouncement = () => {
    const text = (announcementDraft || currentAnnouncementBody).trim();
    if (!text) return;
    onUpdateConfigPatch({
      comm_announcement_title: "Information Nocturia",
      comm_announcement_body: text,
      comm_announcement_severity: "info",
      comm_announcement_enabled: true,
    });
  };

  const handleHideAnnouncement = () => {
    onUpdateConfigPatch({ comm_announcement_enabled: false });
  };

  const statusDotClass =
    healthSummary.tone === "critical"
      ? "bg-red-400"
      : healthSummary.tone === "warning" || healthSummary.tone === "maintenance"
        ? "bg-amber-400"
        : "bg-emerald-400";

  return (
    <div
      data-testid="admin-simple-view"
      className="nx-admin-simple-canvas min-h-screen text-zinc-100"
    >
      {/* Barre supérieure épurée */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#08090e]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              id="admin-simple-back-link"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
              title="Retourner sur le site Nocturia"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Site</span>
            </Link>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/15 text-primary">
                <Shield className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-white">
                  Nocturia Admin
                </p>
                <p className="truncate text-[11px] text-zinc-400">
                  {currentUser.username} · {roleLabel(currentUser.role)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <AdminModeSwitchButton mode={mode} onToggle={onToggleMode} />

            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Recherche rapide"
              title="Recherche rapide (⌘K)"
              className="hidden h-9 items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-3 text-xs text-zinc-300 transition-colors hover:border-white/20 hover:text-white md:inline-flex"
            >
              <Command className="h-3.5 w-3.5 text-zinc-400" />
              <span className="text-[11px] text-zinc-400">⌘K</span>
            </button>

            <button
              id="admin-simple-refresh-btn"
              type="button"
              onClick={onRefreshAll}
              disabled={loading || scanningModeration}
              aria-label="Actualiser les données"
              title="Actualiser"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.09] bg-white/[0.03] text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              id="admin-simple-signout-btn"
              type="button"
              onClick={onSignOut}
              aria-label="Se déconnecter"
              title="Se déconnecter"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.02] text-zinc-400 transition-colors hover:border-red-500/30 hover:text-red-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Barre de navigation visuelle calme : 100 % des espaces accessibles en 1 clic */}
        <nav
          aria-label="Navigation simplifiée"
          className="border-t border-white/[0.05] bg-[#08090e]/70"
        >
          <div className="no-scrollbar mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
            {SIMPLE_ADMIN_SECTIONS.map((sec) => {
              const Icon = SECTION_ICONS[sec.id];
              const isActive = activeSection === sec.id;
              const showAlertDot = sec.id === "security" && healthSummary.unreadAlerts > 0;
              return (
                <button
                  key={sec.id}
                  type="button"
                  data-testid={`simple-nav-${sec.id}`}
                  onClick={() => setActiveSection(sec.id)}
                  className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-white text-zinc-950"
                      : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{sec.shortLabel}</span>
                  {showAlertDot ? (
                    <span
                      className={`h-2 w-2 rounded-full ${isActive ? "bg-red-500" : "bg-red-400"}`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6 sm:py-9">
        {activeSection !== "essential" ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveSection("essential")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Retour à l&apos;essentiel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenExpertWorkspace(activeSection === "security" ? "moderation" : activeSection)
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
              >
                <span>Ouvrir dans la vue détaillée</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <AdminSimpleSubViews
              section={activeSection}
              currentUserId={currentUser.id}
              isFounder={isFounder}
              stats={stats}
              analytics={analytics}
              analyticsDays={analyticsDays}
              health={health}
              users={users}
              banShieldRecords={banShieldRecords}
              selectedDetailsId={selectedDetailsId}
              selectedDetails={selectedDetails}
              moderation={moderation}
              botsState={botsState}
              runningBotId={runningBotId}
              siteStatus={siteStatus}
              configState={configState}
              audit={audit}
              siteLogs={siteLogs}
              siteLogsSource={siteLogsSource}
              loading={loading}
              savingSite={savingSite}
              scanningModeration={scanningModeration}
              busyAlertId={busyAlertId}
              onChangeDays={onChangeDays}
              onProbeService={onProbeService}
              onRunBot={onRunBot}
              onRunModerationScan={onRunModerationScan}
              onMarkAllModerationRead={onMarkAllModerationRead}
              onUpdateModerationConfig={onUpdateModerationConfig}
              onResolveAlert={onResolveAlert}
              onUnsuspendUser={onUnsuspendUser}
              onLiftAiSuspension={onLiftAiSuspension}
              onSelectUser={onSelectUser}
              onRequestBanUser={onRequestBanUser}
              onRequestKickUser={onRequestKickUser}
              onRequestRoleChange={onRequestRoleChange}
              onUnbanUser={onUnbanUser}
              onBanIp={onBanIp}
              onLiftBanShield={onLiftBanShield}
              onExportUsersCsv={onExportUsersCsv}
              onExportUsersJson={onExportUsersJson}
              onChangeSiteStatus={onChangeSiteStatus}
              onSaveSiteStatus={onSaveSiteStatus}
              onUpdateConfigPatch={onUpdateConfigPatch}
              onApplyPreset={onApplyPreset}
              onRunAction={onRunAction}
              onClearAudit={onClearAudit}
              onClearSiteLogs={onClearSiteLogs}
              onRefreshSiteLogs={onRefreshSiteLogs}
              onExportAuditCsv={onExportAuditCsv}
              onExportSiteLogsCsv={onExportSiteLogsCsv}
              onNotify={onNotify}
            />
          </>
        ) : (
          <>
            {/* 1. Grand Verdict Santé Visuel avec Jauge Radiale */}
            <section
              aria-label="État général du site"
              className="nx-admin-simple-card rounded-3xl p-6 sm:p-8"
            >
              <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                  <RadialGauge
                    value={healthSummary.score}
                    size={96}
                    strokeWidth={8}
                    tone={
                      healthSummary.tone === "critical"
                        ? "critical"
                        : healthSummary.tone === "warning" || healthSummary.tone === "maintenance"
                          ? "warning"
                          : "healthy"
                    }
                    valueText={`${healthSummary.score}`}
                    sublabel="santé"
                  />
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300">
                      <span className={`h-2.5 w-2.5 rounded-full ${statusDotClass}`} />
                      <span>{healthSummary.badge}</span>
                      {healthSummary.totalServices > 0 ? (
                        <span className="text-zinc-500">
                          · {healthSummary.onlineServices}/{healthSummary.totalServices} services en
                          ligne
                        </span>
                      ) : null}
                    </div>

                    <h1 className="nx-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                      {healthSummary.title}
                    </h1>

                    <p className="max-w-xl text-sm leading-relaxed text-zinc-400">
                      {healthSummary.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  {isFounder ? (
                    <button
                      id="admin-simple-lock-toggle"
                      type="button"
                      disabled={savingSite}
                      onClick={() => onToggleSiteLock(!siteStatus.isLocked)}
                      className={
                        siteStatus.isLocked
                          ? "inline-flex h-11 items-center gap-2 rounded-2xl bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-50"
                          : "inline-flex h-11 items-center gap-2 rounded-2xl border border-white/[0.14] bg-white/[0.05] px-5 text-sm font-medium text-white transition-colors hover:bg-white/[0.1] disabled:opacity-50"
                      }
                    >
                      {savingSite ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : siteStatus.isLocked ? (
                        <Unlock className="h-4 w-4" />
                      ) : (
                        <Lock className="h-4 w-4" />
                      )}
                      <span>
                        {siteStatus.isLocked ? "Rouvrir le site" : "Mettre en maintenance"}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onRefreshAll}
                      disabled={loading}
                      className="inline-flex h-11 items-center gap-2 rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Vérifier l&apos;état</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Chiffres Visuels (une seule élévation, barres proportionnelles propres) */}
              <div className="mt-8 grid grid-cols-2 gap-6 border-t border-white/[0.07] pt-6 sm:grid-cols-4">
                <div className="space-y-2">
                  <p className="text-xs text-zinc-400">Membres inscrits</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                    {loading && !stats ? "…" : formatNum(stats?.counts.users ?? users.length)}
                  </p>
                  <HorizontalMeter pct={100} tone="primary" />
                  <p className="text-[11px] text-zinc-500">
                    +{formatNum(stats?.counts.new7d)} cette semaine
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-zinc-400">Visiteurs (24 h)</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                    {loading && !stats ? "…" : formatNum(stats?.counts.active24h)}
                  </p>
                  <HorizontalMeter
                    pct={Math.max(8, stats?.derived.active24hRatePct ?? 0)}
                    tone="emerald"
                  />
                  <p className="text-[11px] text-zinc-500">
                    {stats?.derived.active24hRatePct ?? 0} % des membres
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-zinc-400">Épisodes lancés</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">
                    {loading && !stats ? "…" : formatNum(stats?.counts.history, true)}
                  </p>
                  <HorizontalMeter
                    pct={Math.max(16, analytics?.engagement?.completionRatePct ?? 68)}
                    tone="primary"
                  />
                  <p className="truncate text-[11px] text-zinc-500">
                    {topAnime ? `N°1 : ${topAnime.title}` : "Catalogue actif"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyBanned((prev) => !prev)}
                  className="space-y-2 text-left transition-opacity hover:opacity-90"
                >
                  <p className="text-xs text-zinc-400">Suspendus</p>
                  <p
                    className={`font-mono text-2xl font-semibold tabular-nums sm:text-3xl ${
                      bannedCount > 0 ? "text-red-400" : "text-emerald-400"
                    }`}
                  >
                    {loading && !stats ? "…" : formatNum(bannedCount)}
                  </p>
                  <HorizontalMeter
                    pct={
                      bannedCount > 0
                        ? Math.min(100, Math.max(12, stats?.derived.banRatePct ?? 12))
                        : 0
                    }
                    tone={bannedCount > 0 ? "red" : "emerald"}
                  />
                  <p className="text-[11px] text-zinc-500">
                    {onlyBanned ? "Filtre actif ↓" : "Cliquer pour filtrer"}
                  </p>
                </button>
              </div>
            </section>

            {/* 2. Alertes prioritaires (uniquement si présentes) */}
            {unreadAlerts.length > 0 ? (
              <section
                aria-label="Alertes à vérifier"
                className="rounded-3xl border border-red-500/25 bg-red-500/[0.06] p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert className="h-5 w-5 text-red-400" />
                    <h2 className="text-base font-semibold text-white">
                      {unreadAlerts.length} alerte{unreadAlerts.length > 1 ? "s" : ""} à traiter
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection("security")}
                    className="text-xs font-medium text-red-200 hover:text-white"
                  >
                    Tout voir →
                  </button>
                </div>
                <ul className="mt-4 divide-y divide-white/[0.08]">
                  {unreadAlerts.slice(0, 3).map((alert) => {
                    const isBusy = busyAlertId === alert.id;
                    return (
                      <li
                        key={alert.id}
                        className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white">{alert.username}</p>
                          <p className="mt-0.5 text-xs text-red-200/80">{alert.summary}</p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onResolveAlert(alert.id, "false_positive")}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.15] bg-black/30 px-3 text-xs font-medium text-white hover:bg-white/[0.08] disabled:opacity-50"
                          >
                            <Undo2 className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Réactiver le compte</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onResolveAlert(alert.id, "resolve")}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-red-500 px-3 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Classer l&apos;alerte</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            {/* 3. Tous les espaces de la vue détaillée en version ultra-simple */}
            <section aria-label="Tous les espaces simplifiés" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Tous les outils, en version simplifiée
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Retrouvez chaque fonction du tableau complet sans aucune complexité visuelle
                  </p>
                </div>
                <span className="hidden text-xs text-zinc-500 sm:inline">
                  {ADMIN_FEATURES.length} réglages · 7 bots · 22 agents IA
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {moduleTiles.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => setActiveSection(tile.id)}
                      className="nx-admin-simple-card group flex flex-col justify-between rounded-2xl p-4 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/[0.05] text-zinc-200 transition-colors group-hover:bg-primary/15 group-hover:text-primary">
                          <Icon className="h-4 w-4" />
                        </span>
                        <ArrowRight className="h-4 w-4 text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-200" />
                      </div>
                      <div className="mt-4">
                        <p className="text-sm font-semibold text-white">{tile.title}</p>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">{tile.metric}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. Grille 2 colonnes : Interrupteurs essentiels & Message aux visiteurs */}
            <div className="grid gap-6 md:grid-cols-2">
              <section
                aria-label="Fonctions principales"
                className="nx-admin-simple-card rounded-3xl p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Fonctions du site</h2>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Activez ou coupez une fonction en un clic
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection("features")}
                    className="text-xs font-medium text-zinc-400 hover:text-white"
                  >
                    Voir les 300 →
                  </button>
                </div>

                <div className="mt-5 divide-y divide-white/[0.06]">
                  {essentialSwitches.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                              item.enabled
                                ? "bg-primary/15 text-primary"
                                : "bg-white/[0.05] text-zinc-500"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">{item.label}</p>
                            <p className="truncate text-xs text-zinc-500">{item.hint}</p>
                          </div>
                        </div>

                        <button
                          id={item.id}
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          aria-label={item.label}
                          disabled={item.disabled}
                          onClick={item.onToggle}
                          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            item.enabled
                              ? "border-primary/60 bg-primary"
                              : "border-white/[0.14] bg-white/[0.07]"
                          }`}
                        >
                          <span
                            className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                              item.enabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section
                aria-label="Message d'annonce sur le site"
                className="nx-admin-simple-card flex flex-col justify-between rounded-3xl p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">
                        <Megaphone className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="text-base font-semibold text-white">
                          Message aux visiteurs
                        </h2>
                        <p className="text-xs text-zinc-400">
                          Bandeau affiché tout en haut de Nocturia
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        announcementEnabled ? "text-emerald-400" : "text-zinc-500"
                      }`}
                    >
                      {announcementEnabled ? "Affiché" : "Masqué"}
                    </span>
                  </div>

                  <textarea
                    id="admin-simple-announcement-input"
                    disabled={!isFounder}
                    value={announcementDraft}
                    onChange={(e) => setAnnouncementDraft(e.target.value)}
                    placeholder="Ex : Nouveaux épisodes de la saison disponibles ce soir à 21h !"
                    className="mt-5 min-h-[118px] w-full rounded-2xl border border-white/[0.09] bg-[#090a0f] p-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none disabled:opacity-50"
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  {announcementEnabled ? (
                    <button
                      id="admin-simple-hide-announcement"
                      type="button"
                      disabled={!isFounder}
                      onClick={handleHideAnnouncement}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.12] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Retirer du site</span>
                    </button>
                  ) : null}
                  <button
                    id="admin-simple-publish-announcement"
                    type="button"
                    disabled={!isFounder || !(announcementDraft || currentAnnouncementBody).trim()}
                    onClick={handlePublishAnnouncement}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{announcementEnabled ? "Mettre à jour" : "Afficher sur le site"}</span>
                  </button>
                </div>
              </section>
            </div>

            {/* 5. Recherche & Modération Membre Express */}
            <section
              aria-label="Membres et modération rapide"
              className="nx-admin-simple-card rounded-3xl p-6"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-semibold text-white">Trouver un membre</h2>
                  <p className="text-xs text-zinc-400">
                    Recherchez un pseudo Discord pour suspendre ou réactiver son accès
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#090a0f] p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setOnlyBanned(false)}
                      className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                        !onlyBanned
                          ? "bg-white/[0.12] text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Récents ({users.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyBanned(true)}
                      className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                        onlyBanned
                          ? "bg-red-500/20 text-red-300"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Suspendus ({bannedCount})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveSection("users")}
                    className="text-xs font-medium text-zinc-400 hover:text-white"
                  >
                    Gérer tout & IP →
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-[#090a0f] px-4 py-2.5">
                <Search className="h-4 w-4 shrink-0 text-zinc-500" />
                <input
                  id="admin-simple-member-search"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Tapez un pseudo Discord…"
                  className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                {memberQuery ? (
                  <button
                    type="button"
                    onClick={() => setMemberQuery("")}
                    aria-label="Effacer la recherche"
                    className="text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>

              {filteredMembers.length > 0 ? (
                <ul className="mt-4 divide-y divide-white/[0.06]">
                  {filteredMembers.map((member) => {
                    const moderatable = canModerateMember(member);
                    return (
                      <li
                        key={member.discordId}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                      >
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
                              {member.role !== "user" ? (
                                <span className="text-xs font-medium text-primary">
                                  · {roleLabel(member.role)}
                                </span>
                              ) : null}
                              {member.isBanned ? (
                                <span className="text-xs font-medium text-red-400">· Suspendu</span>
                              ) : null}
                            </div>
                            <p className="truncate text-xs text-zinc-500">
                              {member.isBanned && (member.banCleanReason || member.banReason)
                                ? `Motif : ${member.banCleanReason || member.banReason}`
                                : member.lastWatched?.title
                                  ? `Dernier animé : ${member.lastWatched.title}`
                                  : `Dernière visite : ${formatRelative(member.lastLoginAt)}`}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {member.isBanned ? (
                            <button
                              type="button"
                              disabled={!moderatable}
                              onClick={() => onUnbanUser(member.discordId)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-40"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              <span>Réactiver</span>
                            </button>
                          ) : moderatable ? (
                            <button
                              type="button"
                              onClick={() => onRequestBanUser(member)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspendre</span>
                            </button>
                          ) : (
                            <span className="text-xs text-zinc-500">Protégé</span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="py-8 text-center text-sm text-zinc-500">
                  {onlyBanned
                    ? "Aucun membre n'est suspendu actuellement."
                    : "Aucun membre ne correspond à cette recherche."}
                </p>
              )}
            </section>

            {/* 6. Passerelle douce vers le Mode Détaillé */}
            <section
              aria-label="Passer au mode Détaillé"
              className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-white/[0.08] bg-[#0e1017] px-6 py-5 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/[0.06] text-zinc-200">
                  <Layers className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Envie du cockpit multi-panneaux avec inspecteur et console ?
                  </p>
                  <p className="text-xs text-zinc-400">
                    La vue détaillée affiche toutes vos métriques, graphiques et terminal CLI côte à
                    côte.
                  </p>
                </div>
              </div>

              <button
                id="admin-simple-go-expert-btn"
                type="button"
                onClick={() => onOpenExpertWorkspace("command")}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl bg-white px-4 text-xs font-semibold text-zinc-950 transition-opacity hover:opacity-90"
              >
                <span>Ouvrir la vue détaillée</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
