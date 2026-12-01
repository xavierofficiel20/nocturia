import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Hash, Mic, ShieldCheck, Users, Zap } from "lucide-react";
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

const CHANNELS = [
  { icon: Hash, name: "animés", note: "Sorties, discussions et recommandations" },
  { icon: Hash, name: "jeux-gacha", note: "Équipes, tirages et entraide" },
  { icon: Mic, name: "vocal-visionnage", note: "Visionnages et discussions en direct" },
  { icon: Hash, name: "discussions", note: "Théories, actualités et échanges" },
];

interface DiscordStats {
  ok: boolean;
  memberCount: number;
  onlineCount: number;
  boostCount: number;
  serverName: string;
  inviteUrl: string;
}

const INVITE_URL = "https://discord.gg/B2umQkPBFS";

function formatCount(value: number): string {
  return new Intl.NumberFormat("fr-FR").format(value);
}

function Communaute() {
  const [stats, setStats] = useState<DiscordStats>({
    ok: true,
    memberCount: 0,
    onlineCount: 0,
    boostCount: 0,
    serverName: "Nocturia",
    inviteUrl: INVITE_URL,
  });

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/discord/stats", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<DiscordStats>;
      })
      .then((payload) => {
        if (payload.ok) setStats(payload);
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("[Community] Impossible de charger les statistiques Discord:", error);
      });
    return () => controller.abort();
  }, []);

  const STATS = [
    { icon: Users, value: formatCount(stats.memberCount), label: "membres" },
    { icon: Zap, value: formatCount(stats.onlineCount), label: "en ligne" },
    { icon: ShieldCheck, value: formatCount(stats.boostCount), label: "boosts serveur" },
    { icon: Mic, value: "24/7", label: "communauté active" },
  ];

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
              <p className="text-sm text-muted-foreground">{stats.serverName} — Serveur Discord officiel</p>
            </div>
          </div>
          <h2 className="mt-8 text-3xl font-extrabold tracking-tight sm:text-4xl">Le QG des fans d'animés.</h2>
          <p className="mt-3 max-w-lg text-muted-foreground">Alertes de sorties, discussions animés, jeux gacha et soirées visionnage en vocal.</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-full bg-discord px-7 py-3.5 text-sm font-bold text-discord-foreground transition hover:brightness-110"
            >
              <DiscordIcon className="h-5 w-5" /> Rejoindre le serveur
            </a>
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><span className="h-2 w-2 animate-pulse rounded-full bg-chart-2" />{formatCount(stats.onlineCount)} membres en ligne</span>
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
