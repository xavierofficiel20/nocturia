import { useEffect, useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bookmark, Check, Clock, Flame, Play, Settings, Users } from "lucide-react";
import type { Media } from "@/lib/anilist";
import { useProfile, type HistoryItem, type WatchListEntry } from "@/lib/profiles";
import { useNocturiaExtras } from "@/lib/nocturia-extras";
import { useTV } from "@/lib/tv-context";
import { TVExpandableRow } from "@/components/tv/TVExpandableRow";
import { cn } from "@/lib/utils";

function entryToMedia(entry: WatchListEntry): Media {
  return {
    id: entry.animeId,
    title: { romaji: entry.title, english: null, native: null, userPreferred: entry.title },
    coverImage: { extraLarge: entry.coverImage, large: entry.coverImage, color: null },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    season: null,
    format: null,
    episodes: entry.totalEpisodes || null,
    status: null,
    description: `${entry.status} · Épisode ${entry.episode}${entry.totalEpisodes ? ` / ${entry.totalEpisodes}` : ""}`,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

function historyToMedia(item: HistoryItem): Media {
  return {
    id: item.animeId,
    title: { romaji: item.title, english: null, native: null, userPreferred: item.title },
    coverImage: { extraLarge: item.coverImage, large: item.coverImage, color: null },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    season: null,
    format: null,
    episodes: item.totalEpisodes || null,
    status: null,
    description: `Reprendre S${item.season} · Ép. ${item.episode}${item.totalEpisodes ? ` / ${item.totalEpisodes}` : ""} (${item.language})`,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

export function TVProfileView() {
  const { profiles, activeProfile, selectProfile, watchList, watchHistory } = useProfile();
  const extras = useNocturiaExtras();
  const { playSound, setContextHints } = useTV();
  const navigate = useNavigate();

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Sélectionner" },
      { key: "◄ ► ▲ ▼", label: "Naviguer" },
      { key: "Retour", label: "Sidebar" },
      { key: "M", label: "Menu rapide" },
    ]);
  }, [setContextHints]);

  const episodesWatched = useMemo(
    () => watchList.reduce((acc, e) => acc + Math.max(0, e.episode), 0),
    [watchList],
  );
  const hoursWatched = Math.round((episodesWatched * 24) / 60);

  const resumeMedia = useMemo(() => watchHistory.slice(0, 10).map(historyToMedia), [watchHistory]);
  const listMedia = useMemo(() => watchList.slice(0, 10).map(entryToMedia), [watchList]);

  if (!activeProfile) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-10">
        <div className="max-w-xl rounded-[2rem] border border-white/[0.1] bg-surface/90 p-10 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Profil TV</p>
          <h1 className="mt-3 font-serif text-4xl font-medium text-foreground">
            Aucun profil connecté
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            Connectez-vous ou créez un profil Nocturia pour synchroniser votre progression.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-profile-open-profiles"
              onClick={() => {
                playSound("select");
                void navigate({ to: "/profils" });
              }}
              className="tv-focusable inline-flex h-13 items-center gap-2 rounded-2xl bg-primary px-7 text-base font-semibold text-primary-foreground"
            >
              <Users className="h-5 w-5" />
              Gérer les profils
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-profile-open-settings"
              onClick={() => {
                playSound("select");
                void navigate({ to: "/parametres" });
              }}
              className="tv-focusable inline-flex h-13 items-center gap-2 rounded-2xl border border-white/[0.14] bg-white/[0.06] px-7 text-base font-semibold text-foreground"
            >
              <Settings className="h-5 w-5" />
              Paramètres TV
            </button>
          </div>
        </div>
      </div>
    );
  }

  const initials = activeProfile.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="space-y-10 px-10 pt-8 pb-20">
      {/* 2-Column TV Identity + Profile Switcher */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Identity & Stats */}
        <section
          data-tv-section="tv-profile-identity"
          className="rounded-[2rem] border border-white/[0.1] bg-surface/90 p-8"
        >
          <div className="flex items-center gap-6">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-3xl border border-white/[0.14] bg-background">
              {activeProfile.avatarUrl ? (
                <img
                  src={activeProfile.avatarUrl}
                  alt={activeProfile.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className={cn(
                    "grid h-full w-full place-items-center font-serif text-4xl font-semibold text-white",
                    activeProfile.accentGradient,
                  )}
                >
                  {initials}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">
                {activeProfile.isPrimary ? "Profil principal" : "Profil Nocturia"}
              </p>
              <h1 className="mt-1 truncate font-serif text-4xl font-medium text-foreground">
                {activeProfile.name}
              </h1>
              {activeProfile.bio ? (
                <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                  {activeProfile.bio}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-7 grid grid-cols-4 gap-4 border-t border-white/[0.08] pt-6">
            <div>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Bookmark className="h-3.5 w-3.5 text-primary" />
                Animés
              </p>
              <p className="mt-1 font-serif text-3xl font-medium tabular-nums text-foreground">
                {watchList.length}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Play className="h-3.5 w-3.5 text-primary" />
                Épisodes
              </p>
              <p className="mt-1 font-serif text-3xl font-medium tabular-nums text-foreground">
                {episodesWatched}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                Temps
              </p>
              <p className="mt-1 font-serif text-3xl font-medium tabular-nums text-foreground">
                {hoursWatched}h
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Flame className="h-3.5 w-3.5 text-primary" />
                Série
              </p>
              <p className="mt-1 font-serif text-3xl font-medium tabular-nums text-foreground">
                {extras.streakDays}j
              </p>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-profile-goto-list"
              onClick={() => {
                playSound("select");
                void navigate({ to: "/ma-liste" });
              }}
              className="tv-focusable inline-flex h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-semibold text-primary-foreground"
            >
              <Bookmark className="h-4 w-4" />
              Ouvrir Ma Liste
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-profile-goto-settings"
              onClick={() => {
                playSound("select");
                void navigate({ to: "/parametres" });
              }}
              className="tv-focusable inline-flex h-12 items-center gap-2 rounded-2xl border border-white/[0.14] bg-white/[0.06] px-6 text-sm font-semibold text-foreground"
            >
              <Settings className="h-4 w-4" />
              Paramètres TV
            </button>
          </div>
        </section>

        {/* Quick Profile Switcher */}
        <section
          data-tv-section="tv-profile-switcher"
          className="rounded-[2rem] border border-white/[0.1] bg-surface/90 p-8"
        >
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">
            Changer d&apos;utilisateur
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-foreground">
            Profils disponibles ({profiles.length})
          </h2>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {profiles.map((p) => {
              const isCurrent = p.id === activeProfile.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-tv-focusable="true"
                  data-tv-id={`tv-profile-pick-${p.id}`}
                  onClick={() => {
                    playSound("select");
                    selectProfile(p.id);
                  }}
                  className={cn(
                    "tv-focusable flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-colors",
                    isCurrent
                      ? "border-primary bg-primary/18 text-foreground"
                      : "border-white/[0.1] bg-background/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/[0.12]">
                    {p.avatarUrl ? (
                      <img
                        src={p.avatarUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className={cn(
                          "grid h-full w-full place-items-center font-serif text-xl font-semibold text-white",
                          p.accentGradient,
                        )}
                      >
                        {p.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-foreground">{p.name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {isCurrent ? "Actif" : "Sélectionner"}
                    </p>
                  </div>
                  {isCurrent ? <Check className="h-5 w-5 shrink-0 text-primary" /> : null}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Push-Expand Rows */}
      {resumeMedia.length > 0 ? (
        <TVExpandableRow
          sectionId="profile-resume"
          eyebrow="Historique"
          title="Reprendre la lecture"
          items={resumeMedia.map((media) => ({ media }))}
        />
      ) : null}

      {listMedia.length > 0 ? (
        <TVExpandableRow
          sectionId="profile-list"
          eyebrow="Bibliothèque"
          title="Dans Ma Liste"
          items={listMedia.map((media) => ({ media }))}
        />
      ) : null}
    </div>
  );
}
