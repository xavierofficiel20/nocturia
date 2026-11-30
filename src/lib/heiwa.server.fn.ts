import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  findHeiwaAnimeForAniList,
  HeiwaAniListMatchSchema,
  type HeiwaMatchedAnime,
} from "./heiwa.server";

/* ============================================================================
  Server functions TanStack Start — HeiwaStream
  UNIQUEMENT findHeiwaAnimeFromAniList selon la vraie API HeiwaStream.
  Le lecteur utilise directement l'iframe HeiwaStream côté client.
============================================================================ */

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

export type { HeiwaMatchedAnime };