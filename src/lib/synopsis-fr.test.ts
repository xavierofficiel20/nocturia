import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cleanFrenchSynopsis,
  isLikelyFrenchText,
  parseGoogleGtxResponse,
  parseWikimediaMintResponse,
  pickPreferredFrenchSynopsis,
  prepareSynopsisForTranslation,
  stripSynopsisSourceNote,
} from "./synopsis-fr";

describe("synopsis-fr pure helpers", () => {
  it("strips AniList/MAL trailing source notes cleanly", () => {
    const raw =
      "Maomao, an apothecary's daughter, solves mysteries at the imperial court.\n\n(Source: Crunchyroll) [Written by MAL Rewrite]";
    assert.equal(
      stripSynopsisSourceNote(raw),
      "Maomao, an apothecary's daughter, solves mysteries at the imperial court.",
    );
  });

  it("distinguishes French synopses from English synopses", () => {
    assert.equal(
      isLikelyFrenchText(
        "Maomao, fille d'un apothicaire, est enlevée et vendue au palais impérial où elle cache ses connaissances en médecine.",
      ),
      true,
    );
    assert.equal(
      isLikelyFrenchText(
        "The adventure is over but life goes on for an elf mage just beginning to learn what living is all about.",
      ),
      false,
    );
  });

  it("truncates long synopses cleanly at sentence boundaries before translation", () => {
    const text =
      "First sentence introduces the world and heroes. Second sentence explains the ancient quest in detail. Third sentence adds much more filler text that goes beyond our limit.";
    const prepared = prepareSynopsisForTranslation(text, 110);
    assert.equal(
      prepared,
      "First sentence introduces the world and heroes. Second sentence explains the ancient quest in detail.",
    );
  });

  it("parses Wikimedia MinT and Google GTX responses cleanly", () => {
    assert.equal(
      parseWikimediaMintResponse({
        translation: "L'aventure est terminée , mais la vie continue !",
      }),
      "L’aventure est terminée, mais la vie continue\u00a0!",
    );
    assert.equal(
      parseGoogleGtxResponse([
        [
          ["Maomao, fille d'un apothicaire, ", "Maomao, an apothecary's daughter, "],
          ["vit à la cour impériale.", "lives at the imperial court."],
        ],
      ]),
      "Maomao, fille d’un apothicaire, vit à la cour impériale.",
    );
    assert.equal(parseWikimediaMintResponse({ error: "fail" }), null);
    assert.equal(parseGoogleGtxResponse(null), null);
  });

  it("prefers official French TMDB overview over machine translation and skips untranslated TMDB fallback", () => {
    const pickedOfficial = pickPreferredFrenchSynopsis({
      tmdbOverviewFr:
        "Frieren est une mage elfe ayant vaincu le roi démon avec ses compagnons après dix années de voyage.",
      translatedFr: "Traduction automatique de secours pour Frieren.",
      original: "The adventure is over.",
    });
    assert.equal(
      pickedOfficial,
      "Frieren est une mage elfe ayant vaincu le roi démon avec ses compagnons après dix années de voyage.",
    );

    // If TMDB falls back to English when fr-FR is missing, ignore it and use translatedFr
    const pickedTranslated = pickPreferredFrenchSynopsis({
      tmdbOverviewFr:
        "The adventure is over but life goes on for an elf mage just beginning to learn what living is all about.",
      translatedFr:
        "L'aventure est terminée, mais la vie continue pour une mage elfe qui découvre enfin le sens de l'existence.",
      original: "The adventure is over.",
    });
    assert.equal(
      pickedTranslated,
      "L’aventure est terminée, mais la vie continue pour une mage elfe qui découvre enfin le sens de l’existence.",
    );

    assert.equal(cleanFrenchSynopsis("   "), null);
  });
});
