import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  Ban,
  Check,
  Copy,
  DoorOpen,
  Download,
  Gauge,
  LayoutDashboard,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  Terminal,
  Unlock,
  Users,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

type TabKey = "overview" | "users" | "api" | "site" | "log";
type Role = "founder" | "staff" | "user";
type ReasonType = "maintenance" | "technical_issue" | "update" | "security" | "custom";

interface AdminUser {
  discordId: string;
  username: string;
  avatar: string | null;
  role: Role;
  isOwner: boolean;
  discordCreatedAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  isBanned: boolean;
  banReason: string | null;
  bannedAt: string | null;
  profilesCount: number;
  historyCount: number;
  watchListCount: number;
  lastWatched: unknown;
}

interface AdminDetails {
  user: AdminUser;
  profiles: Array<Record<string, unknown>>;
  watchHistory: Array<Record<string, unknown>>;
  watchList: Array<Record<string, unknown>>;
  lastWatched: Record<string, unknown> | null;
  settings: Record<string, unknown> | null;
}

interface HealthService {
  key: string;
  name: string;
  ok: boolean;
  status: number;
  latency: number;
  stats: { samples: number; avg: number; min: number; max: number; uptime: number };
  history: number[];
}

interface HealthPayload {
  checkedAt: string;
  allUp: boolean;
  services: HealthService[];
  database?: HealthService & { configured?: boolean };
  server: { uptimeSeconds: number; node: string; memoryMb: number; region: string };
}

interface StatsPayload {
  counts: {
    users: number;
    banned: number;
    active24h: number;
    new7d: number;
    staff: number;
    profiles: number;
    history: number;
    list: number;
  };
  degraded: boolean;
  server: { uptimeSeconds: number; node: string; memoryMb: number };
}

interface LogEntry {
  id: number;
  at: string;
  label: string;
  tone: "info" | "success" | "error";
}

const OWNER_ID = "1409981197043372164";

const REASON_LABELS: Record<ReasonType, string> = {
  maintenance: "Maintenance",
  technical_issue: "Problème technique",
  update: "Mise à jour",
  security: "Sécurité",
  custom: "Information",
};

function formatDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "Jamais";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Jamais" : date.toLocaleString("fr-FR");
}

function formatShortDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function formatUptime(seconds: number): string {
  if (!seconds || seconds < 60) return `${Math.max(0, Math.round(seconds))} s`;
  const minutes = Math.floor(seconds / 60) % 60;
  const hours = Math.floor(seconds / 3600) % 24;
  const days = Math.floor(seconds / 86400);
  if (days) return `${days} j ${hours} h`;
  if (hours) return `${hours} h ${minutes} min`;
  return `${minutes} min`;
}

function roleLabel(role: string): string {
  return role === "founder" ? "Fondateur" : role === "staff" ? "Équipe support" : "Membre";
}

function serviceLevel(service: HealthService): "up" | "slow" | "error" | "down" {
  if (!service.ok) return service.status ? "error" : "down";
  return service.latency > 1200 ? "slow" : "up";
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) {
    return <div className="h-10 rounded-lg bg-white/[0.04]" aria-hidden />;
  }
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = Math.max(max - min, 1);
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 100;
      const y = 96 - ((value - min) / span) * 88;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-10 w-full" aria-hidden>
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function MetricCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={
        accent
          ? "nx-gradient-panel rounded-2xl p-4"
          : "nx-glow-card rounded-2xl border border-white/10 bg-white/[0.03] p-4"
      }
    >
      <p className="nx-eyebrow text-[0.6rem] text-muted-foreground">{label}</p>
      <p className="nx-num mt-2 text-2xl font-bold leading-none">{value}</p>
      {hint ? <p className="mt-2 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function AdminPage() {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<TabKey>("overview");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | Role | "banned">("all");
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [details, setDetails] = useState<AdminDetails | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<"history" | "profiles" | "list">("history");
  const [siteStatus, setSiteStatus] = useState<{
    isLocked: boolean;
    reasonType: ReasonType;
    reasonTitle: string;
    reasonMessage: string;
  }>({
    isLocked: false,
    reasonType: "maintenance",
    reasonTitle: "Site en maintenance",
    reasonMessage: "Nocturia est temporairement indisponible. Revenez bientôt !",
  });
  const [savingSite, setSavingSite] = useState(false);
  const [modal, setModal] = useState<"ban" | "kick" | "role" | null>(null);
  const [modalTarget, setModalTarget] = useState<AdminUser | null>(null);
  const [modalReason, setModalReason] = useState("");
  const [modalRole, setModalRole] = useState<Role>("staff");
  const [modalLoading, setModalLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const logId = useRef(0);

  const canManageRoles = Boolean(user?.permissions?.canManageRoles);
  const canLockSite = Boolean(user?.permissions?.canLockSite);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const pushLog = useCallback((label: string, tone: LogEntry["tone"] = "info") => {
    logId.current += 1;
    setLog((current) =>
      [{ id: logId.current, at: new Date().toISOString(), label, tone }, ...current].slice(0, 60),
    );
  }, []);

  const runHealthCheck = useCallback(
    async (silent = false) => {
      setHealthLoading(true);
      try {
        const response = await fetch("/api/admin/health", {
          credentials: "include",
          cache: "no-store",
        });
        const payload = response.ok ? await response.json() : null;
        if (payload?.ok) {
          setHealth(payload as HealthPayload);
          if (!silent) {
            pushLog(
              payload.allUp
                ? "Sonde API : tous les services répondent"
                : "Sonde API : un service est en difficulté",
              payload.allUp ? "success" : "error",
            );
          }
        } else if (!silent) {
          showToast("error", "La sonde API ne répond pas");
          pushLog("Sonde API en échec", "error");
        }
      } catch {
        if (!silent) showToast("error", "Impossible de joindre la sonde API");
      } finally {
        setHealthLoading(false);
      }
    },
    [pushLog, showToast],
  );

  const loadStats = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/stats", {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) return;
      const payload = await response.json();
      if (payload?.ok) setStats(payload as StatsPayload);
    } catch {
      /* compteurs indisponibles : le dashboard garde les valeurs précédentes */
    }
  }, []);

  useEffect(() => {
    if (!user?.canAccessAdmin) return;
    void Promise.all([
      fetch("/api/admin/users", { credentials: "include", cache: "no-store" }).then((response) =>
        response.ok ? response.json() : null,
      ),
      fetch("/api/site/status", { credentials: "include", cache: "no-store" }).then((response) =>
        response.ok ? response.json() : null,
      ),
    ])
      .then(([usersPayload, statusPayload]) => {
        if (usersPayload?.ok) setUsers(usersPayload.users as AdminUser[]);
        if (statusPayload?.ok) {
          setSiteStatus({
            isLocked: Boolean(statusPayload.isLocked),
            reasonType: (statusPayload.reasonType ?? "maintenance") as ReasonType,
            reasonTitle: statusPayload.reasonTitle,
            reasonMessage: statusPayload.reasonMessage,
          });
        }
      })
      .finally(() => setLoadingUsers(false));
    void loadStats();
    void runHealthCheck(true);
  }, [user?.canAccessAdmin, loadStats, runHealthCheck]);

  useEffect(() => {
    if (!autoRefresh || !user?.canAccessAdmin) return;
    const timer = window.setInterval(() => void runHealthCheck(true), 30000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, user?.canAccessAdmin, runHealthCheck]);

  useEffect(() => {
    if (!selectedId || !user?.canAccessAdmin) {
      setDetails(null);
      return;
    }
    void fetch(`/api/admin/user-details?discordId=${encodeURIComponent(selectedId)}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (payload?.ok) setDetails(payload as AdminDetails);
      });
  }, [selectedId, user?.canAccessAdmin]);

  useEffect(() => {
    if (!selectedId && !modal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedId(null);
        setModal(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, modal]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((account) => {
      if (filter !== "all" && filter !== "banned" && account.role !== filter) return false;
      if (filter === "banned" && !account.isBanned) return false;
      if (!query) return true;
      return account.username.toLowerCase().includes(query) || account.discordId.includes(query);
    });
  }, [users, search, filter]);

  const active24h = useMemo(
    () =>
      users.filter(
        (account) =>
          account.lastLoginAt &&
          Date.now() - new Date(account.lastLoginAt).getTime() < 24 * 60 * 60 * 1000,
      ).length,
    [users],
  );

  const roleCounts = useMemo(
    () => ({
      founder: users.filter((account) => account.role === "founder").length,
      staff: users.filter((account) => account.role === "staff").length,
      user: users.filter((account) => account.role === "user").length,
    }),
    [users],
  );

  const recentSignups = useMemo(
    () =>
      [...users]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5),
    [users],
  );

  const isProtected = useCallback(
    (account: AdminUser) =>
      account.isOwner ||
      account.discordId === OWNER_ID ||
      account.discordId === user?.id ||
      (user?.role === "staff" && (account.role === "founder" || account.role === "staff")),
    [user?.id, user?.role],
  );

  const applyRole = useCallback(
    async (account: AdminUser, role: Role) => {
      const previous = account.role;
      setUsers((current) =>
        current.map((item) => (item.discordId === account.discordId ? { ...item, role } : item)),
      );
      const response = await fetch("/api/admin/users/role", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discordId: account.discordId, role }),
      });
      if (!response.ok) {
        setUsers((current) =>
          current.map((item) =>
            item.discordId === account.discordId ? { ...item, role: previous } : item,
          ),
        );
        const payload = await response.json().catch(() => null);
        showToast("error", payload?.message ?? payload?.error ?? "Rôle non modifié");
        pushLog(`Échec du changement de rôle pour ${account.username}`, "error");
        return;
      }
      showToast("success", `${account.username} est maintenant ${roleLabel(role).toLowerCase()}`);
      pushLog(`${account.username} → ${roleLabel(role)}`, "success");
    },
    [pushLog, showToast],
  );

  const setAccountRole = useCallback(
    async (account: AdminUser, role: Role) => {
      if (isProtected(account)) return;
      if (role === "founder") {
        setModalTarget(account);
        setModalRole(role);
        setModal("role");
        return;
      }
      await applyRole(account, role);
    },
    [applyRole, isProtected],
  );

  const moderate = useCallback(
    async (discordId: string, action: "ban" | "unban" | "kick", reason?: string) => {
      const response = await fetch(`/api/admin/users/${action}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discordId, reason }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        showToast("error", payload?.message ?? payload?.error ?? "Action refusée");
        pushLog(`Action ${action} refusée sur ${discordId}`, "error");
        return;
      }
      setUsers((current) =>
        current.map((item) =>
          item.discordId === discordId
            ? {
                ...item,
                isBanned: action === "ban" ? true : action === "unban" ? false : item.isBanned,
                banReason:
                  action === "ban"
                    ? (reason ?? "Compte suspendu")
                    : action === "unban"
                      ? null
                      : item.banReason,
              }
            : item,
        ),
      );
      const label =
        action === "ban" ? "banni" : action === "kick" ? "déconnecté" : "réactivé";
      showToast("success", `Compte ${label}`);
      pushLog(`Compte ${discordId} ${label}`, action === "unban" ? "success" : "info");
      void loadStats();
    },
    [loadStats, pushLog, showToast],
  );

  const saveSiteStatus = useCallback(async () => {
    setSavingSite(true);
    try {
      const response = await fetch("/api/admin/site-status", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(siteStatus),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        showToast("error", payload?.message ?? payload?.error ?? "Statut non enregistré");
        return;
      }
      showToast(
        "success",
        siteStatus.isLocked ? "Site verrouillé pour les visiteurs" : "Site ouvert à tous",
      );
      pushLog(
        siteStatus.isLocked
          ? `Verrouillage activé (${REASON_LABELS[siteStatus.reasonType]})`
          : "Verrouillage désactivé",
        siteStatus.isLocked ? "error" : "success",
      );
    } finally {
      setSavingSite(false);
    }
  }, [pushLog, showToast, siteStatus]);

  const exportUsers = useCallback(() => {
    const header = [
      "discord_id",
      "pseudo",
      "role",
      "banni",
      "inscription",
      "derniere_connexion",
      "profils",
      "visionnages",
      "ma_liste",
    ];
    const rows = filteredUsers.map((account) => [
      account.discordId,
      account.username,
      roleLabel(account.role),
      account.isBanned ? "oui" : "non",
      account.createdAt ?? "",
      account.lastLoginAt ?? "",
      String(account.profilesCount),
      String(account.historyCount),
      String(account.watchListCount),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `nocturia-comptes-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    pushLog(`Export CSV de ${filteredUsers.length} compte(s)`, "success");
  }, [filteredUsers, pushLog]);

  if (loading) return null;
  if (!user?.canAccessAdmin) {
    return (
      <div className="grid min-h-[70vh] place-items-center px-5">
        <div className="text-center">
          <p className="nx-eyebrow text-muted-foreground">Accès réservé</p>
          <h1 className="nx-gradient-text mt-3 text-3xl font-extrabold">Zone équipe</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Ce tableau de bord demande un compte Fondateur ou Équipe support.
          </p>
          <Link
            to="/"
            className="nx-gradient-btn mt-6 inline-flex rounded-full px-5 py-2.5 text-sm font-bold text-primary-foreground"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; icon: LucideIcon }> = [
    { key: "overview", label: "Vue d'ensemble", icon: LayoutDashboard },
    { key: "users", label: "Comptes", icon: Users },
    { key: "api", label: "API & latence", icon: Gauge },
    ...(canLockSite ? [{ key: "site" as TabKey, label: "Contrôle du site", icon: Lock }] : []),
    { key: "log", label: "Journal", icon: Terminal },
  ];

  const servicesUp = health?.services.filter((service) => service.ok).length ?? 0;
  const servicesTotal = health?.services.length ?? 0;
  const slowest = health?.services.reduce<HealthService | null>(
    (worst, service) => (!worst || service.latency > worst.latency ? service : worst),
    null,
  );
  const globalAvg = health?.services.length
    ? Math.round(
        health.services.reduce((total, service) => total + service.latency, 0) /
          health.services.length,
      )
    : 0;

  return (
    <div className="mx-auto max-w-[1500px] px-5 pb-16 pt-28 sm:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="nx-gradient-bar h-1 w-10 rounded-full" />
            <span className="nx-eyebrow text-muted-foreground">Espace équipe</span>
          </div>
          <h1 className="nx-gradient-text mt-3 text-4xl font-extrabold">Tableau de bord</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Comptes, santé des services et verrouillage du site au même endroit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={
              user.role === "founder"
                ? "rounded-full bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-300"
                : "rounded-full bg-cyan-400/10 px-3 py-1.5 text-xs font-bold text-cyan-300"
            }
          >
            {roleLabel(user.role ?? "user")}
          </span>
          <span
            className={
              siteStatus.isLocked
                ? "inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300"
                : "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300"
            }
          >
            <span className="nx-pulse-dot h-1.5 w-1.5 rounded-full bg-current" />
            {siteStatus.isLocked ? "Verrouillé" : "En ligne"}
          </span>
          <button
            onClick={() => {
              void runHealthCheck();
              void loadStats();
            }}
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-bold transition-colors hover:bg-white/10"
          >
            <RefreshCw className={healthLoading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
            Actualiser
          </button>
        </div>
      </header>

      <nav className="mt-8 flex flex-wrap gap-1 border-b border-white/10">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={
                tab === item.key
                  ? "inline-flex items-center gap-2 border-b-2 border-primary px-4 py-3 text-sm font-bold text-foreground"
                  : "inline-flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
              }
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {tab === "overview" ? (
        <section className="mt-6 space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Comptes"
              value={String(stats?.counts.users ?? users.length)}
              hint={`${roleCounts.staff + roleCounts.founder} accès équipe`}
              accent
            />
            <MetricCard
              label="Actifs 24 h"
              value={String(stats?.counts.active24h ?? active24h)}
              hint={`${stats?.counts.new7d ?? 0} inscriptions cette semaine`}
            />
            <MetricCard
              label="Profils"
              value={String(stats?.counts.profiles ?? "—")}
              hint={`${stats?.counts.history ?? 0} visionnages suivis`}
            />
            <MetricCard
              label="Comptes suspendus"
              value={String(stats?.counts.banned ?? users.filter((a) => a.isBanned).length)}
              hint={`${stats?.counts.list ?? 0} entrées en Ma Liste`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-white/10 bg-[#111216]/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">État des services</h2>
                  <p className="text-xs text-muted-foreground">
                    {health
                      ? `${servicesUp}/${servicesTotal} services répondent · moyenne ${globalAvg} ms`
                      : "Sonde en cours…"}
                  </p>
                </div>
                <button
                  onClick={() => setTab("api")}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/10"
                >
                  Détail latence
                </button>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {(health?.services ?? []).map((service) => {
                  const level = serviceLevel(service);
                  return (
                    <div
                      key={service.key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] px-3 py-2.5"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={
                            level === "up"
                              ? "h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                              : level === "slow"
                                ? "h-2 w-2 shrink-0 rounded-full bg-amber-400"
                                : "h-2 w-2 shrink-0 rounded-full bg-red-500"
                          }
                        />
                        <span className="truncate text-xs">{service.name.split(" (")[0]}</span>
                      </span>
                      <span className="nx-num shrink-0 text-xs font-bold">
                        {service.ok || service.status ? `${service.latency} ms` : "KO"}
                      </span>
                    </div>
                  );
                })}
                {health?.database ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-white/10 px-3 py-2.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={
                          health.database.ok
                            ? "h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                            : "h-2 w-2 shrink-0 rounded-full bg-red-500"
                        }
                      />
                      <span className="truncate text-xs">Base de données</span>
                    </span>
                    <span className="nx-num shrink-0 text-xs font-bold">
                      {health.database.ok ? `${health.database.latency} ms` : "KO"}
                    </span>
                  </div>
                ) : null}
                {!health ? (
                  <p className="col-span-2 py-3 text-xs text-muted-foreground">
                    Aucune mesure pour le moment.
                  </p>
                ) : null}
              </div>
              {health ? (
                <p className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  Dernier test {new Date(health.checkedAt).toLocaleTimeString("fr-FR")} · serveur en
                  ligne depuis {formatUptime(health.server.uptimeSeconds)}
                </p>
              ) : null}
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-[#111216]/80 p-5">
                <h2 className="text-lg font-bold">Répartition des rôles</h2>
                <div className="mt-4 space-y-3">
                  {(
                    [
                      ["Fondateurs", roleCounts.founder, "from-amber-400 to-orange-400"],
                      ["Équipe support", roleCounts.staff, "from-violet-500 to-cyan-400"],
                      ["Membres", roleCounts.user, "from-sky-500 to-emerald-400"],
                    ] as const
                  ).map(([label, count, gradient]) => {
                    const total = Math.max(users.length, 1);
                    return (
                      <div key={label}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">{label}</span>
                          <span className="nx-num font-bold">{count}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${gradient}`}
                            style={{ width: `${Math.max(3, (count / total) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111216]/80 p-5">
                <h2 className="text-lg font-bold">Derniers comptes</h2>
                <ul className="mt-3 space-y-2">
                  {recentSignups.map((account) => (
                    <li key={account.discordId} className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => setSelectedId(account.discordId)}
                        className="truncate text-left text-xs font-semibold hover:text-primary"
                      >
                        {account.username}
                      </button>
                      <span className="nx-num shrink-0 text-[11px] text-muted-foreground">
                        {formatShortDate(account.createdAt)}
                      </span>
                    </li>
                  ))}
                  {!recentSignups.length ? (
                    <li className="text-xs text-muted-foreground">Aucun compte chargé.</li>
                  ) : null}
                </ul>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#111216]/80 p-5">
            <h2 className="text-lg font-bold">Actions rapides</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => void runHealthCheck()}
                className="nx-gradient-btn inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-primary-foreground"
              >
                <Gauge className="h-3.5 w-3.5" />
                Tester les API
              </button>
              <button
                onClick={exportUsers}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-bold hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                Exporter les comptes
              </button>
              <button
                onClick={() => setTab("users")}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-bold hover:bg-white/10"
              >
                <Users className="h-3.5 w-3.5" />
                Gérer les comptes
              </button>
              {canLockSite ? (
                <button
                  onClick={() => setTab("site")}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-bold hover:bg-white/10"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Verrouiller le site
                </button>
              ) : null}
              <button
                onClick={() => {
                  void navigator.clipboard.writeText(OWNER_ID);
                  showToast("success", "ID du Fondateur copié");
                }}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-bold hover:bg-white/10"
              >
                <Copy className="h-3.5 w-3.5" />
                Copier l'ID Fondateur
              </button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
              <Shield className="h-3.5 w-3.5 text-primary" />
              Node {stats?.server.node ?? health?.server.node ?? "—"} · mémoire{" "}
              {stats?.server.memoryMb ?? health?.server.memoryMb ?? "—"} Mo · uptime{" "}
              {formatUptime(stats?.server.uptimeSeconds ?? health?.server.uptimeSeconds ?? 0)}
            </p>
          </div>
        </section>
      ) : null}

      {tab === "users" ? (
        <section className="mt-6">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <label className="flex min-w-64 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Pseudo ou Discord ID"
                className="h-10 w-full bg-transparent text-sm outline-none"
              />
            </label>
            {(["all", "founder", "staff", "user", "banned"] as const).map((value) => (
              <button
                key={value}
                onClick={() => setFilter(value)}
                className={
                  filter === value
                    ? "rounded-full bg-white/10 px-3 py-2 text-xs font-bold"
                    : "rounded-full border border-white/10 px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
                }
              >
                {value === "all"
                  ? "Tous"
                  : value === "founder"
                    ? "Fondateurs"
                    : value === "staff"
                      ? "Équipe support"
                      : value === "user"
                        ? "Membres"
                        : "Suspendus"}
              </button>
            ))}
            <button
              onClick={exportUsers}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-xs font-bold hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            {filteredUsers.length} compte(s) affiché(s) sur {users.length}.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-white/[0.03] text-xs text-muted-foreground">
                <tr>
                  <th className="p-4">Compte</th>
                  <th className="p-4">Rôle</th>
                  <th className="p-4">Dernière connexion</th>
                  <th className="p-4">Dernier animé</th>
                  <th className="p-4">Statut</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingUsers ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted-foreground">
                      Chargement des comptes…
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((account) => (
                    <tr key={account.discordId} className="border-t border-white/[0.06]">
                      <td className="p-4">
                        <button
                          onClick={() => setSelectedId(account.discordId)}
                          className="flex items-center gap-3 text-left"
                        >
                          <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-white/10">
                            {account.avatar ? (
                              <img
                                src={account.avatar}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(event) => {
                                  event.currentTarget.src =
                                    "https://cdn.discordapp.com/embed/avatars/0.png";
                                }}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Shield className="h-4 w-4" />
                            )}
                          </span>
                          <span>
                            <span className="block font-bold">{account.username}</span>
                            <span className="nx-num block text-xs text-muted-foreground">
                              {account.discordId}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="p-4">
                        {account.isOwner ? (
                          <span className="text-xs font-bold text-amber-300">
                            Fondateur principal
                          </span>
                        ) : canManageRoles ? (
                          <select
                            value={account.role}
                            onChange={(event) =>
                              void setAccountRole(account, event.target.value as Role)
                            }
                            className="rounded-full border border-white/10 bg-[#17181d] px-3 py-1.5 text-xs"
                          >
                            <option value="founder">Fondateur</option>
                            <option value="staff">Équipe support</option>
                            <option value="user">Membre</option>
                          </select>
                        ) : (
                          <span>{roleLabel(account.role)}</span>
                        )}
                      </td>
                      <td className="p-4 text-xs text-muted-foreground">
                        {formatDate(account.lastLoginAt)}
                      </td>
                      <td className="p-4 text-xs">
                        {account.lastWatched && typeof account.lastWatched === "object"
                          ? String((account.lastWatched as Record<string, unknown>)["title"] ?? "—")
                          : "—"}
                      </td>
                      <td className="p-4">
                        <span
                          className={
                            account.isBanned
                              ? "rounded-full bg-red-500/10 px-2 py-1 text-xs text-red-300"
                              : "rounded-full bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300"
                          }
                        >
                          {account.isBanned ? "Suspendu" : "Actif"}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => setSelectedId(account.discordId)}
                            className="text-xs font-bold text-primary"
                          >
                            Fiche
                          </button>
                          {account.isBanned ? (
                            <button
                              onClick={() => void moderate(account.discordId, "unban")}
                              className="text-xs text-emerald-300"
                            >
                              Réactiver
                            </button>
                          ) : (
                            <>
                              <button
                                disabled={isProtected(account)}
                                title="Compte protégé"
                                onClick={() => {
                                  setModalTarget(account);
                                  setModalReason("");
                                  setModal("kick");
                                }}
                                className="text-xs disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Déconnecter
                              </button>
                              <button
                                disabled={isProtected(account)}
                                title="Compte protégé"
                                onClick={() => {
                                  setModalTarget(account);
                                  setModalReason("");
                                  setModal("ban");
                                }}
                                className="text-xs text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Suspendre
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "api" ? (
        <section className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Surveillance des API</h2>
              <p className="text-xs text-muted-foreground">
                {health
                  ? `Dernier test ${new Date(health.checkedAt).toLocaleTimeString("fr-FR")} · ${servicesUp}/${servicesTotal} services en ligne · ${globalAvg} ms en moyenne`
                  : "Aucune mesure encore disponible."}
                {slowest ? ` · le plus lent : ${slowest.name.split(" (")[0]}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(event) => setAutoRefresh(event.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                Auto 30 s
              </label>
              <button
                onClick={() => void runHealthCheck()}
                disabled={healthLoading}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-bold hover:bg-white/10 disabled:opacity-60"
              >
                {healthLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Relancer
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(health?.services ?? []).map((service) => {
              const level = serviceLevel(service);
              const tone =
                level === "up"
                  ? "text-emerald-300"
                  : level === "slow"
                    ? "text-amber-300"
                    : "text-red-400";
              return (
                <div key={service.key} className="nx-gradient-panel rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={
                          level === "up"
                            ? "nx-pulse-dot h-2.5 w-2.5 rounded-full bg-emerald-400 text-emerald-400"
                            : level === "slow"
                              ? "nx-pulse-dot h-2.5 w-2.5 rounded-full bg-amber-400 text-amber-400"
                              : "h-2.5 w-2.5 rounded-full bg-red-500"
                        }
                      />
                      <div>
                        <p className="text-sm font-bold">{service.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {service.stats.samples} mesure(s) · {service.stats.uptime}% OK
                        </p>
                      </div>
                    </div>
                    <span
                      className={
                        level === "up"
                          ? "rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300"
                          : level === "slow"
                            ? "rounded-full bg-amber-500/10 px-3 py-1 text-[11px] font-bold text-amber-300"
                            : "rounded-full bg-red-500/10 px-3 py-1 text-[11px] font-bold text-red-300"
                      }
                    >
                      {level === "up"
                        ? "En ligne"
                        : level === "slow"
                          ? "Lente"
                          : service.status
                            ? `HTTP ${service.status}`
                            : "Injoignable"}
                    </span>
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-3">
                    <p className="nx-num text-3xl font-bold leading-none">
                      {service.ok || service.status ? service.latency : "—"}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">ms</span>
                    </p>
                    <p className="nx-num text-[11px] text-muted-foreground">
                      min {service.stats.min || "—"} · moy {service.stats.avg || "—"} · max{" "}
                      {service.stats.max || "—"}
                    </p>
                  </div>

                  <div className={`mt-3 ${tone}`}>
                    <Sparkline values={service.history} />
                  </div>
                </div>
              );
            })}
            {health?.database ? (
              <div className="nx-gradient-panel rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        health.database.ok
                          ? "nx-pulse-dot h-2.5 w-2.5 rounded-full bg-emerald-400 text-emerald-400"
                          : "h-2.5 w-2.5 rounded-full bg-red-500"
                      }
                    />
                    <div>
                      <p className="text-sm font-bold">{health.database.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Stockage des comptes, listes et visionnages
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-muted-foreground">
                    Base de données
                  </span>
                </div>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <p className="nx-num text-3xl font-bold leading-none">
                    {health.database.ok ? health.database.latency : "—"}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">ms</span>
                  </p>
                  <p className="nx-num text-[11px] text-muted-foreground">
                    {health.database.configured === false
                      ? "clés non configurées"
                      : `min ${health.database.stats.min || "—"} · moy ${health.database.stats.avg || "—"} · max ${health.database.stats.max || "—"}`}
                  </p>
                </div>
                <div className={health.database.ok ? "mt-3 text-emerald-300" : "mt-3 text-red-400"}>
                  <Sparkline values={health.database.history} />
                </div>
              </div>
            ) : null}
            {!health && !healthLoading ? (
              <p className="col-span-2 rounded-2xl border border-white/10 p-6 text-center text-sm text-muted-foreground">
                <WifiOff className="mx-auto mb-2 h-5 w-5" />
                La sonde n'a renvoyé aucune donnée. Vérifiez que le serveur Node est démarré.
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs text-muted-foreground">
            <p className="flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 shrink-0 text-primary" />
              Chaque mesure est un appel réel depuis le serveur du site. Vert sous 1 200 ms, orange
              au-delà, rouge si le service ne répond pas. La base de données est mesurée séparément.
            </p>
            {health ? (
              <p className="mt-2 flex items-center gap-2">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-primary" />
                Serveur Node {health.server.node} · {health.server.memoryMb} Mo · uptime{" "}
                {formatUptime(health.server.uptimeSeconds)}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {tab === "site" && canLockSite ? (
        <section className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="rounded-2xl border border-white/10 bg-[#111216] p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Accès au site</h2>
                <p className="text-xs text-muted-foreground">
                  Les visiteurs voient l'écran ci-contre. Le Fondateur garde l'accès.
                </p>
              </div>
              <button
                onClick={() =>
                  setSiteStatus((current) => ({ ...current, isLocked: !current.isLocked }))
                }
                className={
                  siteStatus.isLocked
                    ? "inline-flex items-center gap-2 rounded-full bg-red-500 px-4 py-2 text-xs font-bold text-white"
                    : "inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold text-black"
                }
              >
                {siteStatus.isLocked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                {siteStatus.isLocked ? "Verrouillé" : "Ouvert"}
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {(Object.keys(REASON_LABELS) as ReasonType[]).map((type) => (
                <button
                  key={type}
                  onClick={() => setSiteStatus((current) => ({ ...current, reasonType: type }))}
                  className={
                    siteStatus.reasonType === type
                      ? "rounded-full bg-primary px-3 py-2 text-xs font-bold text-primary-foreground"
                      : "rounded-full border border-white/10 px-3 py-2 text-xs hover:bg-white/5"
                  }
                >
                  {REASON_LABELS[type]}
                </button>
              ))}
            </div>

            <label className="mt-5 block text-xs text-muted-foreground">
              Titre affiché
              <input
                value={siteStatus.reasonTitle}
                onChange={(event) =>
                  setSiteStatus((current) => ({ ...current, reasonTitle: event.target.value }))
                }
                className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-foreground"
              />
            </label>
            <label className="mt-4 block text-xs text-muted-foreground">
              Message
              <textarea
                value={siteStatus.reasonMessage}
                onChange={(event) =>
                  setSiteStatus((current) => ({ ...current, reasonMessage: event.target.value }))
                }
                className="mt-2 min-h-28 w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-foreground"
              />
            </label>
            <button
              onClick={() => void saveSiteStatus()}
              disabled={savingSite}
              className="nx-gradient-btn mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60"
            >
              {savingSite ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Enregistrer
            </button>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d0e11] p-6">
            <p className="nx-eyebrow text-muted-foreground">Aperçu visiteur</p>
            <div className="mt-4 rounded-2xl border border-white/10 bg-[#111216] p-6 text-center">
              <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300">
                {REASON_LABELS[siteStatus.reasonType]}
              </span>
              <h3 className="mt-4 text-xl font-bold">
                {siteStatus.reasonTitle || "Site en maintenance"}
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {siteStatus.reasonMessage || "Nocturia est temporairement indisponible."}
              </p>
              <span className="mt-5 inline-flex rounded-full bg-discord px-4 py-2 text-xs font-bold text-white">
                Rejoindre le Discord
              </span>
            </div>
            <p className="mt-4 text-[11px] text-muted-foreground">
              Dernier enregistrement :{" "}
              {savingSite ? "en cours…" : "les changements sont appliqués après validation."}
            </p>
          </div>
        </section>
      ) : null}

      {tab === "log" ? (
        <section className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Journal de session</h2>
              <p className="text-xs text-muted-foreground">
                Actions effectuées depuis l'ouverture de cette page.
              </p>
            </div>
            <button
              onClick={() => setLog([])}
              disabled={!log.length}
              className="rounded-full border border-white/10 px-3 py-2 text-xs font-bold hover:bg-white/10 disabled:opacity-40"
            >
              Vider
            </button>
          </div>
          <ul className="mt-4 space-y-2">
            {log.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3"
              >
                <span className="flex items-center gap-2 text-sm">
                  <span
                    className={
                      entry.tone === "success"
                        ? "h-1.5 w-1.5 rounded-full bg-emerald-400"
                        : entry.tone === "error"
                          ? "h-1.5 w-1.5 rounded-full bg-red-500"
                          : "h-1.5 w-1.5 rounded-full bg-primary"
                    }
                  />
                  {entry.label}
                </span>
                <span className="nx-num shrink-0 text-[11px] text-muted-foreground">
                  {new Date(entry.at).toLocaleTimeString("fr-FR")}
                </span>
              </li>
            ))}
            {!log.length ? (
              <li className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-muted-foreground">
                Rien pour l'instant. Les tests d'API, changements de rôle et suspensions
                apparaîtront ici.
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      {selectedId ? (
        <div className="fixed inset-0 z-[70]">
          <button
            aria-label="Fermer"
            onClick={() => setSelectedId(null)}
            className="absolute inset-0 bg-black/60"
          />
          <aside className="absolute right-0 top-0 h-full w-full max-w-[520px] overflow-y-auto border-l border-white/10 bg-[#111216] p-6 shadow-2xl">
            <button
              onClick={() => setSelectedId(null)}
              className="float-right rounded-full border border-white/10 p-2"
            >
              <X className="h-4 w-4" />
            </button>
            {details ? (
              <>
                <div className="flex items-center gap-3 pr-12">
                  <span className="grid h-14 w-14 place-items-center overflow-hidden rounded-2xl bg-white/10">
                    {details.user.avatar ? (
                      <img
                        src={details.user.avatar}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(event) => {
                          event.currentTarget.src =
                            "https://cdn.discordapp.com/embed/avatars/0.png";
                        }}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Shield className="h-5 w-5" />
                    )}
                  </span>
                  <div>
                    <h2 className="text-xl font-bold">{details.user.username}</h2>
                    <button
                      onClick={() => void navigator.clipboard.writeText(details.user.discordId)}
                      className="nx-num mt-1 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <Copy className="h-3 w-3" />
                      {details.user.discordId}
                    </button>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-muted-foreground">Compte Discord</p>
                    <p className="mt-1 text-sm">{formatDate(details.user.discordCreatedAt)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-muted-foreground">Inscription</p>
                    <p className="mt-1 text-sm">{formatDate(details.user.createdAt)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-muted-foreground">Dernière visite</p>
                    <p className="mt-1 text-sm">{formatDate(details.user.lastLoginAt)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-muted-foreground">Rôle</p>
                    <p className="mt-1 text-sm">{roleLabel(details.user.role)}</p>
                  </div>
                </div>
                {details.lastWatched ? (
                  <div className="mt-5 rounded-xl border border-white/10 p-4">
                    <p className="nx-eyebrow text-[0.6rem] text-muted-foreground">
                      Dernier épisode
                    </p>
                    <p className="mt-2 font-bold">{String(details.lastWatched["title"] ?? "—")}</p>
                    <p className="text-xs text-muted-foreground">
                      Saison {String(details.lastWatched["season"] ?? 1)} · Épisode{" "}
                      {String(details.lastWatched["episode"] ?? 1)}
                    </p>
                  </div>
                ) : null}
                <div className="mt-5 flex gap-2 border-b border-white/10">
                  {(["history", "profiles", "list"] as const).map((value) => (
                    <button
                      key={value}
                      onClick={() => setDrawerTab(value)}
                      className={
                        drawerTab === value
                          ? "border-b-2 border-primary px-3 py-2 text-xs font-bold"
                          : "px-3 py-2 text-xs text-muted-foreground"
                      }
                    >
                      {value === "history"
                        ? `Historique (${details.watchHistory.length})`
                        : value === "profiles"
                          ? `Profils (${details.profiles.length})`
                          : `Ma Liste (${details.watchList.length})`}
                    </button>
                  ))}
                </div>
                <div className="mt-4 space-y-2">
                  {drawerTab === "history"
                    ? details.watchHistory.map((item, index) => (
                        <div key={index} className="rounded-xl border border-white/[0.06] p-3">
                          <p className="text-sm font-bold">{String(item["title"] ?? "Animé")}</p>
                          <p className="text-xs text-muted-foreground">
                            S{String(item["season"] ?? 1)}E{String(item["episode"] ?? 1)} ·{" "}
                            {String(item["profileName"] ?? "")}
                          </p>
                        </div>
                      ))
                    : null}
                  {drawerTab === "profiles"
                    ? details.profiles.map((profile) => (
                        <div
                          key={String(profile["id"])}
                          className="rounded-xl border border-white/[0.06] p-3"
                        >
                          <p className="text-sm font-bold">{String(profile["name"] ?? "Profil")}</p>
                          <p className="text-xs text-muted-foreground">
                            {profile["is_primary"] ? "Profil principal" : "Profil secondaire"}
                          </p>
                        </div>
                      ))
                    : null}
                  {drawerTab === "list"
                    ? details.watchList.map((item, index) => (
                        <div key={index} className="rounded-xl border border-white/[0.06] p-3">
                          <p className="text-sm font-bold">{String(item["title"] ?? "Animé")}</p>
                          <p className="text-xs text-muted-foreground">
                            {String(item["status"] ?? "")}
                            {item["is_favorite"] ? " · Favori" : ""}
                          </p>
                        </div>
                      ))
                    : null}
                </div>
                <div className="mt-5 flex gap-2">
                  <button
                    disabled={isProtected(details.user)}
                    title="Compte protégé"
                    onClick={() => {
                      setModalTarget(details.user);
                      setModalReason("");
                      setModal("kick");
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <DoorOpen className="h-3.5 w-3.5" />
                    Déconnecter
                  </button>
                  {details.user.isBanned ? (
                    <button
                      onClick={() => void moderate(details.user.discordId, "unban")}
                      className="rounded-full border border-white/10 px-4 py-2 text-xs"
                    >
                      Réactiver
                    </button>
                  ) : (
                    <button
                      disabled={isProtected(details.user)}
                      title="Compte protégé"
                      onClick={() => {
                        setModalTarget(details.user);
                        setModalReason("");
                        setModal("ban");
                      }}
                      className="inline-flex items-center gap-2 rounded-full bg-red-500/15 px-4 py-2 text-xs text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Suspendre
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-16 text-center text-sm text-muted-foreground">Chargement…</p>
            )}
          </aside>
        </div>
      ) : null}

      {modal && modalTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111216] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center overflow-hidden rounded-full bg-white/10">
                  {modalTarget.avatar ? (
                    <img
                      src={modalTarget.avatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(event) => {
                        event.currentTarget.src =
                          "https://cdn.discordapp.com/embed/avatars/0.png";
                      }}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Shield className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <h2 className="font-bold">
                    {modal === "ban"
                      ? "Suspendre le compte"
                      : modal === "kick"
                        ? "Déconnecter le compte"
                        : "Confirmer le rôle Fondateur"}
                  </h2>
                  <p className="nx-num text-xs text-muted-foreground">
                    {modalTarget.username} · {modalTarget.discordId}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModal(null)}
                className="rounded-full border border-white/10 p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modal === "role" ? (
              <p className="mt-5 text-sm text-muted-foreground">
                {modalTarget.username} obtiendra tous les droits, y compris la gestion des rôles et
                le verrouillage du site.
              </p>
            ) : (
              <>
                {modal === "kick" ? (
                  <p className="mt-5 text-sm text-muted-foreground">
                    Toutes les sessions actives seront fermées immédiatement. Le compte reste
                    utilisable ensuite.
                  </p>
                ) : null}
                <div className="mt-5 flex flex-wrap gap-2">
                  {(modal === "ban"
                    ? [
                        "Non-respect des règles",
                        "Spam / abus",
                        "Comportement inapproprié",
                        "Compte suspect",
                      ]
                    : ["Avertissement", "Comportement limite", "Vérification de session"]
                  ).map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setModalReason(reason)}
                      className="rounded-full border border-white/10 px-3 py-1.5 text-xs hover:bg-white/5"
                    >
                      {reason}
                    </button>
                  ))}
                </div>
                <textarea
                  value={modalReason}
                  onChange={(event) => setModalReason(event.target.value)}
                  placeholder="Motif (facultatif)"
                  className="mt-4 min-h-24 w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm outline-none"
                />
              </>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setModal(null)}
                className="rounded-full border border-white/10 px-4 py-2 text-sm"
              >
                Annuler
              </button>
              <button
                disabled={modalLoading}
                onClick={async () => {
                  if (!modalTarget) return;
                  setModalLoading(true);
                  try {
                    if (modal === "role") {
                      await applyRole(modalTarget, modalRole);
                    } else if (modal === "ban") {
                      await moderate(
                        modalTarget.discordId,
                        "ban",
                        modalReason.trim() || "Compte suspendu",
                      );
                    } else {
                      await moderate(modalTarget.discordId, "kick", modalReason.trim());
                    }
                  } finally {
                    setModalLoading(false);
                    setModal(null);
                  }
                }}
                className={
                  modal === "kick"
                    ? "inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black disabled:opacity-60"
                    : modal === "ban"
                      ? "inline-flex items-center gap-2 rounded-full bg-red-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
                      : "nx-gradient-btn inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60"
                }
              >
                {modalLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {modal === "ban"
                  ? "Confirmer la suspension"
                  : modal === "kick"
                    ? "Confirmer la déconnexion"
                    : "Confirmer"}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {toast ? (
        <div
          className={
            toast.type === "success"
              ? "fixed bottom-5 right-5 z-[90] rounded-xl border border-emerald-400/20 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-300 shadow-xl"
              : "fixed bottom-5 right-5 z-[90] rounded-xl border border-red-400/20 bg-red-500/15 px-4 py-3 text-sm text-red-300 shadow-xl"
          }
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
