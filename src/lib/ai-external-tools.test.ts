import { afterEach, describe, expect, it, vi } from "vitest";
import {
  convertCurrencyAmount,
  convertUnitValue,
  evaluateMathExpression,
  fetchPublicWebpage,
  getDatetimeSnapshot,
  getTechOrWorldNews,
  getWeatherForCity,
  searchGitHubRepos,
  searchWikipediaArticle,
  validatePublicHttpUrl,
} from "./ai-external-tools";

describe("ai-external-tools — Outils généraux & sécurité", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("évalue des expressions mathématiques sans eval et rejette les symboles invalides", () => {
    expect(evaluateMathExpression("2 + 3 * (4 ^ 2) - sqrt(81)")).toBe(41);
    expect(evaluateMathExpression("round(pi * 100) / 100")).toBe(3.14);
    expect(evaluateMathExpression("max(12; 45; 19)")).toBe(45);
    expect(() => evaluateMathExpression("10 / 0")).toThrow(/zéro/i);
    expect(() => evaluateMathExpression("process.exit(1)")).toThrow();
  });

  it("convertit les unités physiques, numériques et températures", () => {
    expect(convertUnitValue(100, "km", "mi")).toBeCloseTo(62.1371, 3);
    expect(convertUnitValue(25, "°C", "°F")).toBe(77);
    expect(convertUnitValue(2, "GiB", "MiB")).toBe(2048);
    expect(() => convertUnitValue(5, "kg", "km")).toThrow(/Impossible/);
  });

  it("retourne un instantané de date/heure valide pour des alias français", () => {
    const snap = getDatetimeSnapshot("paris", "tokyo");
    expect(snap.primary.timezone).toBe("Europe/Paris");
    expect(snap.comparison?.timezone).toBe("Asia/Tokyo");
    expect(snap.utcIso).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("bloque les adresses internes/privées (SSRF) avant et pendant les redirections", async () => {
    expect(validatePublicHttpUrl("http://127.0.0.1:3000/secret").ok).toBe(false);
    expect(validatePublicHttpUrl("http://169.254.169.254/latest/meta-data").ok).toBe(false);
    expect(validatePublicHttpUrl("http://10.0.0.5/admin").ok).toBe(false);
    expect(validatePublicHttpUrl("http://[::1]/").ok).toBe(false);

    globalThis.fetch = vi.fn(async () => {
      return new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1:8080/internal" },
      });
    }) as typeof fetch;

    await expect(fetchPublicWebpage("https://example.com/start")).rejects.toThrow();
  });

  it("lit proprement une page web publique en supprimant scripts et styles", async () => {
    const html =
      "<html><head><title>Guide Test</title><style>body{color:red}</style></head><body><script>alert(1)</script><h1>Bonjour</h1><p>Contenu lisible.</p></body></html>";

    globalThis.fetch = vi.fn(async () => {
      return new Response(html, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }) as typeof fetch;

    const page = await fetchPublicWebpage("https://example.com/guide");
    expect(page.title).toBe("Guide Test");
    expect(page.excerpt).toContain("Bonjour");
    expect(page.excerpt).toContain("Contenu lisible.");
    expect(page.excerpt).not.toContain("alert(1)");
    expect(page.excerpt).not.toContain("color:red");
  });

  it("récupère la météo, les devises, Wikipédia, GitHub et les actualités via fetch mocké", async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes("geocoding-api.open-meteo.com")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                name: "Lyon",
                country: "France",
                admin1: "Auvergne-Rhône-Alpes",
                latitude: 45.75,
                longitude: 4.85,
                timezone: "Europe/Paris",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.open-meteo.com")) {
        return new Response(
          JSON.stringify({
            current: {
              temperature_2m: 22.4,
              apparent_temperature: 22.0,
              relative_humidity_2m: 48,
              precipitation: 0,
              weather_code: 1,
              wind_speed_10m: 12,
            },
            daily: {
              time: ["2026-05-01"],
              weather_code: [1],
              temperature_2m_max: [24],
              temperature_2m_min: [13],
              precipitation_probability_max: [10],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.frankfurter.app")) {
        return new Response(JSON.stringify({ date: "2026-05-01", rates: { JPY: 16500 } }), {
          status: 200,
        });
      }
      if (url.includes("wikipedia.org/w/api.php")) {
        return new Response(JSON.stringify(["TypeScript", ["TypeScript"], [""], [""]]), {
          status: 200,
        });
      }
      if (url.includes("wikipedia.org/api/rest_v1/page/summary")) {
        return new Response(
          JSON.stringify({
            title: "TypeScript",
            description: "Langage de programmation",
            extract: "TypeScript est un langage développé par Microsoft.",
            content_urls: { desktop: { page: "https://fr.wikipedia.org/wiki/TypeScript" } },
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.github.com/search/repositories")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                full_name: "TanStack/router",
                html_url: "https://github.com/TanStack/router",
                description: "Type-safe routing",
                stargazers_count: 9500,
                forks_count: 800,
                language: "TypeScript",
                updated_at: "2026-05-01T10:00:00Z",
                license: { spdx_id: "MIT" },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.spaceflightnewsapi.net")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                title: "Ariane 6 Launch",
                url: "https://spaceflightnews.example/ariane6",
                news_site: "SpaceNews",
                summary: "Mission réussie.",
                published_at: "2026-05-01T08:00:00Z",
              },
            ],
          }),
          { status: 200 },
        );
      }

      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const weather = await getWeatherForCity("Lyon", 1);
    expect(weather.location).toContain("Lyon");
    expect(weather.current.temperatureC).toBe(22.4);

    const fx = await convertCurrencyAmount(100, "EUR", "JPY");
    expect(fx.converted).toBe(16500);

    const wiki = await searchWikipediaArticle("TypeScript", "fr");
    expect(wiki.found).toBe(true);
    expect(wiki.articles[0]?.title).toBe("TypeScript");

    const repos = await searchGitHubRepos("router", "typescript", 2);
    expect(repos[0]?.name).toBe("TanStack/router");

    const news = await getTechOrWorldNews("space", 2);
    expect(news[0]?.title).toBe("Ariane 6 Launch");
  });
});
