import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCw, Sparkles } from "lucide-react";
import { Row } from "./Row";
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
      className="group block w-[176px] sm:w-[196px]"
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line bg-surface">
        {item.coverImage ? (
          <img
            src={item.coverImage}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
        {item.averageScore ? (
          <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
            {item.averageScore}%
          </span>
        ) : null}
        <div className="absolute inset-x-0 bottom-0 p-3">
          <p className="line-clamp-2 text-sm font-semibold leading-tight text-white">{item.title}</p>
          <p className="mt-1.5 line-clamp-3 text-[11px] leading-snug text-white/75">{item.reason}</p>
        </div>
      </div>
    </Link>
  );
}

/**
 * Rangée « Pour vous » : l'IA lit la liste et l'historique du profil actif et
 * propose des animés, avec une raison concrète pour chacun.
 */
export function ForYouRow() {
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

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["ai", "for-you", signature],
    enabled: isCloudReady && items.length > 0,
    staleTime: 20 * 60 * 1000,
    retry: 1,
    queryFn: () => fetchRecommendations(items),
  });

  const recommendations = data?.items ?? [];
  const subtitle = data?.anchors.length
    ? `D'après ${data.anchors.slice(0, 3).join(", ")}`
    : undefined;

  return (
    <Row
      title="Pour vous"
      subtitle={subtitle}
      to="/catalogue"
      loading={!isCloudReady || isLoading}
      action={
        items.length > 0 ? (
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="glass mr-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground disabled:opacity-60"
          >
            <RefreshCw className={isFetching ? "h-3 w-3 animate-spin" : "h-3 w-3"} />
            Actualiser
          </button>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <div className="w-full rounded-2xl border border-line bg-surface/40 p-6 text-sm text-muted-foreground">
          <p className="flex items-center gap-2 font-medium text-foreground">
            <Sparkles className="h-4 w-4 text-primary" />
            Vos suggestions arrivent bientôt
          </p>
          <p className="mt-2 max-w-xl">
            Ajoutez quelques animés à votre liste ou lancez un épisode : les recommandations
            s'appuient sur ce que vous regardez et sur vos favoris.
          </p>
          <Link
            to="/catalogue"
            className="mt-3 inline-block text-xs font-semibold text-primary underline underline-offset-4"
          >
            Parcourir le catalogue
          </Link>
        </div>
      ) : recommendations.length === 0 && !isLoading ? (
        <div className="w-full rounded-2xl border border-line bg-surface/40 p-6 text-sm text-muted-foreground">
          Pas de suggestion pertinente pour l'instant. Lancez « Actualiser » dans un moment.
        </div>
      ) : (
        recommendations.map((item) => <RecommendationCard key={item.animeId} item={item} />)
      )}
    </Row>
  );
}
