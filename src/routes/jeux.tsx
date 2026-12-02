import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Brain, Clock, Music, Play, Sparkles, Users } from "lucide-react";
import { homeQuery } from "@/lib/anilist";
import { PageHeader } from "@/components/nocturia/PageHeader";

export const Route = createFileRoute("/jeux")({
  head: () => ({
    meta: [
      { title: "Jeux — Nocturia" },
      {
        name: "description",
        content: "Blind test, quiz et Devine l'animé : les mini-jeux de la communauté Nocturia.",
      },
      { property: "og:title", content: "Jeux — Nocturia" },
      { property: "og:description", content: "Teste ta culture animé." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Jeux,
});

const GAMES = [
  {
    icon: Music,
    title: "Blind Test",
    text: "Reconnais l'opening en moins de 10 secondes.",
    players: "1 240 joueurs",
    time: "5 min",
    source: 0,
  },
  {
    icon: Brain,
    title: "Quiz",
    text: "20 questions sur tes séries préférées, du shōnen au seinen.",
    players: "860 joueurs",
    time: "8 min",
    source: 1,
  },
  {
    icon: Sparkles,
    title: "Devine l'animé",
    text: "Une image floutée qui se dévoile peu à peu. Trouve le titre !",
    players: "2 015 joueurs",
    time: "3 min",
    source: 2,
  },
];

function Jeux() {
  const { data } = useQuery(homeQuery());
  const bgs = data?.popular.media ?? [];
  return (
    <div>
      <PageHeader eyebrow="Mini-jeux" title="Jeux">
        Défie la communauté et grimpe dans le classement hebdomadaire.
      </PageHeader>
      <div className="mx-auto grid max-w-[1400px] gap-6 px-5 sm:px-10 md:grid-cols-3">
        {GAMES.map((g) => {
          const m = bgs[g.source];
          return (
            <article
              key={g.title}
              className="group glass relative isolate flex min-h-[26rem] flex-col justify-end overflow-hidden rounded-3xl p-7 transition hover:border-ring hover:glow-primary"
            >
              {m?.bannerImage || m?.coverImage.extraLarge ? (
                <img
                  src={m.bannerImage ?? m.coverImage.extraLarge ?? ""}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 -z-10 h-full w-full object-cover opacity-50 transition duration-700 group-hover:scale-105"
                />
              ) : null}
              <div className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/70 to-transparent" />
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground glow-primary">
                <g.icon className="h-6 w-6" />
              </span>
              <h2 className="mt-5 text-2xl font-extrabold tracking-tight">{g.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{g.text}</p>
              <div className="mt-4 flex gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  {g.players}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {g.time}
                </span>
              </div>
              <button className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground transition hover:brightness-110">
                <Play className="h-4 w-4 fill-current" /> Jouer
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
