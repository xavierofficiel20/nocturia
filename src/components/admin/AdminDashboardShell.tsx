import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Bot,
  Command,
  Loader2,
  Lock,
  Menu,
  PanelRight,
  RefreshCw,
  Shield,
  ShieldAlert,
  Terminal,
  Unlock,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  ADMIN_FEATURES,
  OWNER_DISCORD_ID,
  buildCsvDocument,
  countAdminFeatures,
  getDefaultFeatureValues,
  type AdminFeature,
  type AdminFeatureValue,
} from "@/lib/admin-features";
import { DURATION_PRESETS } from "@/lib/moderation-bot";
import {
  WORKSPACE_LABELS,
  formatNum,
  formatUptime,
  type AdminBotId,
  type AdminBotsStatePayload,
  type AdminConfigState,
  type AdminRole,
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
  type ReasonType,
  type SiteActivityLogEntry,
  type SiteStatusState,
  type StatsPayload,
} from "./admin-types";
import { AdminModeSwitchButton } from "./AdminModeSwitchButton";
import { AdminSimpleInterface } from "./AdminSimpleInterface";
import { AdminSidebar } from "./AdminSidebar";
import { AdminMissionControlSection } from "./AdminMissionControlSection";
import { AdminOverviewSection } from "./AdminOverviewSection";
import { AdminAnalyticsSection } from "./AdminAnalyticsSection";
import { AdminUsersSection, type UserQuickFilter } from "./AdminUsersSection";
import { AdminModerationSection } from "./AdminModerationSection";
import { AdminHealthSection } from "./AdminHealthSection";
import { AdminSiteControlSection } from "./AdminSiteControlSection";
import { AdminFeatureCenter } from "./AdminFeatureCenter";
import { AdminAuditSection } from "./AdminAuditSection";
import { AdminCommandPalette } from "./AdminCommandPalette";
import { MultiAgentControlCenter } from "./MultiAgentControlCenter";
import { AdminExpertInspector, type ExpertInspectorTab } from "./AdminExpertInspector";
import { AdminLiveConsoleDrawer } from "./AdminLiveConsoleDrawer";

const UI_MODE_STORAGE_KEY = "nocturia:admin-ui-mode";

const ORDERED_EXPERT_WORKSPACES: AdminWorkspaceId[] = [
  "command",
  "overview",
  "analytics",
  "users",
  "moderation",
  "agents",
  "health",
  "site",
  "features",
  "audit",
];

function readInitialUiMode(fallback: AdminUiMode): AdminUiMode {
  if (typeof window === "undefined") return fallback;
  try {
    const stored = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (stored === "simple" || stored === "expert") return stored;
  } catch {
    // Ignore storage access errors
  }
  return fallback;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface AdminDashboardShellProps {
  defaultMode?: AdminUiMode;
}

export function AdminDashboardShell({ defaultMode = "simple" }: AdminDashboardShellProps = {}) {
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();

  const [uiMode, setUiMode] = useState<AdminUiMode>(() => readInitialUiMode(defaultMode));
  const [workspace, setWorkspace] = useState<AdminWorkspaceId>("command");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<ExpertInspectorTab>("system");
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleExpanded, setConsoleExpanded] = useState(false);

  const [featureFocusQuery, setFeatureFocusQuery] = useState<string>("");
  const [auditSubTab, setAuditSubTab] = useState<"log" | "site_logs" | "diff" | "snowflake">("log");

  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [banShieldRecords, setBanShieldRecords] = useState<BanShieldRecord[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [siteLogs, setSiteLogs] = useState<SiteActivityLogEntry[]>([]);
  const [siteLogsSource, setSiteLogsSource] = useState<"supabase" | "memory">("memory");
  const [siteStatus, setSiteStatus] = useState<SiteStatusState>({
    isLocked: false,
    reasonType: "maintenance",
    reasonTitle: "Site en maintenance",
    reasonMessage: "Nocturia est temporairement indisponible.",
    updatedAt: null,
  });
  const [configState, setConfigState] = useState<AdminConfigState>(() => ({
    totalFeatures: countAdminFeatures(),
    values: getDefaultFeatureValues(),
    modifiedCount: 0,
    preset: "production",
    updatedAt: null,
    updatedBy: null,
    storage: "memory",
    persisted: false,
    storageError: null,
  }));

  const [configSaveStatus, setConfigSaveStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const pendingPatchRef = useRef<Record<string, AdminFeatureValue>>({});
  const flushingPatchRef = useRef(false);

  const [loadingCore, setLoadingCore] = useState(false);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [savingSite, setSavingSite] = useState(false);

  const [moderation, setModeration] = useState<ModerationBotStatePayload | null>(null);
  const [botsState, setBotsState] = useState<AdminBotsStatePayload | null>(null);
  const [runningBotId, setRunningBotId] = useState<null | "all" | AdminBotId>(null);
  const [scanningModeration, setScanningModeration] = useState(false);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [savingModerationConfig, setSavingModerationConfig] = useState(false);

  const [userQuickFilter, setUserQuickFilter] = useState<UserQuickFilter>("all");
  const [selectedDetailsId, setSelectedDetailsId] = useState<string | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<AdminUserDetails | null>(null);

  const [modal, setModal] = useState<null | "ban" | "kick" | "role" | "bulk_ban">(null);
  const [modalTarget, setModalTarget] = useState<AdminUserRow | null>(null);
  const [bulkBanIds, setBulkBanIds] = useState<string[]>([]);
  const [modalRole, setModalRole] = useState<AdminRole>("user");
  const [modalReason, setModalReason] = useState("");
  const [modalDurationMs, setModalDurationMs] = useState<number>(
    DURATION_PRESETS[2]?.ms ?? 24 * 60 * 60 * 1000,
  );
  const [modalBusy, setModalBusy] = useState(false);

  const [toast, setToast] = useState<null | { type: "success" | "error"; message: string }>(null);

  const isFounder = user?.role === "founder";
  const isOwner = user?.id === OWNER_DISCORD_ID;
  const canAccess = Boolean(user?.canAccessAdmin);

  const notify = useCallback((message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
  }, []);

  const persistUiMode = useCallback((next: AdminUiMode) => {
    setUiMode(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(UI_MODE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const toggleUiMode = useCallback(() => {
    setUiMode((prev) => {
      const next: AdminUiMode = prev === "simple" ? "expert" : "simple";
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(UI_MODE_STORAGE_KEY, next);
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchStats = useCallback(async () => {
    const res = await fetch("/api/admin/stats", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as StatsPayload;
      if (data.ok) setStats(data);
    }
  }, []);

  const fetchAnalytics = useCallback(
    async (days = analyticsDays) => {
      const res = await fetch(`/api/admin/analytics?days=${days}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as AnalyticsPayload;
        if (data.ok) setAnalytics(data);
      }
    },
    [analyticsDays],
  );

  const fetchUsers = useCallback(async () => {
    const res = await fetch("/api/admin/users", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; users?: AdminUserRow[] };
      if (data.ok && Array.isArray(data.users)) setUsers(data.users);
    }
  }, []);

  const fetchBanShield = useCallback(async () => {
    const res = await fetch("/api/admin/bans", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; records?: BanShieldRecord[] };
      if (data.ok && Array.isArray(data.records)) setBanShieldRecords(data.records);
    }
  }, []);

  const fetchAudit = useCallback(async () => {
    const res = await fetch("/api/admin/audit?limit=250", {
      credentials: "include",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; entries?: AuditEntry[] };
      if (data.ok && Array.isArray(data.entries)) setAudit(data.entries);
    }
  }, []);

  const fetchSiteLogs = useCallback(async () => {
    const res = await fetch("/api/admin/logs?limit=250", {
      credentials: "include",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok: boolean;
        logs?: SiteActivityLogEntry[];
        source?: "supabase" | "memory";
      };
      if (data.ok && Array.isArray(data.logs)) {
        setSiteLogs(data.logs);
        if (data.source) setSiteLogsSource(data.source);
      }
    }
  }, []);

  const fetchConfig = useCallback(async () => {
    const res = await fetch("/api/admin/config", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as AdminConfigState & { ok: boolean };
      if (data.ok) {
        setConfigState({
          totalFeatures: data.totalFeatures ?? countAdminFeatures(),
          values: data.values ?? getDefaultFeatureValues(),
          modifiedCount: data.modifiedCount ?? 0,
          preset: data.preset ?? "production",
          updatedAt: data.updatedAt ?? null,
          updatedBy: data.updatedBy ?? null,
          storage: data.storage ?? "memory",
          persisted: data.persisted ?? false,
          storageError: data.storageError ?? null,
        });
      }
    }
  }, []);

  const fetchSiteStatus = useCallback(async () => {
    const res = await fetch("/api/site/status", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSiteStatus({
        isLocked: Boolean(data.isLocked),
        reasonType: (data.reasonType as ReasonType) || "maintenance",
        reasonTitle: data.reasonTitle || "Site en maintenance",
        reasonMessage: data.reasonMessage || "Nocturia est temporairement indisponible.",
        updatedAt: data.updatedAt ?? null,
      });
    }
  }, []);

  const fetchModeration = useCallback(async () => {
    const res = await fetch("/api/admin/moderation", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as ModerationBotStatePayload & { ok: boolean };
      if (data.ok) {
        setModeration({
          config: data.config,
          alerts: data.alerts,
          activeSuspensions: data.activeSuspensions,
          aiIncidents: data.aiIncidents ?? [],
          activeAiSuspensions: data.activeAiSuspensions ?? [],
          evaluations: data.evaluations,
          lastScanAt: data.lastScanAt,
          lastScanTrigger: data.lastScanTrigger,
          stats: data.stats,
          storage: data.storage,
        });
      }
    }
  }, []);

  const fetchUserDetails = useCallback(async (discordId: string) => {
    const res = await fetch(`/api/admin/user-details?discordId=${encodeURIComponent(discordId)}`, {
      credentials: "include",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as AdminUserDetails & { ok: boolean };
      if (data.ok) setSelectedDetails(data);
    }
  }, []);

  const fetchAdminBots = useCallback(async () => {
    const res = await fetch("/api/admin/bots", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as AdminBotsStatePayload & { ok: boolean };
      if (data.ok) {
        setBotsState({
          definitions: data.definitions,
          reports: data.reports,
          lastFullRunAt: data.lastFullRunAt,
          storage: data.storage,
          totals: data.totals,
        });
      }
    }
  }, []);

  const runAdminBot = useCallback(
    async (botId: "all" | AdminBotId) => {
      setRunningBotId(botId);
      try {
        const res = await fetch("/api/admin/bots/run", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ botId }),
        });
        const data = (await res.json()) as AdminBotsStatePayload & {
          ok: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible d'exécuter le bot de vérification", "error");
          return;
        }
        setBotsState({
          definitions: data.definitions,
          reports: data.reports,
          lastFullRunAt: data.lastFullRunAt,
          storage: data.storage,
          totals: data.totals,
        });
        if (botId === "all") {
          notify(
            `7 bots exécutés : ${data.totals.okCount} OK, ${data.totals.warningCount} vigilance(s), ${data.totals.criticalCount} critique(s).`,
          );
        } else {
          const def = data.definitions.find((d) => d.id === botId);
          notify(`${def?.shortName ?? botId} : vérification terminée.`);
        }
        if (botId === "all" || botId === "moderation") {
          void fetchModeration();
          void fetchUsers();
          void fetchStats();
        }
        void fetchAudit();
      } catch {
        notify("Erreur réseau lors de l'exécution du bot", "error");
      } finally {
        setRunningBotId(null);
      }
    },
    [fetchAudit, fetchModeration, fetchStats, fetchUsers, notify],
  );

  const runModerationBotScan = useCallback(
    async (discordId?: string) => {
      setScanningModeration(true);
      try {
        const res = await fetch("/api/admin/moderation/scan", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(discordId ? { discordId } : {}),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible de lancer l'analyse du bot", "error");
          return;
        }
        setModeration({
          config: data.config,
          alerts: data.alerts,
          activeSuspensions: data.activeSuspensions,
          aiIncidents: data.aiIncidents ?? [],
          activeAiSuspensions: data.activeAiSuspensions ?? [],
          evaluations: data.evaluations,
          lastScanAt: data.lastScanAt,
          lastScanTrigger: data.lastScanTrigger,
          stats: data.stats,
          storage: data.storage,
        });
        const summary = data.summary as
          { scannedCount: number; flaggedCount: number; suspendedCount: number } | undefined;
        if (summary) {
          notify(
            `Analyse terminée : ${summary.scannedCount} compte(s) vérifié(s), ${summary.flaggedCount} signalement(s), ${summary.suspendedCount} suspension(s).`,
          );
        } else {
          notify("Analyse du bot de modération terminée.");
        }
        void fetchUsers();
        void fetchStats();
        void fetchAudit();
      } catch {
        notify("Erreur réseau lors de l'analyse du bot", "error");
      } finally {
        setScanningModeration(false);
      }
    },
    [fetchAudit, fetchStats, fetchUsers, notify],
  );

  const handleMarkAllModerationRead = useCallback(async () => {
    const res = await fetch("/api/admin/moderation/alerts/read-all", {
      method: "POST",
      credentials: "include",
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      notify(data.error || "Impossible de marquer les alertes comme lues", "error");
      return;
    }
    setModeration({
      config: data.config,
      alerts: data.alerts,
      activeSuspensions: data.activeSuspensions,
      aiIncidents: data.aiIncidents ?? [],
      activeAiSuspensions: data.activeAiSuspensions ?? [],
      evaluations: data.evaluations,
      lastScanAt: data.lastScanAt,
      lastScanTrigger: data.lastScanTrigger,
      stats: data.stats,
      storage: data.storage,
    });
    notify("Toutes les alertes de modération ont été marquées comme lues.");
  }, [notify]);

  const handleModerationAlertAction = useCallback(
    async (params: {
      alertId: string;
      action: "acknowledge" | "resolve" | "unsuspend" | "false_positive" | "extend";
      durationMs?: number;
      addToWhitelist?: boolean;
    }) => {
      setBusyAlertId(params.alertId);
      try {
        const res = await fetch("/api/admin/moderation/alerts/action", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notify(data.error || "Action de modération refusée", "error");
          return;
        }
        setModeration({
          config: data.config,
          alerts: data.alerts,
          activeSuspensions: data.activeSuspensions,
          aiIncidents: data.aiIncidents ?? [],
          activeAiSuspensions: data.activeAiSuspensions ?? [],
          evaluations: data.evaluations,
          lastScanAt: data.lastScanAt,
          lastScanTrigger: data.lastScanTrigger,
          stats: data.stats,
          storage: data.storage,
        });
        const messages: Record<typeof params.action, string> = {
          acknowledge: "Alerte marquée comme lue.",
          resolve: "Alerte résolue.",
          unsuspend: "Suspension levée et compte réactivé.",
          false_positive: params.addToWhitelist
            ? "Faux positif confirmé, suspension levée et compte ajouté en liste blanche."
            : "Faux positif confirmé et suspension levée.",
          extend: "Durée de suspension mise à jour.",
        };
        notify(messages[params.action]);
        await Promise.all([
          fetchUsers(),
          fetchBanShield(),
          fetchStats(),
          fetchAudit(),
          ...(selectedDetailsId ? [fetchUserDetails(selectedDetailsId)] : []),
        ]);
      } catch {
        notify("Erreur réseau lors de l'action de modération", "error");
      } finally {
        setBusyAlertId(null);
      }
    },
    [
      fetchAudit,
      fetchBanShield,
      fetchStats,
      fetchUserDetails,
      fetchUsers,
      notify,
      selectedDetailsId,
    ],
  );

  const handleModerationTimedSuspend = useCallback(
    async (params: { discordId: string; durationMs: number; reason?: string }) => {
      try {
        const res = await fetch("/api/admin/moderation/suspend", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible d'appliquer la suspension temporaire", "error");
          return;
        }
        setModeration({
          config: data.config,
          alerts: data.alerts,
          activeSuspensions: data.activeSuspensions,
          aiIncidents: data.aiIncidents ?? [],
          activeAiSuspensions: data.activeAiSuspensions ?? [],
          evaluations: data.evaluations,
          lastScanAt: data.lastScanAt,
          lastScanTrigger: data.lastScanTrigger,
          stats: data.stats,
          storage: data.storage,
        });
        notify("Suspension temporaire appliquée.");
        void fetchUsers();
        void fetchBanShield();
        void fetchStats();
        void fetchAudit();
      } catch {
        notify("Erreur réseau lors de la suspension", "error");
      }
    },
    [fetchAudit, fetchBanShield, fetchStats, fetchUsers, notify],
  );

  const handleModerationUnsuspend = useCallback(
    async (discordId: string) => {
      try {
        const res = await fetch("/api/admin/moderation/unsuspend", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ discordId }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible d'arrêter la suspension", "error");
          return;
        }
        setModeration({
          config: data.config,
          alerts: data.alerts,
          activeSuspensions: data.activeSuspensions,
          aiIncidents: data.aiIncidents ?? [],
          activeAiSuspensions: data.activeAiSuspensions ?? [],
          evaluations: data.evaluations,
          lastScanAt: data.lastScanAt,
          lastScanTrigger: data.lastScanTrigger,
          stats: data.stats,
          storage: data.storage,
        });
        notify("Suspension arrêtée et compte réactivé.");
        await Promise.all([
          fetchUsers(),
          fetchBanShield(),
          fetchStats(),
          fetchAudit(),
          ...(selectedDetailsId === discordId ? [fetchUserDetails(discordId)] : []),
        ]);
      } catch {
        notify("Erreur réseau lors de l'arrêt de la suspension", "error");
      }
    },
    [
      fetchAudit,
      fetchBanShield,
      fetchStats,
      fetchUserDetails,
      fetchUsers,
      notify,
      selectedDetailsId,
    ],
  );

  const handleLiftAiSuspension = useCallback(
    async (params: { suspensionId?: string; discordId?: string; ip?: string }) => {
      try {
        const res = await fetch("/api/admin/moderation/ai-unsuspend", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible de réactiver l'accès IA", "error");
          return;
        }
        setModeration({
          config: data.config,
          alerts: data.alerts,
          activeSuspensions: data.activeSuspensions,
          aiIncidents: data.aiIncidents ?? [],
          activeAiSuspensions: data.activeAiSuspensions ?? [],
          evaluations: data.evaluations,
          lastScanAt: data.lastScanAt,
          lastScanTrigger: data.lastScanTrigger,
          stats: data.stats,
          storage: data.storage,
        });
        notify("Accès à l'assistant IA réactivé.");
        void fetchAudit();
      } catch {
        notify("Erreur réseau lors de la réactivation IA", "error");
      }
    },
    [fetchAudit, notify],
  );

  const handleUpdateModerationConfig = useCallback(
    async (patch: Partial<ModerationBotConfig>) => {
      setSavingModerationConfig(true);
      try {
        const res = await fetch("/api/admin/moderation/config", {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible de mettre à jour la politique du bot", "error");
          return;
        }
        setModeration({
          config: data.config,
          alerts: data.alerts,
          activeSuspensions: data.activeSuspensions,
          aiIncidents: data.aiIncidents ?? [],
          activeAiSuspensions: data.activeAiSuspensions ?? [],
          evaluations: data.evaluations,
          lastScanAt: data.lastScanAt,
          lastScanTrigger: data.lastScanTrigger,
          stats: data.stats,
          storage: data.storage,
        });
        notify("Paramètres du bot de modération enregistrés.");
        void fetchAudit();
      } catch {
        notify("Erreur réseau lors de la sauvegarde des paramètres du bot", "error");
      } finally {
        setSavingModerationConfig(false);
      }
    },
    [fetchAudit, notify],
  );

  const runHealth = useCallback(
    async (serviceKey?: string, manual = false) => {
      setLoadingHealth(true);
      try {
        const params = new URLSearchParams();
        if (serviceKey) params.set("service", serviceKey);
        if (manual) params.set("manual", "1");
        const qs = params.toString();
        const res = await fetch(`/api/admin/health${qs ? `?${qs}` : ""}`, {
          credentials: "include",
          cache: "no-store",
        });
        if (res.ok) {
          const data = (await res.json()) as HealthPayload;
          if (data.ok) {
            if (serviceKey) {
              setHealth((prev) => {
                if (!prev) return data;
                const mergedServices = prev.services.map((existing) => {
                  const fresh = data.services.find((s) => s.key === existing.key);
                  return fresh ?? existing;
                });
                return {
                  ...data,
                  services: mergedServices,
                  database: serviceKey === "database" ? data.database : prev.database,
                };
              });
            } else {
              setHealth(data);
            }
          }
        }
        if (manual) void fetchAudit();
      } finally {
        setLoadingHealth(false);
      }
    },
    [fetchAudit],
  );

  const loadAll = useCallback(async () => {
    setLoadingCore(true);
    try {
      await Promise.all([
        fetchStats(),
        fetchAnalytics(analyticsDays),
        fetchUsers(),
        fetchBanShield(),
        fetchAudit(),
        fetchSiteLogs(),
        fetchConfig(),
        fetchSiteStatus(),
        fetchModeration(),
        fetchAdminBots(),
      ]);
    } finally {
      setLoadingCore(false);
    }
  }, [
    fetchStats,
    fetchAnalytics,
    analyticsDays,
    fetchUsers,
    fetchBanShield,
    fetchAudit,
    fetchSiteLogs,
    fetchConfig,
    fetchSiteStatus,
    fetchModeration,
    fetchAdminBots,
  ]);

  const initializedRef = useRef(false);

  useEffect(() => {
    if (!canAccess) {
      initializedRef.current = false;
      return;
    }
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadAll();
    void runHealth(undefined, false);
  }, [canAccess, loadAll, runHealth]);

  useEffect(() => {
    if (!canAccess) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (configState.values["audit_keyboard_cmdk_enabled"] === false) return;
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === "m") {
          event.preventDefault();
          toggleUiMode();
          return;
        }
        if (key === "c") {
          event.preventDefault();
          setConsoleOpen((v) => !v);
          return;
        }
        if (key === "i") {
          event.preventDefault();
          setInspectorOpen((v) => !v);
          return;
        }
        if (/^[0-9]$/.test(key)) {
          event.preventDefault();
          const idx = key === "0" ? 9 : Number(key) - 1;
          const targetWs = ORDERED_EXPERT_WORKSPACES[idx];
          if (targetWs) {
            persistUiMode("expert");
            setWorkspace(targetWs);
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canAccess, configState.values, persistUiMode, toggleUiMode]);

  useEffect(() => {
    if (!canAccess) return;
    if (configState.values["overview_auto_refresh"] === false) return;
    const sec = Math.max(15, Number(configState.values["overview_refresh_interval_sec"] ?? 60));
    const timer = setInterval(() => {
      void fetchStats();
      void fetchModeration();
      if (configState.values["audit_live_stream_paused"] !== true) {
        void fetchAudit();
      }
    }, sec * 1000);
    return () => clearInterval(timer);
  }, [canAccess, configState.values, fetchStats, fetchModeration, fetchAudit]);

  useEffect(() => {
    if (!selectedDetailsId) {
      setSelectedDetails(null);
      return;
    }
    let cancelled = false;
    setSelectedDetails(null);
    void (async () => {
      const res = await fetch(
        `/api/admin/user-details?discordId=${encodeURIComponent(selectedDetailsId)}`,
        { credentials: "include", cache: "no-store" },
      );
      if (!cancelled && res.ok) {
        const data = (await res.json()) as AdminUserDetails & { ok: boolean };
        if (data.ok) setSelectedDetails(data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedDetailsId]);

  const emitSiteConfigUpdated = useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nocturia:site-config-updated"));
    }
  }, []);

  const flushConfigQueue = useCallback(async () => {
    if (flushingPatchRef.current) return;
    flushingPatchRef.current = true;
    setConfigSaveStatus("saving");
    let anySucceeded = false;
    let lastPersisted = true;
    let lastStorageError: string | null = null;

    try {
      while (Object.keys(pendingPatchRef.current).length > 0) {
        const batch = pendingPatchRef.current;
        pendingPatchRef.current = {};

        const res = await fetch("/api/admin/config", {
          method: "PUT",
          credentials: "include",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ patch: batch }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setConfigSaveStatus("error");
          notify(data.error || "Impossible de sauvegarder ce réglage", "error");
          if (Object.keys(pendingPatchRef.current).length === 0) {
            void fetchConfig();
          }
          return;
        }

        anySucceeded = true;
        lastPersisted = Boolean(data.persisted);
        lastStorageError = typeof data.storageError === "string" ? data.storageError : null;

        setConfigState((prev) => ({
          ...prev,
          values: {
            ...(data.values ?? prev.values),
            ...pendingPatchRef.current,
          },
          modifiedCount: data.modifiedCount ?? prev.modifiedCount,
          preset: data.preset ?? "custom",
          updatedAt: data.updatedAt ?? prev.updatedAt,
          updatedBy: data.updatedBy ?? prev.updatedBy,
          storage: data.storage ?? prev.storage,
          persisted: data.persisted ?? prev.persisted,
          storageError: data.storageError ?? null,
        }));
      }

      if (anySucceeded) {
        setConfigSaveStatus("saved");
        emitSiteConfigUpdated();
        void fetchAudit();
        if (!lastPersisted && lastStorageError && lastStorageError !== "Supabase non configuré") {
          notify(
            `Réglage actif en mémoire uniquement (erreur Supabase : ${lastStorageError})`,
            "error",
          );
        } else {
          notify("Réglage enregistré.");
        }
      }
    } catch {
      setConfigSaveStatus("error");
      notify("Erreur réseau lors de la sauvegarde du réglage", "error");
    } finally {
      flushingPatchRef.current = false;
      if (Object.keys(pendingPatchRef.current).length > 0) {
        void flushConfigQueue();
      }
    }
  }, [emitSiteConfigUpdated, fetchAudit, fetchConfig, notify]);

  const updateConfigPatch = useCallback(
    async (patch: Record<string, unknown>) => {
      const typedPatch = patch as Record<string, AdminFeatureValue>;
      pendingPatchRef.current = { ...pendingPatchRef.current, ...typedPatch };
      setConfigState((prev) => ({
        ...prev,
        values: { ...prev.values, ...typedPatch },
      }));
      await flushConfigQueue();
    },
    [flushConfigQueue],
  );

  const applyPreset = useCallback(
    async (presetId: string) => {
      pendingPatchRef.current = {};
      setConfigSaveStatus("saving");
      try {
        const res = await fetch("/api/admin/config/preset", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ presetId }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setConfigSaveStatus("error");
          notify(data.error || "Impossible d'appliquer le profil", "error");
          return;
        }
        setConfigState((prev) => ({
          ...prev,
          values: data.values ?? prev.values,
          modifiedCount: data.modifiedCount ?? 0,
          preset: data.preset ?? presetId,
          updatedAt: data.updatedAt ?? prev.updatedAt,
          updatedBy: data.updatedBy ?? prev.updatedBy,
          storage: data.storage ?? prev.storage,
          persisted: data.persisted ?? prev.persisted,
          storageError: data.storageError ?? null,
        }));
        setConfigSaveStatus("saved");
        emitSiteConfigUpdated();
        notify(
          presetId === "defaults"
            ? "Les 300 réglages ont été réinitialisés."
            : `Profil « ${presetId} » appliqué avec succès.`,
        );
        void fetchAudit();
      } catch {
        setConfigSaveStatus("error");
        notify("Erreur réseau lors de l'application du profil", "error");
      }
    },
    [emitSiteConfigUpdated, fetchAudit, notify],
  );

  const saveSiteStatus = useCallback(
    async (override?: Partial<SiteStatusState>) => {
      const next = { ...siteStatus, ...override };
      setSavingSite(true);
      try {
        const res = await fetch("/api/admin/site-status", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          notify(data.error || "Erreur lors de la sauvegarde du statut", "error");
          return;
        }
        setSiteStatus(data.siteStatus ?? next);
        emitSiteConfigUpdated();
        notify(next.isLocked ? "Site verrouillé pour les visiteurs." : "Site rouvert au public.");
        void fetchAudit();
      } finally {
        setSavingSite(false);
      }
    },
    [siteStatus, emitSiteConfigUpdated, fetchAudit, notify],
  );

  const applyRole = useCallback(
    async (target: AdminUserRow, role: AdminRole) => {
      const res = await fetch("/api/admin/users/role", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discordId: target.discordId, role }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(data.error || "Changement de rôle refusé", "error");
        return;
      }
      notify(`Rôle de ${target.username} mis à jour.`);
      void fetchUsers();
      void fetchStats();
      void fetchAudit();
    },
    [fetchUsers, fetchStats, fetchAudit, notify],
  );

  const moderateUser = useCallback(
    async (
      discordId: string,
      action: "ban" | "unban" | "kick",
      reason = "",
      durationMs?: number,
    ) => {
      const res = await fetch(`/api/admin/users/${action}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discordId, reason, durationMs }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(data.error || "Opération refusée", "error");
        return;
      }
      if (action === "unban") {
        setUsers((prev) =>
          prev.map((u) =>
            u.discordId === discordId
              ? { ...u, isBanned: false, banReason: null, bannedAt: null }
              : u,
          ),
        );
        setSelectedDetails((prev) =>
          prev && prev.user.discordId === discordId
            ? {
                ...prev,
                user: {
                  ...prev.user,
                  isBanned: false,
                  banReason: null,
                  banCleanReason: null,
                  banDurationLabel: null,
                  banExpiresAt: null,
                  bannedAt: null,
                },
              }
            : prev,
        );
      }
      notify(
        action === "ban"
          ? "Compte suspendu."
          : action === "unban"
            ? "Suspension arrêtée et compte réactivé."
            : "Sessions fermées.",
      );
      await Promise.all([
        fetchUsers(),
        fetchBanShield(),
        fetchModeration(),
        fetchStats(),
        fetchAudit(),
        ...(selectedDetailsId === discordId ? [fetchUserDetails(discordId)] : []),
      ]);
    },
    [
      fetchUsers,
      fetchBanShield,
      fetchModeration,
      fetchStats,
      fetchAudit,
      fetchUserDetails,
      notify,
      selectedDetailsId,
    ],
  );

  const handleBanIp = useCallback(
    async (params: {
      ip?: string;
      discordId?: string;
      reason?: string;
      durationHours?: number | null;
    }) => {
      const res = await fetch("/api/admin/bans", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(data.error || "Impossible d'ajouter ce bannissement IP", "error");
        return;
      }
      if (Array.isArray(data.records)) setBanShieldRecords(data.records);
      notify("Bannissement IP & empreinte enregistré.");
      await Promise.all([fetchUsers(), fetchModeration(), fetchStats(), fetchAudit()]);
    },
    [fetchAudit, fetchModeration, fetchStats, fetchUsers, notify],
  );

  const handleLiftBanShield = useCallback(
    async (params: { recordId?: string; discordId?: string | null; ip?: string }) => {
      const res = await fetch("/api/admin/bans/lift", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(data.error || "Impossible de lever le bannissement réseau", "error");
        return;
      }
      if (Array.isArray(data.records)) setBanShieldRecords(data.records);
      notify("Bannissement réseau & empreinte arrêté.");
      await Promise.all([
        fetchUsers(),
        fetchModeration(),
        fetchStats(),
        fetchAudit(),
        ...(selectedDetailsId ? [fetchUserDetails(selectedDetailsId)] : []),
      ]);
    },
    [
      fetchAudit,
      fetchModeration,
      fetchStats,
      fetchUserDetails,
      fetchUsers,
      notify,
      selectedDetailsId,
    ],
  );

  const handleBulkAction = useCallback(
    async (
      action: "ban" | "unban" | "kick",
      discordIds: string[],
      reason = "",
      durationMs?: number,
    ) => {
      const res = await fetch("/api/admin/bulk", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, discordIds, reason, durationMs }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(data.error || "Action groupée refusée", "error");
        return;
      }
      notify(`Action groupée terminée : ${data.succeeded} réussi(s), ${data.failed} ignoré(s).`);
      await Promise.all([
        fetchUsers(),
        fetchBanShield(),
        fetchModeration(),
        fetchStats(),
        fetchAudit(),
        ...(selectedDetailsId && discordIds.includes(selectedDetailsId)
          ? [fetchUserDetails(selectedDetailsId)]
          : []),
      ]);
    },
    [
      fetchUsers,
      fetchBanShield,
      fetchModeration,
      fetchStats,
      fetchAudit,
      fetchUserDetails,
      notify,
      selectedDetailsId,
    ],
  );

  const exportUsersCsv = useCallback(
    (rows: AdminUserRow[]) => {
      const protect = configState.values["mod_csv_formula_protection"] !== false;
      const csv = buildCsvDocument(
        [
          "Discord ID",
          "Pseudo",
          "Rôle",
          "Statut",
          "Profils",
          "Épisodes",
          "Ma Liste",
          "Inscription",
          "Dernière visite",
        ],
        rows.map((u) => [
          u.discordId,
          u.username,
          u.role,
          u.isBanned ? "Suspendu" : "Actif",
          u.profilesCount,
          u.historyCount,
          u.watchListCount,
          u.createdAt ?? "",
          u.lastLoginAt ?? "",
        ]),
        protect,
      );
      downloadBlob(
        `nocturia-users-${new Date().toISOString().slice(0, 10)}.csv`,
        csv,
        "text/csv;charset=utf-8",
      );
      notify(`${rows.length} compte(s) exporté(s) en CSV.`);
    },
    [configState.values, notify],
  );

  const exportAuditCsv = useCallback(() => {
    const protect = configState.values["mod_csv_formula_protection"] !== false;
    const csv = buildCsvDocument(
      ["Date", "Opérateur", "ID", "Rôle", "Action", "Cible", "Sévérité", "Détails"],
      audit.map((e) => [
        e.at,
        e.actorName,
        e.actorId,
        e.actorRole,
        e.action,
        e.target ?? "",
        e.severity,
        e.details,
      ]),
      protect,
    );
    downloadBlob(
      `nocturia-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      "text/csv;charset=utf-8",
    );
    notify("Journal d'audit exporté en CSV.");
  }, [audit, configState.values, notify]);

  const exportSiteLogsCsv = useCallback(() => {
    const protect = configState.values["mod_csv_formula_protection"] !== false;
    const csv = buildCsvDocument(
      ["Date", "Catégorie", "Niveau", "Type", "Utilisateur", "Route", "HTTP", "Détails"],
      siteLogs.map((e) => [
        e.createdAt,
        e.category,
        e.level,
        e.eventType,
        e.username ?? e.userId ?? "",
        e.path ? `${e.method ?? "GET"} ${e.path}` : "",
        e.statusCode ?? "",
        e.details,
      ]),
      protect,
    );
    downloadBlob(
      `nocturia-site-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      "text/csv;charset=utf-8",
    );
    notify("Logs du site exportés en CSV.");
  }, [siteLogs, configState.values, notify]);

  const openBanModal = useCallback((target: AdminUserRow) => {
    setModalTarget(target);
    setBulkBanIds([]);
    setModalReason("");
    setModalDurationMs(DURATION_PRESETS[2]?.ms ?? 24 * 60 * 60 * 1000);
    setModal("ban");
  }, []);

  const openKickModal = useCallback((target: AdminUserRow) => {
    setModalTarget(target);
    setBulkBanIds([]);
    setModalReason("");
    setModal("kick");
  }, []);

  const requestRoleChange = useCallback(
    (target: AdminUserRow, role: AdminRole) => {
      if (role === "founder" || configState.values["rbac_confirm_role_promotion"] !== false) {
        setModalTarget(target);
        setModalRole(role);
        setModal("role");
      } else {
        void applyRole(target, role);
      }
    },
    [applyRole, configState.values],
  );

  const inspectUserInExpert = useCallback((discordId: string) => {
    setSelectedDetailsId(discordId);
    setInspectorTab("member");
    setInspectorOpen(true);
  }, []);

  const handleRunAction = useCallback(
    (actionKind: string, label?: string) => {
      switch (actionKind) {
        case "refresh_all":
          void loadAll();
          void runHealth(undefined, true);
          notify("Toutes les données sont en cours d'actualisation.");
          break;
        case "refresh_analytics":
          void fetchAnalytics(analyticsDays);
          notify("Analytique recalculée.");
          break;
        case "run_health":
          void runHealth(undefined, true);
          notify("Diagnostic complet des API lancé.");
          break;
        case "run_moderation_scan":
          void runModerationBotScan();
          break;
        case "run_all_bots":
          persistUiMode("expert");
          setWorkspace("moderation");
          void runAdminBot("all");
          break;
        case "probe_anilist":
          void runHealth("anilist", true);
          persistUiMode("expert");
          setWorkspace("health");
          break;
        case "probe_discord":
          void runHealth("discord", true);
          persistUiMode("expert");
          setWorkspace("health");
          break;
        case "probe_heiwastream":
          void runHealth("heiwastream", true);
          persistUiMode("expert");
          setWorkspace("health");
          break;
        case "probe_jikan":
          void runHealth("jikan", true);
          persistUiMode("expert");
          setWorkspace("health");
          break;
        case "probe_db":
          void runHealth("database", true);
          persistUiMode("expert");
          setWorkspace("health");
          break;
        case "reset_health_history":
          void (async () => {
            const res = await fetch("/api/admin/health", {
              method: "DELETE",
              credentials: "include",
            });
            if (res.ok) {
              notify("Historique des sondes réinitialisé.");
              void runHealth(undefined, false);
              void fetchAudit();
            } else {
              notify("Action réservée au Fondateur.", "error");
            }
          })();
          break;
        case "copy_exec_summary": {
          const lines = [
            `# Bilan Nocturia — ${new Date().toLocaleDateString("fr-FR")}`,
            `- Comptes : ${formatNum(stats?.counts.users)} (+${formatNum(stats?.counts.new7d)} / 7 j)`,
            `- Actifs 24 h : ${formatNum(stats?.counts.active24h)} (${stats?.derived.active24hRatePct ?? 0} %)`,
            `- Épisodes visionnés : ${formatNum(stats?.counts.history)}`,
            `- Animés dans Ma Liste : ${formatNum(stats?.counts.list)}`,
            `- Suspendus : ${formatNum(stats?.counts.banned)}`,
            `- Statut public : ${siteStatus.isLocked ? "Verrouillé" : "Ouvert"}`,
          ];
          void navigator.clipboard?.writeText(lines.join("\n"));
          notify("Bilan exécutif copié dans le presse-papiers.");
          break;
        }
        case "copy_changelog": {
          const v = String(configState.values["comm_changelog_version"] ?? "2.4.0");
          const h = String(configState.values["comm_changelog_headline"] ?? "");
          void navigator.clipboard?.writeText(`**Nocturia v${v}**\n${h}`);
          notify("Note de version copiée pour Discord.");
          break;
        }
        case "copy_config_json":
          void navigator.clipboard?.writeText(JSON.stringify(configState.values, null, 2));
          notify("Snapshot JSON de configuration copié.");
          break;
        case "export_config_json":
          downloadBlob(
            `nocturia-admin-config-${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(configState, null, 2),
            "application/json",
          );
          notify("Configuration exportée en JSON.");
          break;
        case "export_analytics_json":
          downloadBlob(
            `nocturia-analytics-${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(analytics, null, 2),
            "application/json",
          );
          notify("Analytique exportée en JSON.");
          break;
        case "export_top_anime_csv": {
          const csv = buildCsvDocument(
            ["ID", "Titre", "Lectures", "Profils uniques"],
            (analytics?.topWatchedAnime ?? []).map((a) => [
              a.animeId,
              a.title,
              a.views,
              a.uniqueProfiles,
            ]),
          );
          downloadBlob("nocturia-top-anime.csv", csv, "text/csv;charset=utf-8");
          notify("Classement Top Animés exporté en CSV.");
          break;
        }
        case "export_users_csv":
          exportUsersCsv(users);
          break;
        case "export_users_json":
          downloadBlob(
            `nocturia-users-${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(users, null, 2),
            "application/json",
          );
          notify(`${users.length} compte(s) exporté(s) en JSON.`);
          break;
        case "export_audit_json":
          downloadBlob(
            `nocturia-audit-${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(audit, null, 2),
            "application/json",
          );
          notify("Journal d'audit exporté en JSON.");
          break;
        case "export_audit_csv":
          exportAuditCsv();
          break;
        case "export_full_bundle":
          downloadBlob(
            `nocturia-diagnostic-${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(
              {
                exportedAt: new Date().toISOString(),
                stats,
                analytics,
                health,
                siteStatus,
                config: configState,
                auditCount: audit.length,
              },
              null,
              2,
            ),
            "application/json",
          );
          notify("Pack diagnostic complet téléchargé.");
          break;
        case "open_command_palette":
          setPaletteOpen(true);
          break;
        case "preset_production":
          void applyPreset("production");
          break;
        case "preset_high_security":
          void applyPreset("high_security");
          break;
        case "preset_strict_moderation":
          void applyPreset("strict_moderation");
          break;
        case "preset_eco":
          void applyPreset("eco");
          break;
        case "preset_maintenance":
          void applyPreset("maintenance");
          break;
        case "reset_defaults":
          void applyPreset("defaults");
          break;
        case "lock_site":
          void saveSiteStatus({ isLocked: true });
          break;
        case "unlock_site":
          void saveSiteStatus({ isLocked: false });
          break;
        case "clear_audit":
          void (async () => {
            const res = await fetch("/api/admin/audit", {
              method: "DELETE",
              credentials: "include",
            });
            if (res.ok) {
              notify("Journal d'audit vidé.");
              void fetchAudit();
            } else {
              notify("Action réservée au Fondateur.", "error");
            }
          })();
          break;
        case "navigate_analytics":
          persistUiMode("expert");
          setWorkspace("analytics");
          break;
        case "navigate_health":
          persistUiMode("expert");
          setWorkspace("health");
          break;
        case "navigate_users":
          persistUiMode("expert");
          setWorkspace("users");
          break;
        case "navigate_site":
          persistUiMode("expert");
          setWorkspace("site");
          break;
        case "navigate_audit":
          persistUiMode("expert");
          setAuditSubTab("log");
          setWorkspace("audit");
          break;
        case "open_diff_tool":
          persistUiMode("expert");
          setAuditSubTab("diff");
          setWorkspace("audit");
          break;
        case "open_snowflake_tool":
          persistUiMode("expert");
          setAuditSubTab("snowflake");
          setWorkspace("audit");
          break;
        case "filter_banned":
          persistUiMode("expert");
          setUserQuickFilter("banned");
          setWorkspace("users");
          break;
        case "filter_active24h":
          persistUiMode("expert");
          setUserQuickFilter("active24h");
          setWorkspace("users");
          break;
        case "filter_staff":
          persistUiMode("expert");
          setUserQuickFilter("staff");
          setWorkspace("users");
          break;
        case "filter_inactive30d":
          persistUiMode("expert");
          setUserQuickFilter("inactive30d");
          setWorkspace("users");
          break;
        case "open_home":
          void navigate({ to: "/" });
          break;
        case "open_ia":
          void navigate({ to: "/ia" });
          break;
        case "open_catalogue":
          void navigate({ to: "/catalogue" });
          break;
        default:
          if (label) notify(`Action exécutée : ${label}`);
      }
    },
    [
      loadAll,
      runHealth,
      fetchAnalytics,
      analyticsDays,
      fetchAudit,
      stats,
      siteStatus,
      configState,
      analytics,
      users,
      audit,
      health,
      exportUsersCsv,
      exportAuditCsv,
      applyPreset,
      saveSiteStatus,
      runModerationBotScan,
      runAdminBot,
      persistUiMode,
      navigate,
      notify,
    ],
  );

  const onlineServicesLabel = useMemo(() => {
    if (!health) return "—";
    const ok = health.services.filter((s) => s.ok).length;
    return `${ok}/${health.services.length}`;
  }, [health]);

  const autoRefreshEnabled = configState.values["overview_auto_refresh"] !== false;
  const autoRefreshSec = Number(configState.values["overview_refresh_interval_sec"] ?? 60);

  if (authLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#09090d] text-zinc-400">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Vérification des autorisations…</span>
        </div>
      </div>
    );
  }

  if (!canAccess || !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#09090d] px-4 text-zinc-100">
        <section className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#101016] p-8 text-center">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-lg border border-red-500/25 bg-red-500/10 text-red-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-sans text-xl font-bold tracking-tight text-white">
            Accès réservé
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Cet espace est exclusivement réservé aux Fondateurs et à l&apos;équipe Staff Nocturia.
            Les autorisations sont contrôlées côté serveur sur chaque requête.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link
              to="/"
              className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground"
            >
              Retour à l&apos;accueil
            </Link>
            {!user ? (
              <Link
                to="/connexion"
                className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] px-4 text-xs font-medium text-zinc-200 hover:border-white/20"
              >
                Connexion Discord
              </Link>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  const sharedOverlays = (
    <>
      <AdminCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        users={users}
        featureValues={configState.values}
        isFounder={isFounder}
        uiMode={uiMode}
        onToggleUiMode={toggleUiMode}
        onSelectWorkspace={(ws) => {
          persistUiMode("expert");
          setWorkspace(ws);
        }}
        onSelectUser={(discordId) => {
          persistUiMode("expert");
          setWorkspace("users");
          setSelectedDetailsId(discordId);
        }}
        onToggleFeature={(feature: AdminFeature) => {
          const current = Boolean(configState.values[feature.key] ?? feature.defaultValue);
          void updateConfigPatch({ [feature.key]: !current });
          notify(`${feature.id} · ${feature.title} ${!current ? "activé" : "désactivé"}.`);
        }}
        onRunAction={handleRunAction}
        onApplyPreset={(presetId) => void applyPreset(presetId)}
        onFocusFeature={(feature) => {
          persistUiMode("expert");
          setFeatureFocusQuery(feature.id);
          setWorkspace("features");
        }}
      />

      {modal && (modalTarget || (modal === "bulk_ban" && bulkBanIds.length > 0)) ? (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <section className="w-full max-w-md rounded-xl border border-white/[0.12] bg-[#101016] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-lg bg-white/[0.08]">
                  {modalTarget?.avatar ? (
                    <img
                      src={modalTarget.avatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Shield className="h-4 w-4 text-zinc-400" />
                  )}
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    {modal === "ban"
                      ? "Suspendre le compte"
                      : modal === "bulk_ban"
                        ? `Suspendre ${bulkBanIds.length} compte(s)`
                        : modal === "kick"
                          ? "Fermer les sessions"
                          : `Confirmer le rôle « ${modalRole} »`}
                  </h2>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {modalTarget
                      ? `${modalTarget.username} · ${modalTarget.discordId}`
                      : `${bulkBanIds.length} compte(s) sélectionné(s)`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Fermer"
                className="grid h-7 w-7 place-items-center rounded-md text-zinc-400 hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modal === "role" && modalTarget ? (
              <p className="mt-4 text-xs leading-relaxed text-zinc-400">
                Confirmez-vous l&apos;attribution du rôle{" "}
                <strong className="text-white">{modalRole}</strong> à{" "}
                <strong className="text-white">{modalTarget.username}</strong> ? Cette opération est
                consignée dans le journal d&apos;audit.
              </p>
            ) : (
              <>
                {modal === "ban" || modal === "bulk_ban" ? (
                  <div className="mt-4">
                    <label
                      htmlFor="admin-ban-duration"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      Durée de la suspension
                    </label>
                    <select
                      id="admin-ban-duration"
                      value={modalDurationMs}
                      onChange={(e) => setModalDurationMs(Number(e.target.value))}
                      className="mt-1.5 h-9 w-full rounded-lg border border-white/[0.1] bg-[#0b0b10] px-3 text-xs text-zinc-100 focus:border-primary focus:outline-none"
                    >
                      {DURATION_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.ms}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {(modal === "ban" || modal === "bulk_ban"
                    ? [
                        String(configState.values["mod_template_spam"] || "Spam / abus"),
                        String(
                          configState.values["mod_template_tos"] || "Non-respect du règlement",
                        ),
                        "Comportement inapproprié",
                        "Compte suspect",
                      ]
                    : ["Vérification de session", "Avertissement", "Sécurité"]
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setModalReason(preset)}
                      className="rounded-md border border-white/[0.09] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.05]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  value={modalReason}
                  onChange={(event) => setModalReason(event.target.value)}
                  placeholder="Motif officiel affiché sur l'écran de suspension…"
                  className="mt-3 min-h-24 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] p-3 text-xs text-white focus:border-primary focus:outline-none"
                />
                {modal === "ban" || modal === "bulk_ban" ? (
                  <p className="mt-2 text-[11px] text-zinc-500">
                    L&apos;écran de suspension Nocturia avec motif officiel et décompte en direct
                    s&apos;affichera immédiatement, avec blocage IP &amp; empreinte.
                  </p>
                ) : null}
              </>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="h-8 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-zinc-300 hover:text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={modalBusy}
                onClick={async () => {
                  setModalBusy(true);
                  try {
                    if (modal === "role" && modalTarget) {
                      await applyRole(modalTarget, modalRole);
                    } else if (modal === "ban" && modalTarget) {
                      await moderateUser(
                        modalTarget.discordId,
                        "ban",
                        modalReason,
                        modalDurationMs,
                      );
                    } else if (modal === "bulk_ban" && bulkBanIds.length > 0) {
                      await handleBulkAction("ban", bulkBanIds, modalReason, modalDurationMs);
                    } else if (modalTarget) {
                      await moderateUser(modalTarget.discordId, "kick", modalReason);
                    }
                  } finally {
                    setModalBusy(false);
                    setModal(null);
                  }
                }}
                className={
                  modal === "ban" || modal === "bulk_ban"
                    ? "inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-500 px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                    : modal === "kick"
                      ? "inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 text-xs font-semibold text-black disabled:opacity-50"
                      : "inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                }
              >
                {modalBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>Confirmer</span>
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className={
            toast.type === "success"
              ? "fixed bottom-5 right-5 z-[90] rounded-lg border border-emerald-400/30 bg-[#101016] px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-2xl"
              : "fixed bottom-5 right-5 z-[90] rounded-lg border border-red-500/30 bg-[#101016] px-4 py-2.5 text-xs font-medium text-red-300 shadow-2xl"
          }
        >
          {toast.message}
        </div>
      ) : null}
    </>
  );

  /* ==========================================================================
     INTERFACE 1 : MODE ULTRA-ULTRA SIMPLIFIÉ (Essentiel & Zen)
     ========================================================================== */
  if (uiMode === "simple") {
    return (
      <>
        <AdminSimpleInterface
          mode={uiMode}
          onToggleMode={toggleUiMode}
          onOpenExpertWorkspace={(ws) => {
            persistUiMode("expert");
            setWorkspace(ws);
          }}
          currentUser={{
            id: user.id,
            username: user.discordUsername || user.username || "Admin",
            avatar: user.discordAvatarUrl,
            role: user.role ?? "staff",
          }}
          isFounder={isFounder}
          stats={stats}
          analytics={analytics}
          health={health}
          users={users}
          moderation={moderation}
          siteStatus={siteStatus}
          featureValues={configState.values}
          loading={loadingCore || loadingHealth}
          savingSite={savingSite}
          scanningModeration={scanningModeration}
          busyAlertId={busyAlertId}
          onRefreshAll={() => {
            void loadAll();
            void runHealth(undefined, true);
          }}
          onToggleSiteLock={(nextLocked) => void saveSiteStatus({ isLocked: nextLocked })}
          onUpdateConfigPatch={(patch) => void updateConfigPatch(patch)}
          onToggleModerationBot={(enabled) => void handleUpdateModerationConfig({ enabled })}
          onResolveAlert={(alertId, action) =>
            void handleModerationAlertAction({ alertId, action })
          }
          onRequestBanUser={openBanModal}
          onUnbanUser={(discordId) => void moderateUser(discordId, "unban")}
          onSignOut={() => void signOut()}
        />
        {sharedOverlays}
      </>
    );
  }

  /* ==========================================================================
     INTERFACE 2 : MODE ULTRA-ULTRA COMPLET & COMPLEXE (Poste de Commandement NOC)
     ========================================================================== */
  const workspaceCode = String(
    Math.max(1, ORDERED_EXPERT_WORKSPACES.indexOf(workspace) + 1),
  ).padStart(2, "0");

  return (
    <div
      data-testid="admin-expert-view"
      className="nx-admin-expert-canvas flex min-h-screen text-zinc-100"
    >
      <AdminSidebar
        workspace={workspace}
        onSelectWorkspace={(next) => {
          setWorkspace(next);
          setFeatureFocusQuery("");
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onSwitchToSimpleMode={() => persistUiMode("simple")}
        siteLocked={siteStatus.isLocked}
        usersCount={stats?.counts.users ?? users.length}
        moderationUnreadCount={moderation?.stats?.unreadAlerts ?? 0}
        moderationEnabled={moderation?.config?.enabled ?? true}
        botsAlertCount={
          (botsState?.totals?.criticalCount ?? 0) + (botsState?.totals?.warningCount ?? 0)
        }
        modifiedFeaturesCount={configState.modifiedCount}
        totalFeaturesCount={ADMIN_FEATURES.length}
        auditCount={audit.length}
        onlineServicesLabel={onlineServicesLabel}
        currentUser={{
          username: user.discordUsername || user.username || "Admin",
          avatar: user.discordAvatarUrl,
          role: user.role ?? "staff",
        }}
        onSignOut={() => void signOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Double barre supérieure : Commandes + Ruban Télémétrique NOC */}
        <header className="sticky top-0 z-30 shrink-0 border-b border-white/[0.08] bg-[#07070b]/95 backdrop-blur-md">
          <div className="flex h-12 items-center justify-between gap-2 px-3 lg:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Ouvrir la navigation"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/[0.1] text-zinc-300 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <span className="hidden font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase sm:inline">
                  NOC // {workspaceCode}
                </span>
                <span className="hidden text-zinc-700 sm:inline">/</span>
                <h1 className="truncate font-sans text-sm font-semibold tracking-tight text-white">
                  {WORKSPACE_LABELS[workspace]}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Sélecteur d'auto-refresh temps réel */}
              <div className="hidden items-center rounded-md border border-white/[0.09] bg-[#0c0c12] p-0.5 font-mono text-[10px] xl:inline-flex">
                <span className="px-1.5 text-zinc-500">POLL</span>
                {[15, 30, 60].map((sec) => {
                  const active = autoRefreshEnabled && autoRefreshSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        void updateConfigPatch({
                          overview_auto_refresh: true,
                          overview_refresh_interval_sec: sec,
                        })
                      }
                      className={`rounded-xs px-1.5 py-0.5 ${
                        active
                          ? "bg-primary/25 font-semibold text-primary"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    void updateConfigPatch({ overview_auto_refresh: !autoRefreshEnabled })
                  }
                  className={`rounded-xs px-1.5 py-0.5 ${
                    !autoRefreshEnabled
                      ? "bg-amber-400/20 font-semibold text-amber-300"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  OFF
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="hidden h-8 items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#0c0c12] px-2.5 text-xs text-zinc-300 transition-colors hover:border-white/20 hover:text-white md:inline-flex"
              >
                <Command className="h-3.5 w-3.5 text-primary" />
                <span className="font-mono text-[11px]">300 clés</span>
                <kbd className="font-mono text-[10px] text-zinc-500">⌘K</kbd>
              </button>

              <button
                type="button"
                onClick={() => setConsoleOpen((v) => !v)}
                aria-label="Basculer la console CLI"
                title="Console & CLI Temps Réel (Alt+C)"
                className={`hidden h-8 items-center gap-1.5 rounded-md border px-2.5 font-mono text-[11px] transition-colors sm:inline-flex ${
                  consoleOpen
                    ? "border-primary/45 bg-primary/15 text-primary"
                    : "border-white/[0.1] bg-[#0c0c12] text-zinc-300 hover:border-white/20 hover:text-white"
                }`}
              >
                <Terminal className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">CLI</span>
              </button>

              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                aria-label="Basculer l'inspecteur latéral"
                title="Inspecteur Forensique (Alt+I)"
                className={`hidden h-8 items-center gap-1.5 rounded-md border px-2.5 font-mono text-[11px] transition-colors 2xl:inline-flex ${
                  inspectorOpen
                    ? "border-white/25 bg-white/[0.08] text-white"
                    : "border-white/[0.1] bg-[#0c0c12] text-zinc-400 hover:border-white/20 hover:text-white"
                }`}
              >
                <PanelRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  void loadAll();
                  void runHealth(undefined, true);
                }}
                disabled={loadingCore || loadingHealth}
                aria-label="Actualiser toutes les sondes"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.1] bg-[#0c0c12] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingCore || loadingHealth ? "animate-spin" : ""}`}
                />
                <span className="hidden xl:inline">Actualiser</span>
              </button>

              {isFounder ? (
                <button
                  type="button"
                  disabled={savingSite}
                  onClick={() => void saveSiteStatus({ isLocked: !siteStatus.isLocked })}
                  className={
                    siteStatus.isLocked
                      ? "hidden h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-400 px-2.5 text-xs font-semibold text-black hover:bg-amber-300 disabled:opacity-50 sm:inline-flex"
                      : "hidden h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.12] bg-[#0c0c12] px-2.5 text-xs font-medium text-zinc-200 hover:border-white/25 disabled:opacity-50 sm:inline-flex"
                  }
                >
                  {siteStatus.isLocked ? (
                    <Unlock className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden lg:inline">
                    {siteStatus.isLocked ? "Rouvrir le site" : "Verrouiller"}
                  </span>
                </button>
              ) : null}

              <AdminModeSwitchButton mode={uiMode} onToggle={toggleUiMode} size="compact" />
            </div>
          </div>

          {/* Ruban Télémétrique Temps Réel NOC */}
          <div className="no-scrollbar flex h-7 items-center gap-4 overflow-x-auto border-t border-white/[0.06] bg-[#050508] px-3 font-mono text-[10px] tabular-nums text-zinc-400 lg:px-5">
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-zinc-500">RUNTIME</span>
              <span className="text-zinc-200">
                {stats?.server.node ?? "node"} · {formatUptime(stats?.server.uptimeSeconds)}
              </span>
            </span>

            <span className="inline-flex shrink-0 items-center gap-1.5">
              <span className="text-zinc-500">MEM</span>
              <span className="text-zinc-200">
                RSS {stats?.server.memoryMb ?? 0}Mo · Heap {stats?.server.heapUsedMb ?? 0}/
                {stats?.server.heapTotalMb ?? 0}Mo
              </span>
            </span>

            <button
              type="button"
              onClick={() => setWorkspace("health")}
              className="inline-flex shrink-0 items-center gap-1.5 hover:text-white"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health?.database.ok ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <span className="text-zinc-500">SUPABASE</span>
              <span className={health?.database.ok ? "text-emerald-300" : "text-amber-300"}>
                {health?.database.ok ? `${health.database.latency}ms` : "MEMORY"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setWorkspace("health")}
              className="inline-flex shrink-0 items-center gap-1.5 hover:text-white"
            >
              <span className="text-zinc-500">API</span>
              <span className="text-zinc-200">{onlineServicesLabel} ONLINE</span>
            </button>

            <button
              type="button"
              onClick={() => setWorkspace("moderation")}
              className="inline-flex shrink-0 items-center gap-1.5 hover:text-white"
            >
              <span className="text-zinc-500">7-BOTS</span>
              <span
                className={
                  (moderation?.stats.unreadAlerts ?? 0) > 0 ? "text-red-400" : "text-emerald-300"
                }
              >
                {botsState ? `${botsState.totals.okCount} OK` : "READY"} ·{" "}
                {moderation?.stats.unreadAlerts ?? 0} ALERTE
              </span>
            </button>

            <button
              type="button"
              onClick={() => setWorkspace("agents")}
              className="inline-flex shrink-0 items-center gap-1.5 hover:text-white"
            >
              <span className="text-zinc-500">IA</span>
              <span className="text-primary">
                {(analytics?.aiStatus.primaryProvider ?? "NVIDIA").toUpperCase()} ·{" "}
                {analytics?.aiStatus.toolCount ?? 27}T · {analytics?.aiStatus.rateLimitPerMin ?? 40}
                RPM
              </span>
            </button>

            <button
              type="button"
              onClick={() => setWorkspace("features")}
              className="inline-flex shrink-0 items-center gap-1.5 hover:text-white"
            >
              <span className="text-zinc-500">CFG</span>
              <span className="text-zinc-200">
                {configState.modifiedCount}/{ADMIN_FEATURES.length} ·{" "}
                {configState.preset.toUpperCase()}
              </span>
            </button>
          </div>
        </header>

        <div className="flex min-w-0 flex-1">
          <main className="mx-auto w-full max-w-[1640px] min-w-0 flex-1 px-3 py-4 lg:px-5">
            {(moderation?.stats.unreadAlerts ?? 0) > 0 &&
            workspace !== "moderation" &&
            workspace !== "command" ? (
              <div
                role="alert"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/[0.08] px-4 py-2.5 text-xs text-red-100"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Bot className="h-4 w-4 shrink-0 text-red-400" />
                  <span className="truncate">
                    <strong className="font-semibold text-white">
                      {moderation?.stats.unreadAlerts} nouvelle(s) alerte(s) du bot de modération
                    </strong>
                    {moderation?.alerts[0]
                      ? ` — ${moderation.alerts[0].username} (${moderation.alerts[0].riskScore}/100) : ${moderation.alerts[0].summary}`
                      : ""}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkspace("moderation")}
                    className="h-7 rounded-md bg-red-500 px-3 text-xs font-semibold text-white hover:bg-red-400"
                  >
                    Examiner les alertes
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMarkAllModerationRead()}
                    className="h-7 rounded-md border border-red-400/30 px-2.5 text-xs text-red-200 hover:bg-red-500/15"
                  >
                    Marquer lu
                  </button>
                </div>
              </div>
            ) : null}

            {workspace === "command" ? (
              <AdminMissionControlSection
                stats={stats}
                analytics={analytics}
                analyticsDays={analyticsDays}
                health={health}
                users={users}
                banShieldRecords={banShieldRecords}
                moderation={moderation}
                botsState={botsState}
                runningBotId={runningBotId}
                siteStatus={siteStatus}
                featureValues={configState.values}
                modifiedFeaturesCount={configState.modifiedCount}
                activePreset={configState.preset}
                isFounder={isFounder}
                currentUserId={user.id}
                loadingCore={loadingCore}
                loadingHealth={loadingHealth}
                onNavigate={setWorkspace}
                onChangeDays={(d) => {
                  setAnalyticsDays(d);
                  void fetchAnalytics(d);
                }}
                onProbeService={(svc) => void runHealth(svc, true)}
                onRunBot={(botId) => void runAdminBot(botId)}
                onUpdateFeature={(key, value) => void updateConfigPatch({ [key]: value })}
                onApplyPreset={(presetId) => void applyPreset(presetId)}
                onRunAction={handleRunAction}
                onUpdateModerationSensitivity={(sensitivity) =>
                  void handleUpdateModerationConfig({ sensitivity })
                }
                onToggleSiteLock={(nextLocked) => void saveSiteStatus({ isLocked: nextLocked })}
                onInspectUser={inspectUserInExpert}
                onRequestBanUser={openBanModal}
                onUnbanUser={(discordId) => void moderateUser(discordId, "unban")}
              />
            ) : null}

            {workspace === "overview" ? (
              <AdminOverviewSection
                stats={stats}
                analytics={analytics}
                health={health}
                users={users}
                audit={audit}
                moderation={moderation}
                botsState={botsState}
                loading={loadingCore}
                featureValues={configState.values}
                modifiedFeaturesCount={configState.modifiedCount}
                totalFeaturesCount={ADMIN_FEATURES.length}
                onNavigate={setWorkspace}
                onSelectUser={(id) => {
                  setWorkspace("users");
                  setSelectedDetailsId(id);
                }}
                onRunAction={handleRunAction}
              />
            ) : null}

            {workspace === "analytics" ? (
              <AdminAnalyticsSection
                analytics={analytics}
                stats={stats}
                days={analyticsDays}
                loading={loadingCore}
                featureValues={configState.values}
                onChangeDays={(d) => {
                  setAnalyticsDays(d);
                  void fetchAnalytics(d);
                }}
                onRefresh={() => void fetchAnalytics(analyticsDays)}
                onRunAction={handleRunAction}
              />
            ) : null}

            {workspace === "users" ? (
              <AdminUsersSection
                users={users}
                banShieldRecords={banShieldRecords}
                loading={loadingCore}
                isFounder={isFounder}
                isOwner={isOwner}
                currentUserId={user.id}
                quickFilter={userQuickFilter}
                onQuickFilterChange={setUserQuickFilter}
                featureValues={configState.values}
                selectedDetailsId={selectedDetailsId}
                selectedDetails={selectedDetails}
                onSelectUser={(id) => {
                  setSelectedDetailsId(id);
                  if (id) setInspectorTab("member");
                }}
                onRefresh={() => {
                  void fetchUsers();
                  void fetchBanShield();
                }}
                onRequestRoleChange={requestRoleChange}
                onRequestModeration={(target, action) => {
                  if (action === "ban") openBanModal(target);
                  else openKickModal(target);
                }}
                onUnbanUser={(discordId) => void moderateUser(discordId, "unban")}
                onBanIp={handleBanIp}
                onLiftBanShield={handleLiftBanShield}
                onBulkAction={handleBulkAction}
                onRequestBulkBan={(discordIds) => {
                  setModalTarget(null);
                  setBulkBanIds(discordIds);
                  setModalReason("");
                  setModalDurationMs(DURATION_PRESETS[2]?.ms ?? 24 * 60 * 60 * 1000);
                  setModal("bulk_ban");
                }}
                onExportCsv={exportUsersCsv}
                onExportJson={(rows) => {
                  downloadBlob(
                    `nocturia-users-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(rows, null, 2),
                    "application/json",
                  );
                  notify(`${rows.length} compte(s) exporté(s) en JSON.`);
                }}
              />
            ) : null}

            {workspace === "moderation" ? (
              <AdminModerationSection
                moderation={moderation}
                botsState={botsState}
                runningBotId={runningBotId}
                users={users}
                loading={loadingCore}
                scanning={scanningModeration}
                busyAlertId={busyAlertId}
                savingConfig={savingModerationConfig}
                isFounder={isFounder}
                onRunBot={(botId) => void runAdminBot(botId)}
                onRunScan={(discordId) => void runModerationBotScan(discordId)}
                onMarkAllRead={() => void handleMarkAllModerationRead()}
                onAlertAction={(params) => void handleModerationAlertAction(params)}
                onTimedSuspend={(params) => void handleModerationTimedSuspend(params)}
                onUnsuspendUser={(discordId) => void handleModerationUnsuspend(discordId)}
                onLiftAiSuspension={(params) => void handleLiftAiSuspension(params)}
                onUpdateConfig={(patch) => void handleUpdateModerationConfig(patch)}
                onInspectUser={(discordId) => {
                  setWorkspace("users");
                  setSelectedDetailsId(discordId);
                }}
                onOpenAgents={() => setWorkspace("agents")}
              />
            ) : null}

            {workspace === "agents" ? <MultiAgentControlCenter onNotify={notify} /> : null}

            {workspace === "health" ? (
              <AdminHealthSection
                health={health}
                loading={loadingHealth}
                isFounder={isFounder}
                featureValues={configState.values}
                onRunAllProbes={() => void runHealth(undefined, true)}
                onProbeSingle={(key) => void runHealth(key, true)}
                onResetHistory={() => handleRunAction("reset_health_history")}
              />
            ) : null}

            {workspace === "site" ? (
              <AdminSiteControlSection
                isFounder={isFounder}
                siteStatus={siteStatus}
                savingSite={savingSite}
                saveStatus={configSaveStatus}
                storage={configState.storage}
                storageError={configState.storageError}
                featureValues={configState.values}
                onChangeSiteStatus={setSiteStatus}
                onSaveSiteStatus={(override) => void saveSiteStatus(override)}
                onUpdateConfigPatch={(patch) => void updateConfigPatch(patch)}
              />
            ) : null}

            {workspace === "features" ? (
              <AdminFeatureCenter
                key={featureFocusQuery}
                featureValues={configState.values}
                modifiedCount={configState.modifiedCount}
                activePreset={configState.preset}
                saveStatus={configSaveStatus}
                storage={configState.storage}
                storageError={configState.storageError}
                isFounder={isFounder}
                focusedQuery={featureFocusQuery}
                onUpdateFeature={(key, value) => void updateConfigPatch({ [key]: value })}
                onApplyPreset={(presetId) => void applyPreset(presetId)}
                onRunAction={handleRunAction}
              />
            ) : null}

            {workspace === "audit" ? (
              <AdminAuditSection
                key={auditSubTab}
                audit={audit}
                siteLogs={siteLogs}
                siteLogsSource={siteLogsSource}
                featureValues={configState.values}
                isFounder={isFounder}
                initialSubTab={auditSubTab}
                onClearAudit={() => handleRunAction("clear_audit")}
                onExportAuditJson={() => handleRunAction("export_audit_json")}
                onExportAuditCsv={exportAuditCsv}
                onRefreshSiteLogs={() => void fetchSiteLogs()}
                onClearSiteLogs={() => {
                  void (async () => {
                    const res = await fetch("/api/admin/logs", {
                      method: "DELETE",
                      credentials: "include",
                    });
                    if (res.ok) {
                      notify("Logs du site purgés.");
                      void fetchSiteLogs();
                      void fetchAudit();
                    } else {
                      notify("Action réservée au Fondateur.", "error");
                    }
                  })();
                }}
                onExportSiteLogsJson={() => {
                  downloadBlob(
                    `nocturia-site-logs-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(siteLogs, null, 2),
                    "application/json",
                  );
                  notify("Logs du site exportés en JSON.");
                }}
                onExportSiteLogsCsv={exportSiteLogsCsv}
                onExportConfigJson={() => handleRunAction("export_config_json")}
                onCopyConfigJson={() => handleRunAction("copy_config_json")}
                onImportConfigPatch={updateConfigPatch}
                onRevertFeature={(key, defaultValue) =>
                  void updateConfigPatch({ [key]: defaultValue })
                }
              />
            ) : null}
          </main>

          <AdminExpertInspector
            open={inspectorOpen}
            tab={inspectorTab}
            onChangeTab={setInspectorTab}
            onClose={() => setInspectorOpen(false)}
            stats={stats}
            analytics={analytics}
            health={health}
            configState={configState}
            moderation={moderation}
            banShieldRecords={banShieldRecords}
            users={users}
            selectedUserId={selectedDetailsId}
            selectedDetails={selectedDetails}
            isFounder={isFounder}
            currentUserId={user.id}
            onSelectUser={setSelectedDetailsId}
            onRevertFeature={(key, defaultValue) => void updateConfigPatch({ [key]: defaultValue })}
            onRunAction={handleRunAction}
            onNavigate={setWorkspace}
            onRequestBan={openBanModal}
            onRequestKick={openKickModal}
            onRequestRole={requestRoleChange}
            onUnbanUser={(discordId) => void moderateUser(discordId, "unban")}
          />
        </div>

        <AdminLiveConsoleDrawer
          open={consoleOpen}
          expanded={consoleExpanded}
          onToggleOpen={() => setConsoleOpen((v) => !v)}
          onToggleExpanded={() => setConsoleExpanded((v) => !v)}
          audit={audit}
          siteLogs={siteLogs}
          siteLogsSource={siteLogsSource}
          stats={stats}
          health={health}
          users={users}
          siteStatus={siteStatus}
          featureValues={configState.values}
          isFounder={isFounder}
          onRefreshLogs={() => {
            void fetchAudit();
            void fetchSiteLogs();
          }}
          onSelectWorkspace={setWorkspace}
          onInspectUser={inspectUserInExpert}
          onRunAction={handleRunAction}
          onUpdateFeature={(key, value) => void updateConfigPatch({ [key]: value })}
          onApplyPreset={(presetId) => void applyPreset(presetId)}
          onSwitchToSimpleMode={() => persistUiMode("simple")}
        />
      </div>

      {sharedOverlays}
    </div>
  );
}
