import { useMemo } from "react";
import {
  Activity,
  Ban,
  Bot,
  Copy,
  Cpu,
  DoorOpen,
  Download,
  ExternalLink,
  GitCompare,
  Hash,
  RotateCcw,
  Shield,
  Undo2,
  User,
  X,
  Zap,
} from "lucide-react";
import {
  decodeDiscordSnowflake,
  diffFeatureConfigs,
  type AdminFeatureValue,
} from "@/lib/admin-features";
import { computeMemoryUsage } from "@/lib/admin-visuals";
import { HorizontalMeter } from "./AdminVisualPrimitives";
import {
  formatDate,
  formatNum,
  formatRelative,
  formatUptime,
  roleLabel,
  type AdminConfigState,
  type AdminRole,
  type AdminUserDetails,
  type AdminUserRow,
  type AdminWorkspaceId,
  type AnalyticsPayload,
  type BanShieldRecord,
  type HealthPayload,
  type ModerationBotStatePayload,
  type StatsPayload,
} from "./admin-types";

export type ExpertInspectorTab = "system" | "member" | "macros";

interface AdminExpertInspectorProps {
  open: boolean;
  tab: ExpertInspectorTab;
  onChangeTab: (tab: ExpertInspectorTab) => void;
  onClose: () => void;
  stats: StatsPayload | null;
  analytics: AnalyticsPayload | null;
  health: HealthPayload | null;
  configState: AdminConfigState;
  moderation: ModerationBotStatePayload | null;
  banShieldRecords: BanShieldRecord[];
  users: AdminUserRow[];
  selectedUserId: string | null;
  selectedDetails: AdminUserDetails | null;
  isFounder: boolean;
  currentUserId: string;
  onSelectUser: (discordId: string | null) => void;
  onRevertFeature: (key: string, defaultValue: AdminFeatureValue) => void;
  onRunAction: (actionKind: string, label?: string) => void;
  onNavigate: (ws: AdminWorkspaceId) => void;
  onRequestBan: (user: AdminUserRow) => void;
  onRequestKick: (user: AdminUserRow) => void;
  onRequestRole: (user: AdminUserRow, role: AdminRole) => void;
  onUnbanUser: (discordId: string) => void;
}

export function AdminExpertInspector({
  open,
  tab,
  onChangeTab,
  onClose,
  stats,
  analytics,
  health,
  configState,
  moderation,
  banShieldRecords,
  users,
  selectedUserId,
  selectedDetails,
  isFounder,
  currentUserId,
  onSelectUser,
  onRevertFeature,
  onRunAction,
  onNavigate,
  onRequestBan,
  onRequestKick,
  onRequestRole,
  onUnbanUser,
}: AdminExpertInspectorProps) {
  const diffs = useMemo(() => diffFeatureConfigs(configState.values), [configState.values]);
  const memory = useMemo(() => computeMemoryUsage(stats, health, 512), [stats, health]);

  const activeUser = useMemo(() => {
    if (selectedDetails?.user) return selectedDetails.user;
    if (!selectedUserId) return users[0] ?? null;
    return users.find((u) => u.discordId === selectedUserId) ?? null;
  }, [selectedDetails, selectedUserId, users]);

  const snowflake = useMemo(
    () => (activeUser ? decodeDiscordSnowflake(activeUser.discordId) : null),
    [activeUser],
  );

  if (!open) return null;

  const isProtectedUser = activeUser
    ? Boolean(activeUser.isOwner) ||
      activeUser.discordId === currentUserId ||
      (!isFounder && activeUser.role !== "user")
    : true;

  const macros = [
    {
      id: "macro-full-diag",
      label: "Diagnostic complet (7 bots + API)",
      sub: "Exécute toutes les sondes et les bots",
      icon: Bot,
      onClick: () => {
        onRunAction("run_all_bots");
        onRunAction("run_health");
      },
    },
    {
      id: "macro-bundle",
      label: "Pack diagnostic complet (.json)",
      sub: "Stats, analytique, santé, réglages et audit",
      icon: Download,
      onClick: () => onRunAction("export_full_bundle"),
    },
    {
      id: "macro-users-csv",
      label: "Exporter les membres (.csv)",
      sub: `${users.length} comptes protégés`,
      icon: Download,
      onClick: () => onRunAction("export_users_csv"),
    },
    {
      id: "macro-audit-csv",
      label: "Exporter l'audit (.csv)",
      sub: "Historique des actions admin",
      icon: Download,
      onClick: () => onRunAction("export_audit_csv"),
    },
    {
      id: "macro-top-csv",
      label: "Exporter le Top Animés (.csv)",
      sub: "Classement des lectures",
      icon: Download,
      onClick: () => onRunAction("export_top_anime_csv"),
    },
    {
      id: "macro-exec-md",
      label: "Copier le bilan exécutif",
      sub: "Format prêt pour Discord",
      icon: Copy,
      onClick: () => onRunAction("copy_exec_summary"),
    },
    {
      id: "macro-cfg-json",
      label: "Copier la config (JSON)",
      sub: "Copie l'état des 300 clés",
      icon: Copy,
      onClick: () => onRunAction("copy_config_json"),
    },
    {
      id: "macro-diff",
      label: "Comparateur de configuration",
      sub: `${diffs.length} écart(s) détecté(s)`,
      icon: GitCompare,
      onClick: () => onRunAction("open_diff_tool"),
    },
    {
      id: "macro-snowflake",
      label: "Décodeur ID Discord",
      sub: "Date exacte de création d'un ID",
      icon: Hash,
      onClick: () => onRunAction("open_snowflake_tool"),
    },
  ];

  return (
    <aside
      aria-label="Inspecteur latéral et actions rapides"
      data-testid="admin-expert-inspector"
      className="hidden w-[320px] shrink-0 border-l border-white/[0.06] bg-[#090a10] 2xl:block"
    >
      <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5">
          <div className="inline-flex items-center gap-1 rounded-xl bg-white/[0.04] p-1 text-xs">
            {(
              [
                ["system", "Système"],
                ["member", "Membre"],
                ["macros", "Outils"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  tab === id ? "bg-white/[0.14] text-white" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Masquer l'inspecteur"
            title="Masquer l'inspecteur (Alt+I)"
            className="grid h-7 w-7 place-items-center rounded-lg text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="nx-admin-scrollbar flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {tab === "system" ? (
            <>
              <div className="space-y-3 rounded-2xl bg-white/[0.025] p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Cpu className="h-3.5 w-3.5 text-primary" />
                  <span>Serveur & Mémoire</span>
                </p>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">V8 Heap</span>
                    <span className="font-mono tabular-nums text-zinc-200">
                      {memory.heapUsedMb}/{memory.heapTotalMb} Mo ({memory.heapPct}%)
                    </span>
                  </div>
                  <HorizontalMeter
                    pct={memory.heapPct}
                    tone={
                      memory.tone === "critical"
                        ? "red"
                        : memory.tone === "warning"
                          ? "amber"
                          : "primary"
                    }
                  />
                </div>

                <dl className="divide-y divide-white/[0.05] text-xs">
                  <div className="flex justify-between py-2">
                    <dt className="text-zinc-500">Node</dt>
                    <dd className="font-mono tabular-nums text-zinc-200">
                      {stats?.server.node ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-zinc-500">Uptime</dt>
                    <dd className="font-mono tabular-nums text-zinc-200">
                      {formatUptime(stats?.server.uptimeSeconds)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-zinc-500">Base de données</dt>
                    <dd
                      className={`font-mono tabular-nums ${
                        health?.database.ok ? "text-emerald-400" : "text-amber-300"
                      }`}
                    >
                      {health?.database.ok ? `${health.database.latency} ms` : "Mémoire"}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-zinc-500">Stockage config</dt>
                    <dd className="text-zinc-200">
                      {configState.storage === "supabase" ? "Supabase" : "Mémoire"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2.5 rounded-2xl bg-white/[0.025] p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Activity className="h-3.5 w-3.5 text-sky-400" />
                  <span>IA & Protection</span>
                </p>
                <dl className="divide-y divide-white/[0.05] text-xs">
                  <div className="flex justify-between gap-2 py-2">
                    <dt className="shrink-0 text-zinc-500">Fournisseur</dt>
                    <dd className="truncate font-medium text-zinc-200">
                      {(analytics?.aiStatus.primaryProvider ?? "—").toUpperCase()}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 py-2">
                    <dt className="shrink-0 text-zinc-500">Modèle</dt>
                    <dd className="truncate font-mono text-[11px] text-zinc-300">
                      {analytics?.aiStatus.activeModel ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-zinc-500">Outils / Quota</dt>
                    <dd className="font-mono tabular-nums text-zinc-200">
                      {analytics?.aiStatus.toolCount ?? 0} ·{" "}
                      {analytics?.aiStatus.rateLimitPerMin ?? 40} RPM
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-zinc-500">Bouclier IP</dt>
                    <dd className="font-mono tabular-nums text-zinc-200">
                      {banShieldRecords.length} blocage(s)
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2.5 rounded-2xl bg-white/[0.025] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">
                    Réglages modifiés ({diffs.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate("features")}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Voir tout
                  </button>
                </div>

                {diffs.length > 0 ? (
                  <ul className="divide-y divide-white/[0.05]">
                    {diffs.slice(0, 8).map((d) => (
                      <li key={d.key} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs text-zinc-200">{d.title}</p>
                          <p className="truncate font-mono text-[10px] text-zinc-500">
                            {String(d.defaultValue)} → {String(d.currentValue)}
                          </p>
                        </div>
                        {isFounder ? (
                          <button
                            type="button"
                            title="Restaurer la valeur par défaut"
                            onClick={() => onRevertFeature(d.key, d.defaultValue)}
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-500">
                    Tous les 300 réglages sont sur leurs valeurs par défaut.
                  </p>
                )}
              </div>
            </>
          ) : tab === "member" ? (
            <>
              <div className="rounded-2xl bg-white/[0.025] p-3.5">
                <label className="block text-xs font-medium text-zinc-400">
                  Choisir un membre ({users.length})
                  <select
                    value={activeUser?.discordId ?? ""}
                    onChange={(e) => onSelectUser(e.target.value || null)}
                    className="mt-2 h-9 w-full rounded-xl border border-white/[0.1] bg-[#08090e] px-3 text-xs text-white focus:border-primary focus:outline-none"
                  >
                    {users.length === 0 ? <option value="">Aucun membre</option> : null}
                    {users.map((u) => (
                      <option key={u.discordId} value={u.discordId}>
                        {u.username} ({roleLabel(u.role)}) {u.isBanned ? "— Suspendu" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {activeUser ? (
                <div className="space-y-4 rounded-2xl bg-white/[0.025] p-4">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.08] font-semibold text-white">
                      {activeUser.avatar ? (
                        <img
                          src={activeUser.avatar}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <User className="h-4 w-4 text-zinc-400" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {activeUser.username}
                      </p>
                      <p className="truncate font-mono text-[11px] text-zinc-500">
                        {activeUser.discordId}
                      </p>
                    </div>
                  </div>

                  <dl className="divide-y divide-white/[0.05] text-xs">
                    <div className="flex justify-between py-2">
                      <dt className="text-zinc-500">Rôle</dt>
                      <dd className="text-zinc-200">{roleLabel(activeUser.role)}</dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-zinc-500">Statut</dt>
                      <dd className={activeUser.isBanned ? "text-red-400" : "text-emerald-400"}>
                        {activeUser.isBanned ? "Suspendu" : "Actif"}
                      </dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-zinc-500">Dernière visite</dt>
                      <dd className="text-zinc-200">{formatRelative(activeUser.lastLoginAt)}</dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-zinc-500">Ancienneté Discord</dt>
                      <dd className="font-mono tabular-nums text-zinc-200">
                        {snowflake?.valid && snowflake.ageDays !== null
                          ? `${formatNum(snowflake.ageDays)} j`
                          : formatDate(activeUser.discordCreatedAt)}
                      </dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-zinc-500">Activité</dt>
                      <dd className="font-mono tabular-nums text-zinc-200">
                        {activeUser.profilesCount} prof. · {activeUser.historyCount} ép. ·{" "}
                        {activeUser.watchListCount} liste
                      </dd>
                    </div>
                    {selectedDetails?.settings ? (
                      <div className="flex justify-between py-2">
                        <dt className="text-zinc-500">Préférences</dt>
                        <dd className="text-zinc-200">
                          {selectedDetails.settings.preferred_language ?? "VOSTFR"} ·{" "}
                          {selectedDetails.settings.theme ?? "violet"}
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  {!isProtectedUser ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        {activeUser.isBanned ? (
                          <button
                            type="button"
                            onClick={() => onUnbanUser(activeUser.discordId)}
                            className="col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                          >
                            <Undo2 className="h-3.5 w-3.5" />
                            <span>Réactiver le compte</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onRequestBan(activeUser)}
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-red-500/18 text-xs font-semibold text-red-300 hover:bg-red-500/28"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspendre</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestKick(activeUser)}
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
                            >
                              <DoorOpen className="h-3.5 w-3.5" />
                              <span>Déconnecter</span>
                            </button>
                          </>
                        )}
                      </div>

                      {isFounder ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#08090e] px-3 py-2 text-xs">
                          <span className="text-zinc-500">Rôle</span>
                          <div className="flex items-center gap-1">
                            {(["user", "staff", "founder"] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                disabled={activeUser.role === r}
                                onClick={() => onRequestRole(activeUser, r)}
                                className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                                  activeUser.role === r
                                    ? "bg-primary/20 text-primary"
                                    : "text-zinc-400 hover:text-white"
                                }`}
                              >
                                {roleLabel(r)}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-xs text-zinc-400">
                      <Shield className="h-3.5 w-3.5 text-primary" />
                      <span>Compte protégé</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onSelectUser(activeUser.discordId);
                      onNavigate("users");
                    }}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] text-xs font-medium text-zinc-200 hover:border-white/20 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Ouvrir la fiche complète</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-white/[0.025] p-6 text-center text-xs text-zinc-500">
                  Sélectionnez un membre pour consulter sa fiche.
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2">
              <p className="px-1 text-xs font-medium text-zinc-400">Exports & outils directs</p>
              {macros.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={m.onClick}
                    className="flex w-full items-start gap-3 rounded-2xl bg-white/[0.025] p-3 text-left transition-colors hover:bg-white/[0.05]"
                  >
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-100">{m.label}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">{m.sub}</p>
                    </div>
                  </button>
                );
              })}

              <div className="pt-2">
                <div className="rounded-2xl bg-white/[0.025] p-3.5 text-xs text-zinc-400">
                  <p className="flex items-center gap-1.5 font-semibold text-zinc-200">
                    <Zap className="h-3.5 w-3.5 text-amber-300" />
                    <span>Raccourcis clavier</span>
                  </p>
                  <ul className="mt-2.5 space-y-1.5 text-[11px]">
                    <li className="flex justify-between">
                      <span>Changer de vue</span>
                      <kbd className="font-mono text-zinc-200">Alt + M</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Recherche globale</span>
                      <kbd className="font-mono text-zinc-200">⌘ / Ctrl + K</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Console & terminal</span>
                      <kbd className="font-mono text-zinc-200">Alt + C</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Inspecteur latéral</span>
                      <kbd className="font-mono text-zinc-200">Alt + I</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Espaces 1 à 10</span>
                      <kbd className="font-mono text-zinc-200">Alt + 1..0</kbd>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
