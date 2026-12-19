import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { homeQuery, type Media } from "@/lib/anilist";

interface PosterWallBackdropProps {
  testId?: string;
}

/**
 * Mur d'affiches d'animés incliné partagé entre Connexion et Changer de profil.
 */
export function PosterWallBackdrop({ testId = "poster-wall-backdrop" }: PosterWallBackdropProps) {
  const { data } = useQuery(homeQuery());

  const tiles = useMemo(() => {
    if (!data) return [];
    const unique = new Map<number, Media>();
    for (const media of [
      ...data.trending.media,
      ...data.popular.media,
      ...data.top.media,
      ...data.season.media,
    ]) {
      if (!unique.has(media.id) && (media.coverImage.extraLarge || media.coverImage.large)) {
        unique.set(media.id, media);
      }
    }
    const list = Array.from(unique.values());
    if (list.length === 0) return [];
    return Array.from({ length: 42 }, (_, i) => list[i % list.length]);
  }, [data]);

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute left-1/2 top-1/2 grid w-[150vw] -translate-x-1/2 -translate-y-1/2 -rotate-10 grid-cols-5 gap-3.5 sm:grid-cols-7 lg:grid-cols-8">
        {tiles.map((m, i) =>
          m ? (
            <img
              key={`${m.id}-${i}`}
              src={m.coverImage.extraLarge ?? m.coverImage.large ?? ""}
              alt=""
              referrerPolicy="no-referrer"
              decoding="async"
              className="aspect-[2/3] w-full rounded-2xl object-cover shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)] ring-1 ring-white/12"
            />
          ) : null,
        )}
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-[#0e1222]/26 via-[#0e1222]/14 to-[#0e1222]/30" />
    </div>
  );
}
