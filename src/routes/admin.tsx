import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  Ban,
  Copy,
  DoorOpen,
  HeartPulse,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

interface AdminUser {
  discordId: string;
  username: string;
  avatar: string | null;
  role: "founder" | "staff" | "user";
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

function formatDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "Jamais";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Jamais" : date.toLocaleString("fr-FR");
}

function roleLabel(role: string): string {
  return role === "founder" ? "Fondateur" : role === "staff" ? "Équipe support" : "Membre";
}

function AdminPage() {
  const { user, loading } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "founder" | "staff" | "user" | "banned">("all");
  const [tab, setTab] = useState<"users" | "site" | "health">("users");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [health, setHealth] = useState<{
    checkedAt: string;
    allUp: boolean;
    services: Array<{ key: string; name: string; ok: boolean; status: number; latency: number }>;
  } | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [details, setDetails] = useState<AdminDetails | null>(null);
  const [drawerTab, setDrawerTab] = useState<"history" | "profiles" | "list">("history");
  const [siteStatus, setSiteStatus] = useState<{
    isLocked: boolean;
    reasonType: "maintenance" | "technical_issue" | "update" | "security" | "custom";
    reasonTitle: string;
    reasonMessage: string;
  }>({
    isLocked: false,
    reasonType: "maintenance",
    reasonTitle: "Site en maintenance",
    reasonMessage: "Nocturia est temporairement indisponible. Revenez bientôt !",
  });
  const [modal, setModal] = useState<"ban" | "kick" | "role" | null>(null);
  const [modalTarget, setModalTarget] = useState<AdminUser | null>(null);
  const [modalReason, setModalReason] = useState("");
  const [modalRole, setModalRole] = useState<"founder" | "staff" | "user">("staff");
  const [modalLoading, setModalLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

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
            reasonType: statusPayload.reasonType as
              "maintenance" | "technical_issue" | "update" | "security" | "custom",
            reasonTitle: statusPayload.reasonTitle,
            reasonMessage: statusPayload.reasonMessage,
          });
        }
      })
      .finally(() => setLoadingUsers(false));
  }, [user?.canAccessAdmin]);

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
      if (filter === "founder" && account.role !== "founder") return false;
      if (filter === "staff" && account.role !== "staff") return false;
      if (filter === "user" && account.role !== "user") return false;
      if (filter === "banned" && !account.isBanned) return false;
      if (!query) return true;
      return account.username.toLowerCase().includes(query) || account.discordId.includes(query);
    });
  }, [users, search, filter, user?.permissions?.canViewSensitiveInfo]);

  if (loading) return null;
  if (!user?.canAccessAdmin) {
    return (
      <div className="grid min-h-[70vh] place-items-center px-5">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Accès refusé (403)</h1>
          <Link
            to="/"
            className="mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground"
          >
            Retour accueil
          </Link>
        </div>
      </div>
    );
  }

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 4000);
  };

  const setAccountRole = async (account: AdminUser, role: "founder" | "staff" | "user") => {
    if (account.isOwner || account.discordId === "1409981197043372164") return;
    if (role === "founder") {
      setModalTarget(account);
      setModalRole(role);
      setModal("role");
      return;
    }
    await applyRole(account, role);
  };

  const applyRole = async (account: AdminUser, role: "founder" | "staff" | "user") => {
    const oldRole = account.role;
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
          item.discordId === account.discordId ? { ...item, role: oldRole } : item,
        ),
      );
      const payload = await response.json().catch(() => null);
      showToast("error", payload?.message ?? payload?.error ?? "Erreur lors du changement de rôle");
    } else {
      showToast("success", `Rôle de ${account.username} mis à jour`);
    }
  };

  const moderate = async (discordId: string, action: "ban" | "unban" | "kick", reason?: string) => {
    const response = await fetch(`/api/admin/users/${action}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ discordId, reason }),
    });
    if (response.ok) {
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
      showToast(
        "success",
        action === "ban"
          ? "Utilisateur banni"
          : action === "kick"
            ? "Utilisateur exclu"
            : "Utilisateur débanni",
      );
    } else {
      const payload = await response.json().catch(() => null);
      showToast("error", payload?.message ?? payload?.error ?? "Erreur lors de la modération");
    }
  };

  const saveSiteStatus = async () => {
    await fetch("/api/admin/site-status", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(siteStatus),
    });
    showToast("success", "Statut du site enregistré");
  };

  const runHealthCheck = async () => {
    setHealthLoading(true);
    try {
      const payload = await fetch("/api/admin/health", {
        credentials: "include",
        cache: "no-store",
      })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      if (payload?.ok) setHealth(payload);
      else showToast("error", "Sonde de santé indisponible");
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    if (user?.canAccessAdmin) void runHealthCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.canAccessAdmin]);

  const staffCount = users.filter(
    (account) => account.role === "staff" || account.role === "founder",
  ).length;
  const active24h = users.filter(
    (account) =>
      account.lastLoginAt &&
      Date.now() - new Date(account.lastLoginAt).getTime() < 24 * 60 * 60 * 1000,
  ).length;

  return (
    <div className="nx-aurora mx-auto max-w-[1500px] px-5 pb-16 pt-28 sm:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span
            className={
              user.role === "founder"
                ? "rounded-full bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300"
                : "rounded-full bg-cyan-400/10 px-3 py-1 text-xs font-bold text-cyan-300"
            }
          >
            {roleLabel(user.role ?? "user")}
          </span>
          <h1 className="nx-gradient-text mt-3 text-3xl font-extrabold">Panel Admin</h1>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Statut", siteStatus.isLocked ? "Verrouillé" : "En ligne"],
            ["Comptes", String(users.length)],
            ["Actifs 24h", String(active24h)],
            ["Staff", String(staffCount)],
          ].map(([label, value]) => (
            <div
              key={label}
              className="nx-glow-card rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
            >
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
              <p className="mt-1 font-mono text-base font-bold">{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 flex gap-2 border-b border-white/10">
        {(
          [
            ["users", "Utilisateurs"],
            ["health", "Santé des services"],
            ...(user.permissions?.canLockSite ? [["site", "Contrôle du site"]] : []),
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value as typeof tab)}
            className={
              tab === value
                ? "border-b-2 border-primary px-4 py-3 text-sm font-bold"
                : "px-4 py-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "users" ? (
        <section className="mt-6">
          <div className="mb-4 flex flex-wrap gap-3">
            <label className="flex min-w-64 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3">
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
                    : "rounded-full border border-white/10 px-3 py-2 text-xs text-muted-foreground"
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
                        : "Bannis"}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-white/[0.03] text-xs text-muted-foreground">
                <tr>
                  <th className="p-4">Compte</th>
                  <th className="p-4">Accès / Rôle</th>
                  <th className="p-4">Dernière connexion</th>
                  <th className="p-4">Dernier animé</th>
                  <th className="p-4">Statut</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingUsers ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
                      Chargement…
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
                            <span className="block text-xs text-muted-foreground">
                              {account.discordId}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="p-4">
                        {account.isOwner ? (
                          <span className="text-xs font-bold text-amber-300">
                            Fondateur principal 🔒
                          </span>
                        ) : user.permissions?.canManageRoles ? (
                          <select
                            value={account.role}
                            onChange={(event) =>
                              void setAccountRole(
                                account,
                                event.target.value as "founder" | "staff" | "user",
                              )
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
                          {account.isBanned ? "Banni" : "Actif"}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => setSelectedId(account.discordId)}
                            className="text-xs font-bold text-primary"
                          >
                            Inspecter
                          </button>
                          {account.isBanned ? (
                            <button
                              onClick={() => void moderate(account.discordId, "unban")}
                              className="text-xs"
                            >
                              Débannir
                            </button>
                          ) : (
                            <>
                              <button
                                disabled={
                                  account.isOwner ||
                                  account.discordId === "1409981197043372164" ||
                                  account.discordId === user.id ||
                                  (user.role === "staff" &&
                                    (account.role === "founder" || account.role === "staff"))
                                }
                                title="Impossible d'exclure ou bannir ce compte protégé"
                                onClick={() => {
                                  setModalTarget(account);
                                  setModalReason("");
                                  setModal("kick");
                                }}
                                className="text-xs disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Exclure
                              </button>
                              <button
                                disabled={
                                  account.isOwner ||
                                  account.discordId === "1409981197043372164" ||
                                  account.discordId === user.id ||
                                  (user.role === "staff" &&
                                    (account.role === "founder" || account.role === "staff"))
                                }
                                title="Impossible d'exclure ou bannir ce compte protégé"
                                onClick={() => {
                                  setModalTarget(account);
                                  setModalReason("");
                                  setModal("ban");
                                }}
                                className="text-xs text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                Bannir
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
      ) : tab === "health" ? (
        <section className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {health
                ? `Dernier test : ${new Date(health.checkedAt).toLocaleTimeString("fr-FR")} · ${
                    health.allUp ? "tout répond" : "au moins un service en difficulté"
                  }`
                : "Test des services en cours…"}
            </p>
            <button
              onClick={() => void runHealthCheck()}
              disabled={healthLoading}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-bold transition-colors hover:bg-white/10 disabled:opacity-60"
            >
              {healthLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Relancer le test
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {(health?.services ?? []).map((service) => {
              const level = !service.ok
                ? "down"
                : service.latency > 1200
                  ? "slow"
                  : "up";
              return (
                <div
                  key={service.key}
                  className="nx-glow-card rounded-2xl border border-white/10 bg-[#111216] p-5"
                >
                  <div className="flex items-center justify-between gap-3">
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
                      <p className="text-sm font-bold">{service.name}</p>
                    </div>
                    <HeartPulse
                      className={
                        level === "up"
                          ? "h-4 w-4 text-emerald-300"
                          : level === "slow"
                            ? "h-4 w-4 text-amber-300"
                            : "h-4 w-4 text-red-400"
                      }
                    />
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <p className="font-mono text-2xl font-bold">
                      {service.ok || service.status > 0 ? `${service.latency}` : "—"}
                      <span className="ml-1 text-xs text-muted-foreground">ms</span>
                    </p>
                    <span
                      className={
                        level === "up"
                          ? "rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300"
                          : level === "slow"
                            ? "rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300"
                            : "rounded-full bg-red-500/10 px-3 py-1 text-xs font-bold text-red-300"
                      }
                    >
                      {level === "up"
                        ? "Opérationnel"
                        : level === "slow"
                          ? "Latence élevée"
                          : service.status
                            ? `Erreur HTTP ${service.status}`
                            : "Hors service"}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className={
                        level === "up"
                          ? "h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                          : level === "slow"
                            ? "h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
                            : "h-full rounded-full bg-red-500/70"
                      }
                      style={{
                        width: `${Math.max(6, Math.min(100, 100 - (service.latency / 30)))}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {!health && !healthLoading ? (
              <p className="col-span-2 rounded-2xl border border-white/10 p-6 text-center text-sm text-muted-foreground">
                Impossible de joindre la sonde de santé.
              </p>
            ) : null}
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-xs text-muted-foreground">
            <Activity className="h-3.5 w-3.5 shrink-0 text-primary" />
            La latence mesure le temps réel de réponse depuis le serveur&nbsp;: vert sous 1,2 s,
            orange au-delà, rouge si le service ne répond pas.
          </div>
        </section>
      ) : (
        <section className="mt-6 max-w-2xl rounded-2xl border border-white/10 bg-[#111216] p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Verrouillage du site</h2>
            <button
              onClick={() =>
                setSiteStatus((current) => ({ ...current, isLocked: !current.isLocked }))
              }
              className={
                siteStatus.isLocked
                  ? "rounded-full bg-red-500 px-4 py-2 text-xs font-bold"
                  : "rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold"
              }
            >
              {siteStatus.isLocked ? "ON" : "OFF"}
            </button>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {[
              ["maintenance", "Maintenance"],
              ["technical_issue", "Problème technique"],
              ["update", "Mise à jour"],
              ["security", "Sécurité"],
              ["custom", "Personnalisé"],
            ].map(([type, label]) => (
              <button
                key={type}
                onClick={() =>
                  setSiteStatus((current) => ({
                    ...current,
                    reasonType: type as
                      "maintenance" | "technical_issue" | "update" | "security" | "custom",
                  }))
                }
                className={
                  siteStatus.reasonType === type
                    ? "rounded-full bg-primary px-3 py-2 text-xs font-bold"
                    : "rounded-full border border-white/10 px-3 py-2 text-xs"
                }
              >
                {label}
              </button>
            ))}
          </div>
          <label className="mt-5 block text-xs text-muted-foreground">
            Titre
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
            className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground"
          >
            Enregistrer
          </button>
        </section>
      )}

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
                      className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"
                    >
                      <Copy className="h-3 w-3" />
                      {details.user.discordId}
                    </button>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-muted-foreground">Création Discord</p>
                    <p className="mt-1 text-sm">{formatDate(details.user.discordCreatedAt)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-muted-foreground">Inscription</p>
                    <p className="mt-1 text-sm">{formatDate(details.user.createdAt)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 p-3">
                    <p className="text-xs text-muted-foreground">Dernière connexion</p>
                    <p className="mt-1 text-sm">{formatDate(details.user.lastLoginAt)}</p>
                  </div>
                </div>
                {details.lastWatched ? (
                  <div className="mt-5 rounded-xl border border-white/10 p-4">
                    <p className="text-xs font-bold uppercase text-muted-foreground">
                      Dernier animé visionné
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
                          <p className="text-sm font-bold">{String(item["title"] ?? "Anime")}</p>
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
                          <p className="text-sm font-bold">{String(item["title"] ?? "Anime")}</p>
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
                    disabled={
                      details.user.isOwner ||
                      details.user.discordId === "1409981197043372164" ||
                      details.user.discordId === user.id ||
                      (user.role === "staff" &&
                        (details.user.role === "founder" || details.user.role === "staff"))
                    }
                    title="Impossible d'exclure ou bannir ce compte protégé"
                    onClick={() => {
                      setModalTarget(details.user);
                      setModalReason("");
                      setModal("kick");
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <DoorOpen className="h-3.5 w-3.5" />
                    Exclure
                  </button>
                  {details.user.isBanned ? (
                    <button
                      onClick={() => void moderate(details.user.discordId, "unban")}
                      className="rounded-full border border-white/10 px-4 py-2 text-xs"
                    >
                      Débannir
                    </button>
                  ) : (
                    <button
                      disabled={
                        details.user.isOwner ||
                        details.user.discordId === "1409981197043372164" ||
                        details.user.discordId === user.id ||
                        (user.role === "staff" &&
                          (details.user.role === "founder" || details.user.role === "staff"))
                      }
                      title="Impossible d'exclure ou bannir ce compte protégé"
                      onClick={() => {
                        setModalTarget(details.user);
                        setModalReason("");
                        setModal("ban");
                      }}
                      className="inline-flex items-center gap-2 rounded-full bg-red-500/15 px-4 py-2 text-xs text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Bannir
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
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
                        event.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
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
                      ? "Bannir un utilisateur"
                      : modal === "kick"
                        ? "Exclure un utilisateur"
                        : "Confirmer le changement de rôle"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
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
                Donner l'accès <strong className="text-foreground">Fondateur</strong> à{" "}
                {modalTarget.username} lui accordera toutes les permissions.
              </p>
            ) : (
              <>
                {modal === "kick" ? (
                  <p className="mt-5 text-sm text-muted-foreground">
                    L'utilisateur sera immédiatement déconnecté de toutes ses sessions actives sur
                    Nocturia sans bannissement définitif.
                  </p>
                ) : null}
                <div className="mt-5 flex flex-wrap gap-2">
                  {(modal === "ban"
                    ? [
                        "Non-respect des règles",
                        "Spam / Abus",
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
                  placeholder="Motif optionnel"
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
                      : "inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60"
                }
              >
                {modalLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {modal === "ban"
                  ? "Confirmer le bannissement"
                  : modal === "kick"
                    ? "Confirmer l'exclusion"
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
