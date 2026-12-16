import { useState } from "react";
import { Check, Monitor, RotateCcw } from "lucide-react";
import {
  BackupControls,
  SegmentedChoice,
  SettingSwitchRow,
} from "@/components/nocturia/SettingsControls";
import {
  hasUnlockedEclipseTheme,
  hasUnlockedGeminiTheme,
  hasUnlockedUniverseTheme,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import {
  ECLIPSE_THEME_META,
  GEMINI_THEME_META,
  STYLE_PRESETS,
  THEMES,
  UNIVERSE_THEMES_META,
  useThemePreferences,
  type DefaultLanguage,
  type HardwareAccelerationMode,
  type TitleFormat,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

const QUICK_PRESETS = STYLE_PRESETS.slice(0, 3);

export function MobileSettings() {
  const {
    preferences,
    setTheme,
    setAuroraBackground,
    setCinemaMode,
    setSpoilerFree,
    setDefaultLanguage,
    setTitleFormat,
    setWarmFilter,
    setDataSaver,
    setHardwareAcceleration,
    applyPreset,
    resetAll,
  } = useThemePreferences();
  const extras = useNocturiaExtras();

  const geminiUnlocked = hasUnlockedGeminiTheme(extras);
  const eclipseUnlocked = hasUnlockedEclipseTheme(extras);
  const unlockedUniverses = UNIVERSE_THEMES_META.filter((u) =>
    hasUnlockedUniverseTheme(extras, u.id),
  );

  const [justReset, setJustReset] = useState(false);

  const handleReset = () => {
    resetAll();
    setJustReset(true);
    window.setTimeout(() => setJustReset(false), 2000);
  };

  return (
    <div className="min-h-screen pb-28 pt-[calc(4.75rem+env(safe-area-inset-top))] lg:hidden">
      <div className="mx-auto max-w-lg space-y-8 px-4">
        {/* En-tête sobre */}
        <header className="flex items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-primary">
              Réglages mobiles
            </p>
            <h1 className="mt-0.5 font-serif text-3xl font-medium tracking-tight text-foreground">
              Paramètres
            </h1>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-muted-foreground transition-colors active:scale-95 hover:text-foreground"
          >
            {justReset ? (
              <Check className="h-3.5 w-3.5 text-primary" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            {justReset ? "Réinitialisé" : "Reset"}
          </button>
        </header>

        {/* 1. Apparence : 3 styles rapides + palette de couleurs */}
        <section className="space-y-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Apparence
          </h2>

          <div className="grid grid-cols-3 gap-2">
            {QUICK_PRESETS.map((preset) => {
              const isCurrent =
                preferences.theme === preset.patch.theme &&
                preferences.surfaceMood === preset.patch.surfaceMood;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={cn(
                    "flex min-h-[58px] flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left transition-colors active:scale-[0.98]",
                    isCurrent
                      ? "border-primary/60 bg-primary/14 text-foreground"
                      : "border-white/[0.08] bg-surface/75 text-foreground/85",
                  )}
                >
                  <span className="flex w-full items-center gap-1.5 text-xs font-semibold">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: preset.accentHex }}
                    />
                    <span className="truncate">{preset.name}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">
                    {preset.description}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-surface/75 p-4">
            <p className="text-xs font-semibold text-foreground">Couleur d&apos;accent</p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {THEMES.map((t) => {
                const active = preferences.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    aria-label={`Thème ${t.label}`}
                    aria-pressed={active}
                    className={cn(
                      "grid h-10 w-10 place-items-center rounded-full transition-transform active:scale-95",
                      active && "ring-2 ring-white ring-offset-2 ring-offset-background",
                    )}
                    style={{ backgroundColor: t.hex }}
                  >
                    {active ? <Check className="h-4 w-4 text-white drop-shadow" /> : null}
                  </button>
                );
              })}

              {geminiUnlocked ? (
                <button
                  type="button"
                  onClick={() => setTheme("gemini")}
                  aria-label={`Thème ${GEMINI_THEME_META.label}`}
                  aria-pressed={preferences.theme === "gemini"}
                  className={cn(
                    "grid h-10 w-10 place-items-center rounded-full transition-transform active:scale-95",
                    preferences.theme === "gemini" &&
                      "ring-2 ring-white ring-offset-2 ring-offset-background",
                  )}
                  style={{
                    background: "linear-gradient(135deg, #4285F4 0%, #9B72CB 50%, #D96570 100%)",
                  }}
                >
                  {preferences.theme === "gemini" ? (
                    <Check className="h-4 w-4 text-white drop-shadow" />
                  ) : null}
                </button>
              ) : null}

              {eclipseUnlocked ? (
                <button
                  type="button"
                  onClick={() => setTheme("eclipse")}
                  aria-label={`Thème ${ECLIPSE_THEME_META.label}`}
                  aria-pressed={preferences.theme === "eclipse"}
                  className={cn(
                    "grid h-10 w-10 place-items-center rounded-full transition-transform active:scale-95",
                    preferences.theme === "eclipse" &&
                      "ring-2 ring-red-300 ring-offset-2 ring-offset-background",
                  )}
                  style={{
                    background: "linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #f97316 100%)",
                  }}
                >
                  {preferences.theme === "eclipse" ? (
                    <Check className="h-4 w-4 text-white drop-shadow" />
                  ) : null}
                </button>
              ) : null}

              {unlockedUniverses.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setTheme(u.id)}
                  aria-label={`Thème ${u.label}`}
                  aria-pressed={preferences.theme === u.id}
                  className={cn(
                    "grid h-10 w-10 place-items-center rounded-full transition-transform active:scale-95",
                    preferences.theme === u.id &&
                      "ring-2 ring-amber-300 ring-offset-2 ring-offset-background",
                  )}
                  style={{ background: u.swatchGradient }}
                >
                  {preferences.theme === u.id ? (
                    <Check className="h-4 w-4 text-white drop-shadow" />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 2. Lecture & titres */}
        <section className="space-y-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Lecture &amp; titres
          </h2>
          <div className="space-y-5 rounded-2xl border border-white/[0.08] bg-surface/75 p-4">
            <SegmentedChoice<DefaultLanguage>
              label="Langue par défaut"
              value={preferences.defaultLanguage}
              onChange={setDefaultLanguage}
              options={[
                { value: "VOSTFR", label: "VOSTFR" },
                { value: "VF", label: "VF" },
              ]}
            />
            <div className="h-px bg-white/[0.06]" />
            <SegmentedChoice<TitleFormat>
              label="Format des titres"
              value={preferences.titleFormat}
              onChange={setTitleFormat}
              options={[
                { value: "english", label: "International" },
                { value: "romaji", label: "Romaji" },
                { value: "native", label: "Japonais" },
              ]}
            />
          </div>
        </section>

        {/* 3. Confort essentiel (4 réglages clés) */}
        <section className="space-y-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Confort
          </h2>
          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-surface/75 px-4">
            <SettingSwitchRow
              title="Fond animé Aurora"
              description="Arrière-plan fluide synchronisé aux couleurs de ton thème."
              checked={preferences.auroraBackground}
              onCheckedChange={setAuroraBackground}
            />
            <SettingSwitchRow
              title="Mode Cinéma"
              description="Assombrit le fond autour du lecteur pour mieux profiter de l'image."
              checked={preferences.cinemaMode}
              onCheckedChange={setCinemaMode}
            />
            <SettingSwitchRow
              title="Anti-Spoiler"
              description="Masque les résumés d'épisodes avant de les ouvrir."
              checked={preferences.spoilerFree}
              onCheckedChange={setSpoilerFree}
            />
            <SettingSwitchRow
              title="Mode Éco données"
              description="Réduit les médias secondaires sur connexion mobile."
              checked={preferences.dataSaver}
              onCheckedChange={setDataSaver}
            />
            <SettingSwitchRow
              title="Filtre nuit chaude"
              description="Teinte légèrement ambrée pour le confort des yeux le soir."
              checked={preferences.warmFilter}
              onCheckedChange={setWarmFilter}
            />
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-surface/75 p-4">
            <SegmentedChoice<HardwareAccelerationMode>
              label="Accélération matérielle"
              value={preferences.hardwareAcceleration}
              onChange={setHardwareAcceleration}
              options={[
                { value: "auto", label: "Auto" },
                { value: "enabled", label: "GPU" },
                { value: "disabled", label: "Éco CPU" },
              ]}
            />
          </div>
        </section>

        {/* 4. Sauvegarde */}
        <section className="space-y-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Sauvegarde
          </h2>
          <div className="rounded-2xl border border-white/[0.08] bg-surface/75 p-4">
            <BackupControls />
          </div>
        </section>

        <p className="flex items-start gap-2.5 px-1 text-xs leading-relaxed text-muted-foreground">
          <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            Les réglages avancés et l&apos;Atelier d&apos;outils restent accessibles dans la version
            PC de Nocturia.
          </span>
        </p>
      </div>
    </div>
  );
}
