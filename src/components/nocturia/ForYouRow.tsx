import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { Row } from "./Row";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { fetchRecommendations } from "@/lib/ai-client";
import type { RecommendationItem, TasteItem } from "@/lib/ai.insight.types";

interface LooseEntry {
  animeId?: unknown;
  title?: unknown;
  isFavorite?: unknown;
  status?: unknown;
  episode?: unknown;
  totalEpisodes?: unknown;
}

function toNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toTitle(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function RecommendationCard({ item }: { item: RecommendationItem }) {
  return (
    <Link
      to="/anime/$id"
      params={{ id: String(item.animeId) }}
      className="group block w-[170px] transition-transform duration-200 active:scale-[0.985] sm:w-[200px]"
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-surface ring-1 ring-white/[0.1] transition-all duration-300 group-hover:-translate-y-1 group-hover:ring-white/25">
        {item.coverImage ? (
          <img
            src={item.coverImage}
            alt={item.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-3.5">
          {item.averageScore ? (
            <p className="mb-1 font-mono text-[10.5px] text-white/80 tabular-nums">
              {item.averageScore}% d'affinité
            </p>
          ) : null}
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-white">{item.title}</p>
          <p className="mt-1 line-clamp-3 text-[11.5px] leading-snug text-white/75">
            {item.reason}
          </p>
        </div>
      </div>
    </Link>
  );
}

export function ForYouRow() {
  const { user } = useAuth();
  const { watchList, watchHistory, isCloudReady } = useProfile();

  const items = useMemo<TasteItem[]>(() => {
    const map = new Map<number, TasteItem>();

    for (const raw of watchList as unknown as LooseEntry[]) {
      const id = toNumber(raw?.animeId);
      if (!id || id <= 0) continue;
      map.set(id, {
        id,
        title: toTitle(raw.title),
        favorite: raw.isFavorite === true,
        status: typeof raw.status === "string" ? raw.status : null,
        episode: toNumber(raw.episode),
        totalEpisodes: toNumber(raw.totalEpisodes),
      });
    }

    for (const raw of watchHistory as unknown as LooseEntry[]) {
      const id = toNumber(raw?.animeId);
      if (!id || id <= 0 || map.has(id)) continue;
      map.set(id, {
        id,
        title: toTitle(raw.title),
        favorite: false,
        status: "watching",
        episode: toNumber(raw.episode),
        totalEpisodes: toNumber(raw.totalEpisodes),
      });
    }

    return [...map.values()].slice(0, 60);
  }, [watchList, watchHistory]);

  const signature = items
    .map((item) => `${item.id}${item.favorite ? "f" : ""}${item.episode ?? ""}`)
    .join(",");

  const isEligible = Boolean(user) && isCloudReady && items.length > 0;

  const { data, isFetching, refetch } = useQuery({
    queryKey: ["ai", "for-you", signature],
    enabled: isEligible,
    staleTime: 20 * 60 * 1000,
    retry: 1,
    queryFn: () => fetchRecommendations(items),
  });

  const recommendations = data?.items ?? [];

  // Affiché uniquement si connecté à un compte ET qu'il y a des données et recommandations
  if (!isEligible || recommendations.length === 0) {
    return null;
  }

  const subtitle = data?.anchors.length
    ? `D'après ${data.anchors.slice(0, 3).join(", ")}`
    : undefined;

  return (
    <Row
      title="Sélection personnalisée"
      subtitle={subtitle}
      to="/catalogue"
      action={
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="mr-1 inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground disabled:opacity-60"
        >
          <RefreshCw className={isFetching ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          Actualiser
        </button>
      }
    >
      {recommendations.map((item) => (
        <RecommendationCard key={item.animeId} item={item} />
      ))}
    </Row>
  );
}
