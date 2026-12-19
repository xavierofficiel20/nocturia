"use client";

import type { RefObject } from "react";
import { Play } from "lucide-react";
import type { DisplayEpisode, DisplaySeason, HeiwaPlayerLang } from "@/lib/heiwa-seasons";
import { cn } from "@/lib/utils";

const EPISODE_CHUNK_SIZE = 50;

interface EpisodeSelectorPanelProps {
  displaySeasons: readonly DisplaySeason[];
  activeSeasonMeta: DisplaySeason;
  currentTmdbSeason: number;
  currentTmdbEpisode: number;
  currentDisplaySeason: number;
  currentDisplayEpisode: number;
  onSelectDisplaySeason: (seasonNumber: number) => void;
  onSelectEpisode: (tmdbSeason: number, tmdbEpisode: number) => void;
  preferredLang: HeiwaPlayerLang | "auto";
  onSelectLang: (lang: HeiwaPlayerLang | "auto") => void;
  sideBySide: boolean;
  fallbackCover: string | null;
  episodeChunkIndex: number;
  onSelectChunkIndex: (idx: number) => void;
  episodeGridRef: RefObject<HTMLDivElement | null>;
}

export function EpisodeSelectorPanel({
  displaySeasons,
  activeSeasonMeta,
  currentTmdbSeason,
  currentTmdbEpisode,
  currentDisplaySeason,
  currentDisplayEpisode,
  onSelectDisplaySeason,
  onSelectEpisode,
  preferredLang,
  onSelectLang,
  sideBySide,
  fallbackCover,
  episodeChunkIndex,
  onSelectChunkIndex,
  episodeGridRef,
}: EpisodeSelectorPanelProps) {
  const allEpisodes = activeSeasonMeta.episodes;

  const episodeChunks =
    allEpisodes.length > EPISODE_CHUNK_SIZE
      ? Array.from({ length: Math.ceil(allEpisodes.length / EPISODE_CHUNK_SIZE) }, (_, idx) => {
          const items = allEpisodes.slice(idx * EPISODE_CHUNK_SIZE, (idx + 1) * EPISODE_CHUNK_SIZE);
          return {
            start: items[0]?.displayEpisode ?? idx * EPISODE_CHUNK_SIZE + 1,
            end: items[items.length - 1]?.displayEpisode ?? (idx + 1) * EPISODE_CHUNK_SIZE,
            items,
          };
        })
      : null;

  const safeChunkIndex =
    episodeChunks && episodeChunkIndex < episodeChunks.length ? episodeChunkIndex : 0;
  const visibleEpisodes: readonly DisplayEpisode[] = episodeChunks
    ? (episodeChunks[safeChunkIndex]?.items ?? allEpisodes)
    : allEpisodes;

  const hasRichMetadata = visibleEpisodes.some((ep) => Boolean(ep.thumbnail || ep.title));

  return (
    <aside
      aria-label="Sélection des saisons et épisodes"
      className={cn(
        "flex w-full min-w-0 flex-col rounded-2xl border border-white/[0.11] bg-white/[0.045] p-4 shadow-[0_24px_64px_-28px_rgba(0,0,0,0.72)] backdrop-blur-2xl",
        sideBySide && "lg:max-h-[520px]",
      )}
    >
      {/* En-tête : titre, compteur & sélecteur de langue officiel (?lang=...) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-sm font-semibold text-foreground">Épisodes</h2>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {activeSeasonMeta.episodeCount} ép.
          </span>
        </div>

        <div
          className="flex items-center gap-0.5 rounded-lg bg-white/[0.04] p-0.5"
          role="group"
          aria-label="Langue vidéo"
        >
          {(
            [
              { id: "auto", label: "Auto" },
              { id: "vostfr", label: "VOSTFR" },
              { id: "vf", label: "VF" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectLang(opt.id)}
              aria-pressed={preferredLang === opt.id}
              className={cn(
                "h-6 rounded-md px-2 font-mono text-[10.5px] font-medium transition-colors whitespace-nowrap",
                preferredLang === opt.id
                  ? "bg-white/15 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Cartes de saisons visuelles (Saison 1 · 2023 · 28 ép., Saison 2 · 2026 · 10 ép., Spéciaux…) */}
      {displaySeasons.length > 1 ? (
        <div
          className="no-scrollbar mt-3 flex shrink-0 items-stretch gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Saisons"
        >
          {displaySeasons.map((seasonItem) => {
            const isSelected = seasonItem.displaySeason === activeSeasonMeta.displaySeason;
            const isPlayingSeason = seasonItem.displaySeason === currentDisplaySeason;
            const thumb = seasonItem.thumbnail || fallbackCover;
            const seasonLabel =
              seasonItem.displaySeason === 0 ? "Spéciaux" : `Saison ${seasonItem.displaySeason}`;
            const metaLine = [
              seasonItem.year ? String(seasonItem.year) : null,
              `${seasonItem.episodeCount} ép.`,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <button
                key={seasonItem.displaySeason}
                type="button"
                onClick={() => onSelectDisplaySeason(seasonItem.displaySeason)}
                aria-pressed={isSelected}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-xl border p-1.5 pr-3 text-left transition-all active:scale-[0.98]",
                  isSelected
                    ? "border-primary/60 bg-primary/18 text-foreground"
                    : "border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:border-white/20 hover:bg-white/[0.06] hover:text-foreground",
                )}
              >
                <div className="relative aspect-video w-14 shrink-0 overflow-hidden rounded-lg bg-white/[0.06]">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/10 to-white/[0.02] font-mono text-[10px] font-semibold text-foreground/70">
                      S{seasonItem.displaySeason}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-foreground">
                      {seasonLabel}
                    </span>
                    {isPlayingSeason ? (
                      <Play className="h-2.5 w-2.5 shrink-0 fill-primary text-primary" />
                    ) : null}
                  </div>
                  <p className="mt-0.5 whitespace-nowrap font-mono text-[10.5px] text-muted-foreground tabular-nums">
                    {metaLine}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Plages d'épisodes pour les longues séries (> 50 ép.) */}
      {episodeChunks ? (
        <div className="no-scrollbar mt-2.5 flex shrink-0 items-center gap-1.5 overflow-x-auto pb-1">
          {episodeChunks.map((chunk, idx) => {
            const active = idx === safeChunkIndex;
            return (
              <button
                key={chunk.start}
                type="button"
                onClick={() => onSelectChunkIndex(idx)}
                className={cn(
                  "h-7 shrink-0 rounded-md px-2.5 font-mono text-[11px] tabular-nums transition-colors",
                  active
                    ? "bg-white/15 font-semibold text-foreground"
                    : "bg-white/[0.03] text-muted-foreground hover:bg-white/[0.08] hover:text-foreground",
                )}
              >
                {chunk.start}–{chunk.end}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Liste / Grille des épisodes */}
      {hasRichMetadata ? (
        sideBySide ? (
          /* Mode Latéral (style lecteur vidéo : miniature 16:9 + titre français + durée) */
          <div
            ref={episodeGridRef}
            className="mt-3 flex max-h-[380px] min-h-0 flex-col gap-1.5 overflow-y-auto pr-1 lg:max-h-none lg:flex-1"
          >
            {visibleEpisodes.map((ep) => {
              const isActive =
                ep.tmdbSeason === currentTmdbSeason && ep.tmdbEpisode === currentTmdbEpisode;
              const isWatched =
                activeSeasonMeta.displaySeason === currentDisplaySeason &&
                ep.displayEpisode < currentDisplayEpisode;
              const epNumPadded = String(ep.displayEpisode).padStart(2, "0");
              const thumb = ep.thumbnail || fallbackCover;
              const titleText = ep.title || `Épisode ${ep.displayEpisode}`;

              return (
                <button
                  key={`${ep.tmdbSeason}:${ep.tmdbEpisode}`}
                  type="button"
                  onClick={() => onSelectEpisode(ep.tmdbSeason, ep.tmdbEpisode)}
                  aria-current={isActive ? "true" : undefined}
                  aria-label={`Saison ${activeSeasonMeta.displaySeason} Épisode ${ep.displayEpisode}`}
                  title={`Saison ${activeSeasonMeta.displaySeason} · Épisode ${ep.displayEpisode} — ${titleText}`}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-xl border p-1.5 text-left transition-all active:scale-[0.99]",
                    isActive
                      ? "border-primary/60 bg-primary/18 text-foreground"
                      : isWatched
                        ? "border-transparent bg-white/[0.02] text-muted-foreground/80 hover:border-white/12 hover:bg-white/[0.06] hover:text-foreground"
                        : "border-transparent bg-white/[0.03] text-foreground/90 hover:border-white/15 hover:bg-white/[0.07]",
                  )}
                >
                  <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-black/50">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={titleText}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/10 to-white/[0.02] font-mono text-xs font-semibold text-foreground/60">
                        {epNumPadded}
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                      {epNumPadded}
                    </span>
                    {ep.runtime ? (
                      <span className="absolute bottom-1 right-1.5 font-mono text-[9.5px] font-medium text-white/90 tabular-nums drop-shadow">
                        {ep.runtime} min
                      </span>
                    ) : null}
                    {isActive ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg">
                          <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
                        </span>
                      </span>
                    ) : null}
                  </div>

                  <div className="min-w-0 flex-1 pr-1">
                    <p
                      className={cn(
                        "line-clamp-2 text-[12.5px] font-medium leading-snug",
                        isActive ? "text-foreground" : "text-foreground/90",
                      )}
                    >
                      {titleText}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                      <span>Ép. {epNumPadded}</span>
                      {ep.languages && ep.languages.length > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{ep.languages.join(" / ")}</span>
                        </>
                      ) : ep.runtime ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{ep.runtime} min</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          /* Mode Cinéma / Pleine largeur (grille 4 colonnes de cartes 16:9 riches avec miniature, durée et titre français) */
          <div
            ref={episodeGridRef}
            className="mt-4 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4"
          >
            {visibleEpisodes.map((ep) => {
              const isActive =
                ep.tmdbSeason === currentTmdbSeason && ep.tmdbEpisode === currentTmdbEpisode;
              const isWatched =
                activeSeasonMeta.displaySeason === currentDisplaySeason &&
                ep.displayEpisode < currentDisplayEpisode;
              const epNumPadded = String(ep.displayEpisode).padStart(2, "0");
              const thumb = ep.thumbnail || fallbackCover;
              const titleText = ep.title || `Épisode ${ep.displayEpisode}`;

              return (
                <button
                  key={`${ep.tmdbSeason}:${ep.tmdbEpisode}`}
                  type="button"
                  onClick={() => onSelectEpisode(ep.tmdbSeason, ep.tmdbEpisode)}
                  aria-current={isActive ? "true" : undefined}
                  aria-label={`Saison ${activeSeasonMeta.displaySeason} Épisode ${ep.displayEpisode}`}
                  title={`Saison ${activeSeasonMeta.displaySeason} · Épisode ${ep.displayEpisode} — ${titleText}`}
                  className="group flex flex-col text-left transition-transform active:scale-[0.99]"
                >
                  <div
                    className={cn(
                      "relative aspect-video w-full overflow-hidden rounded-xl border bg-black/50 transition-all",
                      isActive
                        ? "border-primary ring-2 ring-primary/45"
                        : "border-white/[0.08] group-hover:border-white/25",
                    )}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={titleText}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className={cn(
                          "h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]",
                          isWatched && !isActive && "opacity-75",
                        )}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/10 to-white/[0.02] font-mono text-sm font-semibold text-foreground/60">
                        {epNumPadded}
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                    <span className="absolute left-2 top-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                      {epNumPadded}
                    </span>
                    {ep.runtime ? (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-white/95 tabular-nums">
                        {ep.runtime} min
                      </span>
                    ) : null}
                    {isActive ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <span className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground shadow-xl">
                          <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                        </span>
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "mt-2 line-clamp-2 text-xs font-medium leading-snug sm:text-[13px]",
                      isActive
                        ? "text-primary"
                        : isWatched
                          ? "text-muted-foreground"
                          : "text-foreground/92 group-hover:text-foreground",
                    )}
                  >
                    {titleText}
                  </p>
                  {ep.languages && ep.languages.length > 0 ? (
                    <p className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
                      {ep.languages.join(" · ")}
                    </p>
                  ) : null}
                </button>
              );
            })}
          </div>
        )
      ) : (
        /* Mode compact numéroté (repli si un animé n'a aucune miniature ni titre d'épisode) */
        <div
          ref={episodeGridRef}
          className={cn(
            "mt-3 grid min-h-0 gap-1.5 overflow-y-auto pr-0.5",
            sideBySide
              ? "max-h-[320px] grid-cols-5 sm:grid-cols-6 lg:max-h-none lg:flex-1 lg:grid-cols-4"
              : "grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12",
          )}
        >
          {visibleEpisodes.map((ep) => {
            const isActive =
              ep.tmdbSeason === currentTmdbSeason && ep.tmdbEpisode === currentTmdbEpisode;
            const isWatched =
              activeSeasonMeta.displaySeason === currentDisplaySeason &&
              ep.displayEpisode < currentDisplayEpisode;
            return (
              <button
                key={`${ep.tmdbSeason}:${ep.tmdbEpisode}`}
                type="button"
                title={`Saison ${activeSeasonMeta.displaySeason} Épisode ${ep.displayEpisode}`}
                onClick={() => onSelectEpisode(ep.tmdbSeason, ep.tmdbEpisode)}
                aria-current={isActive ? "true" : undefined}
                aria-label={`Saison ${activeSeasonMeta.displaySeason} Épisode ${ep.displayEpisode}`}
                className={cn(
                  "flex h-9 items-center justify-center rounded-lg border font-mono text-xs tabular-nums transition-all active:scale-95",
                  isActive
                    ? "border-primary bg-primary font-semibold text-primary-foreground shadow-[0_6px_18px_-6px_var(--primary)]"
                    : isWatched
                      ? "border-white/[0.06] bg-white/[0.03] text-muted-foreground/75 hover:border-white/25 hover:text-foreground"
                      : "border-white/[0.09] bg-white/[0.05] text-foreground/90 hover:border-primary/45 hover:bg-white/[0.1]",
                )}
              >
                {String(ep.displayEpisode).padStart(2, "0")}
              </button>
            );
          })}
        </div>
      )}
    </aside>
  );
}
