import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mic, ShieldCheck, Target, Users, Zap } from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { Logo } from "@/components/nocturia/Logo";

export const Route = createFileRoute("/communaute")({
  head: () => ({
    meta: [
      { title: "Communauté — Nocturia" },
      {
        name: "description",
        content:
          "Rejoins la communauté Nocturia sur Discord : discussions, soirées visionnage et événements.",
      },
      { property: "og:title", content: "Communauté — Nocturia" },
      { property: "og:description", content: "Le serveur Discord Nocturia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Communaute,
});

const MEMBER_GOAL = 1000;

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
  const safeMembers = Math.max(0, Number(stats.memberCount) || 0);
  const progressPercent = Math.min(100, (safeMembers / MEMBER_GOAL) * 100);
  const remainingMembers = Math.max(0, MEMBER_GOAL - safeMembers);

  return (
    <div>
      <PageHeader eyebrow="Ensemble" title="Communauté">
        Discute, débats et regarde à plusieurs avec les membres de Nocturia.
      </PageHeader>
      <div className="mx-auto grid max-w-[1400px] gap-6 px-5 sm:px-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="glass relative isolate overflow-hidden rounded-3xl p-8 sm:p-10">
          <div className="absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-discord/30 blur-[100px]" />
          <div className="absolute -bottom-24 left-10 -z-10 h-64 w-64 rounded-full bg-primary/25 blur-[100px]" />
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-discord text-discord-foreground">
              <DiscordIcon className="h-8 w-8" />
            </span>
            <div>
              <Logo />
              <p className="text-sm text-muted-foreground">
                {stats.serverName} — Serveur Discord officiel
              </p>
            </div>
          </div>
          <h2 className="mt-8 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Le QG des fans d'animés.
          </h2>
          <p className="mt-3 max-w-lg text-muted-foreground">
            Alertes de sorties, discussions animés, jeux gacha et soirées visionnage en vocal.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-full bg-discord px-7 py-3.5 text-sm font-bold text-discord-foreground transition hover:brightness-110"
            >
              <DiscordIcon className="h-5 w-5" /> Rejoindre le serveur
            </a>
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <span className="h-2 w-2 animate-pulse rounded-full bg-chart-2" />
              {formatCount(stats.onlineCount)} membres en ligne
            </span>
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
        <section className="rounded-2xl border border-white/10 bg-[#111216] p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-9 w-9 place-items-center rounded-xl bg-discord/15 text-discord">
                <Target className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-lg font-bold">Objectif communautaire</h3>
                <p className="text-sm text-muted-foreground">
                  Cap sur les 1 000 membres sur le serveur Discord Nocturia
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">
                {formatCount(safeMembers)} / 1 000 membres
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-xs font-bold text-cyan-300">
                {progressPercent.toFixed(1).replace(".", ",")} %
              </span>
            </div>
          </div>
          <div
            className="mt-6 h-3.5 w-full overflow-hidden rounded-full bg-white/[0.07] p-0.5"
            role="progressbar"
            aria-valuenow={safeMembers}
            aria-valuemin={0}
            aria-valuemax={MEMBER_GOAL}
            aria-label="Objectif communautaire Discord"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#5865F2] via-indigo-400 to-cyan-400 transition-all duration-700 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className={remainingMembers === 0 ? "font-semibold text-cyan-300" : ""}>
              {remainingMembers === 0
                ? "Objectif des 1 000 membres atteint !"
                : `Plus que ${formatCount(remainingMembers)} membres avant l'objectif !`}
            </span>
            <div className="flex items-center gap-2">
              {[250, 500, 750, 1000].map((milestone, index) => (
                <span
                  key={milestone}
                  className={safeMembers >= milestone ? "font-bold text-cyan-300" : ""}
                >
                  {index > 0 ? "· " : ""}
                  {formatCount(milestone)}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
