import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Ban, Copy, DoorOpen, Search, Shield, X } from "lucide-react";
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
  email?: string | null;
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
  const [tab, setTab] = useState<"users" | "site">("users");
  const [selectedId, setSelectedId] = useState<string | null>(null);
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

  useEffect(() => {
    if (!user?.canAccessAdmin) return;
    void Promise.all([
      fetch("/api/admin/users", { credentials: "include", cache: "no-store" }).then((response) => response.ok ? response.json() : null),
      fetch("/api/site/status", { credentials: "include", cache: "no-store" }).then((response) => response.ok ? response.json() : null),
    ]).then(([usersPayload, statusPayload]) => {
      if (usersPayload?.ok) setUsers(usersPayload.users as AdminUser[]);
      if (statusPayload?.ok) {
        setSiteStatus({
          isLocked: Boolean(statusPayload.isLocked),
          reasonType: statusPayload.reasonType as "maintenance" | "technical_issue" | "update" | "security" | "custom",
          reasonTitle: statusPayload.reasonTitle,
          reasonMessage: statusPayload.reasonMessage,
        });
      }
    }).finally(() => setLoadingUsers(false));
  }, [user?.canAccessAdmin]);

  useEffect(() => {
    if (!selectedId || !user?.canAccessAdmin) {
      setDetails(null);
      return;
    }
    void fetch(`/api/admin/user-details?discordId=${encodeURIComponent(selectedId)}`, {
      credentials: "include",
      cache: "no-store",
    }).then((response) => response.ok ? response.json() : null).then((payload) => {
      if (payload?.ok) setDetails(payload as AdminDetails);
    });
  }, [selectedId, user?.canAccessAdmin]);

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((account) => {
      if (filter === "founder" && account.role !== "founder") return false;
      if (filter === "staff" && account.role !== "staff") return false;
      if (filter === "user" && account.role !== "user") return false;
      if (filter === "banned" && !account.isBanned) return false;
      if (!query) return true;
      return account.username.toLowerCase().includes(query)
        || account.discordId.includes(query)
        || (user?.permissions?.canViewSensitiveInfo && typeof account.email === "string" && account.email.toLowerCase().includes(query));
    });
  }, [users, search, filter, user?.permissions?.canViewSensitiveInfo]);

  if (loading) return null;
  if (!user?.canAccessAdmin) {
    return (
      <div className="grid min-h-[70vh] place-items-center px-5">
        <div className="text-center">
          <h1 className="text-2xl font-extrabold">Accès refusé (403)</h1>
          <Link to="/" className="mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground">Retour accueil</Link>
        </div>
      </div>
    );
  }

  const setAccountRole = async (account: AdminUser, role: "founder" | "staff" | "user") => {
    if (account.isOwner || account.discordId === "1409981197043372164") return;
    if (role === "founder" && !window.confirm(`Donner l'accès Fondateur à ${account.username} ?`)) return;
    const oldRole = account.role;
    setUsers((current) => current.map((item) => item.discordId === account.discordId ? { ...item, role } : item));
    const response = await fetch("/api/admin/users/role", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ discordId: account.discordId, role }),
    });
    if (!response.ok) {
      setUsers((current) => current.map((item) => item.discordId === account.discordId ? { ...item, role: oldRole } : item));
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
      setUsers((current) => current.map((item) => item.discordId === discordId
        ? { ...item, isBanned: action === "ban" ? true : action === "unban" ? false : item.isBanned, banReason: action === "ban" ? reason ?? "Compte suspendu" : action === "unban" ? null : item.banReason }
        : item));
    }
  };

  const saveSiteStatus = async () => {
    await fetch("/api/admin/site-status", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(siteStatus),
    });
  };

  const staffCount = users.filter((account) => account.role === "staff" || account.role === "founder").length;
  const active24h = users.filter((account) => account.lastLoginAt && Date.now() - new Date(account.lastLoginAt).getTime() < 24 * 60 * 60 * 1000).length;

  return (
    <div className="mx-auto max-w-[1500px] px-5 pb-16 pt-28 sm:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className={user.role === "founder" ? "rounded-full bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300" : "rounded-full bg-cyan-400/10 px-3 py-1 text-xs font-bold text-cyan-300"}>
            {roleLabel(user.role ?? "user")}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold">Panel Admin</h1>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Statut", siteStatus.isLocked ? "Verrouillé" : "En ligne"],
            ["Comptes", String(users.length)],
            ["Actifs 24h", String(active24h)],
            ["Staff", String(staffCount)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <p className="text-[10px] uppercase text-muted-foreground">{label}</p>
              <p className="mt-1 font-bold">{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 flex gap-2 border-b border-white/10">
        <button onClick={() => setTab("users")} className={tab === "users" ? "border-b-2 border-primary px-4 py-3 text-sm font-bold" : "px-4 py-3 text-sm text-muted-foreground"}>Utilisateurs</button>
        {user.permissions?.canLockSite ? <button onClick={() => setTab("site")} className={tab === "site" ? "border-b-2 border-primary px-4 py-3 text-sm font-bold" : "px-4 py-3 text-sm text-muted-foreground"}>Contrôle du site</button> : null}
      </div>

      {tab === "users" ? (
        <section className="mt-6">
          <div className="mb-4 flex flex-wrap gap-3">
            <label className="flex min-w-64 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pseudo, Discord ID ou email" className="h-10 w-full bg-transparent text-sm outline-none" />
            </label>
            {(["all", "founder", "staff", "user", "banned"] as const).map((value) => (
              <button key={value} onClick={() => setFilter(value)} className={filter === value ? "rounded-full bg-white/10 px-3 py-2 text-xs font-bold" : "rounded-full border border-white/10 px-3 py-2 text-xs text-muted-foreground"}>
                {value === "all" ? "Tous" : value === "founder" ? "Fondateurs" : value === "staff" ? "Équipe support" : value === "user" ? "Membres" : "Bannis"}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-white/[0.03] text-xs text-muted-foreground">
                <tr><th className="p-4">Compte</th><th className="p-4">Accès / Rôle</th>{user.permissions?.canViewSensitiveInfo ? <th className="p-4">Email</th> : null}<th className="p-4">Dernière connexion</th><th className="p-4">Dernier animé</th><th className="p-4">Statut</th><th className="p-4">Actions</th></tr>
              </thead>
              <tbody>
                {loadingUsers ? <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Chargement…</td></tr> : filteredUsers.map((account) => (
                  <tr key={account.discordId} className="border-t border-white/[0.06]">
                    <td className="p-4"><button onClick={() => setSelectedId(account.discordId)} className="flex items-center gap-3 text-left"><span className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-white/10">{account.avatar ? <img src={account.avatar} alt="" className="h-full w-full object-cover" /> : <Shield className="h-4 w-4" />}</span><span><span className="block font-bold">{account.username}</span><span className="block text-xs text-muted-foreground">{account.discordId}</span></span></button></td>
                    <td className="p-4">{account.isOwner ? <span className="text-xs font-bold text-amber-300">Fondateur principal 🔒</span> : user.permissions?.canManageRoles ? <select value={account.role} onChange={(event) => void setAccountRole(account, event.target.value as "founder" | "staff" | "user")} className="rounded-full border border-white/10 bg-[#17181d] px-3 py-1.5 text-xs"><option value="founder">Fondateur</option><option value="staff">Équipe support</option><option value="user">Membre</option></select> : <span>{roleLabel(account.role)}</span>}</td>
                    {user.permissions?.canViewSensitiveInfo ? <td className="p-4 text-xs">{account.email ?? "—"}</td> : null}
                    <td className="p-4 text-xs text-muted-foreground">{formatDate(account.lastLoginAt)}</td>
                    <td className="p-4 text-xs">{account.lastWatched && typeof account.lastWatched === "object" ? String((account.lastWatched as Record<string, unknown>)["title"] ?? "—") : "—"}</td>
                    <td className="p-4"><span className={account.isBanned ? "rounded-full bg-red-500/10 px-2 py-1 text-xs text-red-300" : "rounded-full bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300"}>{account.isBanned ? "Banni" : "Actif"}</span></td>
                    <td className="p-4"><div className="flex gap-2"><button onClick={() => setSelectedId(account.discordId)} className="text-xs font-bold text-primary">Inspecter</button>{account.isBanned ? <button onClick={() => void moderate(account.discordId, "unban")} className="text-xs">Débannir</button> : <><button onClick={() => void moderate(account.discordId, "kick")} className="text-xs">Exclure</button><button onClick={() => { const reason = window.prompt("Motif du bannissement :", "Règle communautaire"); if (reason) void moderate(account.discordId, "ban", reason); }} className="text-xs text-red-300">Bannir</button></>}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="mt-6 max-w-2xl rounded-2xl border border-white/10 bg-[#111216] p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Verrouillage du site</h2>
            <button onClick={() => setSiteStatus((current) => ({ ...current, isLocked: !current.isLocked }))} className={siteStatus.isLocked ? "rounded-full bg-red-500 px-4 py-2 text-xs font-bold" : "rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold"}>{siteStatus.isLocked ? "ON" : "OFF"}</button>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {[["maintenance", "Maintenance"], ["technical_issue", "Problème technique"], ["update", "Mise à jour"], ["security", "Sécurité"], ["custom", "Personnalisé"]].map(([type, label]) => (
              <button key={type} onClick={() => setSiteStatus((current) => ({ ...current, reasonType: type as "maintenance" | "technical_issue" | "update" | "security" | "custom" }))} className={siteStatus.reasonType === type ? "rounded-full bg-primary px-3 py-2 text-xs font-bold" : "rounded-full border border-white/10 px-3 py-2 text-xs"}>{label}</button>
            ))}
          </div>
          <label className="mt-5 block text-xs text-muted-foreground">Titre<input value={siteStatus.reasonTitle} onChange={(event) => setSiteStatus((current) => ({ ...current, reasonTitle: event.target.value }))} className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-foreground" /></label>
          <label className="mt-4 block text-xs text-muted-foreground">Message<textarea value={siteStatus.reasonMessage} onChange={(event) => setSiteStatus((current) => ({ ...current, reasonMessage: event.target.value }))} className="mt-2 min-h-28 w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-foreground" /></label>
          <button onClick={() => void saveSiteStatus()} className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground">Enregistrer</button>
        </section>
      )}

      {selectedId ? (
        <div className="fixed inset-0 z-[70]">
          <button aria-label="Fermer" onClick={() => setSelectedId(null)} className="absolute inset-0 bg-black/60" />
          <aside className="absolute right-0 top-0 h-full w-full max-w-[520px] overflow-y-auto border-l border-white/10 bg-[#111216] p-6 shadow-2xl">
            <button onClick={() => setSelectedId(null)} className="float-right rounded-full border border-white/10 p-2"><X className="h-4 w-4" /></button>
            {details ? (
              <>
                <div className="flex items-center gap-3 pr-12">
                  <span className="grid h-14 w-14 place-items-center overflow-hidden rounded-2xl bg-white/10">{details.user.avatar ? <img src={details.user.avatar} alt="" className="h-full w-full object-cover" /> : <Shield className="h-5 w-5" />}</span>
                  <div><h2 className="text-xl font-bold">{details.user.username}</h2><button onClick={() => void navigator.clipboard.writeText(details.user.discordId)} className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Copy className="h-3 w-3" />{details.user.discordId}</button></div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-muted-foreground">Création Discord</p><p className="mt-1 text-sm">{formatDate(details.user.discordCreatedAt)}</p></div>
                  {user.permissions?.canViewSensitiveInfo ? <div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-muted-foreground">Email</p><p className="mt-1 truncate text-sm">{details.user.email ?? "—"}</p></div> : null}
                  <div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-muted-foreground">Inscription</p><p className="mt-1 text-sm">{formatDate(details.user.createdAt)}</p></div>
                  <div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-muted-foreground">Dernière connexion</p><p className="mt-1 text-sm">{formatDate(details.user.lastLoginAt)}</p></div>
                </div>
                {details.lastWatched ? <div className="mt-5 rounded-xl border border-white/10 p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Dernier animé visionné</p><p className="mt-2 font-bold">{String(details.lastWatched["title"] ?? "—")}</p><p className="text-xs text-muted-foreground">Saison {String(details.lastWatched["season"] ?? 1)} · Épisode {String(details.lastWatched["episode"] ?? 1)}</p></div> : null}
                <div className="mt-5 flex gap-2 border-b border-white/10">
                  {(["history", "profiles", "list"] as const).map((value) => <button key={value} onClick={() => setDrawerTab(value)} className={drawerTab === value ? "border-b-2 border-primary px-3 py-2 text-xs font-bold" : "px-3 py-2 text-xs text-muted-foreground"}>{value === "history" ? `Historique (${details.watchHistory.length})` : value === "profiles" ? `Profils (${details.profiles.length})` : `Ma Liste (${details.watchList.length})`}</button>)}
                </div>
                <div className="mt-4 space-y-2">
                  {drawerTab === "history" ? details.watchHistory.map((item, index) => <div key={index} className="rounded-xl border border-white/[0.06] p-3"><p className="text-sm font-bold">{String(item["title"] ?? "Anime")}</p><p className="text-xs text-muted-foreground">S{String(item["season"] ?? 1)}E{String(item["episode"] ?? 1)} · {String(item["profileName"] ?? "")}</p></div>) : null}
                  {drawerTab === "profiles" ? details.profiles.map((profile) => <div key={String(profile["id"])} className="rounded-xl border border-white/[0.06] p-3"><p className="text-sm font-bold">{String(profile["name"] ?? "Profil")}</p><p className="text-xs text-muted-foreground">{profile["is_primary"] ? "Profil principal" : "Profil secondaire"}</p></div>) : null}
                  {drawerTab === "list" ? details.watchList.map((item, index) => <div key={index} className="rounded-xl border border-white/[0.06] p-3"><p className="text-sm font-bold">{String(item["title"] ?? "Anime")}</p><p className="text-xs text-muted-foreground">{String(item["status"] ?? "")}{item["is_favorite"] ? " · Favori" : ""}</p></div>) : null}
                </div>
                <div className="mt-5 flex gap-2">
                  <button onClick={() => void moderate(details.user.discordId, "kick")} className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs"><DoorOpen className="h-3.5 w-3.5" />Exclure</button>
                  {details.user.isBanned ? <button onClick={() => void moderate(details.user.discordId, "unban")} className="rounded-full border border-white/10 px-4 py-2 text-xs">Débannir</button> : <button onClick={() => { const reason = window.prompt("Motif du bannissement :", "Règle communautaire"); if (reason) void moderate(details.user.discordId, "ban", reason); }} className="inline-flex items-center gap-2 rounded-full bg-red-500/15 px-4 py-2 text-xs text-red-300"><Ban className="h-3.5 w-3.5" />Bannir</button>}
                </div>
              </>
            ) : <p className="mt-16 text-center text-sm text-muted-foreground">Chargement…</p>}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
