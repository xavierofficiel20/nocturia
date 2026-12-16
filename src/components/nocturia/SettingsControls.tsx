import { useEffect, useState } from "react";
import { Check, Copy, Download, EyeOff, Play, Plus, Star, Trash2, Upload } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { clearAllAnimeNotes, getAnimeNoteCount } from "@/lib/anime-notes";
import {
  clearRecentlyViewed,
  exportAllExtrasJson,
  importAllExtrasJson,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import {
  ECLIPSE_THEME_META,
  GEMINI_THEME_META,
  SURFACE_MOODS,
  THEMES,
  UNIVERSE_THEMES_META,
  useThemePreferences,
  type ThemePreferences,
} from "@/lib/theme";
import { AuroraBubbles } from "@/components/ui/aurora-bubbles";
import { resolveSiteAuroraConfig } from "@/lib/aurora-theme";
import { cn } from "@/lib/utils";

const RECENT_SEARCHES_KEY = "nocturia.recent_searches";

function getRecentSearchCount(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function SegmentedChoice<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: readonly { value: T; label: string; sub?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div>
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-1.5 rounded-full border border-white/[0.09] bg-black/25 p-1.5"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={cn(
                "min-h-[40px] flex-1 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-all duration-150 active:scale-[0.98]",
                active
                  ? "bg-primary text-primary-foreground shadow-[0_6px_18px_-8px_var(--primary)]"
                  : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SettingSwitchRow({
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
    <div className="flex min-h-[60px] items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={title} />
    </div>
  );
}

export function LivePreviewCard({
  preferences,
  compact = false,
}: {
  preferences: ThemePreferences;
  compact?: boolean;
}) {
  const activeThemeLabel =
    preferences.theme === "custom"
      ? preferences.customAccent.toUpperCase()
      : preferences.theme === "gemini"
        ? GEMINI_THEME_META.label
        : preferences.theme === "eclipse"
          ? ECLIPSE_THEME_META.label
          : (UNIVERSE_THEMES_META.find((u) => u.id === preferences.theme)?.label ??
            THEMES.find((t) => t.id === preferences.theme)?.label ??
            "Violet");
  const activeSurfaceLabel =
    SURFACE_MOODS.find((s) => s.id === preferences.surfaceMood)?.label ?? "Obsidienne";

  const previewTitle =
    preferences.titleFormat === "romaji"
      ? "Sousou no Frieren"
      : preferences.titleFormat === "native"
        ? "葬送のフリーレン"
        : "Frieren: Beyond Journey's End";

  if (compact) {
    return (
      <div
        className={cn(
          "relative overflow-hidden rounded-3xl border border-white/[0.1] bg-surface p-4",
          preferences.geminiGlow &&
            "border-sky-400/40 shadow-[inset_0_0_24px_rgba(138,180,248,0.24)]",
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-35 blur-3xl"
          style={{ backgroundColor: "var(--primary)" }}
        />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-muted-foreground">Aperçu en direct</p>
            <p className="mt-0.5 truncate font-serif text-lg font-medium text-foreground">
              {activeThemeLabel} · {activeSurfaceLabel}
            </p>
          </div>
          <span className="nx-gradient-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold">
            <Play className="h-3 w-3 fill-current" />
            Regarder
          </span>
        </div>
      </div>
    );
  }

  const auroraPreview = resolveSiteAuroraConfig({
    theme: preferences.theme,
    customAccent: preferences.customAccent,
    surfaceMood: preferences.surfaceMood,
    auroraBackground: preferences.auroraBackground,
    auroraIntensity: preferences.auroraIntensity,
    auroraSpeed: preferences.auroraSpeed,
    auroraInteractive: false,
    cinemaMode: preferences.cinemaMode,
    reducedMotion: preferences.reducedMotion,
    dataSaver: preferences.dataSaver,
  });

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-surface p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-30 blur-3xl"
        style={{ backgroundColor: "var(--primary)" }}
      />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-foreground">Aperçu en direct</p>
          <span className="font-mono text-[11px] text-muted-foreground">
            {activeThemeLabel} · {activeSurfaceLabel}
          </span>
        </div>

        {/* Mini écran Nocturia simulé */}
        <div
          className={cn(
            "relative mt-4 overflow-hidden rounded-2xl border border-white/[0.09] bg-background p-4",
            preferences.geminiGlow &&
              "border-sky-400/45 shadow-[inset_0_0_26px_rgba(66,133,244,0.28),inset_0_0_38px_rgba(155,114,203,0.24)]",
          )}
        >
          {auroraPreview.enabled ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <AuroraBubbles
                colors={auroraPreview.colors}
                baseColor={auroraPreview.baseColor}
                speed={auroraPreview.speed}
                blur={32}
                paused={auroraPreview.paused}
                interactive={false}
                layerOpacity={Math.min(0.85, auroraPreview.layerOpacity + 0.16)}
                dotOpacity={0.08}
                lightSurface={auroraPreview.isLightCanvas}
              />
            </div>
          ) : null}
          {preferences.warmFilter ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-amber-500/[0.09]"
            />
          ) : null}
          <div className="relative flex items-center justify-between gap-2 pb-3">
            <span className="font-serif text-sm font-medium text-foreground">Nocturia</span>
            <div className="flex items-center gap-1.5">
              {preferences.dataSaver ? (
                <span className="inline-flex h-6 items-center rounded-full border border-white/[0.1] bg-white/[0.05] px-2 text-[10px] font-medium text-muted-foreground">
                  Éco
                </span>
              ) : null}
              <span className="inline-flex h-6 items-center rounded-full bg-primary/18 px-2.5 text-[10px] font-medium text-foreground">
                {preferences.defaultLanguage}
              </span>
            </div>
          </div>

          <div className="relative grid grid-cols-[72px_minmax(0,1fr)] items-center gap-3.5">
            <div
              className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/[0.1]"
              style={{
                background:
                  "linear-gradient(155deg, color-mix(in oklab, var(--primary) 55%, #161622), #09090d)",
              }}
            >
              {preferences.quickListButton ? (
                <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white">
                  <Plus className="h-3 w-3" />
                </span>
              ) : null}
              <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
                <div className="h-full w-2/3 bg-primary" />
              </div>
            </div>
            <div className="min-w-0">
              <p className="truncate font-serif text-base font-medium text-foreground">
                {previewTitle}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                <span>Aventure</span>
                {preferences.showCardScores ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 text-foreground">
                      <Star className="h-2.5 w-2.5 fill-primary text-primary" />
                      9.1
                    </span>
                  </>
                ) : null}
              </p>
              {preferences.spoilerFree ? (
                <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <EyeOff className="h-3 w-3 text-primary" />
                  Synopsis protégé
                </p>
              ) : (
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                  Après sa victoire contre le Roi Démon, l'elfe Frieren part en voyage.
                </p>
              )}
              <div className="mt-3 flex items-center gap-2">
                <span className="nx-gradient-btn inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-semibold">
                  <Play className="h-3 w-3 fill-current" />
                  Lancer
                </span>
                <span className="inline-flex h-8 items-center rounded-full border border-white/[0.12] bg-white/[0.04] px-3 text-[11px] text-foreground/85">
                  Ma Liste
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BackupControls() {
  const { preferences, importPreferencesJson } = useThemePreferences();
  const [copied, setCopied] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [importStatus, setImportStatus] = useState<"idle" | "ok" | "error">("idle");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(preferences, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    const blob = new Blob([JSON.stringify(preferences, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nocturia-parametres.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const ok = importPreferencesJson(draft.trim());
    setImportStatus(ok ? "ok" : "error");
    if (ok) {
      setDraft("");
      window.setTimeout(() => {
        setImportOpen(false);
        setImportStatus("idle");
      }, 1200);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.09]"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-primary" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copied ? "Copié" : "Copier mes réglages"}
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.09]"
        >
          <Download className="h-3.5 w-3.5" />
          Télécharger (.json)
        </button>
        <button
          type="button"
          onClick={() => {
            setImportOpen((o) => !o);
            setImportStatus("idle");
          }}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.09]"
        >
          <Upload className="h-3.5 w-3.5" />
          Importer
        </button>
      </div>

      {importOpen ? (
        <div className="space-y-2.5 rounded-2xl border border-white/[0.09] bg-black/25 p-3.5">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            placeholder="Colle ici le texte JSON exporté depuis un autre appareil…"
            className="w-full resize-none rounded-xl border border-white/[0.09] bg-background/80 p-3 font-mono text-xs text-foreground outline-hidden focus:border-primary/50"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {importStatus === "ok"
                ? "Réglages importés avec succès."
                : importStatus === "error"
                  ? "Format JSON invalide."
                  : "Les réglages s'appliquent instantanément."}
            </span>
            <button
              type="button"
              onClick={handleImport}
              disabled={!draft.trim()}
              className="nx-gradient-btn h-9 rounded-full px-4 text-xs font-semibold disabled:opacity-40"
            >
              Appliquer
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function LocalDataControls() {
  const extras = useNocturiaExtras();
  const [notesCount, setNotesCount] = useState(0);
  const [searchCount, setSearchCount] = useState(0);
  const [clearedNotes, setClearedNotes] = useState(false);
  const [clearedSearches, setClearedSearches] = useState(false);
  const [clearedRecent, setClearedRecent] = useState(false);
  const [copiedExtras, setCopiedExtras] = useState(false);
  const [extrasImportOpen, setExtrasImportOpen] = useState(false);
  const [extrasDraft, setExtrasDraft] = useState("");
  const [extrasImportState, setExtrasImportState] = useState<"idle" | "ok" | "err">("idle");

  const refreshCounts = () => {
    setNotesCount(getAnimeNoteCount());
    setSearchCount(getRecentSearchCount());
  };

  useEffect(() => {
    refreshCounts();
    window.addEventListener("nocturia:anime-notes-changed", refreshCounts);
    return () => window.removeEventListener("nocturia:anime-notes-changed", refreshCounts);
  }, []);

  const handleClearSearches = () => {
    try {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
    setSearchCount(0);
    setClearedSearches(true);
    window.setTimeout(() => setClearedSearches(false), 2000);
  };

  const handleClearNotes = () => {
    clearAllAnimeNotes();
    setNotesCount(0);
    setClearedNotes(true);
    window.setTimeout(() => setClearedNotes(false), 2000);
  };

  const handleClearRecent = () => {
    clearRecentlyViewed();
    setClearedRecent(true);
    window.setTimeout(() => setClearedRecent(false), 2000);
  };

  const handleExportExtras = () => {
    const blob = new Blob([exportAllExtrasJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nocturia-donnees-locales.json";
    link.click();
    URL.revokeObjectURL(url);
    setCopiedExtras(true);
    window.setTimeout(() => setCopiedExtras(false), 2000);
  };

  const handleImportExtras = () => {
    const ok = importAllExtrasJson(extrasDraft.trim());
    setExtrasImportState(ok ? "ok" : "err");
    if (ok) {
      setExtrasDraft("");
      window.setTimeout(() => {
        setExtrasImportOpen(false);
        setExtrasImportState("idle");
      }, 1200);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-background/50 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Animés récemment consultés</p>
          <p className="text-xs text-muted-foreground">
            {extras.recentlyViewed.length === 0
              ? "Aucun animé consulté récemment"
              : `${extras.recentlyViewed.length} fiche${extras.recentlyViewed.length > 1 ? "s" : ""} mémorisée${extras.recentlyViewed.length > 1 ? "s" : ""}`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearRecent}
          disabled={extras.recentlyViewed.length === 0 && !clearedRecent}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.09] disabled:opacity-40"
        >
          {clearedRecent ? (
            <Check className="h-3.5 w-3.5 text-primary" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {clearedRecent ? "Effacé" : "Effacer"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-background/50 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Recherches récentes</p>
          <p className="text-xs text-muted-foreground">
            {searchCount === 0
              ? "Aucune recherche enregistrée"
              : `${searchCount} recherche${searchCount > 1 ? "s" : ""} mémorisée${searchCount > 1 ? "s" : ""}`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearSearches}
          disabled={searchCount === 0 && !clearedSearches}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.09] disabled:opacity-40"
        >
          {clearedSearches ? (
            <Check className="h-3.5 w-3.5 text-primary" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {clearedSearches ? "Effacé" : "Effacer"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-background/50 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Notes et avis personnels</p>
          <p className="text-xs text-muted-foreground">
            {notesCount === 0
              ? "Aucune note enregistrée sur cet appareil"
              : `${notesCount} fiche${notesCount > 1 ? "s" : ""} notée${notesCount > 1 ? "s" : ""}`}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearNotes}
          disabled={notesCount === 0 && !clearedNotes}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.09] disabled:opacity-40"
        >
          {clearedNotes ? (
            <Check className="h-3.5 w-3.5 text-primary" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {clearedNotes ? "Effacé" : "Vider"}
        </button>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-background/50 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Collections, Tags, XP & Badges</p>
            <p className="text-xs text-muted-foreground">
              {extras.collections.length} collection{extras.collections.length > 1 ? "s" : ""} ·{" "}
              {extras.gameStats.totalXp} XP arcade · {extras.streakDays}j de série
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExtras}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground hover:bg-white/[0.09]"
            >
              {copiedExtras ? (
                <Check className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {copiedExtras ? "Exporté" : "Exporter"}
            </button>
            <button
              type="button"
              onClick={() => {
                setExtrasImportOpen((o) => !o);
                setExtrasImportState("idle");
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground hover:bg-white/[0.09]"
            >
              <Upload className="h-3.5 w-3.5" />
              Importer
            </button>
          </div>
        </div>
        {extrasImportOpen ? (
          <div className="mt-3 space-y-2 border-t border-white/[0.07] pt-3">
            <textarea
              value={extrasDraft}
              onChange={(e) => setExtrasDraft(e.target.value)}
              rows={3}
              placeholder="Colle ici le fichier nocturia-donnees-locales.json…"
              className="w-full resize-none rounded-xl border border-white/[0.09] bg-background/80 p-2.5 font-mono text-xs text-foreground outline-hidden focus:border-primary/50"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {extrasImportState === "ok"
                  ? "Données restaurées !"
                  : extrasImportState === "err"
                    ? "JSON invalide."
                    : "Restaure tes collections, tags, XP et bingo."}
              </span>
              <button
                type="button"
                onClick={handleImportExtras}
                disabled={!extrasDraft.trim()}
                className="nx-gradient-btn h-8 rounded-full px-4 text-xs font-semibold disabled:opacity-40"
              >
                Restaurer
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
