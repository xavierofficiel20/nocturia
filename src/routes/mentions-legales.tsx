import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { buildPublicPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/mentions-legales")({
  head: () =>
    buildPublicPageHead({
      title: "Mentions légales — Nocturia",
      description:
        "Mentions légales, hébergement, propriété intellectuelle et contact officiel du projet communautaire Nocturia.",
      path: "/mentions-legales",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Mentions légales", path: "/mentions-legales" },
      ],
    }),
  component: MentionsLegales,
});

const SECTIONS = [
  {
    title: "Présentation du projet",
    paragraphs: [
      "Nocturia est un projet communautaire indépendant consacré à la découverte et au suivi d'animés. Le service est gratuit et non commercial.",
      "L'interface, l'organisation du catalogue et les textes propres au projet sont maintenus par l'équipe Nocturia.",
    ],
  },
  {
    title: "Hébergement",
    paragraphs: [
      "L'hébergement technique du site est assuré par l'infrastructure cloud utilisée pour son déploiement. Aucun fichier vidéo d'animé n'est hébergé sur les serveurs de Nocturia.",
    ],
  },
  {
    title: "Propriété intellectuelle et sources",
    paragraphs: [
      "Les métadonnées relatives aux animés (titres, synopsis, genres, visuels de couverture, bannières et notes) proviennent d'API publiques comme AniList et restent la propriété exclusive de leurs ayants droit respectifs.",
      "Les bandes-annonces intégrées proviennent de plateformes tierces (YouTube, Dailymotion) et restent soumises à leurs conditions propres.",
    ],
  },
  {
    title: "Contenus de l'interface",
    paragraphs: [
      "L'identité visuelle, les textes de l'interface et le code du projet Nocturia sont protégés par le droit de la propriété intellectuelle. Toute reproduction non autorisée est interdite.",
    ],
  },
];

function MentionsLegales() {
  const { preferences } = useThemePreferences();
  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);

  return (
    <div
      data-testid="mentions-legales-page"
      className="relative isolate min-h-screen overflow-x-clip pb-28"
      style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
    >
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute -top-32 left-[-8%] h-[580px] w-[720px] rounded-full blur-[140px]"
            style={{ background: atmospheric.topGlowRgba }}
          />
          <div
            className="absolute bottom-[-8%] right-[-6%] h-[500px] w-[660px] rounded-full blur-[150px]"
            style={{ background: atmospheric.bottomGlowRgba }}
          />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      <div className="mx-auto w-full max-w-4xl px-4 pt-28 sm:px-8 sm:pt-32">
        <header className="pb-8">
          <h1
            className={cn(
              "font-display text-4xl font-bold leading-[1.04] tracking-[-0.03em] sm:text-5xl",
              isLightTheme ? "text-foreground" : "text-white",
            )}
          >
            Mentions légales
          </h1>
          <p
            className={cn(
              "mt-3 font-mono text-xs",
              isLightTheme ? "text-muted-foreground" : "text-white/58",
            )}
          >
            Nocturia · Projet communautaire indépendant · 29 novembre 2026
          </p>
        </header>

        <article
          className={cn(
            "overflow-hidden rounded-[26px] border backdrop-blur-xl divide-y",
            isLightTheme
              ? "border-black/10 bg-white/80 divide-black/[0.07]"
              : "border-white/11 bg-white/[0.045] divide-white/[0.08] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
          )}
        >
          {SECTIONS.map((section) => (
            <section key={section.title} className="p-6 sm:p-8">
              <h2
                className={cn(
                  "font-display text-xl font-bold tracking-[-0.02em]",
                  isLightTheme ? "text-foreground" : "text-white",
                )}
              >
                {section.title}
              </h2>
              <div
                className={cn(
                  "mt-3.5 space-y-3 text-sm leading-7",
                  isLightTheme ? "text-muted-foreground" : "text-white/70",
                )}
              >
                {section.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </section>
          ))}

          <section className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2
                className={cn(
                  "font-display text-xl font-bold tracking-[-0.02em]",
                  isLightTheme ? "text-foreground" : "text-white",
                )}
              >
                Contact officiel
              </h2>
              <p
                className={cn(
                  "mt-1 text-sm",
                  isLightTheme ? "text-muted-foreground" : "text-white/65",
                )}
              >
                Hébergement, propriété intellectuelle ou signalement.
              </p>
            </div>
            <a
              href="mailto:nocturia.contact.professionel@gmail.com"
              className={cn(
                "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold transition-all active:scale-[0.97]",
                isLightTheme
                  ? "bg-foreground text-background hover:bg-foreground/90"
                  : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
              )}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>nocturia.contact.professionel@gmail.com</span>
            </a>
          </section>
        </article>
      </div>
    </div>
  );
}
