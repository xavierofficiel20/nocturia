import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  findHeiwaAnimeForAniList,
  buildSeriesSeasonsTree,
  fetchCompleteHeiwaSeriesData,
  heiwaGetAnimeDetails,
  heiwaGetEpisodes,
  heiwaGetMedia,
  HeiwaAniListMatchSchema,
  type HeiwaAnimeDetails,
  type HeiwaCompleteSeriesData,
  type HeiwaSeriesSeasonsTree,
  type HeiwaEpisode,
  type HeiwaMatchedAnime,
  type HeiwaMedia,
  type HeiwaSeason,
} from "./heiwa.server";

/* ============================================================================
  Server functions TanStack Start — HeiwaStream
  Selon la vraie API HeiwaStream (https://heiwastream.fr/docs/api).
============================================================================ */

/** Schéma de validation pour getHeiwaMedia et getHeiwaAnimeDetails. */
const HeiwaMediaIdSchema = z.object({
  type: z.enum(["tv", "movie"]),
  tmdb: z.number().int().positive(),
});
type HeiwaMediaIdInput = z.infer<typeof HeiwaMediaIdSchema>;

/** Schéma de validation pour getHeiwaEpisodes. */
const HeiwaEpisodesIdSchema = z.object({
  type: z.literal("tv"),
  tmdb: z.number().int().positive(),
});
const HeiwaAniListIdSchema = z.object({
  anilistId: z.number().int().positive(),
});
type HeiwaEpisodesIdInput = z.infer<typeof HeiwaEpisodesIdSchema>;
/** Trouve un animé HeiwaStream à partir des données AniList (matching par titre). */
export const findHeiwaAnimeFromAniList = createServerFn()
  .validator(HeiwaAniListMatchSchema)
  .handler(async ({ data }: { data: z.infer<typeof HeiwaAniListMatchSchema> }) => {
    return findHeiwaAnimeForAniList(data);
  });

/** Récupère les saisons, épisodes et langues publiés par HeiwaStream. */
export const getHeiwaCompleteSeriesData = createServerFn()
  .validator(HeiwaMediaIdSchema)
  .handler(async ({ data }) => {
    return fetchCompleteHeiwaSeriesData(data.tmdb, data.type);
  });

/** Reconstitue les saisons AniList/MAL et leur disponibilité Heiwa réelle. */
export const getHeiwaSeriesSeasonsTree = createServerFn()
  .validator(HeiwaAniListIdSchema)
  .handler(async ({ data }) => buildSeriesSeasonsTree(data.anilistId));

/** Récupère les détails d'une série TV ou film (saisons incluses). */
export const getHeiwaMedia = createServerFn()
  .validator(HeiwaMediaIdSchema)
  .handler(async ({ data }: { data: HeiwaMediaIdInput }) => {
    const media = await heiwaGetMedia(data.type, data.tmdb);
    return { media };
  });

/** Récupère la liste des épisodes d'une série TV. */
export const getHeiwaEpisodes = createServerFn()
  .validator(HeiwaEpisodesIdSchema)
  .handler(async ({ data }: { data: HeiwaEpisodesIdInput }) => {
    const episodes = await heiwaGetEpisodes(data.type, data.tmdb);
    return { episodes };
  });

/** Récupère les détails complets (média + épisodes) pour un animé. */
export const getHeiwaAnimeDetails = createServerFn()
  .validator(HeiwaMediaIdSchema)
  .handler(async ({ data }: { data: HeiwaMediaIdInput }) => {
    const details = await heiwaGetAnimeDetails(data.type, data.tmdb);
    return { details };
  });

/* ------------------------------------------------------------------ */
/*  Ré-export des types pour le frontend                              */
/* ------------------------------------------------------------------ */

export type {
  HeiwaMatchedAnime,
  HeiwaMedia,
  HeiwaEpisode,
  HeiwaAnimeDetails,
  HeiwaSeason,
  HeiwaCompleteSeriesData,
  HeiwaSeriesSeasonsTree,
};