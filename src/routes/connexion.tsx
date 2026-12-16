import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Bookmark, Loader2, LogOut, Play, ShieldCheck, Users } from "lucide-react";
import { homeQuery } from "@/lib/anilist";
import { Logo } from "@/components/nocturia/Logo";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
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
  const posters = data
    ? [...data.trending.media, ...data.popular.media, ...data.top.media, ...data.season.media]
    : [];
  const tiles = posters.length
    ? Array.from({ length: 42 }, (_, i) => posters[i % posters.length])
    : [];

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-4 py-20 sm:px-6 lg:px-10">
      {/* Mur cinématographique d'affiches en arrière-plan */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 grid w-[155vw] -translate-x-1/2 -translate-y-1/2 -rotate-12 grid-cols-5 gap-3.5 opacity-45 sm:grid-cols-7 lg:grid-cols-8">
          {tiles.map((m, i) =>
            m ? (
              <img
                key={i}
                src={m.coverImage.large ?? ""}
                alt=""
                referrerPolicy="no-referrer"
                className="aspect-[2/3] w-full rounded-2xl object-cover"
              />
            ) : null,
          )}
        </div>
        <div className="absolute inset-0 bg-background/82 backdrop-blur-[3px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_15%,var(--background)_82%)]" />
        <div
          className="absolute left-1/2 top-1/3 h-[28rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 blur-[140px]"
          style={{ backgroundColor: "var(--primary)" }}
        />
      </div>

      {/* Conteneur principal : carte éditoriale 2 colonnes sur PC, centrée épurée sur Mobile */}
      <CinemaReveal immediate className="w-full max-w-[440px] lg:max-w-4xl">
        <div className="nx-ai-living-frame">
          <div aria-hidden="true" className="nx-ai-living-glow" />
          <div className="nx-ai-living-inner relative lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:items-stretch lg:overflow-hidden">
            {/* Colonne gauche éditoriale — PC uniquement */}
            <div className="hidden flex-col justify-between border-r border-white/[0.08] bg-gradient-to-br from-primary/[0.1] via-transparent to-transparent p-10 lg:flex">
              <div>
                <Link to="/" className="inline-flex">
                  <Logo size="lg" />
                </Link>
                <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
                  Espace Membre
                </p>
                <h1 className="mt-2.5 font-serif text-4xl font-medium leading-[1.08] tracking-tight text-foreground">
                  {user ? "Bon retour sur Nocturia." : "Reprends ta séance là où tu l'as laissée."}
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {user
                    ? "Ton compte Discord est synchronisé. Choisis ton profil pour retrouver ta liste et ton historique."
                    : "Un seul clic avec Discord, sans mot de passe à retenir ni formulaire à remplir."}
                </p>
              </div>

              <ul className="mt-10 space-y-4">
                {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
                  <li key={title} className="flex items-start gap-3.5">
                    <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-primary/25 bg-primary/14 text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{desc}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-10 flex items-center gap-2 text-xs text-muted-foreground/85">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                <span>Accès sécurisé via OAuth Discord officiel — aucune donnée vendue.</span>
              </div>
            </div>

            {/* Colonne droite (et carte principale sur mobile) */}
            <div className="flex flex-col justify-center p-7 sm:p-9 lg:p-10">
              {/* En-tête mobile */}
              <div className="mb-7 text-center lg:hidden">
                <Link to="/" className="inline-flex">
                  <Logo size="lg" />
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
                        className="h-20 w-20 rounded-full object-cover ring-2 ring-primary/60 ring-offset-4 ring-offset-[#0d0d14]"
                      />
                    ) : (
                      <div className="grid h-20 w-20 place-items-center rounded-full bg-discord/20 text-discord ring-2 ring-primary/50 ring-offset-4 ring-offset-[#0d0d14]">
                        <DiscordIcon className="h-9 w-9" />
                      </div>
                    )}
                  </div>

                  <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.15em] text-primary">
                    Connecté avec Discord
                  </p>
                  <h2 className="mt-1.5 font-serif text-3xl font-medium tracking-tight text-foreground">
                    {user.discordUsername ?? "Membre Nocturia"}
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Tes profils et ta progression sont prêts.
                  </p>

                  <div className="mt-7 space-y-2.5">
                    <Link
                      to="/profils"
                      className="nx-gradient-btn flex h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold"
                    >
                      <span>Continuer vers mes profils</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      to="/profil"
                      className="flex h-12 w-full items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.04] px-6 text-sm font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.08] active:scale-[0.98]"
                    >
                      Ouvrir mon profil
                    </Link>
                    <button
                      type="button"
                      onClick={signOut}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-full text-xs font-semibold text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Se déconnecter
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-center lg:text-left">
                    <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-primary lg:hidden">
                      Connexion rapide
                    </p>
                    <h2 className="mt-1.5 font-serif text-3xl font-medium tracking-tight text-foreground lg:mt-0">
                      Connexion
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Connecte-toi avec Discord pour synchroniser tes profils, ta liste et tes
                      préférences.
                    </p>
                  </div>

                  <div className="mt-7 space-y-3">
                    <button
                      type="button"
                      onClick={signInWithDiscord}
                      disabled={authLoading}
                      className="flex h-13 w-full items-center justify-center gap-2.5 rounded-full bg-discord px-6 text-sm font-semibold text-discord-foreground shadow-[0_14px_34px_-12px_rgba(88,101,242,0.75)] transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {authLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Connexion en cours…</span>
                        </>
                      ) : (
                        <>
                          <DiscordIcon className="h-5 w-5" />
                          <span>Continuer avec Discord</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground/75">
                      <span className="h-px flex-1 bg-white/[0.1]" />
                      <span>ou</span>
                      <span className="h-px flex-1 bg-white/[0.1]" />
                    </div>

                    <Link
                      to="/"
                      className="flex h-12 w-full items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.04] px-6 text-sm font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.09] active:scale-[0.98]"
                    >
                      Continuer en tant qu'invité
                    </Link>
                  </div>

                  <p className="mt-7 text-center text-[11.5px] leading-relaxed text-muted-foreground lg:text-left">
                    En continuant, tu acceptes nos{" "}
                    <Link
                      to="/cgu"
                      className="text-foreground/85 underline-offset-4 hover:underline"
                    >
                      conditions d'utilisation
                    </Link>
                    .
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </CinemaReveal>
    </div>
  );
}
