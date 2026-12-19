import { Bookmark, Play } from "lucide-react";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSurfaceMoodInfo, resolveThemeLabel } from "@/lib/settings-cinema";
import type { ThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

const RADIUS_CLASS: Record<ThemePreferences["cornerRadius"], string> = {
  square: "rounded-lg",
  rounded: "rounded-2xl",
  "very-rounded": "rounded-[26px]",
};

const POSTER_RADIUS_CLASS: Record<ThemePreferences["cornerRadius"], string> = {
  square: "rounded-md",
  rounded: "rounded-xl",
  "very-rounded": "rounded-2xl",
};

const BLUR_LABEL: Record<ThemePreferences["glassBlur"], string> = {
  light: "Verre léger",
  normal: "Verre normal",
  intense: "Verre profond",
};

const DENSITY_LABEL: Record<ThemePreferences["gridDensity"], string> = {
  compact: "Dense",
  normal: "Équilibrée",
  large: "Aérée",
};

export function SettingsLivePreview({
  preferences,
  accentHex,
}: {
  preferences: ThemePreferences;
  accentHex: string;
}) {
  const palette = buildAnimeAtmosphericPalette(accentHex);
  const surface = resolveSurfaceMoodInfo(preferences.surfaceMood);
  const themeLabel = resolveThemeLabel(preferences.theme);
  const frameRadius = RADIUS_CLASS[preferences.cornerRadius];
  const posterRadius = POSTER_RADIUS_CLASS[preferences.cornerRadius];

  return (
    <aside
      aria-label="Aperçu en direct de l'apparence"
      className="sticky top-24 overflow-hidden rounded-[26px] border border-white/12 bg-white/[0.045] p-6 backdrop-blur-xl shadow-[0_24px_60px_-28px_rgba(0,0,0,0.75)]"
    >
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-base font-bold tracking-[-0.015em] text-white">
          Aperçu en direct
        </h2>
        <span className="font-mono text-[11px] text-white/55">{themeLabel}</span>
      </div>

      {/* Mini scène Nocturia reflétant en direct couleur, fond, arrondi et typographie */}
      <div
        className={cn(
          "relative overflow-hidden border border-white/12 p-4 transition-all duration-300",
          frameRadius,
        )}
        style={{ backgroundColor: surface.bg }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            backgroundImage: `radial-gradient(85% 75% at 88% 12%, ${palette.topGlowRgba}, transparent 72%), radial-gradient(70% 60% at 10% 90%, ${palette.midGlowRgba}, transparent 75%)`,
          }}
        />

        <div className="relative z-10 space-y-4">
          {/* Mini barre supérieure verre dépoli */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 backdrop-blur-md">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accentHex }} />
              <span className="font-display text-[11px] font-bold tracking-tight text-white">
                Nocturia
              </span>
            </div>
            <span className="font-mono text-[10px] text-white/55 tabular-nums">
              {preferences.defaultLanguage}
            </span>
          </div>

          {/* Mini héros éditorial */}
          <div className="space-y-1 pt-1">
            <p className="font-display text-lg font-bold leading-tight tracking-[-0.02em] text-white">
              Frieren
            </p>
            <p className="truncate font-mono text-[10.5px] text-white/65 tabular-nums">
              TV · 9,0 · 2023 · Aventure
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#f5f0e6] px-3.5 text-[11px] font-semibold text-[#111318]">
              <Play className="h-3 w-3 fill-current" />
              Regarder
            </span>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.07] px-3 text-[11px] font-medium text-white/85 backdrop-blur-md">
              <Bookmark className="h-3 w-3" />
              Ma Liste
            </span>
          </div>

          {/* Mini rangée d'affiches démontrant l'arrondi et la teinte d'accent */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className={cn(
                  "aspect-[2/3] border border-white/10 transition-all duration-300",
                  posterRadius,
                )}
                style={{
                  backgroundImage:
                    idx === 0
                      ? `linear-gradient(155deg, ${palette.topGlowRgba} 0%, rgba(255,255,255,0.06) 100%)`
                      : idx === 1
                        ? `linear-gradient(155deg, ${palette.midGlowRgba} 0%, rgba(255,255,255,0.04) 100%)`
                        : "linear-gradient(155deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.02) 100%)",
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Résumé typographique sobre sans pilules */}
      <dl className="mt-5 divide-y divide-white/[0.07] text-xs">
        <div className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
          <dt className="text-white/55">Accent</dt>
          <dd className="flex items-center gap-2 font-medium text-white">
            <span
              className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30"
              style={{ backgroundColor: accentHex }}
            />
            <span>{themeLabel}</span>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-white/55">Surface</dt>
          <dd className="font-medium text-white">{surface.label}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
          <dt className="text-white/55">Affichage</dt>
          <dd className="font-medium text-white">
            {DENSITY_LABEL[preferences.gridDensity]} · {BLUR_LABEL[preferences.glassBlur]}
          </dd>
        </div>
      </dl>
    </aside>
  );
}
