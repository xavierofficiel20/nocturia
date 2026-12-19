import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Shield } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import type { AdminFeatureValue } from "@/lib/admin-features";
import { AdminSimpleInterface } from "@/components/admin/AdminSimpleInterface";
import type {
  AdminConfigState,
  AdminRole,
  AdminUserDetails,
  AdminUserRow,
  AnalyticsPayload,
  AuditEntry,
  BanShieldRecord,
  HealthPayload,
  SiteActivityLogEntry,
  SiteStatusState,
  StatsPayload,
} from "@/components/admin/admin-types";
import { cn } from "@/lib/utils";

const INITIAL_SITE_STATUS: SiteStatusState = {
  isLocked: false,
  reasonType: "maintenance",
  reasonTitle: "Maintenance",
  reasonMessage: "",
};

export function AdminDashboardShell() {
  const { user, loading: authLoading, signInWithDiscord } = useAuth();
  const { preferences } = useThemePreferences();

  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);

  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState<7 | 30 | 90>(30);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [siteStatus, setSiteStatus] = useState<SiteStatusState>(INITIAL_SITE_STATUS);
  const [bans, setBans] = useState<BanShieldRecord[]>([]);
  const [config, setConfig] = useState<AdminConfigState | null>(null);
  const [siteLogs, setSiteLogs] = useState<SiteActivityLogEntry[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);

  const [refreshing, setRefreshing] = useState(false);
  const [savingSite, setSavingSite] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [savingConfigKey, setSavingConfigKey] = useState<string | null>(null);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchStats = useCallback(async () => {
    const res = await fetch("/api/admin/stats", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as StatsPayload;
      if (data.ok) setStats(data);
    }
  }, []);

  const fetchAnalytics = useCallback(async (days: 7 | 30 | 90 = 30) => {
    const res = await fetch(`/api/admin/analytics?days=${days}`, {
      credentials: "include",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as AnalyticsPayload;
      if (data.ok) setAnalytics(data);
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    const res = await fetch("/api/admin/users", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; users?: AdminUserRow[] };
      if (data.ok && Array.isArray(data.users)) setUsers(data.users);
    }
  }, []);

  const fetchHealth = useCallback(async (manual = false) => {
    setCheckingHealth(true);
    try {
      const res = await fetch(manual ? "/api/admin/health?manual=1" : "/api/admin/health", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as HealthPayload;
        if (data.ok !== undefined) setHealth(data);
      }
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  const fetchSiteStatus = useCallback(async () => {
    const res = await fetch("/api/site/status", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as Partial<SiteStatusState>;
      setSiteStatus({
        isLocked: Boolean(data.isLocked),
        reasonType: data.reasonType ?? "maintenance",
        reasonTitle: data.reasonTitle ?? "Maintenance",
        reasonMessage: data.reasonMessage ?? "",
        ...(data.updatedAt !== undefined ? { updatedAt: data.updatedAt } : {}),
      });
    }
  }, []);

  const fetchBans = useCallback(async () => {
    const res = await fetch("/api/admin/bans", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; records?: BanShieldRecord[] };
      if (data.ok && Array.isArray(data.records)) setBans(data.records);
    }
  }, []);

  const fetchConfig = useCallback(async () => {
    const res = await fetch("/api/admin/config", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as AdminConfigState & { ok: boolean };
      if (data.ok) {
        setConfig({
          totalFeatures: data.totalFeatures,
          values: data.values,
          modifiedCount: data.modifiedCount,
          preset: data.preset,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
          ...(data.storage !== undefined ? { storage: data.storage } : {}),
          ...(data.persisted !== undefined ? { persisted: data.persisted } : {}),
          ...(data.storageError !== undefined ? { storageError: data.storageError } : {}),
        });
      }
    }
  }, []);

  const fetchSiteLogs = useCallback(async () => {
    const res = await fetch("/api/admin/logs?limit=150", {
      credentials: "include",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; logs?: SiteActivityLogEntry[] };
      if (data.ok && Array.isArray(data.logs)) setSiteLogs(data.logs);
    }
  }, []);

  const fetchAudit = useCallback(async () => {
    const res = await fetch("/api/admin/audit?limit=150", {
      credentials: "include",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; entries?: AuditEntry[] };
      if (data.ok && Array.isArray(data.entries)) setAuditEntries(data.entries);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        fetchStats(),
        fetchAnalytics(analyticsDays),
        fetchUsers(),
        fetchHealth(false),
        fetchSiteStatus(),
        fetchBans(),
        fetchConfig(),
        fetchSiteLogs(),
        fetchAudit(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [
    analyticsDays,
    fetchAnalytics,
    fetchAudit,
    fetchBans,
    fetchConfig,
    fetchHealth,
    fetchSiteLogs,
    fetchSiteStatus,
    fetchStats,
    fetchUsers,
  ]);

  useEffect(() => {
    if (!user?.canAccessAdmin) return;
    void refreshAll();
  }, [refreshAll, user?.canAccessAdmin]);

  const handleChangeAnalyticsDays = useCallback(
    (days: 7 | 30 | 90) => {
      setAnalyticsDays(days);
      void fetchAnalytics(days);
    },
    [fetchAnalytics],
  );

  const handleSaveSiteStatus = useCallback(
    async (override: Partial<SiteStatusState>) => {
      const next = { ...siteStatus, ...override };
      setSavingSite(true);
      try {
        const res = await fetch("/api/admin/site-status", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          siteStatus?: SiteStatusState;
        };
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible de mettre à jour le statut.", "error");
          return;
        }
        setSiteStatus(data.siteStatus ?? next);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("nocturia:site-config-updated"));
        }
        notify(next.isLocked ? "Site verrouillé." : "Site ouvert.");
        void fetchAudit();
      } finally {
        setSavingSite(false);
      }
    },
    [fetchAudit, notify, siteStatus],
  );

  const handleChangeRole = useCallback(
    async (target: AdminUserRow, role: AdminRole) => {
      const res = await fetch("/api/admin/users/role", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discordId: target.discordId, role }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || "Changement de rôle refusé.", "error");
        return;
      }
      notify(`Rôle de ${target.username} mis à jour.`);
      void fetchUsers();
      void fetchStats();
      void fetchAudit();
    },
    [fetchAudit, fetchStats, fetchUsers, notify],
  );

  const handleModerateUser = useCallback(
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
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || "Action refusée.", "error");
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
      }
      notify(
        action === "ban"
          ? "Compte suspendu."
          : action === "unban"
            ? "Compte réactivé."
            : "Sessions fermées.",
      );
      void fetchUsers();
      void fetchStats();
      void fetchBans();
      void fetchAudit();
    },
    [fetchAudit, fetchBans, fetchStats, fetchUsers, notify],
  );

  const handleInspectUser = useCallback(
    async (discordId: string): Promise<AdminUserDetails | null> => {
      try {
        const res = await fetch(
          `/api/admin/user-details?discordId=${encodeURIComponent(discordId)}`,
          { credentials: "include", cache: "no-store" },
        );
        const data = (await res.json()) as AdminUserDetails & { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible de charger la fiche membre.", "error");
          return null;
        }
        return data;
      } catch {
        notify("Erreur réseau lors du chargement de la fiche.", "error");
        return null;
      }
    },
    [notify],
  );

  const handleAddBanShield = useCallback(
    async (payload: {
      ip?: string;
      discordId?: string;
      reason: string;
      durationHours?: number | null;
    }) => {
      const res = await fetch("/api/admin/bans", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        records?: BanShieldRecord[];
      };
      if (!res.ok || !data.ok) {
        notify(data.error || "Impossible d'ajouter ce bannissement.", "error");
        return false;
      }
      if (Array.isArray(data.records)) setBans(data.records);
      notify("Règle de bannissement enregistrée.");
      void fetchUsers();
      void fetchAudit();
      return true;
    },
    [fetchAudit, fetchUsers, notify],
  );

  const handleLiftBanShield = useCallback(
    async (recordId: string) => {
      const res = await fetch("/api/admin/bans/lift", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recordId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        records?: BanShieldRecord[];
      };
      if (!res.ok || !data.ok) {
        notify(data.error || "Impossible de lever ce bannissement.", "error");
        return;
      }
      if (Array.isArray(data.records)) {
        setBans(data.records);
      } else {
        setBans((prev) => prev.filter((r) => r.id !== recordId));
      }
      notify("Bannissement levé.");
      void fetchUsers();
      void fetchAudit();
    },
    [fetchAudit, fetchUsers, notify],
  );

  const handleUpdateConfig = useCallback(
    async (key: string, value: AdminFeatureValue) => {
      setSavingConfigKey(key);
      try {
        const res = await fetch("/api/admin/config", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ patch: { [key]: value } }),
        });
        const data = (await res.json()) as AdminConfigState & { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible d'enregistrer ce réglage.", "error");
          return;
        }
        setConfig((prev) => ({
          totalFeatures: prev?.totalFeatures ?? 300,
          values: data.values,
          modifiedCount: data.modifiedCount,
          preset: data.preset,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
          ...(data.storage !== undefined ? { storage: data.storage } : {}),
          ...(data.persisted !== undefined ? { persisted: data.persisted } : {}),
          ...(data.storageError !== undefined ? { storageError: data.storageError } : {}),
        }));
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("nocturia:site-config-updated"));
        }
        notify("Réglage enregistré.");
      } finally {
        setSavingConfigKey(null);
      }
    },
    [notify],
  );

  const handleApplyPreset = useCallback(
    async (presetId: string) => {
      setApplyingPreset(true);
      try {
        const res = await fetch("/api/admin/config/preset", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ presetId }),
        });
        const data = (await res.json()) as AdminConfigState & { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          notify(data.error || "Impossible d'appliquer ce profil.", "error");
          return;
        }
        setConfig((prev) => ({
          totalFeatures: prev?.totalFeatures ?? 300,
          values: data.values,
          modifiedCount: data.modifiedCount,
          preset: data.preset,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
          ...(data.storage !== undefined ? { storage: data.storage } : {}),
          ...(data.persisted !== undefined ? { persisted: data.persisted } : {}),
          ...(data.storageError !== undefined ? { storageError: data.storageError } : {}),
        }));
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("nocturia:site-config-updated"));
        }
        notify(
          presetId === "defaults"
            ? "Réglages réinitialisés aux valeurs d'origine."
            : "Profil de configuration appliqué.",
        );
        void fetchAudit();
      } finally {
        setApplyingPreset(false);
      }
    },
    [fetchAudit, notify],
  );

  const handleClearLogs = useCallback(async () => {
    const res = await fetch("/api/admin/logs", { method: "DELETE", credentials: "include" });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      notify(data.error || "Impossible de vider les logs.", "error");
      return;
    }
    setSiteLogs([]);
    notify("Logs du site vidés.");
    void fetchAudit();
  }, [fetchAudit, notify]);

  const handleClearAudit = useCallback(async () => {
    const res = await fetch("/api/admin/audit", { method: "DELETE", credentials: "include" });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      notify(data.error || "Impossible de vider le journal d'audit.", "error");
      return;
    }
    notify("Journal d'audit vidé.");
    void fetchAudit();
  }, [fetchAudit, notify]);

  if (authLoading) {
    return (
      <div
        className="grid min-h-screen place-items-center"
        style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
      >
        <Loader2 className="h-6 w-6 animate-spin text-white/75" />
      </div>
    );
  }

  if (!user?.canAccessAdmin) {
    return (
      <div
        data-testid="admin-access-denied"
        className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-4 py-24"
        style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
      >
        {!isLightTheme ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            <div
              className="absolute -top-32 left-[-8%] h-[560px] w-[720px] rounded-full blur-[140px]"
              style={{ background: atmospheric.topGlowRgba }}
            />
            <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
          </div>
        ) : null}

        <div
          className={cn(
            "w-full max-w-md rounded-[26px] border p-8 text-center backdrop-blur-xl",
            isLightTheme
              ? "border-black/10 bg-white/80"
              : "border-white/16 bg-white/[0.06] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
          )}
        >
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-white/16 bg-white/[0.08] text-white">
            <Shield className="h-5 w-5" />
          </div>
          <h1
            className={cn(
              "mt-5 font-display text-3xl font-bold tracking-[-0.03em]",
              isLightTheme ? "text-foreground" : "text-white",
            )}
          >
            Accès réservé
          </h1>
          <p
            className={cn("mt-2 text-sm", isLightTheme ? "text-muted-foreground" : "text-white/65")}
          >
            Cette section est réservée à l&apos;équipe Nocturia.
          </p>
          <div className="mt-7 flex flex-col gap-2.5">
            {!user ? (
              <button
                type="button"
                onClick={signInWithDiscord}
                className="h-12 w-full rounded-full bg-[#f5f0e6] px-6 text-sm font-semibold text-[#111318] transition-colors hover:bg-white"
              >
                Connexion Discord
              </button>
            ) : null}
            <Link
              to="/"
              className={cn(
                "inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-sm font-semibold transition-colors",
                !user
                  ? "border border-white/16 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]"
                  : "bg-[#f5f0e6] text-[#111318] hover:bg-white",
              )}
            >
              Retour à l&apos;accueil
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <AdminSimpleInterface
        currentUserRole={user.role ?? "staff"}
        stats={stats}
        analytics={analytics}
        analyticsDays={analyticsDays}
        users={users}
        health={health}
        siteStatus={siteStatus}
        bans={bans}
        config={config}
        siteLogs={siteLogs}
        auditEntries={auditEntries}
        refreshing={refreshing}
        savingSite={savingSite}
        checkingHealth={checkingHealth}
        savingConfigKey={savingConfigKey}
        applyingPreset={applyingPreset}
        onRefreshAll={() => void refreshAll()}
        onChangeAnalyticsDays={handleChangeAnalyticsDays}
        onTestHealth={() => void fetchHealth(true)}
        onSaveSiteStatus={handleSaveSiteStatus}
        onChangeRole={handleChangeRole}
        onModerateUser={handleModerateUser}
        onInspectUser={handleInspectUser}
        onAddBanShield={handleAddBanShield}
        onLiftBanShield={handleLiftBanShield}
        onUpdateConfig={handleUpdateConfig}
        onApplyPreset={handleApplyPreset}
        onRefreshLogs={() => void fetchSiteLogs()}
        onClearLogs={() => void handleClearLogs()}
        onRefreshAudit={() => void fetchAudit()}
        onClearAudit={() => void handleClearAudit()}
      />

      {toast ? (
        <div
          role="status"
          className={cn(
            "fixed bottom-6 right-6 z-50 rounded-full border px-5 py-2.5 text-xs font-medium shadow-2xl backdrop-blur-2xl",
            toast.tone === "error"
              ? "border-rose-400/35 bg-rose-950/85 text-rose-100"
              : "border-white/20 bg-[#121624]/82 text-white",
          )}
        >
          {toast.text}
        </div>
      ) : null}
    </>
  );
}
