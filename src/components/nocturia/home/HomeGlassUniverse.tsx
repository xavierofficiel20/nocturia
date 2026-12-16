import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Calendar, Clock, Flame, Radio, Sparkles, Star, Tv } from "lucide-react";
import { genreLabel, titleOf, type Media } from "@/lib/anilist";
import type { AiringSlotItem } from "@/lib/home-showcase";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { buildAnimeSlugParam } from "@/lib/seo";

interface HomeGlassUniverseProps {
  seasonCount: number;
  catalogCount: number;
  airingSlots: AiringSlotItem[];
  fallbackItems: Media[];
}

function formatClock(date: Date): { time: string; dateLabel: string } {
  const time = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  const rawDate = new Intl.DateTimeFormat("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "long",
  }).format(date);
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  return { time, dateLabel };
}

function formatSlotHour(airingAt: number, timeUntilAiring: number, nowMs: number): string {
  const targetMs =
    airingAt > 0 ? airingAt * 1000 : timeUntilAiring > 0 ? nowMs + timeUntilAiring * 1000 : 0;
  if (!targetMs) return "Direct";
  const target = new Date(targetMs);
  const hhmm = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(target);
  const diffHours = (targetMs - nowMs) / 3_600_000;
  if (diffHours < 22) return hhmm;
  const day = new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(target);
  return `${day.charAt(0).toUpperCase() + day.slice(1, 3)}. ${hhmm}`;
}

function formatCountdown(seconds: number): string {
  if (!seconds || seconds <= 0) return "Bientôt";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.max(1, Math.floor((seconds % 3600) / 60));
  if (days > 0) return `${days}j ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins} min`;
}

/**
 * Bento Liquid Frosted Glass inspiré de la référence 3 :
 * - Barre supérieure en verre translucide (6 créneaux de diffusion)
 * - 2 tuiles vitrées centrales (compteur de saison + horloge/calendrier live)
 * - Liste tabulaire vitrée en bas (5 prochaines sorties simulcast cliquables)
 */
export function HomeGlassUniverse({
  seasonCount,
  catalogCount,
  airingSlots,
  fallbackItems,
}: HomeGlassUniverseProps) {
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { time, dateLabel } = useMemo(() => formatClock(now), [now]);

  // Normalise 6 créneaux : vraies diffusions à venir en priorité, sinon sélection de saison
  const displaySlots = useMemo(() => {
    const slots = [...airingSlots];
    for (const item of fallbackItems) {
      if (slots.length >= 6) break;
      if (slots.some((s) => s.id === item.id)) continue;
      slots.push({
        id: item.id,
        title: titleOf(item, preferences.titleFormat),
        episode: item.episodes ?? 12,
        timeUntilAiring: 0,
        airingAt: 0,
        score: item.averageScore,
        genre: item.genres[0] ?? "Anime",
        coverImage: item.coverImage.large ?? item.coverImage.extraLarge ?? null,
      });
    }
    return slots.slice(0, 6);
  }, [airingSlots, fallbackItems, preferences.titleFormat]);

  const avgScore = useMemo(() => {
    const scored = fallbackItems
      .map((m) => m.averageScore)
      .filter((s): s is number => typeof s === "number" && s > 0);
    if (scored.length === 0) return "8.2";
    const avg = scored.reduce((sum, v) => sum + v, 0) / scored.length / 10;
    return avg.toFixed(1);
  }, [fallbackItems]);

  if (displaySlots.length === 0) return null;

  const scheduleRows = displaySlots.slice(0, 5);
  const leadSlot = displaySlots[0];

  return (
    <section
      aria-label="Radar des diffusions en verre dépoli"
      className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10"
    >
      <div className="mb-3 flex items-end justify-between gap-4 border-t border-white/[0.08] pt-4">
        <div>
          <h2 className="font-serif text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            Radar Simulcast en direct
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Aperçu en temps réel des prochaines sorties de la page Saison
          </p>
        </div>
        <Link
          to="/saison"
          className="group inline-flex h-9 items-center gap-1.5 px-2 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:text-foreground"
        >
          <span>Ouvrir le calendrier</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>

      {/* Toile atmosphérique lumineuse sous les panneaux Liquid Glass pour révéler la réfraction */}
      <div
        className="relative overflow-hidden rounded-[28px] border border-white/[0.12] p-4 sm:p-5 lg:p-6"
        style={{
          background:
            "radial-gradient(620px circle at 16% 14%, rgba(56, 189, 248, 0.34), transparent 62%), radial-gradient(520px circle at 84% 22%, color-mix(in srgb, var(--primary) 34%, transparent), transparent 60%), radial-gradient(560px circle at 48% 92%, rgba(251, 191, 36, 0.22), transparent 58%), linear-gradient(155deg, rgba(14, 24, 44, 0.84) 0%, rgba(12, 16, 30, 0.88) 100%)",
        }}
      >
        <div className="relative z-10 space-y-3">
          {/* 1. Barre supérieure 6 colonnes (Photo 3 : 16:00 -> 21:00) */}
          <div className="nx-liquid-glass relative grid grid-cols-2 gap-2 rounded-2xl p-3 sm:grid-cols-3 lg:grid-cols-6">
            {displaySlots.map((slot, idx) => {
              const slug = buildAnimeSlugParam(slot.id, slot.title);
              const hourLabel =
                slot.airingAt > 0 || slot.timeUntilAiring > 0
                  ? formatSlotHour(slot.airingAt, slot.timeUntilAiring, now.getTime())
                  : `S${idx + 1}`;
              const subLabel =
                slot.timeUntilAiring > 0
                  ? `Ép. ${slot.episode}`
                  : slot.score && siteConfig.catalogShowAnilistScores
                    ? `★ ${(slot.score / 10).toFixed(1)}`
                    : `${slot.episode} ép.`;

              return (
                <Link
                  key={slot.id}
                  to="/anime/$id"
                  params={{ id: slug }}
                  search={{ season: undefined, episode: undefined }}
                  className="group flex flex-col items-center rounded-xl px-2 py-2 text-center transition-colors hover:bg-white/[0.1]"
                >
                  <span
                    suppressHydrationWarning
                    className="font-mono text-xs font-medium text-white/85 tabular-nums"
                  >
                    {hourLabel}
                  </span>
                  <div className="my-2 h-11 w-11 overflow-hidden rounded-full border border-white/25 bg-black/30 shadow-md transition-transform duration-200 group-hover:scale-105">
                    {slot.coverImage ? (
                      <img
                        src={slot.coverImage}
                        alt={slot.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-white/75">
                        <Tv className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <span className="w-full truncate text-xs font-semibold text-white">
                    {slot.title}
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] text-white/75 tabular-nums">
                    {subLabel}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* 2. Paire de tuiles vitrées centrales (Photo 3 : KPI +18°C | Horloge 17:32) */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <Link
              to="/saison"
              className="nx-liquid-glass group flex flex-col justify-between rounded-2xl p-5 sm:p-6 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-sans text-4xl font-semibold tracking-tight text-white tabular-nums sm:text-5xl">
                    {seasonCount || fallbackItems.length}
                    <span className="ml-2 text-xl font-normal text-white/80">simulcasts</span>
                  </p>
                  <p className="mt-1.5 text-sm text-white/80">
                    Note moy. {avgScore}/10 · {catalogCount} titres indexés
                  </p>
                </div>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/20 bg-white/10 text-white">
                  <Flame className="h-5 w-5" />
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-white/80">
                <span className="truncate">
                  {leadSlot ? `Prochain : ${leadSlot.title}` : "Saison en cours"}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-white transition-transform group-hover:translate-x-0.5">
                  Voir la saison <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>

            <div className="nx-liquid-glass flex flex-col justify-between rounded-2xl p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p
                    suppressHydrationWarning
                    className="font-sans text-4xl font-semibold tracking-tight text-white tabular-nums sm:text-5xl"
                  >
                    {time}
                  </p>
                  <p suppressHydrationWarning className="mt-1.5 text-sm text-white/85">
                    {dateLabel}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-white/85">
                  <Radio className="h-3.5 w-3.5 text-emerald-300" />
                  Direct VOSTFR
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-white/80">
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-sky-300" />
                  {leadSlot && leadSlot.timeUntilAiring > 0
                    ? `Ép. ${leadSlot.episode} dans ${formatCountdown(leadSlot.timeUntilAiring)}`
                    : "Flux synchronisé AniList"}
                </span>
                <Link
                  to="/catalogue"
                  className="inline-flex items-center gap-1 font-semibold text-white hover:underline"
                >
                  Catalogue <Calendar className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* 3. Panneau inférieur tabulaire 5 lignes (Photo 3 : Tue..Sat forecast list) */}
          <div className="nx-liquid-glass relative rounded-2xl px-4 py-1.5 sm:px-5 sm:py-2">
            <ul className="divide-y divide-white/[0.12]">
              {scheduleRows.map((slot) => {
                const slug = buildAnimeSlugParam(slot.id, slot.title);
                const eta =
                  slot.timeUntilAiring > 0
                    ? `Ép. ${slot.episode} · ${formatCountdown(slot.timeUntilAiring)}`
                    : `${slot.episode} ép.`;
                return (
                  <li key={slot.id}>
                    <Link
                      to="/anime/$id"
                      params={{ id: slug }}
                      search={{ season: undefined, episode: undefined }}
                      className="group flex items-center justify-between gap-4 py-2 text-sm transition-colors hover:text-white"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Sparkles className="h-4 w-4 shrink-0 text-white/75 transition-colors group-hover:text-sky-300" />
                        <span className="truncate font-medium text-white/95 group-hover:text-white">
                          {slot.title}
                        </span>
                        <span className="hidden font-mono text-[10.5px] text-white/60 uppercase sm:inline">
                          {genreLabel(slot.genre)}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-4 font-mono text-xs text-white/85 tabular-nums">
                        {siteConfig.catalogShowAnilistScores && slot.score ? (
                          <span className="hidden items-center gap-1 sm:inline-flex">
                            <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                            {(slot.score / 10).toFixed(1)}
                          </span>
                        ) : null}
                        <span className="font-medium text-white">{eta}</span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
