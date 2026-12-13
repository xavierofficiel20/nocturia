import { ArrowLeft, ArrowRight, Check, Plus, RotateCcw, X } from "lucide-react";
import {
  DEFAULT_NAVBAR_ITEMS,
  MAX_NAVBAR_ITEMS,
  NAVBAR_CATALOG,
  resolveNavbarLinks,
  type NavbarCatalogItem,
} from "@/lib/navbar-preferences";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

const GROUPS: {
  id: NavbarCatalogItem["group"];
  title: string;
  hint: string;
}[] = [
  {
    id: "pages",
    title: "Pages principales",
    hint: "Les grandes rubriques de Nocturia.",
  },
  {
    id: "perso",
    title: "Espace personnel",
    hint: "Accès direct à l'assistant, ta liste, ton profil ou les réglages.",
  },
  {
    id: "atelier",
    title: "Raccourcis de l'Atelier",
    hint: "Ouvre directement un outil précis depuis la barre du haut.",
  },
];

export function NavbarCustomizer({ compact = false }: { compact?: boolean }) {
  const { preferences, toggleNavbarShortcut, moveNavbarShortcut, resetNavbarShortcuts } =
    useThemePreferences();

  const activeLinks = resolveNavbarLinks(preferences.navbarItems);
  const activeSet = new Set(preferences.navbarItems);
  const atLimit = activeLinks.length >= MAX_NAVBAR_ITEMS;
  const isDefault =
    preferences.navbarItems.length === DEFAULT_NAVBAR_ITEMS.length &&
    preferences.navbarItems.every((id, index) => id === DEFAULT_NAVBAR_ITEMS[index]);

  return (
    <div className="space-y-6">
      {/* Aperçu interactif de la barre active */}
      <div className="rounded-2xl border border-white/[0.09] bg-background/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Raccourcis affichés ({activeLinks.length}/{MAX_NAVBAR_ITEMS})
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Change l'ordre avec les flèches ou retire un raccourci en un clic.
            </p>
          </div>
          {!isDefault ? (
            <button
              type="button"
              onClick={resetNavbarShortcuts}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              Réinitialiser
            </button>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {activeLinks.map((item, index) => (
            <div
              key={item.id}
              className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/12 py-1 pl-3 pr-1.5 text-xs font-medium text-foreground"
            >
              <span className="mr-1">{item.label}</span>
              <button
                type="button"
                onClick={() => moveNavbarShortcut(item.id, "left")}
                disabled={index === 0}
                aria-label={`Déplacer ${item.label} à gauche`}
                className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.1] hover:text-foreground disabled:opacity-25"
              >
                <ArrowLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => moveNavbarShortcut(item.id, "right")}
                disabled={index === activeLinks.length - 1}
                aria-label={`Déplacer ${item.label} à droite`}
                className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.1] hover:text-foreground disabled:opacity-25"
              >
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => toggleNavbarShortcut(item.id)}
                disabled={activeLinks.length <= 1}
                aria-label={`Retirer ${item.label} de la barre`}
                className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/20 hover:text-destructive disabled:opacity-25"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>

        {atLimit ? (
          <p className="mt-3 text-[11px] text-amber-300/90">
            Limite de {MAX_NAVBAR_ITEMS} raccourcis atteinte. Retire un élément pour en ajouter un
            autre.
          </p>
        ) : null}
      </div>

      {/* Catalogue de raccourcis à activer/désactiver */}
      <div className="space-y-5">
        {GROUPS.map((group) => {
          const items = NAVBAR_CATALOG.filter((item) => item.group === group.id);
          return (
            <div key={group.id}>
              <div className="mb-2.5">
                <p className="text-sm font-semibold text-foreground">{group.title}</p>
                <p className="text-xs text-muted-foreground">{group.hint}</p>
              </div>
              <div className={cn("grid gap-2", compact ? "grid-cols-1" : "grid-cols-2")}>
                {items.map((item) => {
                  const active = activeSet.has(item.id);
                  const disabled = (!active && atLimit) || (active && activeLinks.length <= 1);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={disabled}
                      aria-pressed={active}
                      onClick={() => toggleNavbarShortcut(item.id)}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                        active
                          ? "border-primary/45 bg-primary/14 text-foreground"
                          : "border-white/[0.09] bg-background/50 text-foreground/85 hover:border-white/25 hover:bg-white/[0.04]",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold">{item.label}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {item.description}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-white/[0.12] bg-white/[0.04] text-muted-foreground",
                        )}
                      >
                        {active ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
