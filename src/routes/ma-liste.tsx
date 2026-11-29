import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { type Media } from "@/lib/anilist";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { useProfile } from "@/lib/profiles";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/ma-liste")({
  head: () => ({
    meta: [
      { title: "Ma Liste — Nocturia" },
      {
        name: "description",
        content: "Tes animés en cours, à voir, terminés et favoris, regroupés au même endroit.",
      },
      { property: "og:title", content: "Ma Liste — Nocturia" },
      { property: "og:description", content: "Ta liste d'animés et tes favoris." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MaListe,
});

const TABS = ["En cours", "À voir", "Terminés", "Favoris"] as const;
type Tab = (typeof TABS)[number];

function entryToMedia(entry: import("@/lib/profiles").WatchListEntry): Media {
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
    episodes: entry.totalEpisodes,
    status: null,
    description: null,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

function MaListe() {
  const [tab, setTab] = useState<Tab>("En cours");
  const { activeProfile, watchList } = useProfile();

  if (!activeProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6">
        <div className="max-w-md text-center">
          <div className="glass rounded-2xl p-8 text-center shadow-2xl">
            <h2 className="text-2xl font-extrabold tracking-tight">
              Crée un profil pour commencer
            </h2>
            <p className="mt-3 text-muted-foreground">
              Ma Liste et Reprendre la lecture sont propres à chaque profil.
            </p>
            <div className="mt-6">
              <a
                href="/profils"
                className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                Créer mon premier profil
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const items = watchList.filter((e) => e.status === tab);

  return (
    <div>
      <PageHeader eyebrow={`Profil · ${activeProfile.name}`} title="Ma Liste">
        Tout ce que tu regardes, au même endroit.
      </PageHeader>
      <div className="mx-auto max-w-[1400px] space-y-16 px-5 sm:px-10">
        <section>
          <div
            role="tablist"
            className="glass mb-8 inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1 no-scrollbar"
          >
            {TABS.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  "whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition",
                  tab === t
                    ? "bg-primary text-primary-foreground glow-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t}{" "}
                <span className="ml-1 opacity-70">
                  {items.filter((e) => e.status === t).length || ""}
                </span>
              </button>
            ))}
          </div>
          {items.length === 0 ? (
            <div className="glass rounded-2xl p-8 text-center">
              <p className="text-sm text-muted-foreground">
                Aucun animé dans l'onglet "{tab}" pour le moment.
              </p>
              <a
                href="/catalogue"
                className="mt-4 inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                Découvrir le catalogue
              </a>
            </div>
          ) : (
            <div className="anime-grid">
              {items.map((entry) => {
                const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                const pct = total > 0 ? Math.round((entry.episode / total) * 100) : 0;
                return tab === "En cours" ? (
                  <AnimeCard
                    key={entry.animeId}
                    media={entryToMedia(entry)}
                    progress={{
                      label: `Ép. ${entry.episode}`,
                      sub: `Épisode ${entry.episode} / ${total}`,
                      pct,
                    }}
                  />
                ) : (
                  <AnimeCard key={entry.animeId} media={entryToMedia(entry)} />
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
