import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { homeQuery } from "@/lib/anilist";
import { Logo } from "@/components/nocturia/Logo";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/connexion")({
  head: () => ({
    meta: [
      { title: "Connexion — Nocturia" },
      {
        name: "description",
        content: "Connecte-toi à Nocturia avec Discord ou continue en tant qu'invité.",
      },
      { property: "og:title", content: "Connexion — Nocturia" },
      { property: "og:description", content: "Connexion avec Discord ou accès invité." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Connexion,
});

function Connexion() {
  const { data } = useQuery(homeQuery());
  const { user, signInWithDiscord, signOut, loading: authLoading } = useAuth();
  const posters = data
    ? [...data.trending.media, ...data.popular.media, ...data.top.media, ...data.season.media]
    : [];
  const tiles = posters.length
    ? Array.from({ length: 48 }, (_, i) => posters[i % posters.length])
    : [];

  if (user) {
    return (
      <div className="relative isolate grid min-h-screen place-items-center overflow-hidden px-5">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute left-1/2 top-1/2 grid w-[160vw] -translate-x-1/2 -translate-y-1/2 -rotate-12 grid-cols-6 gap-4 opacity-60 sm:grid-cols-8">
            {tiles.map((m, i) =>
              m ? (
                <img
                  key={i}
                  src={m.coverImage.large ?? ""}
                  alt=""
                  className="aspect-[2/3] w-full rounded-xl object-cover"
                />
              ) : null,
            )}
          </div>
          <div className="absolute inset-0 bg-background/80" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent,var(--background)_75%)]" />
        </div>
        <div className="glass w-full max-w-md rounded-3xl border-white/10 bg-[#141519]/80 p-8 text-center shadow-xl backdrop-blur-xl sm:p-10">
          <Logo size="lg" />
          <h1 className="mt-8 text-2xl font-bold tracking-tight">Connecté avec Discord</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Bienvenue, {user.discordUsername ?? "Utilisateur"} !
          </p>
          {user.discordAvatarUrl ? (
            <img
              src={user.discordAvatarUrl}
              alt={user.discordUsername ?? "Utilisateur"}
              className="mt-4 h-16 w-16 rounded-full mx-auto object-cover border-2 border-white/20"
            />
          ) : null}
          <div className="mt-6">
            <Link
              to="/profils"
              className="nx-gradient-btn flex w-full items-center justify-center rounded-full px-6 py-3.5 text-sm font-bold text-primary-foreground transition hover:brightness-110"
            >
              Continuer vers mes profils
            </Link>
          </div>
          <button
            onClick={signOut}
            className="mt-3 flex w-full items-center justify-center rounded-full border border-line bg-secondary px-6 py-3.5 text-sm font-bold text-foreground transition hover:bg-accent"
          >
            Déconnexion
          </button>
          <p className="mt-6 text-xs text-muted-foreground">
            En continuant, tu acceptes les conditions d'utilisation de Nocturia.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate grid min-h-screen place-items-center overflow-hidden px-5">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 grid w-[160vw] -translate-x-1/2 -translate-y-1/2 -rotate-12 grid-cols-6 gap-4 opacity-60 sm:grid-cols-8">
          {tiles.map((m, i) =>
            m ? (
              <img
                key={i}
                src={m.coverImage.large ?? ""}
                alt=""
                className="aspect-[2/3] w-full rounded-xl object-cover"
              />
            ) : null,
          )}
        </div>
        <div className="absolute inset-0 bg-background/80" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent,var(--background)_75%)]" />
      </div>
      <div className="glass w-full max-w-md rounded-3xl border-white/10 bg-[#141519]/80 p-8 text-center shadow-xl backdrop-blur-xl sm:p-10">
        <Logo size="lg" />
        <h1 className="mt-8 text-2xl font-bold tracking-tight">Connexion à Nocturia</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Connecte-toi pour retrouver ta liste, tes profils et ta reprise de lecture.
        </p>
        <button
          type="button"
          onClick={signInWithDiscord}
          disabled={authLoading}
          className="mt-8 flex w-full items-center justify-center gap-2.5 rounded-full bg-discord px-6 py-3.5 text-sm font-bold text-discord-foreground transition hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {authLoading ? (
            <span className="flex items-center gap-2">
              <svg
                className="h-5 w-5 animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              Connexion en cours…
            </span>
          ) : (
            <>
              <DiscordIcon className="h-5 w-5" /> Continuer avec Discord
            </>
          )}
        </button>
        <div className="my-6 flex items-center gap-4 text-[11px] font-bold tracking-widest text-muted-foreground">
          <span className="h-px flex-1 bg-line" /> OU <span className="h-px flex-1 bg-line" />
        </div>
        <Link
          to="/"
          className="flex w-full items-center justify-center rounded-full border border-line bg-secondary px-6 py-3.5 text-sm font-bold transition hover:border-ring"
        >
          Continuer en tant qu'invité
        </Link>
        <p className="mt-6 text-xs text-muted-foreground">
          En continuant, tu acceptes les conditions d'utilisation de Nocturia.
        </p>
      </div>
    </div>
  );
}
