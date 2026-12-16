import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Command, Search, Sliders, Users, X, Zap } from "lucide-react";
import {
  ADMIN_FEATURES,
  ADMIN_PRESETS,
  type AdminFeature,
  type AdminFeatureValue,
} from "@/lib/admin-features";
import {
  WORKSPACE_LABELS,
  type AdminUiMode,
  type AdminUserRow,
  type AdminWorkspaceId,
} from "./admin-types";

interface AdminCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  users: AdminUserRow[];
  featureValues: Record<string, AdminFeatureValue>;
  isFounder: boolean;
  uiMode?: AdminUiMode;
  onToggleUiMode?: () => void;
  onSelectWorkspace: (workspace: AdminWorkspaceId) => void;
  onSelectUser: (discordId: string) => void;
  onToggleFeature: (feature: AdminFeature) => void;
  onRunAction: (actionKind: string, label?: string) => void;
  onApplyPreset: (presetId: string) => void;
  onFocusFeature: (feature: AdminFeature) => void;
}

interface PaletteItem {
  id: string;
  group: "Navigation" | "Presets" | "Membres" | "300 Fonctionnalités";
  title: string;
  subtitle: string;
  badge?: string;
  disabled?: boolean;
  onSelect: () => void;
}

export function AdminCommandPalette({
  open,
  onClose,
  users,
  featureValues,
  isFounder,
  uiMode,
  onToggleUiMode,
  onSelectWorkspace,
  onSelectUser,
  onToggleFeature,
  onRunAction,
  onApplyPreset,
  onFocusFeature,
}: AdminCommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    setActiveIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const result: PaletteItem[] = [];

    if (
      onToggleUiMode &&
      (!q || "mode interface simplifié simple complet expert noc basculer".includes(q))
    ) {
      result.push({
        id: "action:toggle_ui_mode",
        group: "Navigation",
        title:
          uiMode === "simple"
            ? "Basculer vers l'interface Ultra-Complète (Poste NOC)"
            : "Basculer vers l'interface Ultra-Simplifiée (Essentiel)",
        subtitle: "Changer instantanément d'interface d'administration (Alt+M)",
        badge: "Alt+M",
        onSelect: () => {
          onToggleUiMode();
          onClose();
        },
      });
    }

    (Object.keys(WORKSPACE_LABELS) as AdminWorkspaceId[]).forEach((ws) => {
      const label = WORKSPACE_LABELS[ws];
      if (!q || label.toLowerCase().includes(q) || ws.includes(q)) {
        result.push({
          id: `nav:${ws}`,
          group: "Navigation",
          title: label,
          subtitle: `Ouvrir l'espace ${label}`,
          onSelect: () => {
            onSelectWorkspace(ws);
            onClose();
          },
        });
      }
    });

    if (
      !q ||
      "bot moderation analyse scan suspendre alerte".includes(q) ||
      "bot modération".includes(q)
    ) {
      result.push({
        id: "action:run_moderation_scan",
        group: "Navigation",
        title: "Lancer une analyse du bot de modération",
        subtitle: "Analyser tous les comptes et comportements suspects maintenant",
        badge: "Scanner",
        onSelect: () => {
          onRunAction("run_moderation_scan", "Analyse Bot Modération");
          onSelectWorkspace("moderation");
          onClose();
        },
      });
    }

    for (const preset of ADMIN_PRESETS) {
      const text = `${preset.label} ${preset.description} ${preset.id}`.toLowerCase();
      if (!q || text.includes(q)) {
        result.push({
          id: `preset:${preset.id}`,
          group: "Presets",
          title: `Preset · ${preset.label}`,
          subtitle: preset.description,
          badge: preset.tier === "founder" ? "Fondateur" : "Staff",
          disabled: preset.tier === "founder" && !isFounder,
          onSelect: () => {
            onApplyPreset(preset.id);
            onClose();
          },
        });
      }
    }

    if (q.length >= 2) {
      for (const user of users.slice(0, 200)) {
        if (user.username.toLowerCase().includes(q) || user.discordId.includes(q)) {
          result.push({
            id: `user:${user.discordId}`,
            group: "Membres",
            title: user.username,
            subtitle: `${user.discordId} · ${user.isBanned ? "Suspendu" : "Actif"}`,
            onSelect: () => {
              onSelectUser(user.discordId);
              onClose();
            },
          });
          if (result.filter((i) => i.group === "Membres").length >= 8) break;
        }
      }
    }

    const matchedFeatures = ADMIN_FEATURES.filter((feature) => {
      if (!q) return feature.kind === "action";
      const hay =
        `${feature.id} ${feature.title} ${feature.description} ${feature.key} ${feature.domain}`.toLowerCase();
      return hay.includes(q);
    }).slice(0, q ? 28 : 12);

    for (const feature of matchedFeatures) {
      const locked = feature.tier === "founder" && !isFounder;
      const currentVal = featureValues[feature.key] ?? feature.defaultValue;
      const stateBadge =
        feature.kind === "toggle"
          ? currentVal
            ? "Actif"
            : "Inactif"
          : feature.kind === "action"
            ? "Exécuter"
            : String(currentVal);

      result.push({
        id: `feat:${feature.id}`,
        group: "300 Fonctionnalités",
        title: `${feature.id} · ${feature.title}`,
        subtitle: feature.description,
        badge: locked ? "Fondateur" : stateBadge,
        disabled:
          locked &&
          feature.kind !== "select" &&
          feature.kind !== "text" &&
          feature.kind !== "number",
        onSelect: () => {
          if (feature.kind === "action" && feature.actionKind) {
            if (!locked) onRunAction(feature.actionKind, feature.title);
            onClose();
          } else if (feature.kind === "toggle" && !locked) {
            onToggleFeature(feature);
            onClose();
          } else {
            onFocusFeature(feature);
            onClose();
          }
        },
      });
    }

    return result;
  }, [
    query,
    users,
    featureValues,
    isFounder,
    uiMode,
    onToggleUiMode,
    onSelectWorkspace,
    onSelectUser,
    onToggleFeature,
    onRunAction,
    onApplyPreset,
    onFocusFeature,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (event.key === "Enter") {
        event.preventDefault();
        const selected = items[activeIndex];
        if (selected && !selected.disabled) selected.onSelect();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/75 px-4 pt-[10vh] backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes admin"
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-white/[0.12] bg-[#101016] shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher parmi les 300 fonctionnalités, membres, actions ou sections (ex: F042, CSV, maintenance)…"
            className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la palette"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              Aucun résultat pour « {query} ».
            </div>
          ) : (
            <ul className="space-y-0.5">
              {items.map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={item.disabled}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        if (!item.disabled) item.onSelect();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        active
                          ? "bg-white/[0.08] text-white"
                          : "text-zinc-300 hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {item.group === "Navigation" ? (
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                        ) : item.group === "Presets" ? (
                          <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        ) : item.group === "Membres" ? (
                          <Users className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                        ) : (
                          <Sliders className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium">{item.title}</p>
                          <p className="truncate text-[11px] text-zinc-500">{item.subtitle}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.badge ? (
                          <span className="font-mono text-[11px] text-zinc-400">{item.badge}</span>
                        ) : null}
                        <span className="text-[10px] tracking-wider text-zinc-600 uppercase">
                          {item.group === "300 Fonctionnalités" ? "Fonction" : item.group}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] bg-white/[0.02] px-4 py-2 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            <Command className="h-3 w-3" />
            <span>↑↓ naviguer · Entrée exécuter · Échap fermer</span>
          </span>
          <span className="font-mono tabular-nums">{items.length} résultats</span>
        </div>
      </section>
    </div>
  );
}
