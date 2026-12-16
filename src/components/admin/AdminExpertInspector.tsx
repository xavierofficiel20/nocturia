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
      label: "Diagnostic Complet (7 Bots + API)",
      sub: "Exécute toutes les sondes et l'escadron de bots",
      icon: Bot,
      onClick: () => {
        onRunAction("run_all_bots");
        onRunAction("run_health");
      },
    },
    {
      id: "macro-bundle",
      label: "Pack Forensique Complet (.json)",
      sub: "Stats, analytique, santé, config 300 clés & audit",
      icon: Download,
      onClick: () => onRunAction("export_full_bundle"),
    },
    {
      id: "macro-users-csv",
      label: "Exporter Base Utilisateurs (.csv)",
      sub: `${users.length} comptes avec protection formules`,
      icon: Download,
      onClick: () => onRunAction("export_users_csv"),
    },
    {
      id: "macro-audit-csv",
      label: "Exporter Journal d'Audit (.csv)",
      sub: "Traçabilité complète des opérations admin",
      icon: Download,
      onClick: () => onRunAction("export_audit_csv"),
    },
    {
      id: "macro-top-csv",
      label: "Exporter Top Animés (.csv)",
      sub: "Classement lectures et profils uniques",
      icon: Download,
      onClick: () => onRunAction("export_top_anime_csv"),
    },
    {
      id: "macro-exec-md",
      label: "Copier Bilan Exécutif (Markdown)",
      sub: "Prêt à coller dans un salon Staff Discord",
      icon: Copy,
      onClick: () => onRunAction("copy_exec_summary"),
    },
    {
      id: "macro-cfg-json",
      label: "Copier Snapshot 300 Clés (JSON)",
      sub: "Copie l'état complet de admin_config",
      icon: Copy,
      onClick: () => onRunAction("copy_config_json"),
    },
    {
      id: "macro-diff",
      label: "Ouvrir Comparateur Diff Config",
      sub: `${diffs.length} écart(s) par rapport aux défauts`,
      icon: GitCompare,
      onClick: () => onRunAction("open_diff_tool"),
    },
    {
      id: "macro-snowflake",
      label: "Ouvrir Décodeur Snowflake Discord",
      sub: "Analyse forensique d'horodatage ID 64-bit",
      icon: Hash,
      onClick: () => onRunAction("open_snowflake_tool"),
    },
  ];

  return (
    <aside
      aria-label="Inspecteur forensique et macros"
      data-testid="admin-expert-inspector"
      className="hidden w-[308px] shrink-0 border-l border-white/[0.08] bg-[#08080c] 2xl:block"
    >
      <div className="sticky top-12 flex h-[calc(100vh-3rem)] flex-col">
        {/* En-tête de l'inspecteur */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
          <div className="flex items-center gap-1 font-mono text-[10px]">
            {(
              [
                ["system", "SYSTÈME"],
                ["member", "MEMBRE"],
                ["macros", "MACROS"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`rounded px-2 py-1 transition-colors ${
                  tab === id
                    ? "bg-white/[0.12] font-semibold text-white"
                    : "text-zinc-500 hover:text-zinc-300"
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
            className="grid h-6 w-6 place-items-center rounded text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Contenu de l'onglet actif */}
        <div className="nx-admin-scrollbar flex-1 space-y-3 overflow-y-auto p-3 text-xs">
          {tab === "system" ? (
            <>
              <div className="nx-admin-expert-pane rounded-lg p-3">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                  <Cpu className="h-3 w-3 text-primary" />
                  <span>Télémétrie Runtime</span>
                </p>
                <dl className="mt-2.5 divide-y divide-white/[0.05] font-mono text-[11px]">
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">Node / OS</dt>
                    <dd className="text-zinc-200">
                      {stats?.server.node ?? "—"} ({stats?.server.platform ?? "linux"})
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">Uptime</dt>
                    <dd className="text-zinc-200">{formatUptime(stats?.server.uptimeSeconds)}</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">RSS / Ext</dt>
                    <dd className="text-zinc-200">
                      {stats?.server.memoryMb ?? 0} Mo / {stats?.server.externalMb ?? 0} Mo
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">V8 Heap</dt>
                    <dd className="text-zinc-200">
                      {stats?.server.heapUsedMb ?? 0} / {stats?.server.heapTotalMb ?? 0} Mo
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">PostgreSQL</dt>
                    <dd className={health?.database.ok ? "text-emerald-400" : "text-amber-300"}>
                      {health?.database.ok ? `OK · ${health.database.latency}ms` : "NON CONFIG"}
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">Stockage Config</dt>
                    <dd className="uppercase text-zinc-200">{configState.storage ?? "memory"}</dd>
                  </div>
                </dl>
              </div>

              <div className="nx-admin-expert-pane rounded-lg p-3">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                  <Activity className="h-3 w-3 text-sky-400" />
                  <span>Moteur IA &amp; Sécurité</span>
                </p>
                <dl className="mt-2.5 divide-y divide-white/[0.05] font-mono text-[11px]">
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="shrink-0 text-zinc-500">Provider</dt>
                    <dd className="truncate uppercase text-zinc-200">
                      {analytics?.aiStatus.primaryProvider ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="shrink-0 text-zinc-500">Modèle</dt>
                    <dd className="truncate text-zinc-200">
                      {analytics?.aiStatus.activeModel ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">Outils / Quota</dt>
                    <dd className="text-zinc-200">
                      {analytics?.aiStatus.toolCount ?? 0} ·{" "}
                      {analytics?.aiStatus.rateLimitPerMin ?? 40} RPM
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">Ban Shield IP</dt>
                    <dd className="text-zinc-200">{banShieldRecords.length} empreinte(s)</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-zinc-500">Incidents IA</dt>
                    <dd className="text-zinc-200">
                      {moderation?.aiIncidents?.length ??
                        (moderation?.stats?.aiDangerCount ?? 0) +
                          (moderation?.stats?.aiWarningCount ?? 0) +
                          (moderation?.stats?.aiAttentionCount ?? 0)}{" "}
                      total
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="nx-admin-expert-pane rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                    Écarts Config ({diffs.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate("features")}
                    className="font-mono text-[10px] text-primary hover:underline"
                  >
                    Matrice →
                  </button>
                </div>

                {diffs.length > 0 ? (
                  <ul className="mt-2 divide-y divide-white/[0.05]">
                    {diffs.slice(0, 10).map((d) => (
                      <li key={d.key} className="flex items-center justify-between gap-2 py-1.5">
                        <div className="min-w-0">
                          <p className="truncate text-[11px] text-zinc-200">
                            <span className="mr-1 font-mono text-[10px] text-primary">{d.id}</span>
                            {d.title}
                          </p>
                          <p className="truncate font-mono text-[10px] text-zinc-500">
                            {String(d.defaultValue)} → {String(d.currentValue)}
                          </p>
                        </div>
                        {isFounder ? (
                          <button
                            type="button"
                            title="Restaurer valeur par défaut"
                            onClick={() => onRevertFeature(d.key, d.defaultValue)}
                            className="grid h-6 w-6 shrink-0 place-items-center rounded text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 font-mono text-[11px] text-zinc-500">
                    Les 300 réglages sont alignés sur leurs valeurs par défaut.
                  </p>
                )}
              </div>
            </>
          ) : tab === "member" ? (
            <>
              <div className="nx-admin-expert-pane rounded-lg p-2.5">
                <label className="block font-mono text-[10px] text-zinc-500 uppercase">
                  Cible Inspecteur ({users.length})
                  <select
                    value={activeUser?.discordId ?? ""}
                    onChange={(e) => onSelectUser(e.target.value || null)}
                    className="mt-1.5 h-8 w-full rounded border border-white/[0.1] bg-[#060609] px-2 font-mono text-[11px] text-white focus:border-primary focus:outline-none"
                  >
                    {users.length === 0 ? <option value="">Aucun membre</option> : null}
                    {users.map((u) => (
                      <option key={u.discordId} value={u.discordId}>
                        {u.username} ({roleLabel(u.role)}) {u.isBanned ? "[BAN]" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {activeUser ? (
                <>
                  <div className="nx-admin-expert-pane space-y-3 rounded-lg p-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/[0.08] font-semibold text-white">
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
                        <p className="truncate font-mono text-[10px] text-zinc-500">
                          {activeUser.discordId}
                        </p>
                      </div>
                    </div>

                    <dl className="divide-y divide-white/[0.05] font-mono text-[11px]">
                      <div className="flex justify-between py-1.5">
                        <dt className="text-zinc-500">Rôle RBAC</dt>
                        <dd className="text-zinc-200">{roleLabel(activeUser.role)}</dd>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <dt className="text-zinc-500">Statut</dt>
                        <dd className={activeUser.isBanned ? "text-red-400" : "text-emerald-400"}>
                          {activeUser.isBanned ? "SUSPENDU" : "ACTIF"}
                        </dd>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <dt className="text-zinc-500">Dernière visite</dt>
                        <dd className="text-zinc-200">{formatRelative(activeUser.lastLoginAt)}</dd>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <dt className="text-zinc-500">Âge Discord</dt>
                        <dd className="text-zinc-200">
                          {snowflake?.valid && snowflake.ageDays !== null
                            ? `${formatNum(snowflake.ageDays)} j`
                            : formatDate(activeUser.discordCreatedAt)}
                        </dd>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <dt className="text-zinc-500">Activité</dt>
                        <dd className="text-zinc-200">
                          {activeUser.profilesCount}p · {activeUser.historyCount}ép ·{" "}
                          {activeUser.watchListCount}l
                        </dd>
                      </div>
                      {selectedDetails?.settings ? (
                        <div className="flex justify-between py-1.5">
                          <dt className="text-zinc-500">Préférences</dt>
                          <dd className="text-zinc-200">
                            {selectedDetails.settings.preferred_language ?? "VOSTFR"} ·{" "}
                            {selectedDetails.settings.theme ?? "violet"}
                          </dd>
                        </div>
                      ) : null}
                    </dl>

                    {!isProtectedUser ? (
                      <div className="space-y-1.5 pt-1">
                        <div className="grid grid-cols-2 gap-1.5">
                          {activeUser.isBanned ? (
                            <button
                              type="button"
                              onClick={() => onUnbanUser(activeUser.discordId)}
                              className="col-span-2 inline-flex h-7 items-center justify-center gap-1.5 rounded bg-emerald-500/20 font-mono text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                            >
                              <Undo2 className="h-3 w-3" />
                              <span>LEVER SUSPENSION</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onRequestBan(activeUser)}
                                className="inline-flex h-7 items-center justify-center gap-1 rounded bg-red-500/20 font-mono text-[11px] font-semibold text-red-300 hover:bg-red-500/30"
                              >
                                <Ban className="h-3 w-3" />
                                <span>SUSPENDRE</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestKick(activeUser)}
                                className="inline-flex h-7 items-center justify-center gap-1 rounded border border-white/[0.12] font-mono text-[11px] text-zinc-200 hover:bg-white/[0.06]"
                              >
                                <DoorOpen className="h-3 w-3" />
                                <span>KICK</span>
                              </button>
                            </>
                          )}
                        </div>

                        {isFounder ? (
                          <div className="flex items-center justify-between gap-1.5 rounded border border-white/[0.08] bg-[#060609] px-2 py-1 font-mono text-[10px]">
                            <span className="text-zinc-500">PROMOUVOIR :</span>
                            {(["user", "staff", "founder"] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                disabled={activeUser.role === r}
                                onClick={() => onRequestRole(activeUser, r)}
                                className={`rounded px-1.5 py-0.5 uppercase ${
                                  activeUser.role === r
                                    ? "bg-primary/25 font-semibold text-primary"
                                    : "text-zinc-400 hover:text-white"
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 rounded bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] text-zinc-400">
                        <Shield className="h-3 w-3 text-primary" />
                        <span>Compte protégé par la hiérarchie RBAC</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectUser(activeUser.discordId);
                        onNavigate("users");
                      }}
                      className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded border border-white/[0.1] font-mono text-[10px] text-zinc-300 hover:border-white/25 hover:text-white"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>OUVRIR FICHE COMPLÈTE</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="nx-admin-expert-pane rounded-lg p-6 text-center font-mono text-[11px] text-zinc-500">
                  Sélectionnez un membre pour inspecter ses métadonnées.
                </div>
              )}
            </>
          ) : (
            <div className="space-y-1.5">
              <p className="px-1 font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                Exécution Batch &amp; Exports Forensiques
              </p>
              {macros.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={m.onClick}
                    className="nx-admin-expert-pane flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left transition-colors hover:border-white/20 hover:bg-[#101018]"
                  >
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded bg-primary/15 text-primary">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-100">{m.label}</p>
                      <p className="mt-0.5 text-[10px] text-zinc-500">{m.sub}</p>
                    </div>
                  </button>
                );
              })}

              <div className="pt-2">
                <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 font-mono text-[10px] text-zinc-500">
                  <p className="flex items-center gap-1 font-semibold text-zinc-300">
                    <Zap className="h-3 w-3 text-amber-300" />
                    <span>Raccourcis Clavier NOC</span>
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    <li className="flex justify-between">
                      <span>Changer Mode</span>
                      <kbd className="text-zinc-300">Alt + M</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Palette 300 fonctions</span>
                      <kbd className="text-zinc-300">⌘ / Ctrl + K</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Console &amp; CLI</span>
                      <kbd className="text-zinc-300">Alt + C</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Inspecteur latéral</span>
                      <kbd className="text-zinc-300">Alt + I</kbd>
                    </li>
                    <li className="flex justify-between">
                      <span>Espaces 01 → 10</span>
                      <kbd className="text-zinc-300">Alt + 1..0</kbd>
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
