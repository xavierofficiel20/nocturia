import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  findHeiwaAnimeForAniList,
  HeiwaAniListMatchSchema,
} from "./heiwa.server";

/** Resolves AniList to its Fribb TMDB mapping and fixed ZPLAYER URL. */
export const findHeiwaAnimeFromAniList = createServerFn()
  .validator(HeiwaAniListMatchSchema)
  .handler(async ({ data }: { data: z.infer<typeof HeiwaAniListMatchSchema> }) =>
    findHeiwaAnimeForAniList(data),
  );
