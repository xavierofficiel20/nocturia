import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bookmark, Clock, History, Play, Shuffle, Trash2 } from "lucide-react";
import type { Media } from "@/lib/anilist";
import {
  useProfile,
  type HistoryItem,
  type WatchListEntry,
  type WatchStatus,
} from "@/lib/profiles";
import { useTV } from "@/lib/tv-context";
import { TVExpandableRow } from "@/components/tv/TVExpandableRow";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

type TVListTab = WatchStatus | "Historique";

const TABS: { id: TVListTab; label: string }[] = [
  { id: "En cours", label: "En cours" },
  { id: "À voir", label: "À voir" },
  { id: "Terminés", label: "Terminés" },
  { id: "Favoris", label: "Favoris" },
  { id: "Historique", label: "Historique" },
];

function watchEntryToMedia(entry: WatchListEntry): Media {
  return {
    id: entry.animeId,
    title: {
      romaji: entry.title,
      english: null,
      native: null,
      userPreferred: entry.title,
    },
    coverImage: {
      extraLarge: entry.coverImage,
      large: entry.coverImage,
      color: null,
    },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    season: null,
    format: null,
    episodes: entry.totalEpisodes || null,
    status: entry.status === "Terminés" ? "FINISHED" : "RELEASING",
    description: `Statut dans votre liste : ${entry.status} · Épisode ${entry.episode}${entry.totalEpisodes ? ` sur ${entry.totalEpisodes}` : ""} (${entry.language}).`,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

function historyItemToMedia(item: HistoryItem): Media {
  return {
    id: item.animeId,
    title: {
      romaji: item.title,
      english: null,
      native: null,
      userPreferred: item.title,
    },
    coverImage: {
      extraLarge: item.coverImage,
      large: item.coverImage,
      color: null,
    },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    season: null,
    format: null,
    episodes: item.totalEpisodes || null,
    status: null,
    description: `Dernier visionnage : Saison ${item.season}, Épisode ${item.episode}${item.totalEpisodes ? ` sur ${item.totalEpisodes}` : ""} (${item.language}).`,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

export function TVMyListView() {
  const { activeProfile, watchList, watchHistory, removeFromHistory } = useProfile();
  const { playSound, setContextHints } = useTV();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TVListTab>("En cours");

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Déplier / Regarder" },
      { key: "◄ ► ▲ ▼", label: "Naviguer" },
      { key: "Retour", label: "Sidebar" },
      { key: "M", label: "Menu rapide" },
    ]);
  }, [setContextHints]);

  const stats = useMemo(() => {
    const totalEpisodes = watchList.reduce((acc, item) => acc + Math.max(0, item.episode), 0);
    const hours = Math.round((totalEpisodes * 24) / 60);
    return {
      total: watchList.length,
      totalEpisodes,
      hours,
      historyCount: watchHistory.length,
    };
  }, [watchHistory.length, watchList]);

  const displayedMedia = useMemo(() => {
    if (activeTab === "Historique") {
      return watchHistory.map(historyItemToMedia);
    }
    return watchList
      .filter((item) =>
        activeTab === "Favoris"
          ? item.isFavorite || item.status === "Favoris"
          : item.status === activeTab,
      )
      .map(watchEntryToMedia);
  }, [activeTab, watchHistory, watchList]);

  const rows = useMemo(() => {
    const chunks: Media[][] = [];
    for (let i = 0; i < displayedMedia.length; i += 5) {
      chunks.push(displayedMedia.slice(i, i + 5));
    }
    return chunks;
  }, [displayedMedia]);

  const handleRandomPick = () => {
    playSound("select");
    const pool = displayedMedia.length > 0 ? displayedMedia : watchList.map(watchEntryToMedia);
    if (pool.length === 0) return;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (!chosen) return;
    void navigate({
      to: "/anime/$id",
      params: {
        id: buildAnimeSlugParam(chosen.id, chosen.title.english || chosen.title.romaji),
      },
      search: { season: undefined, episode: undefined },
    });
  };

  if (!activeProfile) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-10">
        <div
          data-tv-section="tv-maliste-empty-profile"
          className="max-w-xl rounded-[2rem] border border-white/[0.1] bg-surface/90 p-10 text-center"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
            Bibliothèque TV
          </p>
          <h1 className="mt-3 font-serif text-4xl font-medium text-foreground">
            Aucun profil actif
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Sélectionnez ou créez un profil Nocturia pour retrouver votre liste, vos favoris et
            votre historique sur grand écran.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-maliste-go-profiles"
              onClick={() => {
                playSound("select");
                void navigate({ to: "/profils" });
              }}
              className="tv-focusable inline-flex h-13 items-center gap-2.5 rounded-2xl bg-primary px-7 text-base font-semibold text-primary-foreground"
            >
              Ouvrir les profils
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-maliste-go-catalogue"
              onClick={() => {
                playSound("select");
                void navigate({ to: "/catalogue" });
              }}
              className="tv-focusable inline-flex h-13 items-center gap-2.5 rounded-2xl border border-white/[0.14] bg-white/[0.06] px-7 text-base font-semibold text-foreground"
            >
              Explorer le catalogue
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 px-10 pt-8 pb-20">
      {/* Header */}
      <header
        data-tv-section="tv-maliste-header"
        className="flex flex-wrap items-end justify-between gap-6"
      >
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
            Bibliothèque · {activeProfile.name}
          </p>
          <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-foreground xl:text-5xl">
            Ma Liste &amp; Historique
          </h1>
          <p className="mt-2 font-mono text-sm text-muted-foreground tabular-nums">
            {stats.total} animés · {stats.totalEpisodes} épisodes vus · ~{stats.hours}h ·{" "}
            {stats.historyCount} dans l&apos;historique
          </p>
        </div>

        <div className="flex items-center gap-3">
          {watchList.length > 0 ? (
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-maliste-random"
              onClick={handleRandomPick}
              className="tv-focusable inline-flex h-12 items-center gap-2.5 rounded-2xl border border-primary/40 bg-primary/15 px-5 text-sm font-semibold text-foreground"
            >
              <Shuffle className="h-4 w-4 text-primary" />
              Choisir un animé pour moi
            </button>
          ) : null}
        </div>
      </header>

      {/* Tabs */}
      <div
        data-tv-section="tv-maliste-tabs"
        role="tablist"
        aria-label="Catégories de Ma Liste"
        className="flex flex-wrap items-center gap-3"
      >
        {TABS.map((t) => {
          const active = activeTab === t.id;
          const count =
            t.id === "Historique"
              ? watchHistory.length
              : watchList.filter((e) =>
                  t.id === "Favoris" ? e.isFavorite || e.status === "Favoris" : e.status === t.id,
                ).length;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-tv-focusable="true"
              data-tv-id={`tv-maliste-tab-${t.id}`}
              onClick={() => {
                playSound("select");
                setActiveTab(t.id);
              }}
              className={cn(
                "tv-focusable inline-flex h-12 items-center gap-2.5 rounded-2xl border px-5 text-sm font-semibold transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-white/[0.1] bg-surface/85 text-muted-foreground hover:text-foreground",
              )}
            >
              {t.id === "Historique" ? (
                <History className="h-4 w-4" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
              <span>{t.label}</span>
              <span className="font-mono text-xs opacity-80 tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      {/* History Quick Actions Strip */}
      {activeTab === "Historique" && watchHistory.length > 0 ? (
        <section data-tv-section="tv-maliste-history-strip" className="space-y-3">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
            Reprise rapide
          </p>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {watchHistory.slice(0, 4).map((item) => {
              const total = item.totalEpisodes > 0 ? item.totalEpisodes : 12;
              const pct = Math.min(100, Math.round((item.episode / total) * 100));
              return (
                <div
                  key={item.animeId}
                  className="flex items-center gap-4 rounded-2xl border border-white/[0.09] bg-surface/85 p-3.5"
                >
                  {item.coverImage ? (
                    <img
                      src={item.coverImage}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-24 w-16 shrink-0 rounded-xl object-cover"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-xl font-medium text-foreground">
                      {item.title}
                    </p>
                    <p className="mt-1 flex items-center gap-2 font-mono text-xs text-primary tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      Saison {item.season} · Épisode {item.episode} / {total} ({item.language})
                    </p>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-history-resume-${item.animeId}`}
                      onClick={() => {
                        playSound("select");
                        void navigate({
                          to: "/anime/$id",
                          params: { id: buildAnimeSlugParam(item.animeId, item.title) },
                          search: { season: item.season, episode: item.episode },
                        });
                      }}
                      className="tv-focusable inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Reprendre
                    </button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-history-del-${item.animeId}`}
                      aria-label={`Retirer ${item.title} de l'historique`}
                      onClick={() => {
                        playSound("back");
                        removeFromHistory(item.animeId);
                      }}
                      className="tv-focusable grid h-11 w-11 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.05] text-muted-foreground hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Push-Expand Rows */}
      {rows.length === 0 ? (
        <div
          data-tv-section="tv-maliste-empty"
          className="rounded-3xl border border-white/[0.09] bg-surface/80 p-12 text-center"
        >
          <p className="font-serif text-2xl text-foreground">Aucun animé dans « {activeTab} »</p>
          <p className="mt-2 text-base text-muted-foreground">
            Ajoutez vos animés préférés depuis le catalogue ou lancez un épisode.
          </p>
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-maliste-browse"
            onClick={() => {
              playSound("select");
              void navigate({ to: "/catalogue" });
            }}
            className="tv-focusable mt-6 inline-flex h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-semibold text-primary-foreground"
          >
            Parcourir le catalogue
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((chunk, idx) => (
            <TVExpandableRow
              key={`${activeTab}-${idx}`}
              sectionId={`maliste-${activeTab}-${idx}`}
              title={idx === 0 ? activeTab : `${activeTab} — Suite ${idx + 1}`}
              eyebrow={idx === 0 ? `${displayedMedia.length} titres` : undefined}
              items={chunk.map((media) => ({ media }))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
