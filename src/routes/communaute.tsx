import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import confetti from "canvas-confetti";
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  Grid3X3,
  HeartHandshake,
  MessageSquare,
  Newspaper,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  ThumbsUp,
  Trophy,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { Logo } from "@/components/nocturia/Logo";
import communityLoungeImg from "@/assets/images/nocturia_community_lounge_1797425827246.jpg";
import {
  BINGO_SQUARES,
  resetBingo,
  toggleBingoSquare,
  useNocturiaExtras,
  voteInPoll,
} from "@/lib/nocturia-extras";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { buildPublicPageHead } from "@/lib/seo";
import { computeTasteCompatibility } from "@/lib/taste-compatibility";
import type { CommunityMemberPreview } from "@/lib/community-hub.routes";
import type { CommunityReview } from "@/lib/pro-features.routes";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/communaute")({
  head: () =>
    buildPublicPageHead({
      title: "Communauté Discord & Avis — Nocturia",
      description:
        "Avis récents des membres, sondages de la saison, actualités animé et QG Discord Nocturia.",
      path: "/communaute",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Communauté", path: "/communaute" },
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
    shortLabel: "Genre",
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
    shortLabel: "Audio",
    question: "Team VOSTFR ou Team VF ?",
    options: [
      { id: "vostfr", label: "VOSTFR toujours", base: 68 },
      { id: "vf", label: "VF pour se poser", base: 18 },
      { id: "both", label: "Les deux selon l'animé", base: 24 },
    ],
  },
  {
    id: "poll-length",
    shortLabel: "Format",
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
  const { user } = useAuth();
  const { activeProfile, watchList } = useProfile();

  const [stats, setStats] = useState<DiscordStats>({
    ok: true,
    memberCount: 0,
    onlineCount: 0,
    boostCount: 0,
    serverName: "Nocturia",
    inviteUrl: INVITE_URL,
  });
  const [activePollIdx, setActivePollIdx] = useState(0);
  const [bingoOpen, setBingoOpen] = useState(false);
  const [globalPollTotals, setGlobalPollTotals] = useState<Record<string, Record<string, number>>>(
    {},
  );
  const [recentReviews, setRecentReviews] = useState<CommunityReview[]>([]);
  const [members, setMembers] = useState<CommunityMemberPreview[]>([]);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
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
    const controller = new AbortController();

    void fetch("/api/hub/members", { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: { ok?: boolean; members?: CommunityMemberPreview[] } | null) => {
        if (payload?.ok && Array.isArray(payload.members)) {
          setMembers(payload.members);
        }
      })
      .catch(() => undefined);

    void fetch("/api/reviews/recent?limit=6", { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: { ok?: boolean; reviews?: CommunityReview[] } | null) => {
        if (payload?.ok && Array.isArray(payload.reviews)) {
          setRecentReviews(payload.reviews);
        }
      })
      .catch(() => undefined);

    void fetch("/api/hub/news", { signal: controller.signal })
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
            setLiveNews(payload.items.slice(0, 5));
          }
        },
      )
      .catch(() => undefined);

    void fetch("/api/discord/stats", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<DiscordStats>) : null))
      .then((payload) => {
        if (payload?.ok) setStats(payload);
      })
      .catch(() => undefined);

    return () => controller.abort();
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
        if (payload?.ok && payload.totals) setGlobalPollTotals(payload.totals);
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
        if (payload.ok && payload.totals) setGlobalPollTotals(payload.totals);
      }
    } catch {
      // keep local vote
    }
  };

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

  const safeMembers = Math.max(0, Number(stats.memberCount) || 0);
  const progressPercent = Math.min(100, (safeMembers / MEMBER_GOAL) * 100);
  const activePoll = COMMUNITY_POLLS[activePollIdx] ?? COMMUNITY_POLLS[0];
  const userVote = extras.pollVotes[activePoll.id];
  const serverCounts = globalPollTotals[activePoll.id] ?? {};
  const serverTotal = Object.values(serverCounts).reduce((a, b) => a + b, 0);
  const useLiveTotals = serverTotal > 0;
  const totalVotes = useLiveTotals
    ? serverTotal + (userVote && !user ? 1 : 0)
    : activePoll.options.reduce((acc, o) => acc + o.base, 0) + (userVote ? 1 : 0);

  const viewerTasteEntries = useMemo(
    () =>
      watchList.map((item) => ({
        animeId: item.animeId,
        title: item.title,
        coverImage: item.coverImage || null,
        status: item.status,
        isFavorite: Boolean(item.isFavorite),
        episode: item.episode,
      })),
    [watchList],
  );

  const rankedMembers = useMemo(() => {
    return members
      .map((member) => {
        const isSelf =
          member.isCurrentUser || (activeProfile ? member.profileId === activeProfile.id : false);
        const match =
          !isSelf && viewerTasteEntries.length > 0 && member.watchListItems.length > 0
            ? computeTasteCompatibility(viewerTasteEntries, member.watchListItems)
            : null;
        return { member, isSelf, match };
      })
      .sort((a, b) => {
        if (a.isSelf !== b.isSelf) return a.isSelf ? 1 : -1;
        const scoreDiff = (b.match?.score ?? -1) - (a.match?.score ?? -1);
        if (scoreDiff !== 0) return scoreDiff;
        return b.member.watchListCount - a.member.watchListCount;
      })
      .slice(0, 8);
  }, [activeProfile, members, viewerTasteEntries]);

  return (
    <div className="pb-16">
      <PageHeader eyebrow="Communauté" title="Communauté" artwork={communityLoungeImg}>
        Affinités de goûts entre membres, avis récents, sondages de la saison et actualités.
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.9fr)] lg:items-start">
          {/* ——— COLONNE GAUCHE : Membres & Affinités, Avis récents & Sondages ——— */}
          <div className="space-y-10">
            {/* Membres & Compatibilité de goûts */}
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-primary">
                    <HeartHandshake className="h-3.5 w-3.5" />
                    Affinités animés
                  </p>
                  <h2 className="mt-0.5 font-serif text-2xl font-medium text-foreground">
                    Membres &amp; compatibilité
                  </h2>
                </div>
                {activeProfile ? (
                  <Link
                    to="/membre/$id"
                    params={{ id: activeProfile.id }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Mon profil public →
                  </Link>
                ) : null}
              </div>

              {rankedMembers.length === 0 ? (
                <div className="nx-liquid-glass-subtle mt-4 flex flex-col items-start justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/14 text-primary">
                      <Users className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        Compare tes goûts avec la communauté
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        Épingle ton Top 5 favoris et partage ton profil public pour afficher votre
                        pourcentage de compatibilité en direct.
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {activeProfile ? (
                      <Link
                        to="/membre/$id"
                        params={{ id: activeProfile.id }}
                        className="nx-gradient-btn inline-flex h-10 items-center rounded-full px-4 text-xs font-semibold whitespace-nowrap"
                      >
                        Voir ma fiche
                      </Link>
                    ) : null}
                    <Link
                      to="/profil"
                      className="inline-flex h-10 items-center rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 whitespace-nowrap"
                    >
                      Mon Top 5
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="nx-liquid-glass-subtle mt-3 divide-y divide-white/[0.07] overflow-hidden rounded-2xl">
                  {rankedMembers.map(({ member, isSelf, match }) => (
                    <Link
                      key={member.profileId}
                      to="/membre/$id"
                      params={{ id: member.profileId }}
                      className="group flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.displayName}
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                          />
                        ) : (
                          <span
                            className={cn(
                              "grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold text-white",
                              member.accentGradient,
                            )}
                          >
                            {member.displayName.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                            {member.displayName}
                            {isSelf ? (
                              <span className="ml-2 font-mono text-[10px] font-normal text-muted-foreground">
                                (toi)
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground tabular-nums">
                            Niv. {member.rankLevel} · {member.watchListCount} animé
                            {member.watchListCount > 1 ? "s" : ""}
                            {match && match.sharedCount > 0
                              ? ` · ${match.sharedCount} en commun`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        {match && match.score !== null ? (
                          <div className="text-right">
                            <p className="font-mono text-sm font-bold text-primary tabular-nums">
                              {match.score}%
                            </p>
                            <p className="text-[10px] text-muted-foreground">d&apos;affinité</p>
                          </div>
                        ) : (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {isSelf ? "Ton profil" : "Voir →"}
                          </span>
                        )}
                        <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Fil d'avis récents de la communauté */}
            <section className="border-t border-white/[0.08] pt-8">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div>
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-primary">
                    Critiques &amp; discussions
                  </p>
                  <h2 className="mt-0.5 font-serif text-2xl font-medium text-foreground">
                    Avis récents des membres
                  </h2>
                </div>
                <Link to="/catalogue" className="text-xs font-medium text-primary hover:underline">
                  Noter un animé →
                </Link>
              </div>

              {recentReviews.length === 0 ? (
                <div className="py-12 text-center">
                  <MessageSquare className="mx-auto h-6 w-6 text-primary/65" />
                  <p className="mt-2.5 text-sm font-medium text-foreground">
                    Aucun avis publié pour l'instant
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
                    Ouvre n'importe quelle fiche animé (onglet « Mon avis ») pour publier la
                    première critique avec masquage anti-spoiler.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.07]">
                  {recentReviews.map((review) => {
                    const isHidden = review.hasSpoilers && !revealedSpoilers[review.id];
                    return (
                      <article key={review.id} className="py-5 first:pt-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              to="/anime/$id"
                              params={{ id: String(review.animeId) }}
                              search={{ season: undefined, episode: undefined }}
                              className="font-serif text-lg font-medium text-foreground transition-colors hover:text-primary"
                            >
                              {review.animeTitle}
                            </Link>
                            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                              {review.authorName}
                              {review.episodeNumber ? ` · Ép. ${review.episodeNumber}` : ""}
                              {" · "}
                              {new Date(review.createdAt).toLocaleDateString("fr-FR", {
                                day: "numeric",
                                month: "short",
                              })}
                            </p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold text-primary tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                            {review.rating}/10
                          </span>
                        </div>

                        {review.title ? (
                          <p className="mt-2 text-xs font-semibold text-foreground">
                            {review.title}
                          </p>
                        ) : null}

                        {isHidden ? (
                          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-xs">
                            <span className="text-amber-200">Avis contenant un spoiler masqué</span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedSpoilers((prev) => ({ ...prev, [review.id]: true }))
                              }
                              className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary"
                            >
                              <Eye className="h-3.5 w-3.5" /> Révéler
                            </button>
                          </div>
                        ) : (
                          <p className="mt-2 text-sm leading-relaxed text-foreground/82">
                            {review.body}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <ThumbsUp className="h-3 w-3" />
                            {review.helpfulCount} utile{review.helpfulCount > 1 ? "s" : ""}
                          </span>
                          <Link
                            to="/anime/$id"
                            params={{ id: String(review.animeId) }}
                            search={{ season: undefined, episode: undefined }}
                            className="transition-colors hover:text-primary"
                          >
                            Voir la fiche →
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Sondage communautaire vedette */}
            <section className="border-t border-white/[0.08] pt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  <h2 className="font-serif text-xl font-medium text-foreground">
                    Sondages de la communauté
                  </h2>
                </div>
                <div className="flex items-center gap-4 border-b border-white/[0.08]">
                  {COMMUNITY_POLLS.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActivePollIdx(idx)}
                      className={cn(
                        "-mb-px border-b-2 pb-1.5 text-xs font-medium transition-colors",
                        activePollIdx === idx
                          ? "border-primary text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {p.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">{activePoll.question}</p>
                  {useLiveTotals ? (
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                      {serverTotal} votes
                    </span>
                  ) : null}
                </div>
                <div className="mt-3.5 space-y-2">
                  {activePoll.options.map((opt) => {
                    const isVoted = userVote === opt.id;
                    const count = useLiveTotals
                      ? (serverCounts[opt.id] ?? 0) + (isVoted && !user ? 1 : 0)
                      : opt.base + (isVoted ? 1 : 0);
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void handlePollVote(activePoll.id, opt.id)}
                        className={cn(
                          "relative w-full overflow-hidden rounded-xl border px-4 py-3 text-left text-xs transition-all",
                          isVoted
                            ? "border-primary/70 bg-primary/12 text-foreground"
                            : "border-white/[0.08] bg-surface/50 text-foreground/85 hover:border-white/20",
                        )}
                      >
                        {userVote || useLiveTotals ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 bg-primary/18 transition-all duration-500"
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
            </section>
          </div>

          {/* ——— COLONNE DROITE : Discord HQ, Bingo pliable, Actualités FR ——— */}
          <aside className="space-y-8">
            {/* QG Discord + Stats + Objectif 1 000 */}
            <section className="nx-liquid-glass relative rounded-3xl p-6">
              <div className="flex items-center gap-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-discord text-discord-foreground">
                  <DiscordIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <Logo />
                  <p className="truncate text-xs text-muted-foreground">
                    {stats.serverName} — Serveur officiel
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums">
                <span>
                  <strong className="text-foreground">{formatCount(stats.memberCount)}</strong>{" "}
                  membres
                </span>
                <span>·</span>
                <span>
                  <strong className="text-emerald-300">{formatCount(stats.onlineCount)}</strong> en
                  ligne
                </span>
                <span>·</span>
                <span>
                  <strong className="text-foreground">{formatCount(stats.boostCount)}</strong>{" "}
                  boosts
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Target className="h-3.5 w-3.5 text-primary" />
                    Cap sur 1 000 membres
                  </span>
                  <span className="font-mono font-semibold text-primary">
                    {progressPercent.toFixed(0)} %
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#5865F2] to-primary transition-all duration-700"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <a
                  href={INVITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-discord px-5 text-xs font-bold text-discord-foreground transition hover:brightness-110"
                >
                  <DiscordIcon className="h-4 w-4" /> Rejoindre le Discord
                </a>
                <Link
                  to="/jeux"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground hover:border-primary/40"
                >
                  <Trophy className="h-3.5 w-3.5 text-primary" />
                  Classement
                </Link>
              </div>
            </section>

            {/* Bingo saisonnier pliable */}
            <section className="border-t border-white/[0.08] pt-6">
              <button
                type="button"
                onClick={() => setBingoOpen((v) => !v)}
                aria-expanded={bingoOpen}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Grid3X3 className="h-4 w-4 text-primary" />
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Bingo de la Saison</h3>
                    <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {extras.bingoChecked.length}/9 cases
                      {bingoLinesCompleted > 0 ? ` · ${bingoLinesCompleted} Bingo` : ""}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-muted-foreground transition-transform",
                    bingoOpen && "rotate-180",
                  )}
                />
              </button>

              {bingoOpen ? (
                <div className="mt-4">
                  <div className="grid grid-cols-3 gap-2">
                    {BINGO_SQUARES.map((label, idx) => {
                      const checked = extras.bingoChecked.includes(idx);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => handleToggleBingo(idx)}
                          className={cn(
                            "flex min-h-[76px] flex-col items-center justify-center rounded-xl border p-2 text-center text-[11px] font-medium leading-snug transition-colors",
                            checked
                              ? "border-primary bg-primary/18 text-foreground"
                              : "border-white/[0.08] bg-surface/50 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {checked ? <Check className="mb-1 h-3.5 w-3.5 text-primary" /> : null}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    {bingoLinesCompleted > 0 ? (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <Sparkles className="h-3.5 w-3.5" /> {bingoLinesCompleted} ligne validée !
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Aligne 3 cases pour un Bingo</span>
                    )}
                    {extras.bingoChecked.length > 0 ? (
                      <button
                        type="button"
                        onClick={resetBingo}
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </section>

            {/* Actualités Animé FR en direct */}
            {liveNews.length > 0 ? (
              <section className="border-t border-white/[0.08] pt-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Newspaper className="h-4 w-4 text-primary" />
                    Actualités Animé FR
                  </span>
                  <Link
                    to="/outils"
                    search={{ tab: "encyclopedie" }}
                    className="hidden text-xs font-medium text-primary hover:underline lg:inline"
                  >
                    Tout voir →
                  </Link>
                </div>
                <div className="divide-y divide-white/[0.07]">
                  {liveNews.map((item) => (
                    <a
                      key={item.id}
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-primary">
                        <span>{item.source}</span>
                        <ExternalLink className="h-3 w-3 text-muted-foreground group-hover:text-primary" />
                      </div>
                      <h4 className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-foreground group-hover:text-primary">
                        {item.title}
                      </h4>
                    </a>
                  ))}
                </div>
              </section>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}
