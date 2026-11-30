import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  heiwaSearchAnime,
  heiwaGetAnime,
  heiwaGetSeasons,
  heiwaGetEpisodes,
  heiwaGetEpisodeSource,
  findHeiwaAnimeForAniList,
  HeiwaSearchSchema,
  HeiwaAnimeIdSchema,
  HeiwaSeasonIdSchema,
  HeiwaEpisodeIdSchema,
  HeiwaAniListMatchSchema,
  type HeiwaAnime,
  type HeiwaSeason,
  type HeiwaEpisode,
  type HeiwaSource,
} from "./heiwa.server";

/* ============================================================================
  Server functions TanStack Start — HeiwaStream
  Toutes les entrées sont validées avec Zod.
  Appel côté client : fn({ data: { ... } }) — jamais de cast as any.
============================================================================ */

type SearchInput = z.infer<typeof HeiwaSearchSchema>;
type AnimeIdInput = z.infer<typeof HeiwaAnimeIdSchema>;
type SeasonIdInput = z.infer<typeof HeiwaSeasonIdSchema>;
type EpisodeIdInput = z.infer<typeof HeiwaEpisodeIdSchema>;

/** Recherche d'animé HeiwaStream par titre. */
export const searchHeiwaAnime = createServerFn()
  .validator(HeiwaSearchSchema)
  .handler(async ({ data }: { data: SearchInput }) => {
    const results = await heiwaSearchAnime(data.title);
    return { results };
  });

/** Détails d'un animé HeiwaStream par ID. */
export const getHeiwaAnimeDetails = createServerFn()
  .validator(HeiwaAnimeIdSchema)
  .handler(async ({ data }: { data: AnimeIdInput }) => {
    const anime = await heiwaGetAnime(data.id);
    return { anime };
  });

/** Saisons d'un animé HeiwaStream. */
export const getHeiwaAnimeSeasons = createServerFn()
  .validator(HeiwaAnimeIdSchema)
  .handler(async ({ data }: { data: AnimeIdInput }) => {
    const seasons = await heiwaGetSeasons(data.id);
    return { seasons };
  });

/** Épisodes d'une saison HeiwaStream. */
export const getHeiwaSeasonEpisodes = createServerFn()
  .validator(HeiwaSeasonIdSchema)
  .handler(async ({ data }: { data: SeasonIdInput }) => {
    const episodes = await heiwaGetEpisodes(data.seasonId);
    return { episodes };
  });

/** Source de lecture d'un épisode HeiwaStream. */
export const getHeiwaEpisodeSource = createServerFn()
  .validator(HeiwaEpisodeIdSchema)
  .handler(async ({ data }: { data: EpisodeIdInput }) => {
    const sources = await heiwaGetEpisodeSource(data.episodeId);
    return { sources };
  });

/** Trouve un animé HeiwaStream à partir des données AniList (matching par titre). */
export const findHeiwaAnimeFromAniList = createServerFn()
  .validator(HeiwaAniListMatchSchema)
  .handler(async ({ data }: { data: z.infer<typeof HeiwaAniListMatchSchema> }) => {
    const anime = await findHeiwaAnimeForAniList(data);
    return { anime };
  });

/* ------------------------------------------------------------------ */
/*  Ré-export des types pour le frontend                              */
/* ------------------------------------------------------------------ */

export type { HeiwaAnime, HeiwaSeason, HeiwaEpisode, HeiwaSource };