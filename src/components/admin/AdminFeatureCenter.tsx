import { useMemo, useState } from "react";
import { Check, Loader2, Play, RotateCcw, Search, Sliders, X, Zap } from "lucide-react";
import {
  ADMIN_DOMAINS,
  ADMIN_FEATURES,
  ADMIN_PRESETS,
  filterAdminFeatures,
  type AdminDomainId,
  type AdminFeature,
  type AdminFeatureKind,
  type AdminFeatureValue,
} from "@/lib/admin-features";
import { BufferedNumberInput, BufferedTextInput } from "./AdminBufferedInputs";

interface AdminFeatureCenterProps {
  featureValues: Record<string, AdminFeatureValue>;
  modifiedCount: number;
  activePreset: string;
  saveStatus?: "idle" | "saving" | "saved" | "error" | undefined;
  storage?: "supabase" | "memory" | undefined;
  storageError?: string | null | undefined;
  isFounder: boolean;
  focusedQuery?: string | undefined;
  onUpdateFeature: (key: string, value: AdminFeatureValue) => void;
  onApplyPreset: (presetId: string) => void;
  onRunAction: (actionKind: string, label?: string) => void;
}

export function AdminFeatureCenter({
  featureValues,
  modifiedCount,
  activePreset,
  saveStatus = "idle",
  storage = "memory",
  storageError,
  isFounder,
  focusedQuery,
  onUpdateFeature,
  onApplyPreset,
  onRunAction,
}: AdminFeatureCenterProps) {
  const [query, setQuery] = useState(focusedQuery ?? "");
  const [domain, setDomain] = useState<AdminDomainId | "all">("all");
  const [kind, setKind] = useState<AdminFeatureKind | "all">("all");
  const [modifiedOnly, setModifiedOnly] = useState(false);

  const showIds = featureValues["audit_show_feature_ids"] !== false;

  const filtered = useMemo(
    () =>
      filterAdminFeatures(ADMIN_FEATURES, {
        query,
        domain,
        kind,
        modifiedOnly,
        values: featureValues,
      }),
    [query, domain, kind, modifiedOnly, featureValues],
  );

  const domainCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const d of ADMIN_DOMAINS) {
      map[d.id] = ADMIN_FEATURES.filter((f) => f.domain === d.id).length;
    }
    return map;
  }, []);

  const renderControl = (feature: AdminFeature) => {
    const locked = feature.tier === "founder" && !isFounder;
    const currentValue = featureValues[feature.key] ?? feature.defaultValue;

    if (feature.kind === "action") {
      return (
        <button
          type="button"
          disabled={locked}
          onClick={() => feature.actionKind && onRunAction(feature.actionKind, feature.title)}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/15 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Play className="h-3 w-3" />
          <span>Exécuter</span>
        </button>
      );
    }

    if (feature.kind === "toggle") {
      const enabled = Boolean(currentValue);
      return (
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={feature.title}
          disabled={locked}
          onClick={() => onUpdateFeature(feature.key, !enabled)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            enabled ? "border-primary/60 bg-primary" : "border-white/[0.14] bg-white/[0.06]"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              enabled ? "translate-x-5" : "translate-x-1"
            }`}
          />
        </button>
      );
    }

    if (feature.kind === "select") {
      return (
        <select
          aria-label={feature.title}
          disabled={locked}
          value={String(currentValue)}
          onChange={(event) => onUpdateFeature(feature.key, event.target.value)}
          className="h-8 max-w-[190px] shrink-0 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-2.5 text-xs text-zinc-200 focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          {(feature.options ?? []).map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }

    if (feature.kind === "number") {
      return (
        <div className="flex shrink-0 items-center gap-1.5">
          <BufferedNumberInput
            aria-label={feature.title}
            disabled={locked}
            min={feature.min}
            max={feature.max}
            step={feature.step ?? 1}
            value={Number(currentValue)}
            onCommit={(num) => onUpdateFeature(feature.key, num)}
            className="h-8 w-24 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-2.5 text-right font-mono text-xs tabular-nums text-white focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          />
          {feature.unit ? (
            <span className="font-mono text-[11px] text-zinc-500">{feature.unit}</span>
          ) : null}
        </div>
      );
    }

    return (
      <BufferedTextInput
        aria-label={feature.title}
        disabled={locked}
        value={String(currentValue)}
        onCommit={(next) => onUpdateFeature(feature.key, next)}
        className="h-8 w-52 shrink-0 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-2.5 text-xs text-white focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
      />
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Sliders className="h-4 w-4 text-primary" />
            <span>Centre de contrôle — {ADMIN_FEATURES.length} fonctionnalités</span>
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            12 domaines opérationnels × 25 contrôles réels ·{" "}
            <span className="font-mono tabular-nums text-zinc-300">{modifiedCount}</span> réglage(s)
            personnalisé(s) · profil actif :{" "}
            <span className="font-mono text-zinc-300">{activePreset}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium ${
              saveStatus === "error"
                ? "border-red-500/30 bg-red-500/10 text-red-300"
                : saveStatus === "saving"
                  ? "border-sky-400/30 bg-sky-400/10 text-sky-200"
                  : storage === "supabase"
                    ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                    : "border-amber-400/25 bg-amber-400/10 text-amber-200"
            }`}
            title={storageError ?? undefined}
          >
            {saveStatus === "saving" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Check className="h-3 w-3" />
            )}
            <span>
              {saveStatus === "saving"
                ? "Enregistrement…"
                : saveStatus === "error"
                  ? "Erreur sauvegarde"
                  : storage === "supabase"
                    ? "Persisté sur Supabase"
                    : "Mémoire serveur active"}
            </span>
          </span>

          {isFounder ? (
            <button
              type="button"
              onClick={() => onApplyPreset("defaults")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-300 hover:border-white/20 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Réinitialiser les 300 réglages</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Presets opérationnels en un clic */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
          <Zap className="h-3.5 w-3.5 text-amber-300" />
          <span>Profils opérationnels rapides</span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {ADMIN_PRESETS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={!isFounder}
                onClick={() => onApplyPreset(preset.id)}
                className={`rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  isActive
                    ? "border-primary/50 bg-primary/[0.1]"
                    : "border-white/[0.08] bg-[#0c0c11] hover:border-white/20"
                }`}
              >
                <p className="text-xs font-semibold text-white">{preset.label}</p>
                <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filtres de recherche + Type + Modifiés */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#101016] p-3">
        <div className="flex min-w-[230px] flex-1 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0b0b10] px-3 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrer les 300 fonctionnalités par code (F001–F300), nom ou mot-clé…"
            className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Effacer le filtre"
              className="text-zinc-500 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <select
          aria-label="Filtrer par type de contrôle"
          value={kind}
          onChange={(event) => setKind(event.target.value as AdminFeatureKind | "all")}
          className="h-8 rounded-lg border border-white/[0.09] bg-[#0b0b10] px-2.5 text-xs text-zinc-200 focus:outline-none"
        >
          <option value="all">Tous les types</option>
          <option value="toggle">Interrupteurs</option>
          <option value="select">Sélecteurs</option>
          <option value="number">Valeurs numériques</option>
          <option value="text">Textes &amp; modèles</option>
          <option value="action">Actions directes</option>
        </select>

        <button
          type="button"
          onClick={() => setModifiedOnly((v) => !v)}
          className={
            modifiedOnly
              ? "h-8 rounded-lg border border-primary/40 bg-primary/15 px-3 text-xs font-semibold text-primary"
              : "h-8 rounded-lg border border-white/[0.09] bg-[#0b0b10] px-3 text-xs text-zinc-300 hover:border-white/20"
          }
        >
          Modifiés uniquement ({modifiedCount})
        </button>

        <span className="ml-auto font-mono text-[11px] tabular-nums text-zinc-500">
          {filtered.length} / {ADMIN_FEATURES.length}
        </span>
      </div>

      {/* Navigation des 12 domaines */}
      <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.08] pb-2">
        <button
          type="button"
          onClick={() => setDomain("all")}
          className={
            domain === "all"
              ? "rounded-md bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-white"
              : "rounded-md px-2.5 py-1.5 text-xs text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-zinc-200"
          }
        >
          Tous{" "}
          <span className="ml-1 font-mono text-[10px] text-zinc-500">{ADMIN_FEATURES.length}</span>
        </button>
        {ADMIN_DOMAINS.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDomain(d.id)}
            className={
              domain === d.id
                ? "rounded-md bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-white"
                : "rounded-md px-2.5 py-1.5 text-xs text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-zinc-200"
            }
          >
            {d.shortLabel}{" "}
            <span className="ml-0.5 font-mono text-[10px] text-zinc-500">{domainCounts[d.id]}</span>
          </button>
        ))}
      </div>

      {/* Liste des fonctionnalités filtrées */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101016]">
        {filtered.length > 0 ? (
          <ul className="divide-y divide-white/[0.06]">
            {filtered.map((feature) => {
              const currentValue = featureValues[feature.key] ?? feature.defaultValue;
              const isModified = feature.kind !== "action" && currentValue !== feature.defaultValue;
              return (
                <li
                  key={feature.id}
                  className="flex flex-col justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {showIds ? (
                        <span className="font-mono text-[11px] font-semibold text-zinc-500">
                          {feature.id}
                        </span>
                      ) : null}
                      <p className="text-[13px] font-medium text-zinc-100">{feature.title}</p>
                      {isModified ? (
                        <span className="font-mono text-[10px] font-semibold text-primary">
                          Modifié
                        </span>
                      ) : null}
                      {feature.tier === "founder" ? (
                        <span className="font-mono text-[10px] text-amber-300/80">Fondateur</span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">{feature.description}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    {isModified && (feature.tier !== "founder" || isFounder) ? (
                      <button
                        type="button"
                        title="Restaurer la valeur par défaut"
                        onClick={() => onUpdateFeature(feature.key, feature.defaultValue)}
                        className="grid h-7 w-7 place-items-center rounded-md text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    ) : null}
                    {renderControl(feature)}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="py-14 text-center text-xs text-zinc-500">
            Aucune fonctionnalité ne correspond à vos critères de recherche.
          </div>
        )}
      </div>
    </div>
  );
}
