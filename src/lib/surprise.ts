import type { QueryClient } from "@tanstack/react-query";
import { browseQuery, type Media } from "@/lib/anilist";

/**
 * Sélectionne un animé populaire bien noté au hasard depuis le catalogue AniList
 * (pages 1 à 5 des séries les plus appréciées) pour la fonction « Animé surprise ».
 */
export async function pickSurpriseAnime(queryClient: QueryClient): Promise<Media | null> {
  const randomPage = Math.floor(Math.random() * 5) + 1;
  try {
    const data = await queryClient.fetchQuery(
      browseQuery({ sort: "SCORE_DESC", page: randomPage, perPage: 24 }),
    );
    const candidates = (data?.media ?? []).filter((m) => m.id > 0);
    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
  } catch {
    return null;
  }
}
