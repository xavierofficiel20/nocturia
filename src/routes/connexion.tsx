import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Loader2,
  LogOut,
  Play,
  UserRound,
  Users,
} from "lucide-react";
import { homeQuery, type Media } from "@/lib/anilist";
import { Logo } from "@/components/nocturia/Logo";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { useAuth } from "@/lib/auth";
import { buildNoIndexHead } from "@/lib/seo";

export const Route = createFileRoute("/connexion")({
  head: () =>
    buildNoIndexHead({
      title: "Connexion — Nocturia",
      description: "Connecte-toi à Nocturia avec Discord ou continue en tant qu'invité.",
    }),
  component: Connexion,
});

const HIGHLIGHTS = [
  {
    icon: Users,
    title: "Jusqu'à 4 profils personnalisés",
    desc: "Avatar AniList, bannière et historique indépendants pour chaque profil.",
  },
  {
    icon: Play,
    title: "Reprise instantanée partout",
    desc: "Retrouve exactement ton épisode et ta saison sur ordinateur comme sur mobile.",
  },
  {
    icon: Bookmark,
    title: "Liste, favoris et thème synchronisés",
    desc: "Tes séries enregistrées et ta personnalisation visuelle te suivent partout.",
  },
];

function Connexion() {
  const { data } = useQuery(homeQuery());
  const { user, signInWithDiscord, signOut, loading: authLoading } = useAuth();

  const tiles = useMemo(() => {
    if (!data) return [];
    const unique = new Map<number, Media>();
    for (const media of [
      ...data.trending.media,
      ...data.popular.media,
      ...data.top.media,
      ...data.season.media,
    ]) {
      if (!unique.has(media.id) && (media.coverImage.extraLarge || media.coverImage.large)) {
        unique.set(media.id, media);
      }
    }
    const list = Array.from(unique.values());
    if (list.length === 0) return [];
    return Array.from({ length: 42 }, (_, i) => list[i % list.length]);
  }, [data]);

  return (
    <div
      data-testid="connexion-page"
      className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#14192c] via-[#17162a] to-[#111524] px-4 py-20 sm:px-6 lg:px-10"
    >
      {/* Mur d'affiches d'animés net et lumineux en arrière-plan (sans voile noir opaque) */}
      <div
        aria-hidden="true"
        data-testid="connexion-poster-wall"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute left-1/2 top-1/2 grid w-[150vw] -translate-x-1/2 -translate-y-1/2 -rotate-10 grid-cols-5 gap-3.5 sm:grid-cols-7 lg:grid-cols-8">
          {tiles.map((m, i) =>
            m ? (
              <img
                key={`${m.id}-${i}`}
                src={m.coverImage.extraLarge ?? m.coverImage.large ?? ""}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                className="aspect-[2/3] w-full rounded-2xl object-cover shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)] ring-1 ring-white/12"
              />
            ) : null,
          )}
        </div>
        {/* Léger voile atmosphérique transparent uniquement pour préserver le contraste sans assombrir les cartes */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0e1222]/26 via-[#0e1222]/14 to-[#0e1222]/30" />
      </div>

      {/* Bouton retour flottant en verre dépoli (style fiches animés) */}
      <Link
        to="/"
        className="fixed left-4 top-4 z-20 inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/[0.1] px-4 text-xs font-medium text-white/95 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all hover:border-white/36 hover:bg-white/[0.18] active:scale-[0.97] sm:left-8 sm:top-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Accueil</span>
      </Link>

      {/* Carte principale en verre dépoli cinéma (même langage visuel que les fiches animés) */}
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[440px] lg:max-w-[900px]"
      >
        <div
          data-testid="connexion-glass-card"
          className="relative overflow-hidden rounded-[28px] border border-white/22 bg-[#111524]/56 shadow-[0_32px_90px_-18px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:items-stretch"
        >
          {/* Colonne gauche éditoriale — PC uniquement */}
          <div className="hidden flex-col justify-between border-r border-white/[0.14] bg-white/[0.04] p-10 lg:flex">
            <div>
              <Link to="/" className="group inline-flex rounded-full outline-none">
                <Logo size="lg" className="text-white" />
              </Link>
              <h1 className="mt-8 font-display text-[36px] font-bold leading-[1.06] tracking-[-0.03em] text-balance text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.35)]">
                {user ? "Bon retour sur Nocturia." : "Reprends ta séance là où tu l'as laissée."}
              </h1>
              <p className="mt-3.5 text-sm leading-relaxed text-white/78">
                {user
                  ? "Ton compte Discord est synchronisé. Choisis ton profil pour retrouver ta liste et ton historique."
                  : "Un seul clic avec Discord, sans mot de passe à retenir ni formulaire à remplir."}
              </p>
            </div>

            <ul className="mt-9 space-y-4">
              {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
                <li key={title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/18 bg-white/[0.09] text-white/95 backdrop-blur-md">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-white/70">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Colonne droite (et carte principale sur mobile) */}
          <div className="flex flex-col justify-center p-7 sm:p-9 lg:p-10">
            {/* En-tête mobile */}
            <div className="mb-7 text-center lg:hidden">
              <Link to="/" className="group inline-flex rounded-full outline-none">
                <Logo size="lg" className="text-white" />
              </Link>
            </div>

            {user ? (
              <div className="text-center">
                <div className="relative mx-auto w-fit">
                  {user.discordAvatarUrl ? (
                    <img
                      src={user.discordAvatarUrl}
                      alt={user.discordUsername ?? "Utilisateur"}
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 rounded-full object-cover ring-2 ring-white/35 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]"
                    />
                  ) : (
                    <div className="grid h-20 w-20 place-items-center rounded-full border border-white/20 bg-discord/25 text-white backdrop-blur-md">
                      <DiscordIcon className="h-9 w-9" />
                    </div>
                  )}
                </div>

                <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-white/68">
                  Connecté avec Discord
                </p>
                <h2 className="mt-1.5 font-display text-3xl font-bold tracking-[-0.025em] text-white">
                  {user.discordUsername ?? "Membre Nocturia"}
                </h2>
                <p className="mt-2 text-sm text-white/75">
                  Tes profils et ta progression sont prêts.
                </p>

                <div className="mt-7 space-y-2.5">
                  <Link
                    to="/profils"
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#f5f0e6] px-6 text-sm font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] transition-all hover:bg-white active:scale-[0.98]"
                  >
                    <span>Continuer vers mes profils</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/profil"
                    className="flex h-12 w-full items-center justify-center rounded-full border border-white/20 bg-white/[0.09] px-6 text-sm font-medium text-white/95 backdrop-blur-md transition-all hover:border-white/36 hover:bg-white/[0.16] active:scale-[0.98]"
                  >
                    Ouvrir mon profil
                  </Link>
                  <button
                    type="button"
                    onClick={signOut}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full text-xs font-semibold text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Se déconnecter
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="text-center lg:text-left">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/65 lg:hidden">
                    Connexion rapide
                  </p>
                  <h2 className="mt-1.5 font-display text-3xl font-bold tracking-[-0.025em] text-white lg:mt-0">
                    Connexion
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-white/78">
                    Connecte-toi avec Discord pour synchroniser tes profils, ta liste et tes
                    préférences.
                  </p>
                </div>

                <div className="mt-7 space-y-3">
                  <button
                    type="button"
                    data-testid="connexion-discord-btn"
                    onClick={signInWithDiscord}
                    disabled={authLoading}
                    className="group relative flex h-[52px] w-full items-center justify-between overflow-hidden rounded-full bg-gradient-to-b from-[#6572ff] via-discord to-[#4955df] px-5 text-sm font-semibold text-discord-foreground shadow-[0_14px_34px_-10px_rgba(88,101,242,0.72)] transition-[transform,box-shadow,filter] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-10px_rgba(88,101,242,0.92)] hover:brightness-[1.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    {/* Lueur radiale ascendante au survol */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 translate-y-full rounded-full bg-gradient-to-t from-white/18 via-white/8 to-transparent opacity-0 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 motion-reduce:transition-none"
                    />
                    {/* Reflet diagonale verre spéculaire */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 -translate-x-full -skew-x-24 bg-gradient-to-r from-transparent via-white/28 to-transparent transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-[360%] group-focus-visible:translate-x-[360%] motion-reduce:hidden"
                    />

                    {authLoading ? (
                      <span className="relative z-10 flex w-full items-center justify-center gap-2.5">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Connexion en cours…</span>
                      </span>
                    ) : (
                      <>
                        {/* Icône gauche sans bordure */}
                        <span
                          aria-hidden="true"
                          className="relative z-10 grid h-5 w-5 shrink-0 place-items-center"
                        >
                          <DiscordIcon className="h-5 w-5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-8 group-hover:scale-110" />
                        </span>

                        {/* Texte toujours visible avec glissement cinétique vertical au survol */}
                        <span className="relative z-10 mx-3 flex-1 overflow-hidden text-center leading-5">
                          <span className="block whitespace-nowrap transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-full group-focus-visible:-translate-y-full motion-reduce:transform-none">
                            Continuer avec Discord
                          </span>
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 block translate-y-full whitespace-nowrap text-white transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:hidden"
                          >
                            Continuer avec Discord
                          </span>
                        </span>

                        {/* Flèche traversante droite sans bordure */}
                        <span
                          aria-hidden="true"
                          className="relative z-10 grid h-5 w-5 shrink-0 place-items-center overflow-hidden"
                        >
                          <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-5 group-focus-visible:translate-x-5 motion-reduce:transform-none" />
                          <ArrowRight className="absolute h-4 w-4 -translate-x-5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0 group-focus-visible:translate-x-0 motion-reduce:hidden" />
                        </span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-3.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.18em] text-white/55">
                    <span className="h-px flex-1 bg-white/18" />
                    <span>ou</span>
                    <span className="h-px flex-1 bg-white/18" />
                  </div>

                  <Link
                    to="/"
                    data-testid="connexion-guest-btn"
                    className="group relative flex h-[52px] w-full items-center justify-between overflow-hidden rounded-full bg-white/[0.11] px-5 text-sm font-medium text-white/95 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.55)] backdrop-blur-md transition-[transform,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-white/[0.17] hover:shadow-[0_18px_38px_-14px_rgba(0,0,0,0.62)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50 active:translate-y-0 active:scale-[0.98]"
                  >
                    {/* Rideau lumineux ascendant au survol */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 translate-y-full rounded-full bg-gradient-to-t from-white/[0.16] via-white/[0.08] to-transparent opacity-0 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 motion-reduce:transition-none"
                    />
                    {/* Reflet diagonale verre spéculaire */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 -translate-x-full -skew-x-24 bg-gradient-to-r from-transparent via-white/22 to-transparent transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-[360%] group-focus-visible:translate-x-[360%] motion-reduce:hidden"
                    />

                    {/* Icône gauche sans bordure */}
                    <span
                      aria-hidden="true"
                      className="relative z-10 grid h-5 w-5 shrink-0 place-items-center text-white/88 transition-colors duration-300 group-hover:text-white"
                    >
                      <UserRound className="h-[18px] w-[18px] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110" />
                    </span>

                    {/* Texte toujours visible avec glissement cinétique vertical au survol */}
                    <span className="relative z-10 mx-3 flex-1 overflow-hidden text-center leading-5">
                      <span className="block whitespace-nowrap transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-full group-focus-visible:-translate-y-full motion-reduce:transform-none">
                        Continuer en tant qu&apos;invité
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 block translate-y-full whitespace-nowrap font-semibold text-white transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:hidden"
                      >
                        Continuer en tant qu&apos;invité
                      </span>
                    </span>

                    {/* Flèche traversante droite sans bordure */}
                    <span
                      aria-hidden="true"
                      className="relative z-10 grid h-5 w-5 shrink-0 place-items-center overflow-hidden text-white/75 transition-colors duration-300 group-hover:text-white"
                    >
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-5 group-focus-visible:translate-x-5 motion-reduce:transform-none" />
                      <ArrowRight className="absolute h-4 w-4 -translate-x-5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0 group-focus-visible:translate-x-0 motion-reduce:hidden" />
                    </span>
                  </Link>
                </div>

                <p className="mt-7 text-center text-[11.5px] leading-relaxed text-white/68 lg:text-left">
                  En continuant, tu acceptes nos{" "}
                  <Link
                    to="/cgu"
                    className="text-white/92 underline-offset-4 transition-colors hover:text-white hover:underline"
                  >
                    conditions d&apos;utilisation
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
