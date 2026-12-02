import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Star, Users } from "lucide-react";
import { browseQuery, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { PageHeader, ErrorNote } from "@/components/nocturia/PageHeader";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/populaires")({
  head: () => ({
    meta: [
      { title: "Animés populaires — Nocturia" },
      {
        name: "description",
        content: "Le classement des animés les plus populaires de tous les temps.",
      },
      { property: "og:title", content: "Animés populaires — Nocturia" },
      { property: "og:description", content: "Le top des animés les plus suivis." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Populaires,
});

function Podium({ media, rank }: { media: Media; rank: number }) {
  return (
    <Link
      to="/anime/$id"
      params={{ id: String(media.id) }}
      search={{ season: undefined, episode: undefined }}
      className={cn(
        "group relative isolate flex min-h-80 flex-col justify-end overflow-hidden rounded-2xl ring-1 ring-line transition hover:ring-ring hover:glow-primary",
        rank === 1 && "md:row-span-2 md:min-h-[34rem]",
      )}
    >
      <img
        src={media.bannerImage ?? media.coverImage.extraLarge ?? ""}
        alt=""
        className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-700 group-hover:scale-105"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/60 to-transparent" />
      <div className="flex items-end gap-4 p-6">
        <img
          src={media.coverImage.large ?? ""}
          alt=""
          className="hidden h-32 w-22 shrink-0 rounded-lg object-cover ring-1 ring-line sm:block"
        />
        <div className="min-w-0">
          <span className="inline-block rounded-full bg-primary px-3 py-1 text-sm font-extrabold text-primary-foreground glow-primary">
            #{rank}
          </span>
          <h2
            className={cn(
              "mt-3 font-extrabold tracking-tight",
              rank === 1 ? "text-3xl sm:text-4xl" : "text-xl",
            )}
          >
            {titleOf(media)}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {scoreOf(media) ? (
              <span className="inline-flex items-center gap-1 text-foreground">
                <Star className="h-3 w-3 fill-primary text-primary" />
                {scoreOf(media)}
              </span>
            ) : null}
            {media.popularity ? (
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3" />
                {Math.round(media.popularity / 1000)} k membres
              </span>
            ) : null}
            <span>{media.genres.slice(0, 2).map(genreLabel).join(" · ")}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function Populaires() {
  const { data, isLoading, isError, error } = useQuery(
    browseQuery({ page: 1, perPage: 33, sort: "POPULARITY_DESC" }),
  );
  const [first, second, third] = data?.media ?? [];
  return (
    <div>
      <PageHeader eyebrow="Classement" title="Populaires">
        Les animés les plus suivis par la communauté AniList.
      </PageHeader>
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        {isError ? (
          <ErrorNote message={error.message} />
        ) : (
          <>
            {first && second && third ? (
              <div className="mb-14 grid gap-4 md:grid-cols-2">
                <Podium media={first} rank={1} />
                <Podium media={second} rank={2} />
                <Podium media={third} rank={3} />
              </div>
            ) : isLoading ? (
              <div className="mb-14 h-[34rem] animate-pulse rounded-2xl bg-surface" />
            ) : null}
            <h2 className="mb-5 text-2xl font-bold tracking-tight">Le classement</h2>
            <AnimeGrid items={data?.media.slice(3)} loading={isLoading} rankOffset={3} />
          </>
        )}
      </div>
    </div>
  );
}
