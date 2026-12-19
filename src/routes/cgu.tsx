import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { buildPublicPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/cgu")({
  head: () =>
    buildPublicPageHead({
      title: "Conditions d'utilisation — Nocturia",
      description:
        "Conditions générales d'utilisation, règles communautaires et procédure de signalement de Nocturia.",
      path: "/cgu",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Conditions d'utilisation", path: "/cgu" },
      ],
    }),
  component: Cgu,
});

const SECTIONS = [
  {
    title: "1. Objet du service",
    paragraphs: [
      "Les présentes conditions générales d'utilisation définissent les règles d'accès et d'utilisation du site communautaire Nocturia. En consultant ou en utilisant Nocturia, tu acceptes ces règles ainsi que les mentions légales du service.",
      "Nocturia est un projet indépendant, gratuit et non commercial. Il permet de consulter des informations sur des animés, d'organiser une liste personnelle et de gérer des préférences d'affichage.",
    ],
  },
  {
    title: "2. Accès et utilisation",
    paragraphs: [
      "L'accès au site peut être libre, sans création de compte, ou synchronisé via Discord. Tu t'interdis toute tentative d'entraver le fonctionnement du service, de sonder l'infrastructure ou d'automatiser des requêtes à grande échelle.",
      "Les données catalogue sont récupérées auprès de services publics comme AniList. Leur disponibilité peut évoluer indépendamment de Nocturia.",
    ],
  },
  {
    title: "3. Comportement communautaire",
    paragraphs: [
      "Nocturia repose sur le respect mutuel. Tout harcèlement, menace, discrimination, usurpation d'identité ou spam est interdit. L'équipe peut modérer ou suspendre tout compte contraire à ces règles.",
    ],
  },
  {
    title: "4. Limitation de responsabilité",
    paragraphs: [
      "Nocturia est fourni « en l'état », sans garantie de disponibilité continue ou d'exactitude absolue. Les bandes-annonces et contenus tiers restent sous la responsabilité exclusive de leurs plateformes respectives.",
    ],
  },
  {
    title: "5. Signalement et procédure DMCA",
    paragraphs: [
      "Toute demande relative à un droit d'auteur, à un contenu tiers ou à un problème de sécurité doit être adressée par e-mail avec l'URL concernée et la nature précise de la demande. L'équipe examine chaque signalement complet dans les meilleurs délais.",
    ],
  },
];

function Cgu() {
  const { preferences } = useThemePreferences();
  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);

  return (
    <div
      data-testid="cgu-page"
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
            Conditions d&apos;utilisation
          </h1>
          <p
            className={cn(
              "mt-3 font-mono text-xs",
              isLightTheme ? "text-muted-foreground" : "text-white/58",
            )}
          >
            Nocturia · Dernière mise à jour le 29 novembre 2026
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
                Contact &amp; signalement
              </h2>
              <p
                className={cn(
                  "mt-1 text-sm",
                  isLightTheme ? "text-muted-foreground" : "text-white/65",
                )}
              >
                Pour toute question ou demande DMCA.
              </p>
            </div>
            <a
              href="mailto:nocturia.contact.professionel@gmail.com?subject=Signalement%20Nocturia"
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
