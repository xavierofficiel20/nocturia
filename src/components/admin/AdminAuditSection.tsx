import { useMemo, useState } from "react";
import {
  Activity,
  Copy,
  Download,
  FileClock,
  GitCompare,
  Hash,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  SITE_LOG_CATEGORIES,
  decodeDiscordSnowflake,
  diffFeatureConfigs,
  type AdminFeatureValue,
} from "@/lib/admin-features";
import {
  formatDate,
  type AuditEntry,
  type AuditSeverity,
  type SiteActivityLogEntry,
  type SiteLogCategory,
  type SiteLogLevel,
} from "./admin-types";

interface AdminAuditSectionProps {
  audit: AuditEntry[];
  siteLogs: SiteActivityLogEntry[];
  siteLogsSource?: "supabase" | "memory";
  featureValues: Record<string, AdminFeatureValue>;
  isFounder: boolean;
  initialSubTab?: "log" | "site_logs" | "diff" | "snowflake";
  onClearAudit: () => void;
  onExportAuditJson: () => void;
  onExportAuditCsv: () => void;
  onRefreshSiteLogs: () => void;
  onClearSiteLogs: () => void;
  onExportSiteLogsJson: () => void;
  onExportSiteLogsCsv: () => void;
  onExportConfigJson: () => void;
  onCopyConfigJson: () => void;
  onImportConfigPatch: (patch: Record<string, unknown>) => Promise<void>;
  onRevertFeature: (key: string, defaultValue: AdminFeatureValue) => void;
}

export function AdminAuditSection({
  audit,
  siteLogs,
  siteLogsSource = "memory",
  featureValues,
  isFounder,
  initialSubTab = "log",
  onClearAudit,
  onExportAuditJson,
  onExportAuditCsv,
  onRefreshSiteLogs,
  onClearSiteLogs,
  onExportSiteLogsJson,
  onExportSiteLogsCsv,
  onExportConfigJson,
  onCopyConfigJson,
  onImportConfigPatch,
  onRevertFeature,
}: AdminAuditSectionProps) {
  const [subTab, setSubTab] = useState<"log" | "site_logs" | "diff" | "snowflake">(initialSubTab);
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState<AuditSeverity | "all">("all");
  const [siteQuery, setSiteQuery] = useState("");
  const [siteCategory, setSiteCategory] = useState<SiteLogCategory | "all">("all");
  const [siteLevel, setSiteLevel] = useState<SiteLogLevel | "all">("all");
  const [snowflakeInput, setSnowflakeInput] = useState("1409981197043372164");
  const [importText, setImportText] = useState("");
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const filteredAudit = useMemo(() => {
    const q = query.trim().toLowerCase();
    return audit.filter((entry) => {
      if (severity !== "all" && entry.severity !== severity) return false;
      if (q) {
        const hay =
          `${entry.actorName} ${entry.actorId} ${entry.action} ${entry.target ?? ""} ${entry.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [audit, query, severity]);

  const filteredSiteLogs = useMemo(() => {
    const q = siteQuery.trim().toLowerCase();
    return siteLogs.filter((entry) => {
      if (siteCategory !== "all" && entry.category !== siteCategory) return false;
      if (siteLevel !== "all" && entry.level !== siteLevel) return false;
      if (q) {
        const hay =
          `${entry.eventType} ${entry.category} ${entry.username ?? ""} ${entry.userId ?? ""} ${entry.path ?? ""} ${entry.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [siteLogs, siteQuery, siteCategory, siteLevel]);

  const diffs = useMemo(() => diffFeatureConfigs(featureValues), [featureValues]);
  const decoded = useMemo(() => decodeDiscordSnowflake(snowflakeInput), [snowflakeInput]);

  const severityDot: Record<AuditSeverity, string> = {
    info: "bg-sky-400",
    success: "bg-emerald-400",
    warning: "bg-amber-400",
    error: "bg-red-500",
  };

  const handleImport = async () => {
    setImportStatus(null);
    try {
      const parsed = JSON.parse(importText);
      const patch =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed.values && typeof parsed.values === "object"
            ? parsed.values
            : parsed
          : null;
      if (!patch) {
        setImportStatus("JSON invalide : un objet clé/valeur est attendu.");
        return;
      }
      await onImportConfigPatch(patch);
      setImportText("");
      setImportStatus("Configuration importée et validée.");
    } catch {
      setImportStatus("Impossible de lire ce JSON. Vérifiez la syntaxe.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-white/[0.09] bg-[#101016] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSubTab("log")}
            className={
              subTab === "log"
                ? "inline-flex items-center gap-1.5 rounded-md bg-white/[0.1] px-3 py-1.5 font-semibold text-white"
                : "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-zinc-400 hover:text-zinc-200"
            }
          >
            <FileClock className="h-3.5 w-3.5" />
            <span>Journal d&apos;audit ({audit.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("site_logs")}
            className={
              subTab === "site_logs"
                ? "inline-flex items-center gap-1.5 rounded-md bg-white/[0.1] px-3 py-1.5 font-semibold text-white"
                : "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-zinc-400 hover:text-zinc-200"
            }
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Logs du site ({siteLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("diff")}
            className={
              subTab === "diff"
                ? "inline-flex items-center gap-1.5 rounded-md bg-white/[0.1] px-3 py-1.5 font-semibold text-white"
                : "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-zinc-400 hover:text-zinc-200"
            }
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span>Diff &amp; Snapshots ({diffs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("snowflake")}
            className={
              subTab === "snowflake"
                ? "inline-flex items-center gap-1.5 rounded-md bg-white/[0.1] px-3 py-1.5 font-semibold text-white"
                : "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-zinc-400 hover:text-zinc-200"
            }
          >
            <Hash className="h-3.5 w-3.5" />
            <span>Décodeur Snowflake</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === "site_logs" ? (
            <>
              <button
                type="button"
                onClick={onRefreshSiteLogs}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Actualiser
              </button>
              <button
                type="button"
                onClick={onExportSiteLogsJson}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
              >
                <Download className="h-3.5 w-3.5" /> Logs JSON
              </button>
              <button
                type="button"
                onClick={onExportSiteLogsCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
              >
                <Download className="h-3.5 w-3.5" /> Logs CSV
              </button>
              {isFounder ? (
                <button
                  type="button"
                  onClick={onClearSiteLogs}
                  disabled={!siteLogs.length}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-3 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Purger logs
                </button>
              ) : null}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onExportAuditJson}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
              >
                <Download className="h-3.5 w-3.5" /> Audit JSON
              </button>
              <button
                type="button"
                onClick={onExportAuditCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
              >
                <Download className="h-3.5 w-3.5" /> Audit CSV
              </button>
              {isFounder && subTab === "log" ? (
                <button
                  type="button"
                  onClick={onClearAudit}
                  disabled={!audit.length}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-3 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Purger
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>

      {subTab === "log" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-[#101016] p-3">
            <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0b0b10] px-3 py-1.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filtrer par opérateur, action, cible ou détail…"
                className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
            {(["all", "info", "success", "warning", "error"] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setSeverity(level)}
                className={
                  severity === level
                    ? "rounded-md bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-white"
                    : "rounded-md px-2.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                }
              >
                {level === "all"
                  ? "Tous"
                  : level === "info"
                    ? "Info"
                    : level === "success"
                      ? "Succès"
                      : level === "warning"
                        ? "Alerte"
                        : "Erreur"}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
            {filteredAudit.length > 0 ? (
              <ul className="divide-y divide-white/[0.06]">
                {filteredAudit.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col justify-between gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${severityDot[entry.severity]}`}
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-100">{entry.details}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {entry.actorName} ({entry.actorRole}) · {entry.action}
                          {entry.target ? ` · ${entry.target}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                      {formatDate(entry.at, true)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-14 text-center text-xs text-zinc-500">
                Aucune entrée d&apos;audit enregistrée pour ce filtre.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {subTab === "site_logs" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-[#101016] p-3">
            <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0b0b10] px-3 py-1.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <input
                value={siteQuery}
                onChange={(event) => setSiteQuery(event.target.value)}
                placeholder="Rechercher par utilisateur, route, type ou détail…"
                className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
            <select
              aria-label="Filtrer par catégorie de log"
              value={siteCategory}
              onChange={(event) => setSiteCategory(event.target.value as SiteLogCategory | "all")}
              className="h-8 rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2.5 text-xs text-zinc-200 focus:border-primary focus:outline-none"
            >
              <option value="all">Toutes catégories</option>
              {SITE_LOG_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
            {(["all", "info", "success", "warning", "error"] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setSiteLevel(level)}
                className={
                  siteLevel === level
                    ? "rounded-md bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-white"
                    : "rounded-md px-2.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                }
              >
                {level === "all"
                  ? "Tous"
                  : level === "info"
                    ? "Info"
                    : level === "success"
                      ? "Succès"
                      : level === "warning"
                        ? "Alerte"
                        : "Erreur"}
              </button>
            ))}
            <span className="ml-auto font-mono text-[11px] text-zinc-500">
              Source : {siteLogsSource === "supabase" ? "Supabase" : "Mémoire"}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
            {filteredSiteLogs.length > 0 ? (
              <ul className="divide-y divide-white/[0.06]">
                {filteredSiteLogs.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col justify-between gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${severityDot[entry.level]}`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                            {entry.category}
                          </span>
                          <p className="font-medium text-zinc-100">{entry.details}</p>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-zinc-500">
                          {entry.eventType}
                          {entry.username || entry.userId
                            ? ` · ${entry.username ?? entry.userId}`
                            : ""}
                          {entry.path ? ` · ${entry.method ?? "GET"} ${entry.path}` : ""}
                          {entry.statusCode ? ` · HTTP ${entry.statusCode}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                      {formatDate(entry.createdAt, true)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-14 text-center text-xs text-zinc-500">
                Aucune trace enregistrée pour ce filtre.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {subTab === "diff" ? (
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Différences par rapport aux valeurs d&apos;origine
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {diffs.length} réglage(s) modifié(s) sur les 300 fonctionnalités.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onCopyConfigJson}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 text-xs text-zinc-200 hover:border-white/20"
                >
                  <Copy className="h-3.5 w-3.5" /> Copier
                </button>
                <button
                  type="button"
                  onClick={onExportConfigJson}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 text-xs text-zinc-200 hover:border-white/20"
                >
                  <Download className="h-3.5 w-3.5" /> JSON
                </button>
              </div>
            </div>

            {diffs.length > 0 ? (
              <ul className="mt-4 divide-y divide-white/[0.06] text-xs">
                {diffs.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="font-medium text-zinc-200">
                        <span className="mr-1.5 font-mono text-zinc-500">{item.id}</span>
                        {item.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        {String(item.defaultValue)} →{" "}
                        <span className="text-primary">{String(item.currentValue)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRevertFeature(item.key, item.defaultValue)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.09] px-2 text-[11px] text-zinc-300 hover:border-white/20 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" /> Restaurer
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-12 text-center text-xs text-zinc-500">
                Tous les paramètres correspondent aux valeurs d&apos;usine.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <h3 className="text-sm font-semibold text-white">Importer un snapshot JSON</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Collez un export JSON pour appliquer un lot de réglages validés côté serveur.
            </p>
            <textarea
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder='{"overview_refresh_interval_sec": 30, "analytics_chart_mode": "bar"}'
              className="mt-3 min-h-36 w-full rounded-lg border border-white/[0.09] bg-[#0b0b10] p-3 font-mono text-xs text-zinc-200 focus:border-primary focus:outline-none"
            />
            {importStatus ? <p className="mt-2 text-xs text-zinc-300">{importStatus}</p> : null}
            <button
              type="button"
              disabled={!importText.trim()}
              onClick={() => void handleImport()}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" /> Appliquer le JSON
            </button>
          </section>
        </div>
      ) : null}

      {subTab === "snowflake" ? (
        <section className="max-w-2xl rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <h3 className="text-sm font-semibold text-white">
            Décodeur d&apos;identifiant Discord Snowflake
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Extrait la date exacte de création d&apos;un compte Discord, son âge en jours et ses
            bits internes.
          </p>
          <input
            value={snowflakeInput}
            onChange={(event) => setSnowflakeInput(event.target.value)}
            placeholder="Ex: 1409981197043372164"
            className="mt-4 h-10 w-full rounded-lg border border-white/[0.1] bg-[#0b0b10] px-3 font-mono text-sm text-white focus:border-primary focus:outline-none"
          />

          {decoded.valid ? (
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                <dt className="text-zinc-500">Créé le</dt>
                <dd className="mt-1 font-mono text-zinc-200">
                  {formatDate(decoded.createdAt, true)}
                </dd>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                <dt className="text-zinc-500">Âge du compte</dt>
                <dd className="mt-1 font-mono text-zinc-200">{decoded.ageDays} jours</dd>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                <dt className="text-zinc-500">Timestamp UNIX</dt>
                <dd className="mt-1 font-mono text-zinc-200">{decoded.timestampMs}</dd>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                <dt className="text-zinc-500">Worker ID</dt>
                <dd className="mt-1 font-mono text-zinc-200">{decoded.workerId}</dd>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                <dt className="text-zinc-500">Process ID</dt>
                <dd className="mt-1 font-mono text-zinc-200">{decoded.processId}</dd>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                <dt className="text-zinc-500">Incrément</dt>
                <dd className="mt-1 font-mono text-zinc-200">{decoded.increment}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-xs text-amber-300">
              Saisissez un identifiant Discord numérique valide (17 à 20 chiffres).
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
