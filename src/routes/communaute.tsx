import { createFileRoute } from "@tanstack/react-router";
import { Hash, MessageCircle, Mic, Trophy, Users, Zap } from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { Logo } from "@/components/nocturia/Logo";

export const Route = createFileRoute("/communaute")({
  head: () => ({
    meta: [
      { title: "Communauté — Nocturia" },
      { name: "description", content: "Rejoins la communauté Nocturia sur Discord : discussions, soirées visionnage et événements." },
      { property: "og:title", content: "Communauté — Nocturia" },
      { property: "og:description", content: "Le serveur Discord Nocturia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Communaute,
});

const STATS = [
  { icon: Users, value: "48 210", label: "membres" },
  { icon: Zap, value: "3 912", label: "en ligne" },
  { icon: MessageCircle, value: "1,2 M", label: "messages" },
  { icon: Trophy, value: "26", label: "événements / mois" },
];
const CHANNELS = [
  { icon: Hash, name: "simulcast-de-la-semaine", note: "Réactions aux sorties" },
  { icon: Hash, name: "théories-et-spoilers", note: "Balises obligatoires" },
  { icon: Mic, name: "Soirée visionnage", note: "Chaque vendredi, 21 h" },
  { icon: Hash, name: "fan-art", note: "Partage tes créations" },
];

function Communaute() {
  return (
    <div>
      <PageHeader eyebrow="Ensemble" title="Communauté">Discute, débats et regarde à plusieurs avec les membres de Nocturia.</PageHeader>
      <div className="mx-auto grid max-w-[1400px] gap-6 px-5 sm:px-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="glass relative isolate overflow-hidden rounded-3xl p-8 sm:p-10">
          <div className="absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-discord/30 blur-[100px]" />
          <div className="absolute -bottom-24 left-10 -z-10 h-64 w-64 rounded-full bg-primary/25 blur-[100px]" />
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-discord text-discord-foreground"><DiscordIcon className="h-8 w-8" /></span>
            <div>
              <Logo />
              <p className="text-sm text-muted-foreground">Serveur Discord officiel</p>
            </div>
          </div>
          <h2 className="mt-8 text-3xl font-extrabold tracking-tight sm:text-4xl">Le QG des fans d'animés.</h2>
          <p className="mt-3 max-w-lg text-muted-foreground">Alertes de sorties, salons par série, soirées visionnage en vocal et tournois de blind test chaque semaine.</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button className="inline-flex items-center gap-2.5 rounded-full bg-discord px-7 py-3.5 text-sm font-bold text-discord-foreground transition hover:brightness-110">
              <DiscordIcon className="h-5 w-5" /> Rejoindre le serveur
            </button>
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><span className="h-2 w-2 animate-pulse rounded-full bg-chart-2" />3 912 membres en ligne</span>
          </div>
        </section>
        <section className="grid grid-cols-2 gap-4">
          {STATS.map((s) => (
            <div key={s.label} className="glass rounded-3xl p-6">
              <s.icon className="h-5 w-5 text-primary" />
              <p className="mt-6 text-3xl font-extrabold tracking-tight">{s.value}</p>
              <p className="text-sm text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </section>
        <section className="glass rounded-3xl p-6 lg:col-span-2">
          <h3 className="mb-4 text-lg font-bold">Salons populaires</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CHANNELS.map((c) => (
              <div key={c.name} className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-surface p-4">
                <c.icon className="h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{c.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{c.note}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
