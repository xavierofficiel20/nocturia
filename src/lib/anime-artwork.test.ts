import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractAniZipClearlogo,
  extractAniZipFanart,
  resolveBestAnimeArtwork,
  selectBestTmdbBackdrop,
  selectBestTmdbLogo,
} from "./anime-artwork";

describe("anime-artwork helpers", () => {
  it("extracts genuine TVDB /clearlogo/*.png and rejects opaque /icons/*.jpg entries", () => {
    assert.equal(
      extractAniZipClearlogo([
        {
          coverType: "Clearlogo",
          url: "https://artworks.thetvdb.com/banners/v4/series/424536/clearlogo/696a802a5aa22.png",
        },
      ]),
      "https://artworks.thetvdb.com/banners/v4/series/424536/clearlogo/696a802a5aa22.png",
    );

    // Must reject Attack on Titan / Demon Slayer square JPEG icon stickers
    assert.equal(
      extractAniZipClearlogo([
        {
          coverType: "Clearlogo",
          url: "https://artworks.thetvdb.com/banners/series/267440/icons/5efdf4efb9aa4.jpg",
        },
      ]),
      null,
    );

    // Must reject TVDB /icons/*.png square emblems
    assert.equal(
      extractAniZipClearlogo([
        {
          coverType: "Clearlogo",
          url: "https://artworks.thetvdb.com/banners/v4/series/377543/icons/60735d109b705.png",
        },
      ]),
      null,
    );
  });

  it("extracts full-HD Fanart backdrop from AniZip images", () => {
    assert.equal(
      extractAniZipFanart([
        { coverType: "Poster", url: "https://example.com/poster.jpg" },
        {
          coverType: "Fanart",
          url: "https://artworks.thetvdb.com/banners/v4/series/424536/backgrounds/64e6cbe29d9c0.jpg",
        },
      ]),
      "https://artworks.thetvdb.com/banners/v4/series/424536/backgrounds/64e6cbe29d9c0.jpg",
    );
  });

  it("prioritizes TMDB French PNG logos over English and prefers textless widescreen backdrops", () => {
    const logo = selectBestTmdbLogo([
      {
        file_path: "/en-logo.png",
        iso_639_1: "en",
        aspect_ratio: 2.5,
        vote_average: 9,
        vote_count: 20,
      },
      {
        file_path: "/fr-logo.png",
        iso_639_1: "fr",
        aspect_ratio: 2.3,
        vote_average: 7,
        vote_count: 5,
      },
      {
        file_path: "/square.png",
        iso_639_1: "fr",
        aspect_ratio: 1.0,
        vote_average: 10,
        vote_count: 50,
      },
    ]);
    assert.deepEqual(logo, {
      url: "https://image.tmdb.org/t/p/w500/fr-logo.png",
      lang: "fr",
    });

    const backdrop = selectBestTmdbBackdrop([
      {
        file_path: "/text-en.jpg",
        iso_639_1: "en",
        aspect_ratio: 1.77,
        vote_average: 9,
        vote_count: 30,
      },
      {
        file_path: "/clean.jpg",
        iso_639_1: null,
        aspect_ratio: 1.77,
        vote_average: 7,
        vote_count: 10,
      },
    ]);
    assert.equal(backdrop, "https://image.tmdb.org/t/p/w1280/clean.jpg");
  });

  it("resolves logo priority: TMDB fr > TMDB en > Metahub > AniZip clearlogo", () => {
    const withFr = resolveBestAnimeArtwork({
      tmdbLogo: { url: "https://image.tmdb.org/t/p/w500/fr.png", lang: "fr" },
      anizipClearlogo: "https://artworks.thetvdb.com/clearlogo/a.png",
      metahubLogo: "https://live.metahub.space/logo/medium/tt22248376/img",
    });
    assert.equal(withFr.logoUrl, "https://image.tmdb.org/t/p/w500/fr.png");

    const withTmdbEn = resolveBestAnimeArtwork({
      tmdbLogo: { url: "https://image.tmdb.org/t/p/w500/en.png", lang: "en" },
      anizipClearlogo: "https://artworks.thetvdb.com/clearlogo/a.png",
      metahubLogo: "https://live.metahub.space/logo/medium/tt22248376/img",
    });
    assert.equal(withTmdbEn.logoUrl, "https://image.tmdb.org/t/p/w500/en.png");

    const withMetahub = resolveBestAnimeArtwork({
      anizipClearlogo: "https://artworks.thetvdb.com/clearlogo/a.png",
      anizipFanart: "https://artworks.thetvdb.com/backgrounds/bg.jpg",
      metahubLogo: "https://live.metahub.space/logo/medium/tt12343534/img",
    });
    assert.equal(withMetahub.logoUrl, "https://live.metahub.space/logo/medium/tt12343534/img");
    assert.equal(withMetahub.backdropUrl, "https://artworks.thetvdb.com/backgrounds/bg.jpg");

    const withAniZipFallback = resolveBestAnimeArtwork({
      anizipClearlogo: "https://artworks.thetvdb.com/clearlogo/a.png",
      metahubLogo: null,
    });
    assert.equal(withAniZipFallback.logoUrl, "https://artworks.thetvdb.com/clearlogo/a.png");
  });
});
