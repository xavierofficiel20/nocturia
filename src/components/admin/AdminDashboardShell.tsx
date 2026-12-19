import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Shield } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { AdminSimpleInterface } from "@/components/admin/AdminSimpleInterface";
import type {
  AdminBotsStatePayload,
  AdminRole,
  AdminUserRow,
  AnalyticsPayload,
  HealthPayload,
  ModerationBotStatePayload,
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
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [siteStatus, setSiteStatus] = useState<SiteStatusState>(INITIAL_SITE_STATUS);
  const [moderation, setModeration] = useState<ModerationBotStatePayload | null>(null);
  const [bots, setBots] = useState<AdminBotsStatePayload | null>(null);
  const [siteLogs, setSiteLogs] = useState<SiteActivityLogEntry[]>([]);

  const [refreshing, setRefreshing] = useState(false);
  const [savingSite, setSavingSite] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [scanningModeration, setScanningModeration] = useState(false);
  const [runningBots, setRunningBots] = useState(false);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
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

  const fetchAnalytics = useCallback(async () => {
    const res = await fetch("/api/admin/analytics?days=30", {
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

  const fetchModeration = useCallback(async () => {
    const res = await fetch("/api/admin/moderation", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as ModerationBotStatePayload & { ok: boolean };
      if (data.ok) setModeration(data);
    }
  }, []);

  const fetchBots = useCallback(async () => {
    const res = await fetch("/api/admin/bots", { credentials: "include", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as AdminBotsStatePayload & { ok: boolean };
      if (data.ok) setBots(data);
    }
  }, []);

  const fetchSiteLogs = useCallback(async () => {
    const res = await fetch("/api/admin/logs?limit=100", {
      credentials: "include",
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; logs?: SiteActivityLogEntry[] };
      if (data.ok && Array.isArray(data.logs)) setSiteLogs(data.logs);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        fetchStats(),
        fetchAnalytics(),
        fetchUsers(),
        fetchHealth(false),
        fetchSiteStatus(),
        fetchModeration(),
        fetchBots(),
        fetchSiteLogs(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [
    fetchAnalytics,
    fetchBots,
    fetchHealth,
    fetchModeration,
    fetchSiteLogs,
    fetchSiteStatus,
    fetchStats,
    fetchUsers,
  ]);

  useEffect(() => {
    if (!user?.canAccessAdmin) return;
    void refreshAll();
  }, [refreshAll, user?.canAccessAdmin]);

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
      } finally {
        setSavingSite(false);
      }
    },
    [notify, siteStatus],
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
    },
    [fetchStats, fetchUsers, notify],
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
    },
    [fetchStats, fetchUsers, notify],
  );

  const handleScanModeration = useCallback(async () => {
    setScanningModeration(true);
    try {
      const res = await fetch("/api/admin/moderation/scan", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as ModerationBotStatePayload & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || "Analyse impossible.", "error");
        return;
      }
      setModeration(data);
      notify("Analyse terminée.");
    } finally {
      setScanningModeration(false);
    }
  }, [notify]);

  const handleToggleModerationEnabled = useCallback(
    async (enabled: boolean) => {
      const res = await fetch("/api/admin/moderation/config", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const data = (await res.json()) as ModerationBotStatePayload & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || "Mise à jour refusée.", "error");
        return;
      }
      setModeration(data);
      notify(enabled ? "Modération activée." : "Modération désactivée.");
    },
    [notify],
  );

  const handleModerationAlertAction = useCallback(
    async (alertId: string, action: "resolve" | "false_positive") => {
      setBusyAlertId(alertId);
      try {
        const res = await fetch("/api/admin/moderation/alerts/action", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ alertId, action }),
        });
        const data = (await res.json()) as ModerationBotStatePayload & {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          notify(data.error || "Action refusée.", "error");
          return;
        }
        setModeration(data);
        notify(action === "resolve" ? "Alerte résolue." : "Alerte ignorée.");
      } finally {
        setBusyAlertId(null);
      }
    },
    [notify],
  );

  const handleUnsuspendModeration = useCallback(
    async (discordId: string) => {
      const res = await fetch("/api/admin/moderation/unsuspend", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discordId }),
      });
      const data = (await res.json()) as ModerationBotStatePayload & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || "Impossible de lever la suspension.", "error");
        return;
      }
      setModeration(data);
      notify("Suspension levée.");
    },
    [notify],
  );

  const handleRunBots = useCallback(async () => {
    setRunningBots(true);
    try {
      const res = await fetch("/api/admin/bots/run", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botId: "all" }),
      });
      const data = (await res.json()) as AdminBotsStatePayload & { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || "Vérification impossible.", "error");
        return;
      }
      setBots(data);
      notify("Vérifications terminées.");
    } finally {
      setRunningBots(false);
    }
  }, [notify]);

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
              : "border-white/14 bg-white/[0.05] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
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
        users={users}
        health={health}
        siteStatus={siteStatus}
        moderation={moderation}
        bots={bots}
        siteLogs={siteLogs}
        refreshing={refreshing}
        savingSite={savingSite}
        checkingHealth={checkingHealth}
        scanningModeration={scanningModeration}
        runningBots={runningBots}
        busyAlertId={busyAlertId}
        onRefreshAll={() => void refreshAll()}
        onTestHealth={() => void fetchHealth(true)}
        onSaveSiteStatus={handleSaveSiteStatus}
        onChangeRole={handleChangeRole}
        onModerateUser={handleModerateUser}
        onScanModeration={handleScanModeration}
        onToggleModerationEnabled={handleToggleModerationEnabled}
        onModerationAlertAction={handleModerationAlertAction}
        onUnsuspendModeration={handleUnsuspendModeration}
        onRunBots={handleRunBots}
        onRefreshLogs={() => void fetchSiteLogs()}
      />

      {toast ? (
        <div
          role="status"
          className={cn(
            "fixed bottom-6 right-6 z-50 rounded-full border px-5 py-2.5 text-xs font-medium backdrop-blur-xl shadow-2xl",
            toast.tone === "error"
              ? "border-rose-400/35 bg-rose-950/90 text-rose-100"
              : "border-white/18 bg-[#121622]/92 text-white",
          )}
        >
          {toast.text}
        </div>
      ) : null}
    </>
  );
}
