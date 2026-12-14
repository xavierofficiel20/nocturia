import { memo, useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bookmark, BookmarkCheck, Film, Heart, Info, Play, Star } from "lucide-react";
import {
  cleanDescription,
  episodeCount,
  FORMAT_LABELS,
  genreLabel,
  scoreOf,
  STATUS_LABELS,
  titleOf,
  type Media,
} from "@/lib/anilist";
import { useDominantColor } from "@/hooks/useDominantColor";
import { useTV } from "@/lib/tv-context";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

export interface TVResumeInfo {
  season?: number | undefined;
  episode: number;
  totalEpisodes: number;
  pct: number;
}

interface TVExpandableCardProps {
  media: Media;
  sectionId: string;
  expanded: boolean;
  onRequestExpand: () => void;
  onRequestCollapse: () => void;
  rank?: number | undefined;
  resume?: TVResumeInfo | undefined;
  onNavigateAway?: (() => void) | undefined;
}

export const TVExpandableCard = memo(function TVExpandableCard({
  media,
  sectionId,
  expanded,
  onRequestExpand,
  onRequestCollapse,
  rank,
  resume,
  onNavigateAway,
}: TVExpandableCardProps) {
  const navigate = useNavigate();
  const { settings, playSound } = useTV();
  const { preferences } = useThemePreferences();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList, updateWatchEntry } =
    useProfile();

  const cover = media.coverImage.extraLarge ?? media.coverImage.large ?? null;
  const title = titleOf(media, preferences.titleFormat);
  const altTitle =
    media.title.romaji && media.title.romaji !== title
      ? media.title.romaji
      : media.title.native && media.title.native !== title
        ? media.title.native
        : null;
  const score = scoreOf(media);
  const totalEp = episodeCount(media);
  const statusLabel = media.status ? (STATUS_LABELS[media.status] ?? media.status) : null;
  const formatLabel = media.format ? (FORMAT_LABELS[media.format] ?? media.format) : null;

  const listEntry = watchList.find((e) => Number(e.animeId) === Number(media.id));
  const inList = Boolean(listEntry);
  const isFav = Boolean(listEntry?.isFavorite);

  // Extract dynamic palette from poster when expanded (or lazily cached)
  const palette = useDominantColor(cover, media.coverImage.color, media.id, expanded);

  const cardRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const watchBtnRef = useRef<HTMLButtonElement>(null);
  const dwellTimerRef = useRef<number | null>(null);

  const clearDwell = () => {
    if (dwellTimerRef.current !== null) {
      window.clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
  };

  useEffect(() => clearDwell, []);

  // Scroll expanded card nicely into view in its horizontal track
  useEffect(() => {
    if (!expanded) return;
    playSound("expand");
    const el = cardRef.current;
    if (el) {
      try {
        el.scrollIntoView({
          behavior: settings.performanceMode ? "auto" : "smooth",
          block: "nearest",
          inline: "center",
        });
      } catch {
        // ignore
      }
    }
  }, [expanded, playSound, settings.performanceMode]);

  // Collapse on Back when focus is inside expanded panel
  useEffect(() => {
    if (!expanded) return;
    const onBack = (e: Event) => {
      if (cardRef.current?.contains(document.activeElement)) {
        e.preventDefault();
        onRequestCollapse();
        window.requestAnimationFrame(() => {
          triggerRef.current?.focus({ preventScroll: true });
        });
      }
    };
    window.addEventListener("nocturia:tv-back", onBack);
    return () => window.removeEventListener("nocturia:tv-back", onBack);
  }, [expanded, onRequestCollapse]);

  const handleTriggerFocus = () => {
    clearDwell();
    if (!expanded && settings.panelExpandMode === "focus-delay") {
      dwellTimerRef.current = window.setTimeout(() => {
        onRequestExpand();
      }, settings.panelExpandDelayMs);
    }
  };

  const handleTriggerBlur = () => {
    clearDwell();
  };

  const animeSlug = buildAnimeSlugParam(
    media.id,
    media.title.english || media.title.romaji || media.title.native || title,
  );

  const handleWatch = () => {
    playSound("select");
    onNavigateAway?.();
    void navigate({
      to: "/anime/$id",
      params: { id: animeSlug },
      search: {
        season: resume?.season,
        episode: resume?.episode ?? listEntry?.episode ?? 1,
      },
      hash: "lecteur",
    });
  };

  const handleOpenDetails = () => {
    playSound("select");
    onNavigateAway?.();
    void navigate({
      to: "/anime/$id",
      params: { id: animeSlug },
      search: {
        season: resume?.season,
        episode: resume?.episode,
      },
    });
  };

  const handleToggleFavorite = () => {
    playSound("select");
    if (!activeProfileId) {
      onNavigateAway?.();
      void navigate({ to: "/profils" });
      return;
    }
    if (!inList) {
      void addToWatchList({
        animeId: media.id,
        title,
        coverImage: cover,
        status: "Favoris",
        isFavorite: true,
        episode: resume?.episode ?? 1,
        totalEpisodes: totalEp || 12,
        language: preferences.defaultLanguage,
      });
      return;
    }
    if (isFav) {
      void removeFromWatchList(media.id);
    } else {
      void updateWatchEntry(media.id, { isFavorite: true, status: "Favoris" });
    }
  };

  const synopsis = preferences.spoilerFree
    ? "Mode anti-spoiler actif — ouvre la fiche complète pour lire le synopsis."
    : cleanDescription(media.description) ||
      "Découvre les épisodes en VOSTFR et VF directement sur grand écran.";

  const metaParts = [
    score ? `★ ${score}` : null,
    media.seasonYear ? String(media.seasonYear) : null,
    statusLabel,
    totalEp > 0 ? `${totalEp} ép.` : null,
    formatLabel,
    "VOSTFR · VF",
  ].filter(Boolean);

  return (
    <div
      ref={cardRef}
      data-tv-card-id={media.id}
      data-tv-expanded={expanded ? "true" : "false"}
      className={cn(
        "tv-push-card relative shrink-0 self-stretch overflow-hidden rounded-2xl border transition-[width,flex-basis,border-color,box-shadow,transform] will-change-[width,transform]",
        settings.performanceMode
          ? "duration-150"
          : "duration-350 ease-[cubic-bezier(0.16,1,0.3,1)]",
        expanded
          ? "w-[660px] basis-[660px] z-20"
          : "w-[196px] basis-[196px] border-white/[0.09] bg-surface/90",
      )}
      style={
        expanded
          ? {
              backgroundImage: palette.surfaceGradient,
              borderColor: palette.borderColor,
              boxShadow: settings.performanceMode ? undefined : palette.glowShadow,
            }
          : undefined
      }
    >
      {!expanded ? (
        <button
          ref={triggerRef}
          type="button"
          data-tv-focusable="true"
          data-tv-id={`${sectionId}-card-${media.id}`}
          onFocus={handleTriggerFocus}
          onBlur={handleTriggerBlur}
          onClick={() => {
            clearDwell();
            playSound("select");
            onRequestExpand();
            window.setTimeout(() => {
              watchBtnRef.current?.focus({ preventScroll: true });
            }, 60);
          }}
          aria-expanded={false}
          aria-label={`${title} — ouvrir les détails`}
          className="tv-focusable group flex h-full w-full flex-col text-left outline-hidden"
        >
          <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#101016]">
            {cover ? (
              <img
                src={cover}
                alt={title}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-300 group-focus:scale-[1.04]"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
                <Film className="h-7 w-7 text-muted-foreground/60" />
                <span className="line-clamp-2 text-xs font-medium text-muted-foreground">
                  {title}
                </span>
              </div>
            )}

            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

            {rank !== undefined ? (
              <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-2xl font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] tabular-nums">
                {String(rank).padStart(2, "0")}
              </span>
            ) : null}

            {resume ? (
              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${Math.min(100, Math.max(6, resume.pct))}%` }}
                />
              </div>
            ) : null}
          </div>

          <div className="flex flex-1 flex-col justify-between p-3">
            <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
              {title}
            </p>
            <p className="mt-1.5 truncate font-mono text-xs text-muted-foreground tabular-nums">
              {resume
                ? `Ép. ${resume.episode}/${resume.totalEpisodes}`
                : [score ? `★ ${score}` : null, media.seasonYear].filter(Boolean).join(" · ") ||
                  "VOSTFR · VF"}
            </p>
          </div>
        </button>
      ) : (
        <div
          className="relative flex h-full w-[660px] items-stretch gap-5 p-5"
          style={{ color: palette.textPrimary }}
        >
          {/* Ambient color accent glow inside panel */}
          {!settings.performanceMode ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full opacity-30 blur-3xl"
              style={{ backgroundColor: palette.accentHex }}
            />
          ) : null}

          {/* Poster column */}
          <div className="relative z-10 w-[184px] shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black/40 shadow-2xl">
            {cover ? (
              <img
                src={cover}
                alt={title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-surface">
                <Film className="h-8 w-8 text-muted-foreground" />
              </div>
            )}
            {resume ? (
              <div className="absolute inset-x-0 bottom-0 bg-black/75 px-3 py-2">
                <p className="font-mono text-[11px] font-semibold text-white tabular-nums">
                  {resume.season ? `S${resume.season} · ` : ""}Ép. {resume.episode}/
                  {resume.totalEpisodes}
                </p>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.max(6, resume.pct))}%`,
                      backgroundColor: palette.accentHex,
                    }}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Details & D-Pad Action column */}
          <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between">
            <div>
              {/* Clean unboxed metadata */}
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-medium tabular-nums"
                style={{ color: palette.textSecondary }}
              >
                {metaParts.map((part, idx) => (
                  <span key={`${part}-${idx}`} className="inline-flex items-center gap-1.5">
                    {idx > 0 ? <span aria-hidden="true">·</span> : null}
                    {idx === 0 && score ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-white">
                        <Star
                          className="h-3.5 w-3.5 fill-current"
                          style={{ color: palette.accentHex }}
                        />
                        {score}
                      </span>
                    ) : (
                      <span>{part}</span>
                    )}
                  </span>
                ))}
              </div>

              <h3 className="mt-2 line-clamp-2 font-serif text-2xl font-medium leading-[1.12] tracking-tight text-white">
                {title}
              </h3>

              {altTitle ? (
                <p
                  className="mt-0.5 truncate font-mono text-xs"
                  style={{ color: palette.textSecondary }}
                >
                  {altTitle}
                </p>
              ) : null}

              {media.genres.length > 0 ? (
                <p
                  className="mt-2 truncate text-xs font-medium"
                  style={{ color: palette.accentHex }}
                >
                  {media.genres.slice(0, 4).map(genreLabel).join(" · ")}
                </p>
              ) : null}

              <p
                className="mt-2.5 line-clamp-3 text-sm leading-relaxed"
                style={{ color: palette.textSecondary }}
              >
                {synopsis}
              </p>
            </div>

            {/* Navigable D-Pad Action Buttons */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                ref={watchBtnRef}
                type="button"
                data-tv-focusable="true"
                data-tv-id={`${sectionId}-card-${media.id}-watch`}
                onClick={handleWatch}
                className="tv-focusable inline-flex h-12 items-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-[#09090d] shadow-lg transition-transform whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{resume ? `Reprendre Ép. ${resume.episode}` : "Regarder"}</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                data-tv-id={`${sectionId}-card-${media.id}-details`}
                onClick={handleOpenDetails}
                className="tv-focusable inline-flex h-12 items-center gap-2 rounded-xl border border-white/20 bg-black/35 px-4 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Info className="h-4 w-4" />
                <span>Épisodes</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                data-tv-id={`${sectionId}-card-${media.id}-fav`}
                onClick={handleToggleFavorite}
                aria-pressed={isFav || inList}
                aria-label={isFav ? `Retirer ${title} des favoris` : `Ajouter ${title} aux favoris`}
                className={cn(
                  "tv-focusable inline-flex h-12 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors whitespace-nowrap",
                  isFav || inList
                    ? "border-white/40 bg-white/20 text-white"
                    : "border-white/20 bg-black/35 text-white/90",
                )}
              >
                {isFav ? (
                  <Heart className="h-4 w-4 fill-current" style={{ color: palette.accentHex }} />
                ) : inList ? (
                  <BookmarkCheck className="h-4 w-4" style={{ color: palette.accentHex }} />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                <span>{isFav ? "Favori" : inList ? "Suivi" : "Favoris"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
