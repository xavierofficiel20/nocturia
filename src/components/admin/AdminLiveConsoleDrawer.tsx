import { useMemo, useState, type FormEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
} from "lucide-react";
import { ADMIN_FEATURES, type AdminFeatureValue } from "@/lib/admin-features";
import {
  WORKSPACE_LABELS,
  formatDate,
  formatNum,
  type AdminUserRow,
  type AdminWorkspaceId,
  type AuditEntry,
  type HealthPayload,
  type SiteActivityLogEntry,
  type SiteStatusState,
  type StatsPayload,
} from "./admin-types";

interface CliLine {
  id: string;
  ts: string;
  kind: "cmd" | "out" | "err" | "ok";
  text: string;
}

interface AdminLiveConsoleDrawerProps {
  open: boolean;
  expanded: boolean;
  onToggleOpen: () => void;
  onToggleExpanded: () => void;
  audit: AuditEntry[];
  siteLogs: SiteActivityLogEntry[];
  siteLogsSource: "supabase" | "memory";
  stats: StatsPayload | null;
  health: HealthPayload | null;
  users: AdminUserRow[];
  siteStatus: SiteStatusState;
  featureValues: Record<string, AdminFeatureValue>;
  isFounder: boolean;
  onRefreshLogs: () => void;
  onSelectWorkspace: (ws: AdminWorkspaceId) => void;
  onInspectUser: (discordId: string) => void;
  onRunAction: (actionKind: string, label?: string) => void;
  onUpdateFeature: (key: string, value: AdminFeatureValue) => void;
  onApplyPreset: (presetId: string) => void;
  onSwitchToSimpleMode: () => void;
}

export function AdminLiveConsoleDrawer({
  open,
  expanded,
  onToggleOpen,
  onToggleExpanded,
  audit,
  siteLogs,
  siteLogsSource,
  stats,
  health,
  users,
  siteStatus,
  featureValues,
  isFounder,
  onRefreshLogs,
  onSelectWorkspace,
  onInspectUser,
  onRunAction,
  onUpdateFeature,
  onApplyPreset,
  onSwitchToSimpleMode,
}: AdminLiveConsoleDrawerProps) {
  const [tab, setTab] = useState<"unified" | "cli" | "audit" | "http">("unified");
  const [filterQuery, setFilterQuery] = useState("");
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [cliInput, setCliInput] = useState("");
  const [cliHistory, setCliHistory] = useState<CliLine[]>(() => [
    {
      id: "init-1",
      ts: new Date().toTimeString().slice(0, 8),
      kind: "ok",
      text: "Nocturia Admin CLI prête. Tapez 'help' pour afficher toutes les commandes temps réel.",
    },
  ]);

  const unifiedStream = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const auditRows = audit.map((a) => ({
      id: `aud-${a.id}`,
      at: a.at,
      ts: new Date(a.at).getTime() || 0,
      source: "AUDIT" as const,
      level: a.severity,
      actor: a.actorName,
      tag: a.action,
      message: a.details,
    }));
    const logRows = siteLogs.map((l) => ({
      id: `log-${l.id}`,
      at: l.createdAt,
      ts: new Date(l.createdAt).getTime() || 0,
      source: "HTTP" as const,
      level: l.level,
      actor: l.username ?? l.userId ?? "system",
      tag: l.path ? `${l.method ?? "GET"} ${l.path}` : l.eventType,
      message: l.details,
    }));

    return [...auditRows, ...logRows]
      .filter((row) => {
        if (onlyAlerts && row.level !== "warning" && row.level !== "error") return false;
        if (!q) return true;
        return `${row.source} ${row.actor} ${row.tag} ${row.message}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 120);
  }, [audit, siteLogs, filterQuery, onlyAlerts]);

  const pushCli = (kind: CliLine["kind"], text: string) => {
    setCliHistory((prev) => [
      ...prev.slice(-80),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ts: new Date().toTimeString().slice(0, 8),
        kind,
        text,
      },
    ]);
  };

  const executeCliCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    pushCli("cmd", `> ${trimmed}`);

    const parts = trimmed.split(/\s+/);
    const cmd = (parts[0] ?? "").toLowerCase();
    const arg1 = parts[1] ?? "";
    const rest = parts.slice(1).join(" ");

    switch (cmd) {
      case "help":
        pushCli(
          "out",
          [
            "Commandes disponibles :",
            "  status                   → Résumé télémétrique du serveur, BDD et membres",
            "  probe [all|anilist|db]   → Lancer une sonde réseau HTTP / PostgreSQL",
            "  bots                     → Exécuter l'escadron complet des 7 bots",
            "  scan                     → Lancer une analyse du bot de modération",
            "  whois <pseudo|discordId> → Rechercher et inspecter un membre",
            "  toggle <F001..F300>      → Inverser un interrupteur de la matrice 300 fonctions",
            "  preset <id>              → Appliquer un profil (production, high_security, eco…)",
            "  goto <workspace>         → Naviguer (command, overview, analytics, users, moderation, agents, health, site, features, audit)",
            "  lock | unlock            → Verrouiller ou rouvrir l'accès public (Fondateur)",
            "  export                   → Télécharger le pack diagnostic JSON complet",
            "  mode simple              → Basculer vers l'interface Ultra-Simplifiée",
            "  clear                    → Vider l'historique du terminal",
          ].join("\n"),
        );
        break;

      case "clear":
        setCliHistory([]);
        break;

      case "status": {
        const svcOk = health ? health.services.filter((s) => s.ok).length : 0;
        const svcTotal = health ? health.services.length : 0;
        pushCli(
          "ok",
          `MEMBRES=${formatNum(stats?.counts.users ?? users.length)} | ACTIFS_24H=${formatNum(stats?.counts.active24h)} | BANNIS=${formatNum(stats?.counts.banned)} | SERVICES=${svcOk}/${svcTotal} | BDD=${health?.database.ok ? `${health.database.latency}ms` : "OFF"} | SITE=${siteStatus.isLocked ? "LOCKED" : "OPEN"}`,
        );
        break;
      }

      case "probe": {
        const target = arg1.toLowerCase();
        if (!target || target === "all") {
          onRunAction("run_health", "Diagnostic complet API");
          pushCli("ok", "Sondes HTTP globales lancées.");
        } else if (target === "db" || target === "database") {
          onRunAction("probe_db");
          pushCli("ok", "Sonde PostgreSQL Supabase lancée.");
        } else if (target === "anilist") {
          onRunAction("probe_anilist");
          pushCli("ok", "Sonde AniList GraphQL lancée.");
        } else {
          onRunAction("run_health");
          pushCli("ok", `Sonde déclenchée (${target}).`);
        }
        break;
      }

      case "bots":
        onRunAction("run_all_bots");
        pushCli("ok", "Exécution des 7 bots de vérification démarrée.");
        break;

      case "scan":
        onRunAction("run_moderation_scan");
        pushCli("ok", "Analyse comportementale du bot de modération démarrée.");
        break;

      case "whois": {
        if (!rest) {
          pushCli("err", "Usage : whois <pseudo ou Discord ID>");
          break;
        }
        const needle = rest.toLowerCase();
        const found = users.find(
          (u) => u.username.toLowerCase().includes(needle) || u.discordId === rest,
        );
        if (!found) {
          pushCli("err", `Aucun membre trouvé pour '${rest}'.`);
        } else {
          onInspectUser(found.discordId);
          pushCli(
            "ok",
            `${found.username} (${found.discordId}) · Rôle=${found.role} · Statut=${found.isBanned ? "SUSPENDU" : "ACTIF"} · ${found.historyCount} ép. — Ouvert dans l'inspecteur.`,
          );
        }
        break;
      }

      case "toggle": {
        const code = arg1.toUpperCase();
        const feat = ADMIN_FEATURES.find(
          (f) => f.id.toUpperCase() === code || f.key.toLowerCase() === arg1.toLowerCase(),
        );
        if (!feat) {
          pushCli("err", `Fonction introuvable '${arg1}'. Exemple : toggle F001`);
        } else if (feat.kind !== "toggle") {
          pushCli("err", `${feat.id} (${feat.title}) est de type '${feat.kind}', pas un toggle.`);
        } else if (feat.tier === "founder" && !isFounder) {
          pushCli("err", `Accès refusé : ${feat.id} est réservé au Fondateur.`);
        } else {
          const cur = Boolean(featureValues[feat.key] ?? feat.defaultValue);
          onUpdateFeature(feat.key, !cur);
          pushCli("ok", `${feat.id} · ${feat.title} → ${!cur ? "ACTIVÉ" : "DÉSACTIVÉ"}`);
        }
        break;
      }

      case "preset": {
        if (!isFounder) {
          pushCli("err", "Seul un Fondateur peut appliquer un profil global.");
          break;
        }
        if (!arg1) {
          pushCli(
            "err",
            "Usage : preset <production|high_security|strict_moderation|eco|maintenance|defaults>",
          );
          break;
        }
        onApplyPreset(arg1);
        pushCli("ok", `Profil '${arg1}' transmis au serveur.`);
        break;
      }

      case "goto": {
        const ws = arg1.toLowerCase() as AdminWorkspaceId;
        if (ws in WORKSPACE_LABELS) {
          onSelectWorkspace(ws);
          pushCli("ok", `Navigation vers [${WORKSPACE_LABELS[ws]}].`);
        } else {
          pushCli(
            "err",
            `Espace inconnu '${arg1}'. Valeurs : ${Object.keys(WORKSPACE_LABELS).join(", ")}`,
          );
        }
        break;
      }

      case "lock":
        if (!isFounder) {
          pushCli("err", "Action réservée au Fondateur.");
        } else {
          onRunAction("lock_site");
          pushCli("ok", "Verrouillage public activé.");
        }
        break;

      case "unlock":
        if (!isFounder) {
          pushCli("err", "Action réservée au Fondateur.");
        } else {
          onRunAction("unlock_site");
          pushCli("ok", "Site rouvert au public.");
        }
        break;

      case "export":
        onRunAction("export_full_bundle");
        pushCli("ok", "Téléchargement du bundle diagnostic JSON lancé.");
        break;

      case "mode":
        if (arg1.toLowerCase() === "simple") {
          onSwitchToSimpleMode();
        } else {
          pushCli("out", "Mode actuel : ULTRA-COMPLET. Tapez 'mode simple' pour basculer.");
        }
        break;

      default:
        pushCli("err", `Commande inconnue '${cmd}'. Tapez 'help' pour la liste.`);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    executeCliCommand(cliInput);
    setCliInput("");
  };

  const levelColor = (lvl: string) => {
    if (lvl === "error") return "text-red-400";
    if (lvl === "warning") return "text-amber-300";
    if (lvl === "success") return "text-emerald-400";
    return "text-sky-300";
  };

  return (
    <section
      aria-label="Console opérationnelle temps réel"
      data-testid="admin-live-console"
      className="sticky bottom-0 z-20 shrink-0 border-t border-white/[0.1] bg-[#07070b]/98 backdrop-blur-md"
    >
      {/* Barre de contrôle de la console */}
      <div className="flex h-9 items-center justify-between gap-2 px-3 font-mono text-[11px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            id="admin-console-toggle-btn"
            type="button"
            onClick={onToggleOpen}
            className="inline-flex items-center gap-1.5 rounded px-2 py-1 font-semibold text-zinc-200 hover:bg-white/[0.06]"
          >
            <Terminal className="h-3.5 w-3.5 text-primary" />
            <span>CONSOLE NOC</span>
            {open ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          </button>

          <div className="hidden items-center gap-1 sm:flex">
            {(
              [
                ["unified", `FLUX (${audit.length + siteLogs.length})`],
                ["cli", "TERMINAL CLI >_"],
                ["audit", `AUDIT (${audit.length})`],
                ["http", `HTTP/${siteLogsSource.toUpperCase()} (${siteLogs.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (!open) onToggleOpen();
                }}
                className={`rounded px-2 py-0.5 text-[10px] transition-colors ${
                  open && tab === id
                    ? "bg-white/[0.12] font-semibold text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {open && tab !== "cli" ? (
            <>
              <div className="hidden items-center gap-1 rounded border border-white/[0.09] bg-[#0b0b10] px-2 py-0.5 md:flex">
                <Search className="h-3 w-3 text-zinc-500" />
                <input
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filtrer flux…"
                  className="w-28 bg-transparent text-[10px] text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlyAlerts((v) => !v)}
                className={`rounded border px-2 py-0.5 text-[10px] ${
                  onlyAlerts
                    ? "border-amber-400/50 bg-amber-400/15 text-amber-300"
                    : "border-white/[0.09] text-zinc-500 hover:text-zinc-300"
                }`}
              >
                WARN/ERR
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={onRefreshLogs}
            title="Rafraîchir les journaux"
            aria-label="Rafraîchir les journaux"
            className="grid h-6 w-6 place-items-center rounded text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <RefreshCw className="h-3 w-3" />
          </button>

          {open ? (
            <button
              type="button"
              onClick={onToggleExpanded}
              title={expanded ? "Réduire la hauteur" : "Agrandir la console"}
              aria-label={expanded ? "Réduire la hauteur" : "Agrandir la console"}
              className="grid h-6 w-6 place-items-center rounded text-zinc-400 hover:bg-white/[0.06] hover:text-white"
            >
              {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          ) : null}
        </div>
      </div>

      {/* Corps de la console */}
      {open ? (
        <div
          className={`border-t border-white/[0.07] ${
            expanded ? "h-[340px]" : "h-[196px]"
          } flex flex-col`}
        >
          {tab === "cli" ? (
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.06] bg-white/[0.015] px-3 py-1.5 font-mono text-[10px]">
                <span className="text-zinc-500">MACROS CLI :</span>
                {["status", "probe all", "bots", "scan", "export", "help"].map((macro) => (
                  <button
                    key={macro}
                    type="button"
                    onClick={() => executeCliCommand(macro)}
                    className="rounded border border-white/[0.1] bg-[#0c0c12] px-1.5 py-0.5 text-zinc-300 hover:border-primary/50 hover:text-primary"
                  >
                    {macro}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCliHistory([])}
                  className="ml-auto inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-300"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                  <span>clear</span>
                </button>
              </div>

              <div className="nx-admin-scrollbar flex-1 space-y-1 overflow-y-auto px-3 py-2 font-mono text-[11px]">
                {cliHistory.map((line) => (
                  <pre
                    key={line.id}
                    className={`whitespace-pre-wrap break-words leading-relaxed ${
                      line.kind === "cmd"
                        ? "font-semibold text-white"
                        : line.kind === "err"
                          ? "text-red-400"
                          : line.kind === "ok"
                            ? "text-emerald-400"
                            : "text-zinc-300"
                    }`}
                  >
                    <span className="mr-2 text-zinc-600">[{line.ts}]</span>
                    {line.text}
                  </pre>
                ))}
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-2 border-t border-white/[0.08] bg-[#050508] px-3 py-1.5 font-mono text-xs"
              >
                <span className="font-semibold text-primary">nocturia@noc:~$</span>
                <input
                  id="admin-cli-input"
                  value={cliInput}
                  onChange={(e) => setCliInput(e.target.value)}
                  placeholder="Entrez une commande (status, probe all, whois Kirito, toggle F001, help)…"
                  className="w-full bg-transparent text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </form>
            </div>
          ) : tab === "unified" ? (
            <div className="nx-admin-scrollbar flex-1 divide-y divide-white/[0.04] overflow-y-auto px-3 font-mono text-[11px]">
              {unifiedStream.length > 0 ? (
                unifiedStream.map((item) => (
                  <div key={item.id} className="flex items-baseline gap-2.5 py-1.5">
                    <span className="shrink-0 text-[10px] tabular-nums text-zinc-600">
                      {formatDate(item.at, true)}
                    </span>
                    <span
                      className={`w-11 shrink-0 text-[10px] font-semibold ${
                        item.source === "AUDIT" ? "text-primary" : "text-sky-400"
                      }`}
                    >
                      [{item.source}]
                    </span>
                    <span
                      className={`w-14 shrink-0 text-[10px] uppercase ${levelColor(item.level)}`}
                    >
                      {item.level}
                    </span>
                    <span className="shrink-0 text-zinc-400">{item.actor}</span>
                    <span className="shrink-0 text-zinc-500">{item.tag}</span>
                    <span className="min-w-0 truncate text-zinc-200">{item.message}</span>
                  </div>
                ))
              ) : (
                <div className="grid h-full place-items-center text-xs text-zinc-600">
                  Aucune entrée dans le flux temps réel.
                </div>
              )}
            </div>
          ) : tab === "audit" ? (
            <div className="nx-admin-scrollbar flex-1 divide-y divide-white/[0.04] overflow-y-auto px-3 font-mono text-[11px]">
              {audit.length > 0 ? (
                audit.map((a) => (
                  <div key={a.id} className="flex items-baseline gap-2.5 py-1.5">
                    <span className="shrink-0 text-[10px] text-zinc-600">
                      {formatDate(a.at, true)}
                    </span>
                    <span
                      className={`w-16 shrink-0 text-[10px] uppercase ${levelColor(a.severity)}`}
                    >
                      {a.severity}
                    </span>
                    <span className="shrink-0 font-semibold text-zinc-300">{a.actorName}</span>
                    <span className="shrink-0 text-primary">{a.action}</span>
                    <span className="min-w-0 truncate text-zinc-200">{a.details}</span>
                  </div>
                ))
              ) : (
                <div className="grid h-full place-items-center text-xs text-zinc-600">
                  Journal d&apos;audit vide.
                </div>
              )}
            </div>
          ) : (
            <div className="nx-admin-scrollbar flex-1 divide-y divide-white/[0.04] overflow-y-auto px-3 font-mono text-[11px]">
              {siteLogs.length > 0 ? (
                siteLogs.map((l) => (
                  <div key={l.id} className="flex items-baseline gap-2.5 py-1.5">
                    <span className="shrink-0 text-[10px] text-zinc-600">
                      {formatDate(l.createdAt, true)}
                    </span>
                    <span className={`w-14 shrink-0 text-[10px] uppercase ${levelColor(l.level)}`}>
                      {l.statusCode ?? l.level}
                    </span>
                    <span className="shrink-0 text-sky-300">{l.category}</span>
                    <span className="shrink-0 text-zinc-400">
                      {l.path ? `${l.method ?? "GET"} ${l.path}` : l.eventType}
                    </span>
                    <span className="min-w-0 truncate text-zinc-200">{l.details}</span>
                  </div>
                ))
              ) : (
                <div className="grid h-full place-items-center text-xs text-zinc-600">
                  Aucun log HTTP enregistré.
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
