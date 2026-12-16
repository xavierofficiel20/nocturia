import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Bot, Star } from "lucide-react";
import { genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { AI_STARTER_PROMPT_KEY } from "@/lib/ai-user-context";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { buildAnimeSlugParam } from "@/lib/seo";
import aiObservatoryImg from "@/assets/images/nocturia_ai_observatory_1797425825910.jpg";

interface HomeAiShowcaseProps {
  recommendations: Media[];
}

const STARTER_PROMPTS = [
  {
    label: "Un seinen sombre façon Monster ou Vinland Saga",
    hint: "Recommandation ciblée",
  },
  {
    label: "Meilleur ordre pour regarder la saga Fate sans spoilers",
    hint: "Guide de visionnage",
  },
  {
    label: "3 pépites courtes de moins de 12 épisodes ce soir",
    hint: "Séance rapide",
  },
];

/**
 * Vitrine interactive de la page Assistant IA (/ia), inspirée de la référence 5
 * (« A border that never sits still ») : bordure vivante en orbite continue,
 * amorce émeraude, bouton blanc net et aperçu en direct de réponses animées.
 */
export function HomeAiShowcase({ recommendations }: HomeAiShowcaseProps) {
  const navigate = useNavigate();
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();

  const previewPicks = recommendations.slice(0, 3);

  const launchPrompt = (prompt: string) => {
    try {
      window.sessionStorage.setItem(AI_STARTER_PROMPT_KEY, prompt);
    } catch {
      // Ignore storage quota / privacy errors
    }
    void navigate({ to: "/ia" });
  };

  return (
    <section
      aria-label="Aperçu de l'Assistant IA Nocturia"
      className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10"
    >
      <div className="nx-ai-living-frame">
        <div aria-hidden="true" className="nx-ai-living-glow" />

        <div className="nx-ai-living-inner relative overflow-hidden p-6 sm:p-8 lg:p-10">
          {/* Fond atmosphérique subtil (Observatoire Nocturia) */}
          <img
            src={aiObservatoryImg}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.16] mix-blend-screen"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b0d16]/90 via-[#0b0d16]/75 to-[#0b0d16]/55"
          />

          <div className="relative z-10 grid grid-cols-12 items-center gap-8 lg:gap-10">
            {/* Colonne éditoriale gauche */}
            <div className="col-span-12 lg:col-span-6">
              <p className="font-mono text-[11px] font-semibold tracking-[0.18em] text-emerald-400 uppercase">
                Assistant · Nocturia
              </p>

              <h2 className="mt-3 font-serif text-2xl font-medium leading-[1.12] tracking-tight text-foreground sm:text-[2.15rem]">
                Trouve quoi regarder ce soir, sans chercher une heure.
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                Décris ton envie du moment, demande un ordre de visionnage sans spoilers ou compare
                deux séries : l&apos;assistant s&apos;appuie directement sur le catalogue Nocturia.
              </p>

              {/* Prompts cliquables qui pré-remplissent directement /ia */}
              <div className="mt-5 space-y-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => launchPrompt(item.label)}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2.5 text-left transition-colors hover:border-emerald-400/40 hover:bg-white/[0.08]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground sm:text-[13px]">
                        « {item.label} »
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
                        {item.hint}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-400" />
                  </button>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Link
                  to="/ia"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#0b0c10] shadow-[0_12px_30px_-10px_rgba(255,255,255,0.45)] transition-transform duration-150 hover:scale-[1.02] hover:bg-white/95 active:scale-[0.98]"
                >
                  Ouvrir l&apos;assistant
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Catalogue en direct · Sans spoilers
                </span>
              </div>
            </div>

            {/* Colonne droite : Aperçu vivant de la page /ia en verre dépoli */}
            <div className="col-span-12 lg:col-span-6">
              <div className="nx-liquid-glass-subtle rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between border-b border-white/[0.09] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-xl border border-emerald-400/35 bg-emerald-400/15 text-emerald-300">
                      <Bot className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-foreground">Assistant Nocturia</p>
                      <p className="font-mono text-[10px] text-muted-foreground">Aperçu · /ia</p>
                    </div>
                  </div>
                  <Link
                    to="/ia"
                    className="font-mono text-[10.5px] font-medium text-emerald-400 transition-colors hover:text-emerald-300"
                  >
                    Ouvrir →
                  </Link>
                </div>

                {/* Bulle utilisateur exemple */}
                <div className="mt-4 flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-md border border-white/[0.12] bg-white/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
                    Propose-moi 3 animés incontournables avec une réalisation marquante pour ce
                    soir.
                  </div>
                </div>

                {/* Réponse IA + 3 cartes réelles cliquables */}
                <div className="mt-3.5 space-y-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Voici trois valeurs sûres sélectionnées dans le catalogue Nocturia, classées par
                    note de la communauté :
                  </p>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {previewPicks.map((media) => {
                      const title = titleOf(media, preferences.titleFormat);
                      const score = scoreOf(media);
                      const cover = media.coverImage.large ?? media.coverImage.extraLarge ?? null;
                      const slug = buildAnimeSlugParam(
                        media.id,
                        media.title.english || media.title.romaji || media.title.native || title,
                      );

                      return (
                        <Link
                          key={media.id}
                          to="/anime/$id"
                          params={{ id: slug }}
                          search={{ season: undefined, episode: undefined }}
                          className="group overflow-hidden rounded-xl border border-white/[0.1] bg-black/25 transition-colors hover:border-emerald-400/45"
                        >
                          <div className="relative h-24 w-full overflow-hidden bg-surface">
                            {cover ? (
                              <img
                                src={cover}
                                alt={title}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : null}
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                            {siteConfig.catalogShowAnilistScores && score ? (
                              <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                                <Star className="h-2.5 w-2.5 fill-emerald-400 text-emerald-400" />
                                {score}
                              </span>
                            ) : null}
                          </div>
                          <div className="p-2">
                            <p className="truncate text-[11.5px] font-semibold text-foreground group-hover:text-emerald-300">
                              {title}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[9.5px] text-muted-foreground uppercase">
                              {genreLabel(media.genres[0]) || "Animé"}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
