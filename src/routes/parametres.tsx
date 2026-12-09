import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  LayoutDashboard,
  MonitorPlay,
  Palette,
  RotateCcw,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/nocturia/PageHeader";
import {
  HOME_BLOCK_LABELS,
  THEMES,
  useThemePreferences,
  type DefaultLanguage,
  type GlassBlur,
  type GridDensity,
  type HomeBlockId,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/parametres")({
  head: () => ({
    meta: [
      { title: "Paramètres — Nocturia" },
      {
        name: "description",
        content: "Réglages d'apparence, d'accueil et de lecture de Nocturia.",
      },
      { property: "og:title", content: "Paramètres — Nocturia" },
      {
        property: "og:description",
        content: "Thème, glassmorphism, blocs d'accueil et préférences de lecture.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Parametres,
});

const BLUR_OPTIONS: { value: GlassBlur; label: string; hint: string }[] = [
  { value: "light", label: "Léger", hint: "Plus de clarté" },
  { value: "normal", label: "Normal", hint: "Équilibré" },
  { value: "intense", label: "Intense", hint: "Plus immersif" },
];

const RADIUS_OPTIONS: {
  value: "square" | "rounded" | "very-rounded";
  label: string;
  hint: string;
}[] = [
  { value: "square", label: "Carré", hint: "Angles nets" },
  { value: "rounded", label: "Arrondi", hint: "Standard Nocturia" },
  { value: "very-rounded", label: "Très arrondi", hint: "Formes douces" },
];

const DENSITY_OPTIONS: { value: GridDensity; label: string; hint: string }[] = [
  { value: "compact", label: "Compact", hint: "Plus d'animés" },
  { value: "normal", label: "Normal", hint: "Équilibré" },
  { value: "large", label: "Large", hint: "Plus grand" },
];

const BLOCK_ICONS: Record<HomeBlockId, LucideIcon> = {
  featured: Sparkles,
  resume: MonitorPlay,
  forYou: Sparkles,
  trending: LayoutDashboard,
  season: Sparkles,
  popular: Sparkles,
  top: Sparkles,
};

function SettingSection({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; hint: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-bold">{label}</legend>
      <div className="glass grid gap-2 rounded-2xl p-1.5 sm:grid-cols-3">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={cn(
                "rounded-xl px-3 py-3 text-left transition",
                active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent",
              )}
            >
              <span className="block text-sm font-bold">{option.label}</span>
              <span
                className={cn(
                  "mt-0.5 block text-[11px]",
                  active ? "text-primary-foreground/75" : "text-muted-foreground",
                )}
              >
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-5 rounded-2xl border border-line bg-surface/65 p-4">
      <div className="min-w-0">
        <p className="text-sm font-bold">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={title} />
    </div>
  );
}

function Parametres() {
  const {
    preferences,
    setTheme,
    setCustomAccent,
    setGlassBlur,
    setCornerRadius,
    setGridDensity,
    setCinemaMode,
    setDefaultLanguage,
    setBackgroundTrailers,
    setMutedByDefault,
    toggleHomeBlock,
    moveHomeBlock,
    reorderHomeBlock,
    resetAll,
  } = useThemePreferences();
  const [draggedBlock, setDraggedBlock] = useState<HomeBlockId | null>(null);
  const [resetDone, setResetDone] = useState(false);

  const handleReset = () => {
    resetAll();
    setResetDone(true);
  };

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Studio de personnalisation" title="Paramètres">
        Chaque réglage s’applique immédiatement à Nocturia et reste enregistré sur cet appareil.
      </PageHeader>

      <div className="mx-auto max-w-6xl px-5 sm:px-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/55 px-4 py-3">
          <p className="text-xs text-muted-foreground">
            <span className="font-bold text-foreground">Aperçu en direct.</span> Les styles
            glassmorphism utilisent les variables CSS du thème actif.
          </p>
          <Link to="/" className="text-xs font-bold text-primary transition hover:text-foreground">
            Voir l'accueil
          </Link>
        </div>

        <Tabs defaultValue="appearance">
          <TabsList className="glass mb-8 grid h-auto w-full grid-cols-3 rounded-2xl p-1.5">
            <TabsTrigger
              value="appearance"
              className="rounded-xl px-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none"
            >
              Apparence
            </TabsTrigger>
            <TabsTrigger
              value="home"
              className="rounded-xl px-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none"
            >
              Accueil
            </TabsTrigger>
            <TabsTrigger
              value="playback"
              className="rounded-xl px-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none"
            >
              Lecture
            </TabsTrigger>
          </TabsList>

          <TabsContent value="appearance" className="space-y-5">
            <SettingSection
              icon={Palette}
              title="Thème et accentuation"
              description="Choisis parmi les huit ambiances Nocturia ou compose une couleur d'accentuation personnelle. Les dégradés du site suivent ce réglage."
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {THEMES.map((theme) => {
                  const active = preferences.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      data-theme={theme.id}
                      onClick={() => setTheme(theme.id)}
                      aria-pressed={active}
                      className={cn(
                        "flex items-center gap-3 rounded-2xl border bg-surface/70 p-3 text-left transition hover:border-ring",
                        active ? "border-primary ring-3 ring-ring" : "border-line",
                      )}
                    >
                      <span
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white shadow-lg ring-1 ring-white/25"
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${theme.hex}, color-mix(in oklab, ${theme.hex} 50%, black))`,
                        }}
                      >
                        {active ? <Check className="h-4 w-4" /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{theme.label}</span>
                        <span className="block font-mono text-[11px] text-muted-foreground">
                          {theme.hex}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-line bg-surface/70 p-4 transition hover:border-ring">
                <span className="flex items-center gap-3">
                  <input
                    type="color"
                    value={preferences.customAccent}
                    onChange={(event) => setCustomAccent(event.target.value)}
                    className="h-10 w-12 cursor-pointer rounded-xl border border-line bg-transparent p-1"
                    aria-label="Couleur d'accentuation personnalisée"
                  />
                  <span>
                    <span className="block text-sm font-bold">Accent personnalisé</span>
                    <span className="block font-mono text-xs text-muted-foreground">
                      {preferences.customAccent}
                    </span>
                  </span>
                </span>
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-[11px] font-bold",
                    preferences.theme === "custom"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {preferences.theme === "custom" ? "Actif" : "Utiliser"}
                </span>
              </label>
            </SettingSection>

            <SettingSection
              icon={Sparkles}
              title="Glassmorphism et formes"
              description="Ajuste la profondeur du verre dépoli, les angles et la densité des grilles d'animés sur l'ensemble du site."
            >
              <div className="space-y-6">
                <ChoiceGroup
                  label="Intensité du flou"
                  value={preferences.glassBlur}
                  options={BLUR_OPTIONS}
                  onChange={setGlassBlur}
                />
                <ChoiceGroup
                  label="Arrondi des cartes et boutons"
                  value={preferences.cornerRadius}
                  options={RADIUS_OPTIONS}
                  onChange={setCornerRadius}
                />
                <ChoiceGroup
                  label="Densité des grilles"
                  value={preferences.gridDensity}
                  options={DENSITY_OPTIONS}
                  onChange={setGridDensity}
                />
                <div
                  className="grid grid-cols-4 gap-2 rounded-2xl border border-line bg-surface/60 p-4"
                  aria-label="Aperçu de la densité"
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => {
                    const visibleItems =
                      preferences.gridDensity === "compact"
                        ? 8
                        : preferences.gridDensity === "normal"
                          ? 6
                          : 4;
                    return (
                      <span
                        key={item}
                        className={cn(
                          "aspect-[2/3] rounded-lg bg-linear-to-br from-primary/65 to-primary/15 ring-1 ring-line",
                          item < visibleItems ? "block" : "hidden",
                        )}
                      />
                    );
                  })}
                </div>
              </div>
            </SettingSection>

            <SettingSection
              icon={MonitorPlay}
              title="Mode Cinéma"
              description="Assombrit le fond et calme les animations pour garder l'écran confortable le soir."
            >
              <ToggleRow
                title="Activer le Mode Cinéma"
                description="Réduit la luminosité globale et neutralise la plupart des transitions et animations non essentielles."
                checked={preferences.cinemaMode}
                onCheckedChange={setCinemaMode}
              />
            </SettingSection>
          </TabsContent>

          <TabsContent value="home" className="space-y-5">
            <SettingSection
              icon={LayoutDashboard}
              title="Constructeur d'accueil"
              description="Masque, affiche et réordonne les blocs de la page d'accueil. La nouvelle structure est appliquée immédiatement."
            >
              <div className="space-y-2">
                {preferences.homeBlocks.map((block, index) => {
                  const Icon = BLOCK_ICONS[block.id];
                  return (
                    <div
                      key={block.id}
                      draggable
                      onDragStart={() => setDraggedBlock(block.id)}
                      onDragEnd={() => setDraggedBlock(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => {
                        if (draggedBlock && draggedBlock !== block.id)
                          reorderHomeBlock(draggedBlock, block.id);
                        setDraggedBlock(null);
                      }}
                      className={cn(
                        "grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-surface/70 p-3 transition",
                        block.visible ? "border-line" : "border-line/60 opacity-60",
                        draggedBlock === block.id && "scale-[0.99] border-primary",
                      )}
                    >
                      <GripVertical
                        className="h-4 w-4 cursor-grab text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">
                          {HOME_BLOCK_LABELS[block.id]}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          {block.visible ? "Affiché sur l'accueil" : "Masqué sur l'accueil"}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveHomeBlock(block.id, "up")}
                          disabled={index === 0}
                          aria-label={`Monter ${HOME_BLOCK_LABELS[block.id]}`}
                          className="glass grid h-8 w-8 place-items-center rounded-lg transition hover:border-ring disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveHomeBlock(block.id, "down")}
                          disabled={index === preferences.homeBlocks.length - 1}
                          aria-label={`Descendre ${HOME_BLOCK_LABELS[block.id]}`}
                          className="glass grid h-8 w-8 place-items-center rounded-lg transition hover:border-ring disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <Switch
                          checked={block.visible}
                          onCheckedChange={() => toggleHomeBlock(block.id)}
                          aria-label={`${block.visible ? "Masquer" : "Afficher"} ${HOME_BLOCK_LABELS[block.id]}`}
                          className="ml-1"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                Tu peux aussi saisir un bloc et le déplacer à la souris.
              </p>
            </SettingSection>
          </TabsContent>

          <TabsContent value="playback" className="space-y-5">
            <SettingSection
              icon={MonitorPlay}
              title="Lecture et bandes-annonces"
              description="Définit la langue proposée par défaut et le comportement des bandes-annonces utilisées en arrière-plan."
            >
              <div className="space-y-6">
                <ChoiceGroup
                  label="Langue par défaut"
                  value={preferences.defaultLanguage}
                  options={[
                    {
                      value: "VOSTFR" as const,
                      label: "VOSTFR",
                      hint: "Version originale sous-titrée",
                    },
                    { value: "VF" as const, label: "VF", hint: "Version française doublée" },
                  ]}
                  onChange={(value: DefaultLanguage) => setDefaultLanguage(value)}
                />
                <ToggleRow
                  title="Lecture automatique des bandes-annonces en fond"
                  description="Active les trailers YouTube ou Dailymotion dans le Hero et les fiches d'animés."
                  checked={preferences.backgroundTrailers}
                  onCheckedChange={setBackgroundTrailers}
                />
                <ToggleRow
                  title="Son coupé par défaut"
                  description="Les nouvelles bandes-annonces démarrent en sourdine. Le bouton de son reste toujours accessible."
                  checked={preferences.mutedByDefault}
                  onCheckedChange={setMutedByDefault}
                />
              </div>
            </SettingSection>
          </TabsContent>
        </Tabs>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-3xl border border-line bg-surface/60 p-5 sm:flex-row sm:p-6">
          <div>
            <p className="text-sm font-bold">Réinitialiser tous les réglages</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Restaure le thème, l'accueil et les préférences de lecture par défaut.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="glass inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition hover:border-ring"
          >
            {resetDone ? (
              <Check className="h-4 w-4 text-primary" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            {resetDone ? "Réglages réinitialisés" : "Réinitialiser tout par défaut"}
          </button>
        </div>
      </div>
    </div>
  );
}
