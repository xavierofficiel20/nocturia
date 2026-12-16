import { useCallback, useMemo, useState } from "react";
import {
  Ban,
  Check,
  Copy,
  DoorOpen,
  Download,
  RefreshCw,
  Search,
  Shield,
  Undo2,
  X,
} from "lucide-react";
import {
  formatDate,
  formatNum,
  formatRelative,
  roleLabel,
  type AdminRole,
  type AdminUserDetails,
  type AdminUserRow,
  type BanShieldRecord,
} from "./admin-types";
import type { AdminFeatureValue } from "@/lib/admin-features";

export type UserQuickFilter = "all" | "active24h" | "inactive30d" | "banned" | "staff" | "ip_bans";

interface AdminUsersSectionProps {
  users: AdminUserRow[];
  banShieldRecords: BanShieldRecord[];
  loading: boolean;
  isFounder: boolean;
  isOwner: boolean;
  currentUserId: string;
  quickFilter: UserQuickFilter;
  onQuickFilterChange: (filter: UserQuickFilter) => void;
  featureValues: Record<string, AdminFeatureValue>;
  selectedDetailsId: string | null;
  selectedDetails: AdminUserDetails | null;
  onSelectUser: (discordId: string | null) => void;
  onRefresh: () => void;
  onRequestRoleChange: (user: AdminUserRow, role: AdminRole) => void;
  onRequestModeration: (user: AdminUserRow, action: "ban" | "kick") => void;
  onUnbanUser: (discordId: string) => void;
  onBanIp: (params: {
    ip?: string;
    discordId?: string;
    reason?: string;
    durationHours?: number | null;
  }) => Promise<void>;
  onLiftBanShield: (params: {
    recordId?: string;
    discordId?: string | null;
    ip?: string;
  }) => Promise<void>;
  onBulkAction: (action: "ban" | "unban" | "kick", discordIds: string[]) => Promise<void>;
  onRequestBulkBan: (discordIds: string[]) => void;
  onExportCsv: (rows: AdminUserRow[]) => void;
  onExportJson: (rows: AdminUserRow[]) => void;
}

type SortKey = "lastLoginAt" | "createdAt" | "username" | "historyCount" | "watchListCount";

export function AdminUsersSection({
  users,
  banShieldRecords,
  loading,
  isFounder,
  isOwner,
  currentUserId,
  quickFilter,
  onQuickFilterChange,
  featureValues,
  selectedDetailsId,
  selectedDetails,
  onSelectUser,
  onRefresh,
  onRequestRoleChange,
  onRequestModeration,
  onUnbanUser,
  onBanIp,
  onLiftBanShield,
  onBulkAction,
  onRequestBulkBan,
  onExportCsv,
  onExportJson,
}: AdminUsersSectionProps) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>(
    (String(featureValues["accounts_default_sort"] ?? "lastLoginAt") as SortKey) || "lastLoginAt",
  );
  const [sortDesc, setSortDesc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"history" | "profiles" | "list">("history");
  const [manualIp, setManualIp] = useState("");
  const [manualReason, setManualReason] = useState("");
  const [manualHours, setManualHours] = useState<string>("permanent");
  const [shieldBusy, setShieldBusy] = useState(false);

  const showDiscordId = featureValues["accounts_show_discord_id"] !== false;
  const showLastWatched = featureValues["accounts_show_last_watched"] !== false;
  const showProfileCount = featureValues["accounts_show_profile_count"] !== false;
  const enableBulk = featureValues["accounts_enable_bulk_selection"] !== false;
  const maskIds = featureValues["analytics_privacy_mask_ids"] === true;
  const compact = featureValues["overview_compact_density"] === true;
  const inactiveDays = Math.max(
    7,
    Number(featureValues["analytics_inactive_threshold_days"] ?? 30),
  );

  const isProtected = useCallback(
    (target: AdminUserRow) => {
      if (target.isOwner) return true;
      if (target.discordId === currentUserId) return true;
      if (!isFounder && target.role !== "user") return true;
      return false;
    },
    [currentUserId, isFounder],
  );

  const formatId = (id: string) =>
    maskIds && id.length > 8 ? `${id.slice(0, 4)}••••${id.slice(-4)}` : id;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const dayMs = 86_400_000;

    return users
      .filter((u) => {
        if (quickFilter === "banned" && !u.isBanned) return false;
        if (quickFilter === "staff" && u.role !== "founder" && u.role !== "staff") return false;
        if (quickFilter === "active24h") {
          const ts = u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0;
          if (!ts || now - ts > dayMs) return false;
        }
        if (quickFilter === "inactive30d") {
          const ts = u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0;
          if (ts && now - ts <= inactiveDays * dayMs) return false;
        }
        if (q) {
          const hay =
            `${u.username} ${u.discordId} ${u.role} ${u.lastWatched?.title ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === "username") {
          cmp = a.username.localeCompare(b.username, "fr");
        } else if (sortBy === "historyCount") {
          cmp = a.historyCount - b.historyCount;
        } else if (sortBy === "watchListCount") {
          cmp = a.watchListCount - b.watchListCount;
        } else {
          const ta = a[sortBy] ? new Date(String(a[sortBy])).getTime() : 0;
          const tb = b[sortBy] ? new Date(String(b[sortBy])).getTime() : 0;
          cmp = ta - tb;
        }
        return sortDesc ? -cmp : cmp;
      });
  }, [users, search, quickFilter, sortBy, sortDesc, inactiveDays]);

  const selectableFiltered = useMemo(
    () => filtered.filter((u) => !isProtected(u)),
    [filtered, isProtected],
  );

  const toggleSelect = (discordId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(discordId)) next.delete(discordId);
      else next.add(discordId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size >= selectableFiltered.length && selectableFiltered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableFiltered.map((u) => u.discordId)));
    }
  };

  const runBulk = async (action: "ban" | "unban" | "kick") => {
    if (!selectedIds.size) return;
    if (action === "ban") {
      onRequestBulkBan([...selectedIds]);
      setSelectedIds(new Set());
      return;
    }
    setBulkBusy(true);
    try {
      await onBulkAction(action, [...selectedIds]);
      setSelectedIds(new Set());
    } finally {
      setBulkBusy(false);
    }
  };

  const filterTabs: Array<{ id: UserQuickFilter; label: string; count?: number }> = [
    { id: "all", label: "Tous", count: users.length },
    {
      id: "active24h",
      label: "Actifs 24 h",
      count: users.filter(
        (u) => u.lastLoginAt && Date.now() - new Date(u.lastLoginAt).getTime() <= 86_400_000,
      ).length,
    },
    {
      id: "staff",
      label: "Équipe",
      count: users.filter((u) => u.role === "founder" || u.role === "staff").length,
    },
    {
      id: "banned",
      label: "Suspendus",
      count: users.filter((u) => u.isBanned).length,
    },
    {
      id: "ip_bans",
      label: "Bans IP / VPN",
      count: banShieldRecords.length,
    },
    { id: "inactive30d", label: `Inactifs > ${inactiveDays} j` },
  ];

  const handleManualIpBan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!manualIp.trim()) return;
    setShieldBusy(true);
    try {
      const durationHours = manualHours === "permanent" ? null : Number(manualHours);
      const trimmedReason = manualReason.trim();
      await onBanIp({
        ip: manualIp.trim(),
        ...(trimmedReason ? { reason: trimmedReason } : {}),
        durationHours: durationHours && Number.isFinite(durationHours) ? durationHours : null,
      });
      setManualIp("");
      setManualReason("");
    } finally {
      setShieldBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">Annuaire des comptes &amp; RBAC</h2>
          <p className="text-xs text-zinc-500">
            {formatNum(filtered.length)} compte(s) affiché(s) sur {formatNum(users.length)} ·
            cliquez sur un membre pour inspecter ses profils et son historique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={() => onExportCsv(filtered)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onExportJson(filtered)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Barre de recherche + Filtres + Tri */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#101016] p-3">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0b0b10] px-3 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher par pseudo, ID Discord, rôle ou animé…"
            className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Effacer la recherche"
              className="text-zinc-500 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onQuickFilterChange(tab.id)}
              className={
                quickFilter === tab.id
                  ? "rounded-md bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-white"
                  : "rounded-md px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
              }
            >
              {tab.label}
              {tab.count !== undefined ? (
                <span className="ml-1.5 font-mono text-[11px] tabular-nums text-zinc-500">
                  {tab.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <select
            aria-label="Trier les comptes"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortKey)}
            className="h-8 rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2.5 text-xs text-zinc-200 focus:outline-none"
          >
            <option value="lastLoginAt">Dernière visite</option>
            <option value="createdAt">Inscription</option>
            <option value="username">Pseudo A-Z</option>
            <option value="historyCount">Épisodes</option>
            <option value="watchListCount">Ma Liste</option>
          </select>
          <button
            type="button"
            onClick={() => setSortDesc((v) => !v)}
            className="h-8 rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2.5 font-mono text-[11px] text-zinc-300 hover:border-white/20"
            title="Inverser le tri"
          >
            {sortDesc ? "↓" : "↑"}
          </button>
        </div>
      </div>

      {/* Barre d'actions groupées */}
      {enableBulk && selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/[0.08] px-4 py-2.5 text-xs">
          <span className="font-medium text-white">
            <span className="font-mono tabular-nums">{selectedIds.size}</span> compte(s)
            sélectionné(s)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulk("kick")}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 font-medium text-amber-200 hover:bg-amber-400/20 disabled:opacity-40"
            >
              <DoorOpen className="h-3.5 w-3.5" /> Déconnecter
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulk("unban")}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2.5 font-medium text-emerald-200 hover:bg-emerald-400/20 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" /> Réactiver
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulk("ban")}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-red-500/30 bg-red-500/15 px-2.5 font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-40"
            >
              <Ban className="h-3.5 w-3.5" /> Suspendre
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2 text-zinc-400 hover:text-white"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      {/* Vue dédiée : Bouclier IP, VPN & Empreintes matérielles */}
      {quickFilter === "ip_bans" ? (
        <div className="space-y-4">
          <form
            onSubmit={handleManualIpBan}
            className="grid gap-3 rounded-xl border border-white/[0.08] bg-[#101016] p-4 sm:grid-cols-[1fr_1fr_140px_auto]"
          >
            <input
              type="text"
              value={manualIp}
              onChange={(e) => setManualIp(e.target.value)}
              placeholder="Adresse IP à bannir (ex: 203.0.113.42)"
              aria-label="Adresse IP à bannir"
              className="h-9 rounded-lg border border-white/[0.08] bg-[#0b0b10] px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none"
            />
            <input
              type="text"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="Motif du bannissement réseau…"
              aria-label="Motif du bannissement IP"
              className="h-9 rounded-lg border border-white/[0.08] bg-[#0b0b10] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-primary focus:outline-none"
            />
            <select
              aria-label="Durée du bannissement IP"
              value={manualHours}
              onChange={(e) => setManualHours(e.target.value)}
              className="h-9 rounded-lg border border-white/[0.08] bg-[#0b0b10] px-2.5 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="1">1 heure</option>
              <option value="24">24 heures</option>
              <option value="168">7 jours</option>
              <option value="permanent">Permanente</option>
            </select>
            <button
              type="submit"
              disabled={shieldBusy || !manualIp.trim()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-red-500 px-3.5 text-xs font-semibold text-white hover:bg-red-500/90 disabled:opacity-40"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Bannir IP</span>
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-white/[0.02] text-[11px] font-medium text-zinc-500">
                    <th className="px-3 py-2.5">Cible</th>
                    <th className="px-3 py-2.5">IPs bloquées (incl. VPN)</th>
                    <th className="px-3 py-2.5 text-right">Empreintes</th>
                    <th className="px-3 py-2.5 text-right">Contournements</th>
                    <th className="px-3 py-2.5">Expiration</th>
                    <th className="px-3 py-2.5">Motif</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {banShieldRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-white/[0.025]">
                      <td className="px-3 py-3">
                        <p className="font-medium text-zinc-100">
                          {rec.username || "Visiteur anonyme"}
                        </p>
                        {rec.discordId ? (
                          <p className="font-mono text-[11px] text-zinc-500">{rec.discordId}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        {rec.ips.length ? (
                          <div className="flex flex-wrap gap-1">
                            {rec.ips.slice(0, 4).map((ip) => (
                              <span
                                key={ip}
                                className="rounded border border-white/[0.08] bg-[#0b0b10] px-1.5 py-0.5 font-mono text-[11px] text-zinc-300"
                              >
                                {ip}
                              </span>
                            ))}
                            {rec.ips.length > 4 ? (
                              <span className="font-mono text-[11px] text-zinc-500">
                                +{rec.ips.length - 4}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-zinc-500">Aucune IP</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-zinc-300">
                        {rec.fingerprints.length}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <span
                          className={
                            rec.evasionCount > 0 ? "font-semibold text-amber-300" : "text-zinc-500"
                          }
                        >
                          {rec.evasionCount}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-zinc-300">
                        {rec.expiresAt ? formatDate(rec.expiresAt, true) : "Permanente"}
                      </td>
                      <td className="max-w-[240px] truncate px-3 py-3 text-zinc-400">
                        {rec.reason}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void onLiftBanShield({
                              recordId: rec.id,
                              discordId: rec.discordId,
                            })
                          }
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-400/20"
                        >
                          <Undo2 className="h-3 w-3" />
                          <span>Lever</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {banShieldRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-xs text-zinc-500">
                        Aucun bannissement IP ou empreinte actif.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Tableau de données haute densité */
        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.02] text-[11px] font-medium text-zinc-500">
                  {enableBulk ? (
                    <th className="w-10 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Tout sélectionner"
                        checked={
                          selectableFiltered.length > 0 &&
                          selectedIds.size === selectableFiltered.length
                        }
                        onChange={toggleSelectAll}
                        className="h-3.5 w-3.5 accent-primary"
                      />
                    </th>
                  ) : null}
                  <th className="px-3 py-2.5">Membre</th>
                  <th className="px-3 py-2.5">Rôle</th>
                  <th className="px-3 py-2.5">Statut</th>
                  {showProfileCount ? <th className="px-3 py-2.5 text-right">Profils</th> : null}
                  <th className="px-3 py-2.5 text-right">Épisodes</th>
                  <th className="px-3 py-2.5 text-right">Ma Liste</th>
                  {showLastWatched ? <th className="px-3 py-2.5">Dernier visionnage</th> : null}
                  <th className="px-3 py-2.5 text-right">Dernière visite</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.map((member) => {
                  const locked = isProtected(member);
                  const checked = selectedIds.has(member.discordId);
                  const cellPad = compact ? "py-2" : "py-3";
                  return (
                    <tr key={member.discordId} className="transition-colors hover:bg-white/[0.025]">
                      {enableBulk ? (
                        <td className={`px-3 ${cellPad}`}>
                          <input
                            type="checkbox"
                            disabled={locked}
                            checked={checked}
                            onChange={() => toggleSelect(member.discordId)}
                            aria-label={`Sélectionner ${member.username}`}
                            className="h-3.5 w-3.5 accent-primary disabled:opacity-30"
                          />
                        </td>
                      ) : null}
                      <td className={`px-3 ${cellPad}`}>
                        <button
                          type="button"
                          onClick={() => onSelectUser(member.discordId)}
                          className="flex items-center gap-2.5 text-left"
                        >
                          <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/[0.08] text-xs font-semibold text-zinc-300">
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
                            <p className="truncate font-medium text-zinc-100 hover:text-primary">
                              {member.username}
                              {member.isOwner ? (
                                <span className="ml-1.5 font-mono text-[10px] text-amber-300">
                                  ★
                                </span>
                              ) : null}
                            </p>
                            {showDiscordId ? (
                              <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                                {formatId(member.discordId)}
                              </p>
                            ) : null}
                          </div>
                        </button>
                      </td>
                      <td className={`px-3 ${cellPad}`}>
                        {isFounder && !locked ? (
                          <select
                            aria-label={`Rôle de ${member.username}`}
                            value={member.role}
                            onChange={(event) =>
                              onRequestRoleChange(member, event.target.value as AdminRole)
                            }
                            className="h-7 rounded-md border border-white/[0.09] bg-[#0b0b10] px-2 text-xs text-zinc-200 focus:outline-none"
                          >
                            <option value="user">Membre</option>
                            <option value="staff">Staff</option>
                            {isOwner ? <option value="founder">Fondateur</option> : null}
                          </select>
                        ) : (
                          <span
                            className={
                              member.role === "founder"
                                ? "font-medium text-amber-300"
                                : member.role === "staff"
                                  ? "font-medium text-sky-300"
                                  : "text-zinc-400"
                            }
                          >
                            {roleLabel(member.role)}
                          </span>
                        )}
                      </td>
                      <td className={`px-3 ${cellPad}`}>
                        <span
                          className={
                            member.isBanned
                              ? "font-mono text-[11px] font-medium text-red-400"
                              : "font-mono text-[11px] font-medium text-emerald-400"
                          }
                        >
                          {member.isBanned
                            ? member.banDurationLabel
                              ? `Suspendu · ${member.banDurationLabel}`
                              : "Suspendu"
                            : "Actif"}
                        </span>
                      </td>
                      {showProfileCount ? (
                        <td
                          className={`px-3 text-right font-mono tabular-nums text-zinc-300 ${cellPad}`}
                        >
                          {member.profilesCount}
                        </td>
                      ) : null}
                      <td
                        className={`px-3 text-right font-mono tabular-nums text-zinc-300 ${cellPad}`}
                      >
                        {formatNum(member.historyCount)}
                      </td>
                      <td
                        className={`px-3 text-right font-mono tabular-nums text-zinc-300 ${cellPad}`}
                      >
                        {formatNum(member.watchListCount)}
                      </td>
                      {showLastWatched ? (
                        <td className={`max-w-[200px] truncate px-3 text-zinc-400 ${cellPad}`}>
                          {member.lastWatched?.title
                            ? `${member.lastWatched.title} · E${member.lastWatched.episode ?? 1}`
                            : "—"}
                        </td>
                      ) : null}
                      <td className={`px-3 text-right tabular-nums text-zinc-400 ${cellPad}`}>
                        {formatRelative(member.lastLoginAt)}
                      </td>
                      <td className={`px-3 text-right ${cellPad}`}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectUser(member.discordId)}
                            className="rounded-md border border-white/[0.08] px-2 py-1 text-[11px] text-zinc-300 hover:border-white/20 hover:text-white"
                          >
                            Fiche
                          </button>
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => onRequestModeration(member, "kick")}
                            title="Déconnecter"
                            aria-label={`Déconnecter ${member.username}`}
                            className="grid h-7 w-7 place-items-center rounded-md border border-white/[0.08] text-zinc-400 hover:border-amber-400/40 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <DoorOpen className="h-3.5 w-3.5" />
                          </button>
                          {member.isBanned ? (
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => onUnbanUser(member.discordId)}
                              title="Arrêter la suspension"
                              aria-label={`Arrêter la suspension de ${member.username}`}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-400/25 bg-emerald-400/10 px-2 text-[11px] font-medium text-emerald-300 hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Check className="h-3 w-3" />
                              <span>Arrêter</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => onRequestModeration(member, "ban")}
                              title="Suspendre"
                              aria-label={`Suspendre ${member.username}`}
                              className="grid h-7 w-7 place-items-center rounded-md border border-red-500/25 text-red-400 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-12 text-center text-xs text-zinc-500">
                      {loading
                        ? "Chargement des comptes…"
                        : "Aucun compte ne correspond aux filtres actifs."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tiroir d'inspection détaillé d'un compte */}
      {selectedDetailsId ? (
        <div className="fixed inset-0 z-[70] flex justify-end">
          <button
            type="button"
            aria-label="Fermer la fiche membre"
            onClick={() => onSelectUser(null)}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />
          <aside className="relative z-10 flex h-full w-full max-w-[520px] flex-col border-l border-white/[0.1] bg-[#101016] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <h3 className="text-sm font-semibold text-white">Inspection du compte</h3>
              <button
                type="button"
                onClick={() => onSelectUser(null)}
                aria-label="Fermer"
                className="grid h-7 w-7 place-items-center rounded-md text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {selectedDetails ? (
                <>
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.08]">
                      {selectedDetails.user.avatar ? (
                        <img
                          src={selectedDetails.user.avatar}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Shield className="h-5 w-5 text-zinc-400" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-white">
                        {selectedDetails.user.username}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void navigator.clipboard?.writeText(selectedDetails.user.discordId)
                        }
                        className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400 hover:text-white"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{selectedDetails.user.discordId}</span>
                      </button>
                    </div>
                  </div>

                  <dl className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                      <dt className="text-zinc-500">Création Discord</dt>
                      <dd className="mt-1 font-mono text-zinc-200">
                        {formatDate(selectedDetails.user.discordCreatedAt)}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                      <dt className="text-zinc-500">Inscription Nocturia</dt>
                      <dd className="mt-1 font-mono text-zinc-200">
                        {formatDate(selectedDetails.user.createdAt)}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                      <dt className="text-zinc-500">Dernière connexion</dt>
                      <dd className="mt-1 font-mono text-zinc-200">
                        {formatDate(selectedDetails.user.lastLoginAt, true)}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                      <dt className="text-zinc-500">Rôle &amp; Préférences</dt>
                      <dd className="mt-1 text-zinc-200">
                        {roleLabel(selectedDetails.user.role)}
                        {selectedDetails.settings?.preferred_language
                          ? ` · ${selectedDetails.settings.preferred_language}`
                          : ""}
                        {selectedDetails.settings?.theme
                          ? ` · ${selectedDetails.settings.theme}`
                          : ""}
                      </dd>
                    </div>
                  </dl>

                  {selectedDetails.user.isBanned ? (
                    <div className="mt-4 rounded-lg border border-red-500/25 bg-red-500/[0.08] p-3 text-xs text-red-200">
                      <p className="font-semibold">
                        Compte actuellement suspendu
                        {selectedDetails.user.banDurationLabel
                          ? ` (${selectedDetails.user.banDurationLabel})`
                          : ""}
                      </p>
                      <p className="mt-1 text-red-300/90">
                        {selectedDetails.user.banCleanReason ||
                          selectedDetails.user.banReason ||
                          "Aucun motif précisé"}
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-5 flex gap-1 border-b border-white/[0.08]">
                    {(
                      [
                        {
                          id: "history",
                          label: `Historique (${selectedDetails.watchHistory.length})`,
                        },
                        { id: "profiles", label: `Profils (${selectedDetails.profiles.length})` },
                        { id: "list", label: `Ma Liste (${selectedDetails.watchList.length})` },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDrawerTab(t.id)}
                        className={
                          drawerTab === t.id
                            ? "border-b-2 border-primary px-3 py-2 text-xs font-semibold text-white"
                            : "px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200"
                        }
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 divide-y divide-white/[0.06] text-xs">
                    {drawerTab === "history"
                      ? selectedDetails.watchHistory.slice(0, 40).map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-3 py-2.5">
                            <div className="min-w-0">
                              <p className="truncate font-medium text-zinc-200">
                                {String(item["title"] ?? "Animé")}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                S{String(item["season"] ?? 1)}E{String(item["episode"] ?? 1)}
                                {item["profileName"] ? ` · ${String(item["profileName"])}` : ""}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                              {formatRelative(String(item["updated_at"] ?? ""))}
                            </span>
                          </div>
                        ))
                      : null}
                    {drawerTab === "profiles"
                      ? selectedDetails.profiles.map((profile, idx) => (
                          <div key={String(profile["id"] ?? idx)} className="py-2.5">
                            <p className="font-medium text-zinc-200">
                              {String(profile["name"] ?? "Profil")}
                            </p>
                            <p className="text-[11px] text-zinc-500">
                              {profile["is_primary"] ? "Profil principal" : "Profil secondaire"}
                              {profile["bio"] ? ` · ${String(profile["bio"])}` : ""}
                            </p>
                          </div>
                        ))
                      : null}
                    {drawerTab === "list"
                      ? selectedDetails.watchList.slice(0, 40).map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-3 py-2.5">
                            <span className="truncate font-medium text-zinc-200">
                              {String(item["title"] ?? "Animé")}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-zinc-400">
                              {String(item["status"] ?? "—")}
                              {item["is_favorite"] ? " · ★" : ""}
                            </span>
                          </div>
                        ))
                      : null}
                  </div>
                </>
              ) : (
                <p className="py-16 text-center text-xs text-zinc-500">
                  Chargement des détails du compte…
                </p>
              )}
            </div>

            {selectedDetails ? (
              <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] px-5 py-3.5">
                <button
                  type="button"
                  disabled={isProtected(selectedDetails.user)}
                  onClick={() => onRequestModeration(selectedDetails.user, "kick")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-zinc-200 hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <DoorOpen className="h-3.5 w-3.5" /> Déconnecter
                </button>
                {selectedDetails.user.isBanned ? (
                  <button
                    type="button"
                    disabled={isProtected(selectedDetails.user)}
                    onClick={() => onUnbanUser(selectedDetails.user.discordId)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-black disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" /> Arrêter la suspension
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isProtected(selectedDetails.user)}
                    onClick={() => onRequestModeration(selectedDetails.user, "ban")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-500 px-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Ban className="h-3.5 w-3.5" /> Suspendre
                  </button>
                )}
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
