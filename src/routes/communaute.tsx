import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import confetti from "canvas-confetti";
import {
  Award,
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Flame,
  Grid3X3,
  Mic,
  Newspaper,
  Quote,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Zap,
} from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { Logo } from "@/components/nocturia/Logo";
import {
  ANIME_QUOTES,
  BADGE_RARITY_META,
  BINGO_SQUARES,
  computeNocturiaBadges,
  getPlayerRank,
  resetBingo,
  toggleBingoSquare,
  useNocturiaExtras,
  voteInPoll,
} from "@/lib/nocturia-extras";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/communaute")({
  head: () => ({
    meta: [
      { title: "Communauté — Nocturia" },
      {
        name: "description",
        content:
          "Rejoins la communauté Nocturia sur Discord : sondages animé, bingo saisonnier, citations et soirées visionnage.",
      },
      { property: "og:title", content: "Communauté — Nocturia" },
      { property: "og:description", content: "Le serveur Discord et les défis de la communauté." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Communaute,
});

const MEMBER_GOAL = 1000;
const INVITE_URL = "https://discord.gg/B2umQkPBFS";

interface DiscordStats {
  ok: boolean;
  memberCount: number;
  onlineCount: number;
  boostCount: number;
  serverName: string;
  inviteUrl: string;
}

const COMMUNITY_POLLS = [
  {
    id: "poll-genre",
    question: "Ton genre d'animé ultime le soir ?",
    options: [
      { id: "action", label: "Action / Shōnen nerveux", base: 42 },
      { id: "seinen", label: "Seinen sombre & psychologique", base: 29 },
      { id: "fantasy", label: "Fantasy & Aventure épique", base: 19 },
      { id: "sol", label: "Romance / Tranche de vie chill", base: 14 },
    ],
  },
  {
    id: "poll-lang",
    question: "Team VOSTFR ou Team VF ?",
    options: [
      { id: "vostfr", label: "VOSTFR toujours", base: 68 },
      { id: "vf", label: "VF pour se poser", base: 18 },
      { id: "both", label: "Les deux selon l'animé", base: 24 },
    ],
  },
  {
    id: "poll-length",
    question: "Format idéal pour une série ?",
    options: [
      { id: "12", label: "12 épisodes efficaces", base: 31 },
      { id: "24", label: "24 épisodes bien construits", base: 49 },
      { id: "long", label: "100+ épisodes (long voyage)", base: 22 },
    ],
  },
] as const;

const BINGO_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function formatCount(value: number): string {
  return new Intl.NumberFormat("fr-FR").format(value);
}

function Communaute() {
  const { preferences } = useThemePreferences();
  const extras = useNocturiaExtras();

  const [stats, setStats] = useState<DiscordStats>({
    ok: true,
    memberCount: 0,
    onlineCount: 0,
    boostCount: 0,
    serverName: "Nocturia",
    inviteUrl: INVITE_URL,
  });

  const { user } = useAuth();
  const { activeProfile, watchList } = useProfile();
  const allNotes = useAllAnimeNotes();
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [copiedQuote, setCopiedQuote] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [globalPollTotals, setGlobalPollTotals] = useState<Record<string, Record<string, number>>>(
    {},
  );
  const [liveNews, setLiveNews] = useState<
    Array<{
      id: string;
      source: string;
      title: string;
      excerpt: string;
      link: string;
      pubDate: string;
    }>
  >([]);

  useEffect(() => {
    setQuoteIdx(new Date().getDate() % ANIME_QUOTES.length);
    fetch("/api/hub/news")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          payload: {
            ok?: boolean;
            items?: Array<{
              id: string;
              source: string;
              title: string;
              excerpt: string;
              link: string;
              pubDate: string;
            }>;
          } | null,
        ) => {
          if (payload?.ok && Array.isArray(payload.items)) {
            setLiveNews(payload.items.slice(0, 6));
          }
        },
      )
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/community/polls", {
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { ok?: boolean; totals?: Record<string, Record<string, number>> } | null) => {
        if (payload?.ok && payload.totals) {
          setGlobalPollTotals(payload.totals);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [user]);

  const handlePollVote = async (pollId: string, optionId: string) => {
    voteInPoll(pollId, optionId);
    if (!user) return;
    try {
      const res = await fetch("/api/community/polls/vote", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ pollId, optionId }),
      });
      if (res.ok) {
        const payload = (await res.json()) as {
          ok?: boolean;
          totals?: Record<string, Record<string, number>>;
        };
        if (payload.ok && payload.totals) {
          setGlobalPollTotals(payload.totals);
        }
      }
    } catch {
      // Garde le vote local si hors-ligne
    }
  };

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

  const bingoLinesCompleted = useMemo(() => {
    const set = new Set(extras.bingoChecked);
    return BINGO_LINES.filter((line) => line.every((cell) => set.has(cell))).length;
  }, [extras.bingoChecked]);

  const handleToggleBingo = (index: number) => {
    const wasChecked = extras.bingoChecked.includes(index);
    const nextSet = new Set(
      wasChecked ? extras.bingoChecked.filter((i) => i !== index) : [...extras.bingoChecked, index],
    );
    const nextLines = BINGO_LINES.filter((line) => line.every((cell) => nextSet.has(cell))).length;
    toggleBingoSquare(index);
    if (nextLines > bingoLinesCompleted && preferences.confettiEnabled) {
      try {
        void confetti({
          particleCount: 60,
          spread: 65,
          origin: { y: 0.65 },
          colors: ["#8b5cf6", "#c4b5fd", "#ffffff"],
        });
      } catch {
        // ignore
      }
    }
  };

  const rank = getPlayerRank(extras.gameStats.totalXp);
  const episodesWatched = watchList.reduce((sum, e) => sum + e.episode, 0);
  const allBadges = computeNocturiaBadges({
    watchListCount: watchList.length,
    episodesWatched,
    notesCount: Object.keys(allNotes).length,
    extras,
  });
  const badgesUnlocked = allBadges.filter((b) => b.unlocked).length;
  const highestBadgeRarity = allBadges
    .filter((b) => b.unlocked)
    .sort(
      (a, b) => BADGE_RARITY_META[b.rarity].order - BADGE_RARITY_META[a.rarity].order,
    )[0]?.rarity;

  const quote = ANIME_QUOTES[quoteIdx % ANIME_QUOTES.length]!;

  const handleCopyQuote = async () => {
    try {
      await navigator.clipboard.writeText(`« ${quote.text} » — ${quote.author} (${quote.anime})`);
      setCopiedQuote(true);
      window.setTimeout(() => setCopiedQuote(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyMemberCard = async () => {
    const text = [
      `Carte Membre Nocturia`,
      `Rang Arcade : Rang ${rank.level}/${rank.maxLevel} · ${rank.label} (${extras.gameStats.totalXp.toLocaleString("fr-FR")} XP)`,
      `Série de visites : ${extras.streakDays} jour${extras.streakDays > 1 ? "s" : ""} (record ${extras.bestStreakDays}j)`,
      `Bingo saisonnier : ${extras.bingoChecked.length}/9 cases (${bingoLinesCompleted} ligne${bingoLinesCompleted > 1 ? "s" : ""})`,
      `Badges débloqués : ${badgesUnlocked}/${allBadges.length}${highestBadgeRarity ? ` (Max : ${BADGE_RARITY_META[highestBadgeRarity].label})` : ""}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      // ignore
    }
  };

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
    <div className="pb-16">
      <PageHeader eyebrow="Ensemble" title="Communauté">
        Discute, vote aux sondages, complète ton bingo de la saison et rejoins le QG Nocturia sur
        Discord.
      </PageHeader>

      <div className="mx-auto max-w-[1440px] space-y-6 px-4 sm:px-8 lg:px-10">
        {/* Bloc Discord principal + Stats */}
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <section className="relative isolate overflow-hidden rounded-3xl border border-white/[0.1] bg-surface p-6 backdrop-blur-xl sm:p-10">
            <div className="absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-discord/25 blur-[110px]" />
            <div className="flex items-center gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-discord text-discord-foreground shadow-lg sm:h-16 sm:w-16">
                <DiscordIcon className="h-7 w-7 sm:h-8 sm:w-8" />
              </span>
              <div className="min-w-0">
                <Logo />
                <p className="truncate text-sm text-muted-foreground">
                  {stats.serverName} — Serveur Discord officiel
                </p>
              </div>
            </div>
            <h2 className="mt-7 font-serif text-3xl font-medium tracking-tight text-balance sm:mt-8 sm:text-4xl">
              Le QG des fans d'animés.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
              Alertes de sorties, discussions animés, mini-jeux et soirées visionnage en vocal.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4 sm:mt-8">
              <a
                href={INVITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-discord px-7 py-3.5 text-sm font-bold text-discord-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.3)] transition hover:brightness-110 active:scale-95 sm:w-auto"
              >
                <DiscordIcon className="h-5 w-5" /> Rejoindre le serveur
              </a>
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {formatCount(stats.onlineCount)} membres en ligne
              </span>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3.5 sm:gap-4">
            {STATS.map((s) => (
              <div
                key={s.label}
                className="rounded-3xl border border-white/[0.09] bg-surface p-5 backdrop-blur-xl sm:p-6"
              >
                <s.icon className="h-5 w-5 text-primary" />
                <p className="mt-5 font-mono text-2xl font-bold tracking-tight tabular-nums sm:mt-6 sm:text-3xl">
                  {s.value}
                </p>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{s.label}</p>
              </div>
            ))}
          </section>
        </div>

        {/* Objectif 1 000 membres */}
        <section className="rounded-3xl border border-white/[0.09] bg-surface p-5 backdrop-blur-xl sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-discord/20 text-discord">
                <Target className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-lg font-semibold text-foreground">Objectif communautaire</h3>
                <p className="text-sm text-muted-foreground">
                  Cap sur les 1 000 membres sur le serveur Discord Nocturia
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm tabular-nums">
              <span className="font-semibold">{formatCount(safeMembers)} / 1 000 membres</span>
              <span className="text-muted-foreground" aria-hidden="true">
                ·
              </span>
              <span className="font-bold text-primary">
                {progressPercent.toFixed(1).replace(".", ",")} %
              </span>
            </div>
          </div>
          <div
            className="mt-5 h-3 w-full overflow-hidden rounded-full bg-white/[0.08] p-0.5"
            role="progressbar"
            aria-valuenow={safeMembers}
            aria-valuemin={0}
            aria-valuemax={MEMBER_GOAL}
            aria-label="Objectif communautaire Discord"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#5865F2] via-primary to-fuchsia-400 transition-all duration-700 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className={remainingMembers === 0 ? "font-semibold text-primary" : ""}>
              {remainingMembers === 0
                ? "Objectif des 1 000 membres atteint !"
                : `Plus que ${formatCount(remainingMembers)} membres avant l'objectif !`}
            </span>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              {[250, 500, 750, 1000].map((milestone, index) => (
                <span
                  key={milestone}
                  className={safeMembers >= milestone ? "font-bold text-primary" : ""}
                >
                  {index > 0 ? "· " : ""}
                  {formatCount(milestone)}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Sondages interactifs + Bingo 3x3 de la Saison */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Sondages communautaires */}
          <section className="rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-7">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/18 text-primary">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-lg font-semibold text-foreground">Sondages de la salle</h3>
                <p className="text-xs text-muted-foreground">
                  Donne ton avis — les pourcentages se mettent à jour en direct.
                </p>
              </div>
            </div>

            <div className="space-y-6">
              {COMMUNITY_POLLS.map((poll) => {
                const userVote = extras.pollVotes[poll.id];
                const serverCounts = globalPollTotals[poll.id] ?? {};
                const serverTotal = Object.values(serverCounts).reduce((a, b) => a + b, 0);
                const useLiveTotals = serverTotal > 0;
                const totalVotes = useLiveTotals
                  ? serverTotal + (userVote && !user ? 1 : 0)
                  : poll.options.reduce((acc, o) => acc + o.base, 0) + (userVote ? 1 : 0);

                return (
                  <div
                    key={poll.id}
                    className="rounded-2xl border border-white/[0.08] bg-background/55 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">{poll.question}</p>
                      {useLiveTotals ? (
                        <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                          {serverTotal} vote{serverTotal > 1 ? "s" : ""}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 space-y-2">
                      {poll.options.map((opt) => {
                        const isVoted = userVote === opt.id;
                        const count = useLiveTotals
                          ? (serverCounts[opt.id] ?? 0) + (isVoted && !user ? 1 : 0)
                          : opt.base + (isVoted ? 1 : 0);
                        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void handlePollVote(poll.id, opt.id)}
                            className={cn(
                              "relative w-full overflow-hidden rounded-full border px-4 py-2.5 text-left text-xs transition-all",
                              isVoted
                                ? "border-primary bg-primary/14 text-foreground"
                                : "border-white/[0.09] bg-white/[0.03] text-foreground/85 hover:border-white/25",
                            )}
                          >
                            {userVote || useLiveTotals ? (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-0 left-0 bg-primary/20 transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            ) : null}
                            <span className="relative flex items-center justify-between gap-2">
                              <span className="flex items-center gap-2 font-medium">
                                {isVoted ? <Check className="h-3.5 w-3.5 text-primary" /> : null}
                                {opt.label}
                              </span>
                              {userVote || useLiveTotals ? (
                                <span className="font-mono font-semibold text-primary tabular-nums">
                                  {pct}%
                                </span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bingo 3x3 de la Saison */}
          <section className="flex flex-col justify-between rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-7">
            <div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/18 text-primary">
                    <Grid3X3 className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">
                      Bingo Animé de la Saison
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Coche les moments vécus cette saison — aligne 3 cases pour un Bingo !
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-primary/18 px-3 py-1 font-mono text-xs font-semibold text-primary tabular-nums">
                    {extras.bingoChecked.length}/9
                    {bingoLinesCompleted > 0 ? ` · ${bingoLinesCompleted} Bingo` : ""}
                  </span>
                  {extras.bingoChecked.length > 0 ? (
                    <button
                      type="button"
                      onClick={resetBingo}
                      aria-label="Réinitialiser le bingo"
                      className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-muted-foreground hover:text-foreground"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {BINGO_SQUARES.map((label, idx) => {
                  const checked = extras.bingoChecked.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleToggleBingo(idx)}
                      className={cn(
                        "flex min-h-[96px] flex-col items-center justify-center rounded-2xl border p-3 text-center text-xs font-medium leading-snug transition-all active:scale-95",
                        checked
                          ? "border-primary bg-primary/22 text-foreground shadow-[0_10px_28px_-14px_var(--primary)]"
                          : "border-white/[0.09] bg-background/55 text-muted-foreground hover:border-white/25 hover:text-foreground",
                      )}
                    >
                      {checked ? <Check className="mb-1.5 h-4 w-4 text-primary" /> : null}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {bingoLinesCompleted > 0 ? (
              <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-primary/35 bg-primary/14 px-4 py-3 text-xs font-semibold text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                Bravo ! Tu as validé {bingoLinesCompleted} ligne{bingoLinesCompleted > 1 ? "s" : ""}{" "}
                de Bingo cette saison.
              </div>
            ) : null}
          </section>
        </div>

        {/* Citation du jour + Carte Membre partageable */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-3xl border border-white/[0.09] bg-surface p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
                <Quote className="h-4 w-4" />
                Citation animé du jour
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuoteIdx((i) => (i + 1) % ANIME_QUOTES.length)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-3 text-[11px] font-semibold text-foreground hover:bg-white/[0.1]"
                >
                  <RefreshCw className="h-3 w-3" />
                  Autre
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyQuote()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-3 text-[11px] font-semibold text-foreground hover:bg-white/[0.1]"
                >
                  {copiedQuote ? (
                    <Check className="h-3 w-3 text-primary" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedQuote ? "Copiée" : "Copier"}
                </button>
              </div>
            </div>
            <blockquote className="mt-4 font-serif text-xl leading-relaxed text-foreground">
              « {quote.text} »
            </blockquote>
            <p className="mt-3 text-xs text-muted-foreground">
              — <strong className="text-foreground">{quote.author}</strong>, {quote.anime}
            </p>
          </section>

          <section className="rounded-3xl border border-white/[0.09] bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/18 text-primary">
                  <Award className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Ma Carte Membre Nocturia
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Partage ton profil de spectateur sur le Discord.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeProfile ? (
                  <Link
                    to="/membre/$id"
                    params={{ id: activeProfile.id }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-semibold text-foreground hover:border-primary/40"
                  >
                    Profil public
                  </Link>
                ) : null}
                <Link
                  to="/jeux"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-semibold text-foreground hover:border-primary/40"
                >
                  Classement &amp; Quêtes
                </Link>
                <button
                  type="button"
                  onClick={() => void handleCopyMemberCard()}
                  className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                >
                  {copiedCard ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedCard ? "Copié pour Discord" : "Partager"}
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/[0.08] bg-background/55 p-3">
                <span className="block text-[11px] text-muted-foreground">Rang Arcade</span>
                <span className="mt-1 block truncate text-xs font-semibold text-foreground tabular-nums">
                  {rank.level}/{rank.maxLevel} · {rank.label}
                </span>
                <span className="font-mono text-[11px] text-primary tabular-nums">
                  {extras.gameStats.totalXp.toLocaleString("fr-FR")} XP
                </span>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-background/55 p-3">
                <span className="block text-[11px] text-muted-foreground">Série quotidienne</span>
                <span className="mt-1 inline-flex items-center gap-1 font-mono text-sm font-semibold text-foreground tabular-nums">
                  <Flame className="h-3.5 w-3.5 text-primary" />
                  {extras.streakDays}j
                </span>
                <span className="block text-[10px] text-muted-foreground">
                  Record {extras.bestStreakDays}j
                </span>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-background/55 p-3">
                <span className="block text-[11px] text-muted-foreground">Trophées</span>
                <span className="mt-1 block font-mono text-sm font-semibold text-foreground tabular-nums">
                  {badgesUnlocked} / {allBadges.length}
                </span>
                <span
                  className={cn(
                    "block text-[10px]",
                    highestBadgeRarity
                      ? BADGE_RARITY_META[highestBadgeRarity].textClass
                      : "text-muted-foreground",
                  )}
                >
                  {highestBadgeRarity
                    ? `Max : ${BADGE_RARITY_META[highestBadgeRarity].label}`
                    : "débloqués"}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Actualités Animé FR en direct (Adala News + AnimOtaku) */}
        {liveNews.length > 0 ? (
          <section className="mt-8 rounded-3xl border border-white/[0.09] bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/18 text-primary">
                  <Newspaper className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-foreground">
                    Actualités Animé en direct
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Dernières dépêches francophones (Adala News & AnimOtaku).
                  </p>
                </div>
              </div>
              <Link
                to="/outils"
                search={{ tab: "encyclopedie" }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-foreground hover:border-primary/40"
              >
                Tout le flux →
              </Link>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {liveNews.map((item) => (
                <a
                  key={item.id}
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-background/55 p-4 transition-colors hover:border-primary/40 hover:bg-background/80"
                >
                  <div>
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-primary">
                      <span>{item.source}</span>
                      <ExternalLink className="h-3 w-3 text-muted-foreground group-hover:text-primary" />
                    </div>
                    <h4 className="mt-1.5 line-clamp-2 font-serif text-sm font-medium text-foreground group-hover:text-primary">
                      {item.title}
                    </h4>
                    {item.excerpt ? (
                      <p className="mt-1 line-clamp-2 text-[11.5px] text-muted-foreground">
                        {item.excerpt}
                      </p>
                    ) : null}
                  </div>
                </a>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
