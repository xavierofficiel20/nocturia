import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchAnimeArtwork } from "./episode-metadata.server";
import { findHeiwaAnimeForAniList, HeiwaAniListMatchSchema } from "./heiwa.server";

const AnimeArtworkInputSchema = z.object({
  anilistId: z.number().int().positive(),
  rootAniListId: z.number().int().positive().optional(),
  format: z.string().nullable().optional(),
  synopsis: z.string().max(4000).nullable().optional(),
});

/** Resolves AniList to its Fribb TMDB mapping and fixed ZPLAYER URL. */
export const findHeiwaAnimeFromAniList = createServerFn()
  .validator(HeiwaAniListMatchSchema)
  .handler(async ({ data }: { data: z.infer<typeof HeiwaAniListMatchSchema> }) =>
    findHeiwaAnimeForAniList(data),
  );

/** Resolves official transparent Clearlogo and full-HD textless backdrop artwork. */
export const fetchAnimeArtworkFromAniList = createServerFn()
  .validator(AnimeArtworkInputSchema)
  .handler(async ({ data }: { data: z.infer<typeof AnimeArtworkInputSchema> }) =>
    fetchAnimeArtwork(data),
  );
