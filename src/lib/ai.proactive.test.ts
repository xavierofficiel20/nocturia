import { afterEach, describe, expect, it, vi } from "vitest";
import { mergeAccountWithClientContext, type AccountSnapshot } from "./ai.server";
import { generateProactiveMessage } from "./ai.insights.server";

function mockAniListFetch() {
  return vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
    const body = typeof init?.body === "string" ? init.body : "";
    if (body.includes("id_in")) {
      return new Response(
        JSON.stringify({
          data: {
            Page: {
              media: [
                {
                  id: 16498,
                  title: { romaji: "Shingeki no Kyojin", english: "Attack on Titan", native: null },
                  genres: ["Action", "Drama", "Fantasy"],
                  averageScore: 85,
                  popularity: 500000,
                  coverImage: { large: "https://example.com/aot.jpg", extraLarge: null },
                  bannerImage: null,
                  format: "TV",
                  seasonYear: 2013,
                  episodes: 25,
                },
              ],
            },
          },
        }),
        { status: 200 },
      );
    }

    return new Response(
      JSON.stringify({
        data: {
          Page: {
            media: [
              {
                id: 154587,
                title: {
                  romaji: "Sousou no Frieren",
                  english: "Frieren: Beyond Journey's End",
                  native: null,
                },
                genres: ["Adventure", "Drama", "Fantasy"],
                averageScore: 91,
                popularity: 420000,
                coverImage: { large: "https://example.com/frieren.jpg", extraLarge: null },
                bannerImage: null,
                format: "TV",
                seasonYear: 2023,
                episodes: 28,
              },
            ],
          },
        },
      }),
      { status: 200 },
    );
  });
}

describe("mergeAccountWithClientContext & generateProactiveMessage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fusionne les données client avec le snapshot serveur", () => {
    const base: AccountSnapshot = { authenticated: false };
    const merged = mergeAccountWithClientContext(base, {
      profileName: "Sora",
      daysSinceLastVisit: 6,
      timeOfDay: "soir",
      streakDays: 4,
      arcade: { totalXp: 320, gamesPlayed: 5, bestStreak: 3 },
      watchList: [
        {
          animeId: 16498,
          title: "Attack on Titan",
          status: "completed",
          isFavorite: true,
          episode: 25,
          totalEpisodes: 25,
        },
      ],
      notes: [{ animeId: 16498, rating: 10, note: "Chef-d'œuvre absolu" }],
    });

    expect(merged.activeProfile).toBe("Sora");
    expect(merged.daysSinceLastVisit).toBe(6);
    expect(merged.favorites).toEqual([{ anilistId: 16498, title: "Attack on Titan" }]);
    expect(merged.notes?.[0]).toMatchObject({
      animeId: 16498,
      title: "Attack on Titan",
      rating: 10,
    });
    expect(merged.arcade?.totalXp).toBe(320);
  });

  it("génère un message de retour personnalisé quand l'utilisateur a été absent plusieurs jours", async () => {
    vi.stubGlobal("fetch", mockAniListFetch());

    const account = mergeAccountWithClientContext(
      { authenticated: true, username: "sora", globalName: "Sora" },
      {
        profileName: "Sora",
        daysSinceLastVisit: 5,
        watchList: [
          {
            animeId: 16498,
            title: "Attack on Titan",
            status: "completed",
            isFavorite: true,
            episode: 25,
            totalEpisodes: 25,
          },
        ],
      },
    );

    const proactive = await generateProactiveMessage(account, { force: false });

    expect(proactive.kind).toBe("comeback");
    expect(proactive.message).toContain("5 jours");
    expect(proactive.anime?.id).toBe(154587);
    expect(proactive.ctaTo).toBe("/anime/frieren-beyond-journeys-end");
  });

  it("propose une recommandation ciblée quand l'utilisateur vient régulièrement", async () => {
    vi.stubGlobal("fetch", mockAniListFetch());

    const account = mergeAccountWithClientContext(
      { authenticated: false },
      {
        profileName: "Nora",
        daysSinceLastVisit: 0,
        watchList: [
          {
            animeId: 16498,
            title: "Attack on Titan",
            status: "completed",
            isFavorite: true,
            episode: 25,
            totalEpisodes: 25,
          },
        ],
      },
    );

    const proactive = await generateProactiveMessage(account, { force: true });

    expect(proactive.kind).toBe("recommendation");
    expect(proactive.anime?.title).toContain("Frieren");
    expect(proactive.message).toContain("Nora");
  });
});
