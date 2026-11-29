import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { homeQuery } from "@/lib/anilist";
import { Logo } from "@/components/nocturia/Logo";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";

export const Route = createFileRoute("/connexion")({
  head: () => ({
    meta: [
      { title: "Connexion — Nocturia" },
      { name: "description", content: "Connecte-toi à Nocturia avec Discord ou continue en tant qu'invité." },
      { property: "og:title", content: "Connexion — Nocturia" },
      { property: "og:description", content: "Ah, te revoilà !" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Connexion,
});

function Connexion() {
  const { data } = useQuery(homeQuery());
  const posters = data ? [...data.trending.media, ...data.popular.media, ...data.top.media, ...data.season.media] : [];
  const tiles = posters.length ? Array.from({ length: 48 }, (_, i) => posters[i % posters.length]) : [];

  return (
    <div className="relative isolate grid min-h-screen place-items-center overflow-hidden px-5">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 grid w-[160vw] -translate-x-1/2 -translate-y-1/2 -rotate-12 grid-cols-6 gap-4 opacity-60 sm:grid-cols-8">
          {tiles.map((m, i) => m ? (
            <img key={i} src={m.coverImage.large ?? ""} alt="" className="aspect-[2/3] w-full rounded-xl object-cover" />
          ) : null)}
        </div>
        <div className="absolute inset-0 bg-background/80" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent,var(--background)_75%)]" />
      </div>
      <div className="glass w-full max-w-md rounded-3xl p-8 text-center shadow-2xl animate-in fade-in zoom-in-95 duration-500 sm:p-10">
        <Logo size="lg" />
        <h1 className="mt-8 text-3xl font-extrabold tracking-tight">Ah, te revoilà !</h1>
        <p className="mt-2 text-sm text-muted-foreground">Connecte-toi pour retrouver ta liste, tes profils et ta reprise de lecture.</p>
        <button type="button" className="mt-8 flex w-full items-center justify-center gap-2.5 rounded-full bg-discord px-6 py-3.5 text-sm font-bold text-discord-foreground transition hover:brightness-110">
          <DiscordIcon className="h-5 w-5" /> Se connecter avec Discord
        </button>
        <div className="my-6 flex items-center gap-4 text-[11px] font-bold tracking-widest text-muted-foreground">
          <span className="h-px flex-1 bg-line" /> OU <span className="h-px flex-1 bg-line" />
        </div>
        <Link to="/" className="flex w-full items-center justify-center rounded-full border border-line bg-secondary px-6 py-3.5 text-sm font-bold transition hover:border-ring">
          Continuer en tant qu'invité
        </Link>
        <p className="mt-6 text-xs text-muted-foreground">En continuant, tu acceptes les conditions d'utilisation de Nocturia.</p>
      </div>
    </div>
  );
}
