import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowUpDown,
  Award,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  HelpCircle,
  Layers,
  ListChecks,
  Lock,
  Medal,
  Music2,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import {
  BlindTestGame,
  CharacterQuizGame,
  DailyChallengeGame,
} from "@/components/nocturia/NewArcadeModes";
import { PageHeader } from "@/components/nocturia/PageHeader";
import arcadeBannerImg from "@/assets/images/nocturia_arcade_banner_1797425828041.jpg";
import {
  browseQuery,
  cleanDescription,
  genreLabel,
  GENRES,
  homeQuery,
  randomGamePoolQuery,
  scoreOf,
  titleOf,
  type Media,
} from "@/lib/anilist";
import {
  BADGE_RARITY_META,
  claimQuestReward,
  computeNocturiaBadges,
  getPlayerRank,
  recordGameRound,
  useNocturiaExtras,
  useNocturiaQuests,
  type GameRoundOutcome,
} from "@/lib/nocturia-extras";
import type { LeaderboardEntry } from "@/lib/community-hub.routes";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { useSiteConfig } from "@/lib/site-config";
import { useThemePreferences } from "@/lib/theme";
import { buildPublicPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

const VALID_GAME_IDS: readonly GameId[] = [
  "blur",
  "higher",
  "year",
  "synopsis",
  "studio",
  "tournament",
  "blindtest",
  "characters",
  "daily",
];

interface JeuxSearch {
  challenge?: GameId | undefined;
  target?: number | undefined;
  challenger?: string | undefined;
}

export const Route = createFileRoute("/jeux")({
  validateSearch: (s: Record<string, unknown>): JeuxSearch => {
    const out: JeuxSearch = {};
    if (typeof s["challenge"] === "string" && VALID_GAME_IDS.includes(s["challenge"] as GameId)) {
      out.challenge = s["challenge"] as GameId;
    }
    const targetNum = Number(s["target"]);
    if (Number.isFinite(targetNum) && targetNum > 0) {
      out.target = Math.round(targetNum);
    }
    if (typeof s["challenger"] === "string" && s["challenger"].trim()) {
      out.challenger = s["challenger"].trim().slice(0, 40);
    }
    return out;
  },
  head: () =>
    buildPublicPageHead({
      title: "Mini-Jeux Animés & Quiz Arcade — Nocturia",
      description:
        "Teste ta culture animé sur Nocturia Arcade : image floutée, blind test d'openings, quiz personnages, plus ou moins et défi quotidien.",
      path: "/jeux",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Mini-Jeux", path: "/jeux" },
      ],
    }),
  component: JeuxPage,
});

type GameId =
  | "blur"
  | "higher"
  | "year"
  | "synopsis"
  | "studio"
  | "tournament"
  | "blindtest"
  | "characters"
  | "daily";

interface GameCardDef {
  id: GameId;
  title: string;
  subtitle: string;
  desc: string;
  roundsLabel: string;
  icon: typeof Eye;
}

const GAMES: GameCardDef[] = [
  {
    id: "blur",
    title: "Image Floutée",
    subtitle: "Observation",
    desc: "Reconnais l'animé derrière son affiche floutée. Moins tu dévoiles, plus tu marques de points.",
    roundsLabel: "5 manches · Joker 50/50",
    icon: Eye,
  },
  {
    id: "higher",
    title: "Plus ou Moins",
    subtitle: "Duel de notes",
    desc: "Deux animés face à face : lequel a la meilleure note sur AniList ? Tiens la plus longue série.",
    roundsLabel: "Série infinie",
    icon: ArrowUpDown,
  },
  {
    id: "year",
    title: "Année de Sortie",
    subtitle: "Chronologie",
    desc: "Retrouve l'année exacte de diffusion originale et enchaîne les combos pour multiplier ton score.",
    roundsLabel: "6 manches · Combo ×3",
    icon: Calendar,
  },
  {
    id: "synopsis",
    title: "Devine le Synopsis",
    subtitle: "Culture animé",
    desc: "Un extrait de résumé censuré s'affiche. Saura-tu retrouver de quel animé il s'agit ?",
    roundsLabel: "5 manches",
    icon: BookOpen,
  },
  {
    id: "studio",
    title: "Studios & Intrus",
    subtitle: "Expert",
    desc: "Identifie le studio d'animation ou démasque le genre intrus qui ne correspond pas à l'œuvre.",
    roundsLabel: "6 manches",
    icon: Layers,
  },
  {
    id: "tournament",
    title: "Tournoi 1v1",
    subtitle: "Bracket 8 animés",
    desc: "Quarts, demi-finales et finale : élimine tes adversaires en duel jusqu'à sacrer ton champion.",
    roundsLabel: "7 duels · Champion",
    icon: Swords,
  },
  {
    id: "blindtest",
    title: "Blind Test OP/ED",
    subtitle: "Audio en direct",
    desc: "Écoute de vrais extraits de génériques cultes et retrouve l'animé correspondant parmi 4 propositions.",
    roundsLabel: "5 pistes audio",
    icon: Music2,
  },
  {
    id: "characters",
    title: "Devine le Personnage",
    subtitle: "Portraits AniList",
    desc: "Un portrait de héros ou d'antagoniste célèbre s'affiche : identifie-le en 6 manches.",
    roundsLabel: "6 portraits",
    icon: Users,
  },
  {
    id: "daily",
    title: "Défi du Jour",
    subtitle: "Série quotidienne",
    desc: "Les mêmes 5 questions pour toute la communauté aujourd'hui avec ta grille emoji à partager.",
    roundsLabel: "5 questions · 1×/jour",
    icon: Sparkles,
  },
];

function shuffle<T>(list: readonly T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j]!;
    arr[j] = tmp!;
  }
  return arr;
}

function redactTitle(synopsis: string, media: Media): string {
  const candidates = [media.title.english, media.title.romaji, media.title.userPreferred].filter(
    (t): t is string => Boolean(t && t.trim().length >= 3),
  );

  let result = synopsis;
  for (const raw of candidates) {
    const tokens = raw
      .split(/[:\-–—!?(),\s]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 4);
    for (const token of tokens) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      result = result.replace(new RegExp(escaped, "gi"), "████");
    }
  }
  return result.length > 260 ? `${result.slice(0, 257).trim()}…` : result;
}

function fireCelebration(enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  try {
    void confetti({
      particleCount: 70,
      spread: 68,
      origin: { y: 0.65 },
      colors: ["#8b5cf6", "#c4b5fd", "#ffffff", "#f59e0b"],
    });
  } catch {
    // ignore canvas errors
  }
}

function JeuxPage() {
  const search = Route.useSearch();
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const extras = useNocturiaExtras();
  const quests = useNocturiaQuests();
  const { activeProfile, watchList } = useProfile();
  const { user } = useAuth();
  const allNotes = useAllAnimeNotes();

  const [drawKey, setDrawKey] = useState(1);
  const home = useQuery(homeQuery(siteConfig.catalogPrimarySource));
  const popularPool = useQuery(browseQuery({ page: 1, perPage: 36, sort: "POPULARITY_DESC" }));
  const topPool = useQuery(browseQuery({ page: 1, perPage: 24, sort: "SCORE_DESC" }));
  const randomPool = useQuery(randomGamePoolQuery(drawKey));
  const leaderboard = useQuery({
    queryKey: ["hub-leaderboard"],
    queryFn: async () => {
      const res = await fetch("/api/hub/leaderboard");
      if (!res.ok) throw new Error("Impossible de charger le classement");
      return (await res.json()) as {
        ok: boolean;
        cloudAvailable?: boolean;
        entries?: LeaderboardEntry[];
        currentUserEntry?: LeaderboardEntry | null;
      };
    },
    staleTime: 60_000,
  });

  const dailyPool = useMemo(() => {
    const map = new Map<number, Media>();
    const sources = [
      ...(home.data?.trending.media ?? []),
      ...(home.data?.season.media ?? []),
      ...(home.data?.popular.media ?? []),
      ...(home.data?.top.media ?? []),
      ...(popularPool.data?.media ?? []),
      ...(topPool.data?.media ?? []),
    ];
    for (const m of sources) {
      if (m && m.id && (m.coverImage.extraLarge || m.coverImage.large)) {
        map.set(m.id, m);
      }
    }
    return Array.from(map.values());
  }, [home.data, popularPool.data, topPool.data]);

  const pool = useMemo(() => {
    const randomItems = randomPool.data ?? [];
    if (randomItems.length >= 24) return randomItems;
    const map = new Map<number, Media>();
    for (const m of randomItems) {
      map.set(m.id, m);
    }
    for (const m of dailyPool) {
      if (!map.has(m.id)) map.set(m.id, m);
    }
    return Array.from(map.values());
  }, [dailyPool, randomPool.data]);

  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [chronoMode, setChronoMode] = useState(false);
  const [copiedRank, setCopiedRank] = useState(false);
  const [copiedChallengeId, setCopiedChallengeId] = useState<string | null>(null);
  const [claimedOutcome, setClaimedOutcome] = useState<GameRoundOutcome | null>(null);
  const [leaderboardMode, setLeaderboardMode] = useState<"xp" | "weekly">("xp");
  const [dismissedChallenge, setDismissedChallenge] = useState(false);
  const [externalOutcome, setExternalOutcome] = useState<GameRoundOutcome | null>(null);

  const rank = getPlayerRank(extras.gameStats.totalXp);
  const xpMultiplier = chronoMode ? 1.25 : 1;
  const episodesWatched = watchList.reduce((sum, e) => sum + e.episode, 0);
  const arcadeBadges = computeNocturiaBadges({
    watchListCount: watchList.length,
    episodesWatched,
    notesCount: Object.keys(allNotes).length,
    extras,
  }).filter((b) => b.category === "arcade" || b.category === "mastery" || b.category === "secret");

  const playerName = activeProfile?.name || user?.discordUsername || "Joueur Nocturia";
  const publicProfileId = activeProfile?.id || user?.discordId || null;

  const sortedLeaderboard = useMemo(() => {
    const entries = [...(leaderboard.data?.entries ?? [])];
    if (leaderboardMode === "weekly") {
      entries.sort((a, b) => b.weeklyScore - a.weeklyScore || b.totalXp - a.totalXp);
    } else {
      entries.sort((a, b) => b.totalXp - a.totalXp);
    }
    return entries.slice(0, 15);
  }, [leaderboard.data?.entries, leaderboardMode]);

  const activeChallengeGame = search.challenge
    ? GAMES.find((g) => g.id === search.challenge)
    : undefined;

  const handleShareProfile = async () => {
    const text = [
      `Nocturia Arcade — Rang ${rank.level}/${rank.maxLevel} · ${rank.label}`,
      `XP total : ${extras.gameStats.totalXp.toLocaleString("fr-FR")} XP · Parties : ${extras.gameStats.gamesPlayed} · Meilleure série : ${extras.gameStats.bestStreak}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRank(true);
      window.setTimeout(() => setCopiedRank(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyChallenge = async (gameId: GameId, targetScore: number) => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams({
      challenge: gameId,
      target: String(Math.max(100, targetScore)),
      challenger: playerName,
    });
    const shareUrl = `${window.location.origin}/jeux?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedChallengeId(gameId);
      window.setTimeout(() => setCopiedChallengeId(null), 2200);
    } catch {
      // ignore
    }
  };

  const handleClaimQuest = (questId: string) => {
    const outcome = claimQuestReward(questId);
    if (!outcome) return;
    setClaimedOutcome(outcome);
    fireCelebration(preferences.confettiEnabled);
    window.setTimeout(() => setClaimedOutcome(null), 4000);
  };

  const isLoading =
    pool.length < 12 && (home.isLoading || popularPool.isLoading || randomPool.isLoading);

  if (!siteConfig.catalogEnableGamesPage) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-28 sm:px-8">
        <div className="rounded-3xl border border-white/[0.1] bg-surface p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-amber-400/25 bg-amber-500/10 text-amber-300">
            <Gamepad2 className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-serif text-2xl font-medium text-foreground">
            Espace Mini-Jeux temporairement désactivé
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            L&apos;arcade Nocturia a été mise en pause par l&apos;administration. Reviens plus tard
            ou explore le catalogue.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              to="/"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
            >
              Retour à l&apos;accueil
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-16">
      {!activeGame ? (
        <>
          <PageHeader eyebrow="Arcade Nocturia" title="Mini-Jeux" artwork={arcadeBannerImg}>
            Neuf jeux interactifs : quiz visuels, Blind Test musical, portraits AniList et défi du
            jour. Gagne de l&apos;XP, grimpe les rangs et débloque des trophées.
          </PageHeader>
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setChronoMode((c) => !c)}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors",
                  chronoMode
                    ? "border-primary bg-primary/20 text-foreground"
                    : "border-white/[0.12] bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                <Clock className="h-3.5 w-3.5 text-primary" />
                {chronoMode ? "Mode Chrono (15s · +25% XP)" : "Mode Détente"}
              </button>
              <button
                type="button"
                disabled={randomPool.isFetching}
                onClick={() => setDrawKey((k) => k + 1)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-white/[0.08] disabled:opacity-60"
              >
                <Shuffle
                  className={cn(
                    "h-3.5 w-3.5 text-primary",
                    randomPool.isFetching && "animate-spin",
                  )}
                />
                {randomPool.isFetching ? "Tirage AniList…" : "Nouveau tirage AniList"}
              </button>
              <button
                type="button"
                onClick={() => void handleShareProfile()}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.08]"
              >
                {copiedRank ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedRank ? "Score copié" : "Partager mon rang"}
              </button>
            </div>

            {/* HUD Joueur : Rang 1..100, XP adaptative, Série, Parties */}
            <CinemaReveal immediate className="mb-8">
              <div className="nx-liquid-glass-subtle relative overflow-hidden rounded-3xl p-5 sm:p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-25 blur-3xl"
                  style={{ backgroundColor: "var(--primary)" }}
                />
                <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Award className="h-4 w-4 text-primary" />
                        Rang {rank.level} / {rank.maxLevel} ·{" "}
                        <span className={rank.tierColor}>{rank.label}</span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {rank.isMaxRank
                          ? `Rang maximum atteint · ${extras.gameStats.totalXp.toLocaleString("fr-FR")} XP`
                          : `${rank.xpInLevel.toLocaleString("fr-FR")} / ${rank.xpForNextLevel.toLocaleString("fr-FR")} XP (${rank.progressPct}%)`}
                      </span>
                      {!rank.isMaxRank ? (
                        <span className="font-mono text-[11px] text-muted-foreground/75 tabular-nums">
                          Total : {extras.gameStats.totalXp.toLocaleString("fr-FR")} XP
                        </span>
                      ) : null}
                    </div>
                    <div className="h-2.5 w-full max-w-lg overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${rank.progressPct}%` }}
                      />
                    </div>
                    {!rank.isMaxRank ? (
                      <p className="text-[11px] text-muted-foreground">
                        Encore{" "}
                        <span className="font-mono font-semibold text-foreground tabular-nums">
                          {rank.xpRemaining.toLocaleString("fr-FR")} XP
                        </span>{" "}
                        pour le Rang {rank.level + 1} · Sélection aléatoire AniList active
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-3 sm:gap-4">
                    <div className="rounded-2xl border border-white/[0.08] bg-background/55 px-4 py-2.5">
                      <span className="block text-[11px] text-muted-foreground">Parties</span>
                      <span className="mt-0.5 block font-mono text-lg font-semibold text-foreground tabular-nums">
                        {extras.gameStats.gamesPlayed}
                      </span>
                    </div>
                    <div className="rounded-2xl border border-white/[0.08] bg-background/55 px-4 py-2.5">
                      <span className="block text-[11px] text-muted-foreground">
                        Meilleure série
                      </span>
                      <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-lg font-semibold text-foreground tabular-nums">
                        <Flame className="h-4 w-4 text-primary" />
                        {extras.gameStats.bestStreak}
                      </span>
                    </div>
                    <div className="rounded-2xl border border-white/[0.08] bg-background/55 px-4 py-2.5">
                      <span className="block text-[11px] text-muted-foreground">
                        Tirage AniList
                      </span>
                      <span className="mt-0.5 block font-mono text-lg font-semibold text-foreground tabular-nums">
                        {pool.length || "…"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </CinemaReveal>

            {/* Bandeau Défi d'un ami reçu via lien */}
            {activeChallengeGame && !dismissedChallenge ? (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-primary/40 bg-primary/14 p-5">
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/25 text-primary">
                    <Swords className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-primary">
                      Défi Arcade reçu
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {search.challenger ?? "Un membre"} te défie sur{" "}
                      <span className="text-primary">{activeChallengeGame.title}</span>
                      {search.target
                        ? ` — Objectif à battre : ${search.target.toLocaleString("fr-FR")} pts`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pool.length < 8}
                    onClick={() => {
                      setExternalOutcome(null);
                      setActiveGame(activeChallengeGame.id);
                    }}
                    className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold disabled:opacity-40"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Relever le défi
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedChallenge(true)}
                    aria-label="Fermer le défi"
                    className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* Grille des Mini-Jeux */}
            {isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-56 animate-pulse rounded-3xl border border-white/[0.07] bg-surface/60"
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {GAMES.map((game) => {
                  const Icon = game.icon;
                  const best = extras.gameStats.bestScores[game.id] ?? 0;
                  const challengeCopied = copiedChallengeId === game.id;
                  return (
                    <CinemaReveal key={game.id} immediate>
                      <div className="nx-liquid-glass-subtle group flex h-full flex-col justify-between rounded-3xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <span className="grid h-12 w-12 place-items-center rounded-full bg-primary/16 text-primary transition-transform duration-200 group-hover:scale-105">
                              <Icon className="h-5 w-5" />
                            </span>
                            <div className="text-right">
                              <span className="block font-mono text-[11px] text-muted-foreground">
                                {game.subtitle}
                              </span>
                              {best > 0 ? (
                                <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs font-semibold text-primary tabular-nums">
                                  <Trophy className="h-3 w-3" />
                                  Record {best}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <h2 className="mt-5 font-serif text-2xl font-medium text-foreground">
                            {game.title}
                          </h2>
                          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            {game.desc}
                          </p>
                        </div>

                        <div className="mt-6 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-4">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {game.roundsLabel}
                          </span>
                          <div className="flex items-center gap-2">
                            {best > 0 ? (
                              <button
                                type="button"
                                onClick={() => void handleCopyChallenge(game.id, best)}
                                title="Copier un lien de défi pour un ami"
                                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-white/[0.08]"
                              >
                                {challengeCopied ? (
                                  <Check className="h-3 w-3 text-primary" />
                                ) : (
                                  <Share2 className="h-3 w-3 text-primary" />
                                )}
                                {challengeCopied ? "Lien copié" : "Défier"}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={pool.length < 8}
                              onClick={() => {
                                setExternalOutcome(null);
                                setActiveGame(game.id);
                              }}
                              className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold disabled:opacity-40"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              Jouer
                            </button>
                          </div>
                        </div>
                      </div>
                    </CinemaReveal>
                  );
                })}
              </div>
            )}

            {/* Quêtes XP Quotidiennes & Hebdomadaires */}
            <section className="mt-10 rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <ListChecks className="h-4 w-4 text-primary" />
                    Quêtes d&apos;XP (Quotidiennes &amp; Hebdomadaires)
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Accomplis ces missions en jouant ou en explorant le site pour accélérer vers le
                    Rang 100.
                  </p>
                </div>
                {claimedOutcome ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/16 px-4 py-1.5 text-xs font-semibold text-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    <span>+{claimedOutcome.xpGain.toLocaleString("fr-FR")} XP réclamés !</span>
                    {claimedOutcome.rankedUp ? (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] text-primary-foreground">
                        Rang {claimedOutcome.nextRank.level} !
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="mt-5 grid gap-6 lg:grid-cols-2">
                {(
                  [
                    { period: "daily" as const, heading: "Quêtes du jour" },
                    { period: "weekly" as const, heading: "Quêtes de la semaine" },
                  ] as const
                ).map(({ period, heading }) => {
                  const group = quests.filter((q) => q.period === period);
                  return (
                    <div key={period} className="space-y-2.5">
                      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary">
                        {heading}
                      </p>
                      {group.map((quest) => {
                        const pct = Math.min(
                          100,
                          Math.round((quest.current / Math.max(1, quest.target)) * 100),
                        );
                        return (
                          <div
                            key={quest.id}
                            className={cn(
                              "rounded-2xl border p-4 transition-colors",
                              quest.claimed
                                ? "border-emerald-400/25 bg-emerald-500/[0.06]"
                                : quest.completed
                                  ? "border-primary/40 bg-primary/10"
                                  : "border-white/[0.08] bg-background/55",
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <p className="truncate text-sm font-semibold text-foreground">
                                    {quest.title}
                                  </p>
                                  <span className="shrink-0 rounded-full bg-primary/18 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary tabular-nums">
                                    +{quest.xpReward.toLocaleString("fr-FR")} XP
                                  </span>
                                </div>
                                <p className="mt-0.5 text-xs text-muted-foreground">{quest.desc}</p>
                              </div>
                              {quest.claimed ? (
                                <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 text-[11px] font-semibold text-emerald-300">
                                  <Check className="h-3.5 w-3.5" />
                                  Réclamé
                                </span>
                              ) : quest.completed ? (
                                <button
                                  type="button"
                                  onClick={() => handleClaimQuest(quest.id)}
                                  className="nx-gradient-btn h-8 shrink-0 rounded-full px-4 text-[11px] font-semibold"
                                >
                                  Réclamer
                                </button>
                              ) : (
                                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                                  {quest.current.toLocaleString("fr-FR")} /{" "}
                                  {quest.target.toLocaleString("fr-FR")}
                                </span>
                              )}
                            </div>
                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                              <div
                                className={cn(
                                  "h-full rounded-full transition-all duration-300",
                                  quest.claimed ? "bg-emerald-400" : "bg-primary",
                                )}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Classement Arcade & Défis entre membres */}
            <section className="mt-8 rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Crown className="h-4 w-4 text-amber-300" />
                    Classement des Membres &amp; Défis
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Compare ton rang (/100) et ton score hebdomadaire avec la communauté Nocturia.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-full border border-white/[0.09] bg-background/60 p-1">
                    <button
                      type="button"
                      onClick={() => setLeaderboardMode("xp")}
                      className={cn(
                        "h-8 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors",
                        leaderboardMode === "xp"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      XP Global (Rang /100)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeaderboardMode("weekly")}
                      className={cn(
                        "h-8 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors",
                        leaderboardMode === "weekly"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Score Hebdo (7j)
                    </button>
                  </div>
                  {publicProfileId ? (
                    <Link
                      to="/membre/$id"
                      params={{ id: publicProfileId }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground hover:border-primary/40"
                    >
                      Mon profil public
                    </Link>
                  ) : null}
                </div>
              </div>

              {/* Carte personnelle actuelle */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/20 font-mono text-xs font-bold text-primary">
                    Toi
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{playerName}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Rang {rank.level}/{rank.maxLevel} · {rank.label} ·{" "}
                      {extras.gameStats.totalXp.toLocaleString("fr-FR")} XP
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyChallenge("blur", extras.gameStats.bestScores["blur"] ?? 450)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-primary/40 bg-background/70 px-4 text-xs font-semibold text-foreground hover:bg-primary/20"
                >
                  <Swords className="h-3.5 w-3.5 text-primary" />
                  {copiedChallengeId === "blur"
                    ? "Lien défi copié !"
                    : "Inviter un ami à me battre"}
                </button>
              </div>

              {leaderboard.isLoading ? (
                <div className="mt-4 space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-14 animate-pulse rounded-2xl border border-white/[0.07] bg-background/40"
                    />
                  ))}
                </div>
              ) : sortedLeaderboard.length > 0 ? (
                <div className="mt-4 space-y-2">
                  {sortedLeaderboard.map((entry, idx) => {
                    const pos = idx + 1;
                    const medalColor =
                      pos === 1
                        ? "text-amber-300"
                        : pos === 2
                          ? "text-zinc-300"
                          : pos === 3
                            ? "text-amber-600"
                            : "text-muted-foreground";
                    return (
                      <Link
                        key={entry.profileId}
                        to="/membre/$id"
                        params={{ id: entry.profileId }}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 transition-colors hover:border-primary/45",
                          entry.isCurrentUser
                            ? "border-primary/45 bg-primary/14"
                            : "border-white/[0.07] bg-background/55",
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              "inline-flex w-7 shrink-0 items-center justify-center font-mono text-xs font-bold tabular-nums",
                              medalColor,
                            )}
                          >
                            {pos <= 3 ? <Medal className="h-4 w-4" /> : `#${pos}`}
                          </span>
                          {entry.avatarUrl ? (
                            <img
                              src={entry.avatarUrl}
                              alt={entry.displayName}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                            />
                          ) : (
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.08] font-serif text-sm font-semibold text-foreground">
                              {entry.displayName.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {entry.displayName}
                              {entry.isCurrentUser ? (
                                <span className="ml-2 text-[10px] font-mono text-primary">
                                  (Toi)
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                              Rang {entry.rankLevel}/100 ·{" "}
                              <span className={entry.rankColor}>{entry.rankLabel}</span> · Série{" "}
                              {entry.bestStreak}
                            </p>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums">
                          <p className="text-sm font-semibold text-primary">
                            {leaderboardMode === "weekly"
                              ? `${entry.weeklyScore.toLocaleString("fr-FR")} pts`
                              : `${entry.totalXp.toLocaleString("fr-FR")} XP`}
                          </p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {entry.gamesPlayed} partie{entry.gamesPlayed > 1 ? "s" : ""}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 rounded-2xl border border-white/[0.07] bg-background/45 px-4 py-4 text-xs text-muted-foreground">
                  {leaderboard.data?.cloudAvailable
                    ? "Aucun score enregistré dans le classement pour le moment — termine une partie pour apparaître en tête !"
                    : "Le classement global s'active dès que la base cloud est connectée ; tes quêtes, ton rang (/100) et les liens de défi fonctionnent déjà."}
                </p>
              )}
            </section>

            {/* Historique récent des parties */}
            {extras.gameStats.recentRounds.length > 0 ? (
              <section className="mt-10 rounded-3xl border border-white/[0.08] bg-surface p-5 sm:p-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Gamepad2 className="h-4 w-4 text-primary" />
                  Tes dernières parties
                </h3>
                <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {extras.gameStats.recentRounds.map((round) => (
                    <div
                      key={round.id}
                      className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-background/55 px-4 py-2.5 text-xs"
                    >
                      <span className="truncate font-medium text-foreground">
                        {round.gameLabel}
                      </span>
                      <span className="font-mono font-semibold text-primary tabular-nums">
                        {round.score} pts
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Aperçu des Badges Arcade & Raretés */}
            <section className="mt-8 rounded-3xl border border-white/[0.08] bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Trophy className="h-4 w-4 text-primary" />
                    Badges d'Arcade & Maîtrise
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {arcadeBadges.filter((b) => b.unlocked).length} sur {arcadeBadges.length}{" "}
                    débloqués · Classement par rareté
                  </p>
                </div>
                <Link to="/profil" className="text-xs font-semibold text-primary hover:underline">
                  Voir tous les badges →
                </Link>
              </div>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {arcadeBadges.map((badge) => {
                  const meta = BADGE_RARITY_META[badge.rarity];
                  const pct = badge.progress
                    ? Math.min(
                        100,
                        Math.round((badge.progress.current / badge.progress.target) * 100),
                      )
                    : 0;
                  return (
                    <div
                      key={badge.id}
                      className={cn(
                        "flex flex-col justify-between rounded-2xl border p-3.5 transition-colors",
                        badge.unlocked
                          ? cn(meta.borderClass, meta.bgClass, meta.glowClass)
                          : "border-white/[0.07] bg-background/45 opacity-75",
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={cn(
                            "grid h-8 w-8 shrink-0 place-items-center rounded-full",
                            badge.unlocked
                              ? meta.iconBgClass
                              : "bg-white/[0.06] text-muted-foreground",
                          )}
                        >
                          {badge.unlocked ? (
                            <Star className="h-3.5 w-3.5 fill-current" />
                          ) : badge.secret ? (
                            <HelpCircle className="h-3.5 w-3.5" />
                          ) : (
                            <Lock className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span
                            className={cn("font-mono text-[10px] font-semibold", meta.textClass)}
                          >
                            {badge.secret ? "Secret · " : ""}
                            {meta.label}
                          </span>
                          <p className="truncate text-xs font-semibold text-foreground">
                            {badge.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                            {badge.desc}
                          </p>
                        </div>
                      </div>
                      {!badge.unlocked && badge.progress ? (
                        <div className="mt-2.5 space-y-1">
                          <div className="flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                            <span>Progression</span>
                            <span>
                              {badge.progress.current.toLocaleString("fr-FR")} /{" "}
                              {badge.progress.target.toLocaleString("fr-FR")}
                            </span>
                          </div>
                          <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                            <div
                              className="h-full rounded-full bg-primary/70"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      ) : (
        <div className="mx-auto max-w-4xl px-4 pt-24 sm:px-8 lg:pt-28">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setExternalOutcome(null);
                setActiveGame(null);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.08]"
            >
              <ArrowLeft className="h-4 w-4" />
              Retour à l'arcade
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/[0.1] bg-surface px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
                {GAMES.find((g) => g.id === activeGame)?.title}
              </span>
              {activeGame !== "daily" ? (
                <button
                  type="button"
                  disabled={randomPool.isFetching}
                  onClick={() => setDrawKey((k) => k + 1)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.1] bg-surface px-3 text-[11px] font-semibold text-foreground hover:border-primary/45 disabled:opacity-50"
                >
                  <Shuffle
                    className={cn("h-3 w-3 text-primary", randomPool.isFetching && "animate-spin")}
                  />
                  Nouveau tirage AniList
                </button>
              ) : null}
              {activeGame !== "tournament" && activeGame !== "higher" ? (
                <button
                  type="button"
                  onClick={() => setChronoMode((c) => !c)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold",
                    chronoMode
                      ? "border-primary bg-primary/18 text-foreground"
                      : "border-white/[0.1] bg-surface text-muted-foreground",
                  )}
                >
                  <Clock className="h-3 w-3 text-primary" />
                  {chronoMode ? "Chrono 15s" : "Détente"}
                </button>
              ) : null}
            </div>
          </div>

          {activeGame === "blur" ? (
            <BlurGuessGame
              pool={pool}
              chronoMode={chronoMode}
              xpMultiplier={xpMultiplier}
              confettiEnabled={preferences.confettiEnabled}
              onRefreshPool={() => setDrawKey((k) => k + 1)}
              onBack={() => setActiveGame(null)}
            />
          ) : null}

          {activeGame === "higher" ? (
            <HigherLowerGame
              pool={pool}
              confettiEnabled={preferences.confettiEnabled}
              onRefreshPool={() => setDrawKey((k) => k + 1)}
              onBack={() => setActiveGame(null)}
            />
          ) : null}

          {activeGame === "year" ? (
            <YearQuizGame
              pool={pool}
              chronoMode={chronoMode}
              xpMultiplier={xpMultiplier}
              confettiEnabled={preferences.confettiEnabled}
              onRefreshPool={() => setDrawKey((k) => k + 1)}
              onBack={() => setActiveGame(null)}
            />
          ) : null}

          {activeGame === "synopsis" ? (
            <SynopsisQuizGame
              pool={pool}
              chronoMode={chronoMode}
              xpMultiplier={xpMultiplier}
              confettiEnabled={preferences.confettiEnabled}
              onRefreshPool={() => setDrawKey((k) => k + 1)}
              onBack={() => setActiveGame(null)}
            />
          ) : null}

          {activeGame === "studio" ? (
            <StudioGenreQuizGame
              pool={pool}
              chronoMode={chronoMode}
              xpMultiplier={xpMultiplier}
              confettiEnabled={preferences.confettiEnabled}
              onRefreshPool={() => setDrawKey((k) => k + 1)}
              onBack={() => setActiveGame(null)}
            />
          ) : null}

          {activeGame === "tournament" ? (
            <TournamentGame
              pool={pool}
              confettiEnabled={preferences.confettiEnabled}
              onRefreshPool={() => setDrawKey((k) => k + 1)}
              onBack={() => setActiveGame(null)}
            />
          ) : null}

          {activeGame === "blindtest" ? (
            <BlindTestGame
              pool={pool}
              onFinish={(score, won) => {
                const outcome = recordGameRound(
                  "blindtest",
                  "Blind Test OP/ED",
                  score,
                  Math.round(score / 250),
                  xpMultiplier,
                );
                setExternalOutcome(outcome);
                if (won || outcome.rankedUp) fireCelebration(preferences.confettiEnabled);
              }}
            />
          ) : null}

          {activeGame === "characters" ? (
            <CharacterQuizGame
              onFinish={(score, won) => {
                const outcome = recordGameRound(
                  "characters",
                  "Devine le Personnage",
                  score,
                  Math.round(score / 200),
                  xpMultiplier,
                );
                setExternalOutcome(outcome);
                if (won || outcome.rankedUp) fireCelebration(preferences.confettiEnabled);
              }}
            />
          ) : null}

          {activeGame === "daily" ? (
            <DailyChallengeGame
              pool={dailyPool}
              onFinish={(score, won) => {
                const outcome = recordGameRound(
                  "daily",
                  "Défi du Jour",
                  score,
                  Math.round(score / 250),
                  xpMultiplier,
                );
                setExternalOutcome(outcome);
                if (won || outcome.rankedUp) fireCelebration(preferences.confettiEnabled);
              }}
            />
          ) : null}

          {externalOutcome &&
          (activeGame === "blindtest" || activeGame === "characters" || activeGame === "daily") ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-5 py-3.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>+{externalOutcome.xpGain} XP ajoutés</span>
                {externalOutcome.rankedUp ? (
                  <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] text-primary-foreground">
                    Rang supérieur : Rang {externalOutcome.nextRank.level} ·{" "}
                    {externalOutcome.nextRank.label} !
                  </span>
                ) : null}
              </div>
              <span className="font-mono text-muted-foreground tabular-nums">
                Rang {externalOutcome.nextRank.level}/{externalOutcome.nextRank.maxLevel} ·{" "}
                {externalOutcome.nextRank.progressPct}%
              </span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   Écran de fin réutilisable
============================================================================ */
function GameFinishCard({
  title,
  score,
  subtitle,
  outcome,
  encountered,
  onReplay,
  onBack,
}: {
  title: string;
  score: number;
  subtitle: string;
  outcome?: GameRoundOutcome | null;
  encountered: Media[];
  onReplay: () => void;
  onBack: () => void;
}) {
  return (
    <div className="rounded-3xl border border-white/[0.1] bg-surface p-6 text-center sm:p-8">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary/20 text-primary">
        <Trophy className="h-7 w-7" />
      </span>
      <h2 className="mt-4 font-serif text-3xl font-medium text-foreground">{title}</h2>
      <p className="mt-1 font-mono text-2xl font-semibold text-primary tabular-nums">
        {score} points
      </p>
      <p className="mt-1.5 text-xs text-muted-foreground">{subtitle}</p>
      {outcome ? (
        <div className="mx-auto mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-2 text-xs">
          <span className="font-mono font-semibold text-primary tabular-nums">
            +{outcome.xpGain} XP
          </span>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <span className="font-medium text-foreground">
            {outcome.rankedUp
              ? `Rang supérieur ! Rang ${outcome.nextRank.level}/${outcome.nextRank.maxLevel} · ${outcome.nextRank.label}`
              : `Rang ${outcome.nextRank.level}/${outcome.nextRank.maxLevel} (${outcome.nextRank.progressPct}%)`}
          </span>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onReplay}
          className="nx-gradient-btn inline-flex h-11 items-center gap-2 rounded-full px-6 text-xs font-semibold"
        >
          <RotateCcw className="h-4 w-4" />
          Rejouer (nouveau tirage)
        </button>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-6 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
        >
          Choisir un autre jeu
        </button>
      </div>

      {encountered.length > 0 ? (
        <div className="mt-8 border-t border-white/[0.08] pt-6 text-left">
          <p className="mb-3 text-xs font-semibold text-muted-foreground">
            Animés rencontrés dans cette partie
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {encountered.slice(0, 6).map((m) => (
              <Link
                key={m.id}
                to="/anime/$id"
                params={{ id: String(m.id) }}
                search={{ season: undefined, episode: undefined }}
                className="flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-background/55 p-2 transition-colors hover:border-primary/40"
              >
                <img
                  src={m.coverImage.large ?? m.coverImage.extraLarge ?? ""}
                  alt={titleOf(m)}
                  className="h-12 w-9 shrink-0 rounded-lg object-cover"
                />
                <span className="line-clamp-2 text-xs font-medium text-foreground">
                  {titleOf(m)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================================
   1. Image Floutée (5 manches, flou progressif + Joker 50/50)
============================================================================ */
function BlurGuessGame({
  pool,
  chronoMode,
  xpMultiplier = 1,
  confettiEnabled,
  onRefreshPool,
  onBack,
}: {
  pool: Media[];
  chronoMode: boolean;
  xpMultiplier?: number;
  confettiEnabled: boolean;
  onRefreshPool?: () => void;
  onBack: () => void;
}) {
  const TOTAL = 5;
  const [seed, setSeed] = useState(0);
  const [roundIdx, setRoundIdx] = useState(0);
  const [blurStep, setBlurStep] = useState(0); // 0=26px(+150), 1=14px(+100), 2=5px(+60)
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [fiftyUsed, setFiftyUsed] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<number[]>([]);
  const [timeLeft, setTimeLeft] = useState(15);
  const [finished, setFinished] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<GameRoundOutcome | null>(null);

  const rounds = useMemo(() => {
    void seed;
    const picked = shuffle(pool).slice(0, TOTAL);
    return picked.map((target) => {
      const distractors = shuffle(pool.filter((m) => m.id !== target.id)).slice(0, 3);
      return { target, options: shuffle([target, ...distractors]) };
    });
  }, [pool, seed]);

  const current = rounds[roundIdx];

  const handleAnswer = useCallback(
    (optionId: number | null) => {
      if (!current || selectedId !== null) return;
      setSelectedId(optionId ?? -1);
      const correct = optionId === current.target.id;
      if (correct) {
        const pts = blurStep === 0 ? 150 : blurStep === 1 ? 100 : 60;
        const nextStreak = streak + 1;
        setScore((s) => s + pts);
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
      } else {
        setStreak(0);
      }
    },
    [blurStep, current, selectedId, streak],
  );

  useEffect(() => {
    if (chronoMode) setTimeLeft(15);
  }, [chronoMode, roundIdx, seed]);

  useEffect(() => {
    if (!chronoMode || finished || selectedId !== null) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [chronoMode, finished, selectedId]);

  useEffect(() => {
    if (!chronoMode || finished || selectedId !== null || timeLeft > 0) return;
    handleAnswer(null);
  }, [chronoMode, finished, handleAnswer, selectedId, timeLeft]);

  const nextRound = () => {
    if (roundIdx + 1 >= rounds.length) {
      const outcome = recordGameRound("blur", "Image Floutée", score, bestStreak, xpMultiplier);
      setLastOutcome(outcome);
      if (score >= 300 || outcome.rankedUp) fireCelebration(confettiEnabled);
      setFinished(true);
      return;
    }
    setRoundIdx((i) => i + 1);
    setBlurStep(0);
    setSelectedId(null);
    setHiddenIds([]);
    setTimeLeft(15);
  };

  const replay = () => {
    onRefreshPool?.();
    setSeed((s) => s + 1);
    setRoundIdx(0);
    setBlurStep(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setSelectedId(null);
    setFiftyUsed(false);
    setHiddenIds([]);
    setTimeLeft(15);
    setFinished(false);
    setLastOutcome(null);
  };

  if (finished) {
    return (
      <GameFinishCard
        title="Partie terminée !"
        score={score}
        subtitle={`Meilleure série : ${bestStreak}`}
        outcome={lastOutcome}
        encountered={rounds.map((r) => r.target)}
        onReplay={replay}
        onBack={onBack}
      />
    );
  }

  if (!current) {
    return (
      <div className="rounded-3xl border border-white/[0.1] bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Pas assez d'animés dans ce tirage pour lancer la partie.
        </p>
        <button
          type="button"
          onClick={() => onRefreshPool?.()}
          className="nx-gradient-btn mt-4 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Nouveau tirage AniList
        </button>
      </div>
    );
  }

  const blurPx = selectedId !== null ? 0 : blurStep === 0 ? 24 : blurStep === 1 ? 13 : 5;
  const potentialPts = blurStep === 0 ? 150 : blurStep === 1 ? 100 : 60;

  return (
    <div className="rounded-3xl border border-white/[0.1] bg-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono text-muted-foreground tabular-nums">
          Manche {roundIdx + 1} / {rounds.length}
        </span>
        <div className="flex items-center gap-3 font-mono tabular-nums">
          {chronoMode && selectedId === null ? (
            <span
              className={cn("font-semibold", timeLeft <= 5 ? "text-destructive" : "text-primary")}
            >
              {timeLeft}s
            </span>
          ) : null}
          <span className="text-muted-foreground">Série {streak}</span>
          <span className="font-semibold text-primary">{score} pts</span>
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-center">
        <div className="mx-auto w-56 overflow-hidden rounded-2xl border border-white/[0.1] bg-black/50 md:w-full">
          <div className="relative aspect-[2/3] overflow-hidden">
            <img
              src={current.target.coverImage.extraLarge ?? current.target.coverImage.large ?? ""}
              alt="Animé mystère"
              className="h-full w-full scale-105 object-cover transition-[filter] duration-500"
              style={{ filter: `blur(${blurPx}px)` }}
            />
            {selectedId === null ? (
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-3 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md">
                Gain : +{potentialPts} pts
              </span>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedId !== null || blurStep >= 2}
              onClick={() => setBlurStep((b) => Math.min(2, b + 1))}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.1] disabled:opacity-40"
            >
              <Eye className="h-3.5 w-3.5 text-primary" />
              Dévoiler un peu
            </button>
            <button
              type="button"
              disabled={selectedId !== null || fiftyUsed}
              onClick={() => {
                setFiftyUsed(true);
                const wrong = current.options
                  .filter((o) => o.id !== current.target.id)
                  .slice(0, 2)
                  .map((o) => o.id);
                setHiddenIds(wrong);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.1] disabled:opacity-40"
            >
              <HelpCircle className="h-3.5 w-3.5 text-primary" />
              Joker 50/50
            </button>
          </div>

          <div className="grid gap-2.5">
            {current.options.map((opt) => {
              const hidden = hiddenIds.includes(opt.id) && selectedId === null;
              const isCorrect = opt.id === current.target.id;
              const isChosen = selectedId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={selectedId !== null || hidden}
                  onClick={() => handleAnswer(opt.id)}
                  className={cn(
                    "min-h-[48px] w-full rounded-full border px-5 py-2.5 text-left text-sm font-medium transition-all",
                    hidden && "pointer-events-none opacity-20",
                    selectedId === null
                      ? "border-white/[0.1] bg-background/60 text-foreground hover:border-primary/50 hover:bg-primary/14"
                      : isCorrect
                        ? "border-emerald-400/70 bg-emerald-500/20 text-foreground"
                        : isChosen
                          ? "border-destructive/70 bg-destructive/20 text-foreground"
                          : "border-white/[0.06] bg-background/30 text-muted-foreground opacity-60",
                  )}
                >
                  {titleOf(opt)}
                </button>
              );
            })}
          </div>

          {selectedId !== null ? (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-muted-foreground">
                {selectedId === current.target.id
                  ? "Bien joué !"
                  : `C'était : ${titleOf(current.target)}`}
              </span>
              <button
                type="button"
                onClick={nextRound}
                className="nx-gradient-btn h-10 rounded-full px-5 text-xs font-semibold"
              >
                {roundIdx + 1 >= rounds.length ? "Voir le résultat" : "Suivant"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   2. Plus ou Moins (Duel de scores AniList, série infinie)
============================================================================ */
function HigherLowerGame({
  pool,
  confettiEnabled,
  onRefreshPool,
  onBack,
}: {
  pool: Media[];
  confettiEnabled: boolean;
  onRefreshPool?: () => void;
  onBack: () => void;
}) {
  const scoredPool = useMemo(
    () => pool.filter((m) => typeof m.averageScore === "number" && m.averageScore > 0),
    [pool],
  );
  const [deck, setDeck] = useState<Media[]>(() => shuffle(scoredPool));
  const [index, setIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [reveal, setReveal] = useState<"idle" | "win" | "lose">("idle");
  const [finished, setFinished] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<GameRoundOutcome | null>(null);

  useEffect(() => {
    if (index === 0 && streak === 0 && reveal === "idle" && !finished) {
      setDeck(shuffle(scoredPool));
    }
  }, [scoredPool, index, streak, reveal, finished]);

  const left = deck[index];
  const right = deck[index + 1];

  const handlePick = (side: "left" | "right") => {
    if (!left || !right || reveal !== "idle") return;
    const leftScore = left.averageScore ?? 0;
    const rightScore = right.averageScore ?? 0;
    const won = side === "left" ? leftScore >= rightScore : rightScore >= leftScore;

    if (won) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setReveal("win");
      window.setTimeout(() => {
        if (index + 2 >= deck.length) {
          const outcome = recordGameRound("higher", "Plus ou Moins", nextStreak * 80, nextStreak);
          setLastOutcome(outcome);
          fireCelebration(confettiEnabled);
          setFinished(true);
        } else {
          setIndex((i) => i + 1);
          setReveal("idle");
        }
      }, 950);
    } else {
      setReveal("lose");
      const pts = streak * 80;
      const outcome = recordGameRound("higher", "Plus ou Moins", pts, streak);
      setLastOutcome(outcome);
      if (streak >= 5 || outcome.rankedUp) fireCelebration(confettiEnabled);
    }
  };

  const replay = () => {
    onRefreshPool?.();
    setDeck(shuffle(scoredPool));
    setIndex(0);
    setStreak(0);
    setReveal("idle");
    setFinished(false);
    setLastOutcome(null);
  };

  if (finished || reveal === "lose") {
    return (
      <GameFinishCard
        title={reveal === "lose" ? "Série stoppée !" : "Incroyable parcours !"}
        score={streak * 80}
        subtitle={`Tu as enchaîné ${streak} bonne${streak > 1 ? "s" : ""} réponse${streak > 1 ? "s" : ""} de suite.`}
        outcome={lastOutcome}
        encountered={deck.slice(0, Math.min(index + 2, 6))}
        onReplay={replay}
        onBack={onBack}
      />
    );
  }

  if (!left || !right) {
    return (
      <div className="rounded-3xl border border-white/[0.1] bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Pas assez d'animés notés dans ce tirage pour comparer.
        </p>
        <button
          type="button"
          onClick={() => onRefreshPool?.()}
          className="nx-gradient-btn mt-4 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Nouveau tirage AniList
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.1] bg-surface p-5 sm:p-7">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-muted-foreground">
          Lequel a la meilleure note AniList ?
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/18 px-3 py-1 font-mono font-semibold text-primary tabular-nums">
          <Flame className="h-3.5 w-3.5" />
          Série : {streak}
        </span>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {(
          [
            { side: "left" as const, media: left, showScore: true },
            { side: "right" as const, media: right, showScore: reveal !== "idle" },
          ] as const
        ).map(({ side, media, showScore }) => (
          <button
            key={media.id}
            type="button"
            disabled={reveal !== "idle"}
            onClick={() => handlePick(side)}
            className={cn(
              "group relative overflow-hidden rounded-3xl border border-white/[0.1] bg-background/60 p-4 text-left transition-all hover:border-primary/50 hover:bg-primary/10 active:scale-[0.99]",
              reveal === "win" && "border-emerald-400/50",
            )}
          >
            <div className="flex gap-4">
              <img
                src={media.coverImage.extraLarge ?? media.coverImage.large ?? ""}
                alt={titleOf(media)}
                className="h-36 w-24 shrink-0 rounded-2xl object-cover"
              />
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div>
                  <p className="line-clamp-2 font-serif text-lg font-medium text-foreground">
                    {titleOf(media)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {media.seasonYear ?? "—"} ·{" "}
                    {media.genres.slice(0, 2).map(genreLabel).join(", ")}
                  </p>
                </div>
                <div className="mt-4">
                  {showScore ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/20 px-3.5 py-1.5 font-mono text-base font-bold text-primary tabular-nums">
                      <Star className="h-4 w-4 fill-current" />
                      {scoreOf(media)} / 10
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3.5 py-1.5 font-mono text-sm font-semibold text-foreground">
                      Note : ? / 10
                    </span>
                  )}
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   3. Quiz Année de Sortie (6 manches, Combo ×3)
============================================================================ */
function YearQuizGame({
  pool,
  chronoMode,
  xpMultiplier = 1,
  confettiEnabled,
  onRefreshPool,
  onBack,
}: {
  pool: Media[];
  chronoMode: boolean;
  xpMultiplier?: number;
  confettiEnabled: boolean;
  onRefreshPool?: () => void;
  onBack: () => void;
}) {
  const TOTAL = 6;
  const [seed, setSeed] = useState(0);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(15);
  const [finished, setFinished] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<GameRoundOutcome | null>(null);

  const rounds = useMemo(() => {
    void seed;
    const valid = pool.filter((m) => typeof m.seasonYear === "number" && m.seasonYear >= 1985);
    return shuffle(valid)
      .slice(0, TOTAL)
      .map((target) => {
        const y = target.seasonYear!;
        const offsets = shuffle([-4, -3, -2, -1, 1, 2, 3, 4]).slice(0, 3);
        const nowYear = new Date().getFullYear();
        const opts = Array.from(
          new Set([y, ...offsets.map((d) => Math.min(nowYear, Math.max(1985, y + d)))]),
        );
        while (opts.length < 4) {
          const fallback = Math.max(1985, y - opts.length - 1);
          if (!opts.includes(fallback)) opts.push(fallback);
        }
        return { target, year: y, options: opts.sort((a, b) => a - b) };
      });
  }, [pool, seed]);

  const current = rounds[idx];

  const handlePick = useCallback(
    (yearVal: number | null) => {
      if (!current || chosen !== null) return;
      setChosen(yearVal ?? -1);
      if (yearVal === current.year) {
        const nextCombo = combo + 1;
        const mult = Math.min(3, nextCombo);
        setScore((s) => s + 80 * mult);
        setCombo(nextCombo);
        setBestStreak((b) => Math.max(b, nextCombo));
      } else {
        setCombo(0);
      }
    },
    [chosen, combo, current],
  );

  useEffect(() => {
    if (chronoMode) setTimeLeft(15);
  }, [chronoMode, idx, seed]);

  useEffect(() => {
    if (!chronoMode || finished || chosen !== null) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [chronoMode, finished, chosen]);

  useEffect(() => {
    if (!chronoMode || finished || chosen !== null || timeLeft > 0) return;
    handlePick(null);
  }, [chronoMode, finished, handlePick, chosen, timeLeft]);

  const next = () => {
    if (idx + 1 >= rounds.length) {
      const outcome = recordGameRound("year", "Année de Sortie", score, bestStreak, xpMultiplier);
      setLastOutcome(outcome);
      if (score >= 400 || outcome.rankedUp) fireCelebration(confettiEnabled);
      setFinished(true);
      return;
    }
    setIdx((i) => i + 1);
    setChosen(null);
    setTimeLeft(15);
  };

  const replay = () => {
    onRefreshPool?.();
    setSeed((s) => s + 1);
    setIdx(0);
    setScore(0);
    setCombo(0);
    setBestStreak(0);
    setChosen(null);
    setTimeLeft(15);
    setFinished(false);
    setLastOutcome(null);
  };

  if (finished) {
    return (
      <GameFinishCard
        title="Quiz Années terminé !"
        score={score}
        subtitle={`Meilleur combo : ×${Math.min(3, Math.max(1, bestStreak))} · Série de ${bestStreak}`}
        outcome={lastOutcome}
        encountered={rounds.map((r) => r.target)}
        onReplay={replay}
        onBack={onBack}
      />
    );
  }
  if (!current) {
    return (
      <div className="rounded-3xl border border-white/[0.1] bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Pas assez d'animés datés dans ce tirage pour lancer le quiz.
        </p>
        <button
          type="button"
          onClick={() => onRefreshPool?.()}
          className="nx-gradient-btn mt-4 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Nouveau tirage AniList
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.1] bg-surface p-5 sm:p-7">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="text-muted-foreground">
          Manche {idx + 1} / {rounds.length}
        </span>
        <div className="flex items-center gap-3">
          {chronoMode && chosen === null ? (
            <span className={timeLeft <= 5 ? "text-destructive" : "text-primary"}>{timeLeft}s</span>
          ) : null}
          {combo > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/18 px-2.5 py-0.5 text-primary">
              <Zap className="h-3 w-3" />×{Math.min(3, combo + 1)}
            </span>
          ) : null}
          <span className="font-semibold text-primary">{score} pts</span>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center gap-5 text-center">
        <img
          src={current.target.coverImage.extraLarge ?? current.target.coverImage.large ?? ""}
          alt={titleOf(current.target)}
          className="h-56 w-40 rounded-2xl border border-white/[0.1] object-cover shadow-xl"
        />
        <div>
          <h3 className="font-serif text-2xl font-medium text-foreground">
            {titleOf(current.target)}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            En quelle année cet animé a-t-il débuté ?
          </p>
        </div>

        <div className="grid w-full max-w-md grid-cols-2 gap-3">
          {current.options.map((y) => {
            const isCorrect = y === current.year;
            const isPicked = chosen === y;
            return (
              <button
                key={y}
                type="button"
                disabled={chosen !== null}
                onClick={() => handlePick(y)}
                className={cn(
                  "h-12 rounded-full border font-mono text-base font-semibold tabular-nums transition-all",
                  chosen === null
                    ? "border-white/[0.12] bg-background/60 text-foreground hover:border-primary/50 hover:bg-primary/14"
                    : isCorrect
                      ? "border-emerald-400/70 bg-emerald-500/20 text-foreground"
                      : isPicked
                        ? "border-destructive/70 bg-destructive/20 text-foreground"
                        : "border-white/[0.06] bg-background/30 text-muted-foreground opacity-55",
                )}
              >
                {y}
              </button>
            );
          })}
        </div>

        {chosen !== null ? (
          <button
            type="button"
            onClick={next}
            className="nx-gradient-btn h-10 rounded-full px-6 text-xs font-semibold"
          >
            {idx + 1 >= rounds.length ? "Voir le score" : "Question suivante"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/* ============================================================================
   4. Devine par le Synopsis (5 manches, titre censuré)
============================================================================ */
function SynopsisQuizGame({
  pool,
  chronoMode,
  xpMultiplier = 1,
  confettiEnabled,
  onRefreshPool,
  onBack,
}: {
  pool: Media[];
  chronoMode: boolean;
  xpMultiplier?: number;
  confettiEnabled: boolean;
  onRefreshPool?: () => void;
  onBack: () => void;
}) {
  const TOTAL = 5;
  const [seed, setSeed] = useState(0);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(15);
  const [finished, setFinished] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<GameRoundOutcome | null>(null);

  const rounds = useMemo(() => {
    void seed;
    const withDesc = pool.filter((m) => cleanDescription(m.description).length >= 90);
    return shuffle(withDesc)
      .slice(0, TOTAL)
      .map((target) => {
        const distractors = shuffle(pool.filter((m) => m.id !== target.id)).slice(0, 3);
        return {
          target,
          clue: redactTitle(cleanDescription(target.description), target),
          options: shuffle([target, ...distractors]),
        };
      });
  }, [pool, seed]);

  const current = rounds[idx];

  const handlePick = useCallback(
    (id: number | null) => {
      if (!current || chosen !== null) return;
      setChosen(id ?? -1);
      if (id === current.target.id) {
        const nextStreak = streak + 1;
        setScore((s) => s + 120);
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
      } else {
        setStreak(0);
      }
    },
    [chosen, current, streak],
  );

  useEffect(() => {
    if (chronoMode) setTimeLeft(15);
  }, [chronoMode, idx, seed]);

  useEffect(() => {
    if (!chronoMode || finished || chosen !== null) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [chronoMode, finished, chosen]);

  useEffect(() => {
    if (!chronoMode || finished || chosen !== null || timeLeft > 0) return;
    handlePick(null);
  }, [chronoMode, finished, handlePick, chosen, timeLeft]);

  const next = () => {
    if (idx + 1 >= rounds.length) {
      const outcome = recordGameRound(
        "synopsis",
        "Devine le Synopsis",
        score,
        bestStreak,
        xpMultiplier,
      );
      setLastOutcome(outcome);
      if (score >= 360 || outcome.rankedUp) fireCelebration(confettiEnabled);
      setFinished(true);
      return;
    }
    setIdx((i) => i + 1);
    setChosen(null);
    setTimeLeft(15);
  };

  const replay = () => {
    onRefreshPool?.();
    setSeed((s) => s + 1);
    setIdx(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setChosen(null);
    setTimeLeft(15);
    setFinished(false);
    setLastOutcome(null);
  };

  if (finished) {
    return (
      <GameFinishCard
        title="Quiz Synopsis terminé !"
        score={score}
        subtitle={`Meilleure série : ${bestStreak} · Tu connais tes classiques !`}
        outcome={lastOutcome}
        encountered={rounds.map((r) => r.target)}
        onReplay={replay}
        onBack={onBack}
      />
    );
  }
  if (!current) {
    return (
      <div className="rounded-3xl border border-white/[0.1] bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Pas assez de synopsis exploitables dans ce tirage.
        </p>
        <button
          type="button"
          onClick={() => onRefreshPool?.()}
          className="nx-gradient-btn mt-4 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Nouveau tirage AniList
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.1] bg-surface p-5 sm:p-7">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="text-muted-foreground">
          Manche {idx + 1} / {rounds.length}
        </span>
        <div className="flex items-center gap-3">
          {chronoMode && chosen === null ? (
            <span className={timeLeft <= 5 ? "text-destructive" : "text-primary"}>{timeLeft}s</span>
          ) : null}
          <span className="text-muted-foreground">Série {streak}</span>
          <span className="font-semibold text-primary">{score} pts</span>
        </div>
      </div>

      <blockquote className="mt-5 rounded-2xl border border-white/[0.08] bg-background/65 p-5 font-serif text-base leading-relaxed text-foreground/95 sm:text-lg">
        « {current.clue} »
      </blockquote>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {current.target.genres.slice(0, 3).map((g) => (
          <span
            key={g}
            className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] text-muted-foreground"
          >
            {genreLabel(g)}
          </span>
        ))}
      </div>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        {current.options.map((opt) => {
          const isCorrect = opt.id === current.target.id;
          const isPicked = chosen === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={chosen !== null}
              onClick={() => handlePick(opt.id)}
              className={cn(
                "min-h-[48px] rounded-full border px-5 py-2.5 text-left text-sm font-medium transition-all",
                chosen === null
                  ? "border-white/[0.1] bg-background/60 text-foreground hover:border-primary/50 hover:bg-primary/14"
                  : isCorrect
                    ? "border-emerald-400/70 bg-emerald-500/20 text-foreground"
                    : isPicked
                      ? "border-destructive/70 bg-destructive/20 text-foreground"
                      : "border-white/[0.06] bg-background/30 text-muted-foreground opacity-55",
              )}
            >
              {titleOf(opt)}
            </button>
          );
        })}
      </div>

      {chosen !== null ? (
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={next}
            className="nx-gradient-btn h-10 rounded-full px-6 text-xs font-semibold"
          >
            {idx + 1 >= rounds.length ? "Voir le résultat" : "Suivant"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================================
   5. Quiz Studios & Genre Intrus (6 manches)
============================================================================ */
function StudioGenreQuizGame({
  pool,
  chronoMode,
  xpMultiplier = 1,
  confettiEnabled,
  onRefreshPool,
  onBack,
}: {
  pool: Media[];
  chronoMode: boolean;
  xpMultiplier?: number;
  confettiEnabled: boolean;
  onRefreshPool?: () => void;
  onBack: () => void;
}) {
  const TOTAL = 6;
  const [seed, setSeed] = useState(0);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(15);
  const [finished, setFinished] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<GameRoundOutcome | null>(null);

  const rounds = useMemo(() => {
    void seed;
    const allStudios = Array.from(
      new Set(pool.map((m) => m.studios?.nodes[0]?.name).filter((s): s is string => Boolean(s))),
    );
    const allGenres = GENRES.map((g) => g.value);

    return shuffle(pool)
      .filter((m) => m.studios?.nodes[0]?.name && m.genres.length >= 3)
      .slice(0, TOTAL)
      .map((target, i) => {
        if (i % 2 === 0 && allStudios.length >= 4) {
          const correctStudio = target.studios!.nodes[0]!.name;
          const wrongStudios = shuffle(allStudios.filter((s) => s !== correctStudio)).slice(0, 3);
          return {
            target,
            question: "Quel studio d'animation a produit cet animé ?",
            correct: correctStudio,
            options: shuffle([correctStudio, ...wrongStudios]).map((v) => ({
              value: v,
              label: v,
            })),
          };
        }
        const intruder = shuffle(allGenres.filter((g) => !target.genres.includes(g)))[0] ?? "Mecha";
        const realThree = shuffle(target.genres).slice(0, 3);
        return {
          target,
          question: "Trouve le genre INTRUS (absent de cet animé) :",
          correct: intruder,
          options: shuffle([intruder, ...realThree]).map((v) => ({
            value: v,
            label: genreLabel(v),
          })),
        };
      });
  }, [pool, seed]);

  const current = rounds[idx];

  const handlePick = useCallback(
    (val: string | null) => {
      if (!current || chosen !== null) return;
      setChosen(val ?? "__timeout__");
      if (val === current.correct) {
        const nextStreak = streak + 1;
        setScore((s) => s + 110);
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
      } else {
        setStreak(0);
      }
    },
    [chosen, current, streak],
  );

  useEffect(() => {
    if (chronoMode) setTimeLeft(15);
  }, [chronoMode, idx, seed]);

  useEffect(() => {
    if (!chronoMode || finished || chosen !== null) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [chronoMode, finished, chosen]);

  useEffect(() => {
    if (!chronoMode || finished || chosen !== null || timeLeft > 0) return;
    handlePick(null);
  }, [chronoMode, finished, handlePick, chosen, timeLeft]);

  const next = () => {
    if (idx + 1 >= rounds.length) {
      const outcome = recordGameRound(
        "studio",
        "Studios & Intrus",
        score,
        bestStreak,
        xpMultiplier,
      );
      setLastOutcome(outcome);
      if (score >= 330 || outcome.rankedUp) fireCelebration(confettiEnabled);
      setFinished(true);
      return;
    }
    setIdx((i) => i + 1);
    setChosen(null);
    setTimeLeft(15);
  };

  const replay = () => {
    onRefreshPool?.();
    setSeed((s) => s + 1);
    setIdx(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setChosen(null);
    setTimeLeft(15);
    setFinished(false);
    setLastOutcome(null);
  };

  if (finished) {
    return (
      <GameFinishCard
        title="Quiz Expert terminé !"
        score={score}
        subtitle={`Meilleure série : ${bestStreak} · Belle culture animation !`}
        outcome={lastOutcome}
        encountered={rounds.map((r) => r.target)}
        onReplay={replay}
        onBack={onBack}
      />
    );
  }
  if (!current) {
    return (
      <div className="rounded-3xl border border-white/[0.1] bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Pas assez d'animés complets dans ce tirage pour le quiz studio.
        </p>
        <button
          type="button"
          onClick={() => onRefreshPool?.()}
          className="nx-gradient-btn mt-4 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Nouveau tirage AniList
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.1] bg-surface p-5 sm:p-7">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="text-muted-foreground">
          Manche {idx + 1} / {rounds.length}
        </span>
        <div className="flex items-center gap-3">
          {chronoMode && chosen === null ? (
            <span className={timeLeft <= 5 ? "text-destructive" : "text-primary"}>{timeLeft}s</span>
          ) : null}
          <span className="text-muted-foreground">Série {streak}</span>
          <span className="font-semibold text-primary">{score} pts</span>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center gap-4 text-center">
        <img
          src={current.target.coverImage.extraLarge ?? current.target.coverImage.large ?? ""}
          alt={titleOf(current.target)}
          className="h-48 w-36 rounded-2xl border border-white/[0.1] object-cover shadow-xl"
        />
        <div>
          <h3 className="font-serif text-2xl font-medium text-foreground">
            {titleOf(current.target)}
          </h3>
          <p className="mt-1 text-xs text-primary">{current.question}</p>
        </div>

        <div className="grid w-full max-w-lg grid-cols-2 gap-3">
          {current.options.map((opt) => {
            const isCorrect = opt.value === current.correct;
            const isPicked = chosen === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={chosen !== null}
                onClick={() => handlePick(opt.value)}
                className={cn(
                  "min-h-[48px] rounded-full border px-4 py-2 text-sm font-medium transition-all",
                  chosen === null
                    ? "border-white/[0.12] bg-background/60 text-foreground hover:border-primary/50 hover:bg-primary/14"
                    : isCorrect
                      ? "border-emerald-400/70 bg-emerald-500/20 text-foreground"
                      : isPicked
                        ? "border-destructive/70 bg-destructive/20 text-foreground"
                        : "border-white/[0.06] bg-background/30 text-muted-foreground opacity-55",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {chosen !== null ? (
          <button
            type="button"
            onClick={next}
            className="nx-gradient-btn h-10 rounded-full px-6 text-xs font-semibold"
          >
            {idx + 1 >= rounds.length ? "Voir le résultat" : "Suivant"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/* ============================================================================
   6. Tournoi 1v1 Bracket (8 animés → Quarts → Demis → Finale → Champion)
============================================================================ */
function TournamentGame({
  pool,
  confettiEnabled,
  onRefreshPool,
  onBack,
}: {
  pool: Media[];
  confettiEnabled: boolean;
  onRefreshPool?: () => void;
  onBack: () => void;
}) {
  const [seed, setSeed] = useState(0);
  const [roundList, setRoundList] = useState<Media[]>(() => shuffle(pool).slice(0, 8));
  const [winners, setWinners] = useState<Media[]>([]);
  const [pairIdx, setPairIdx] = useState(0);
  const [champion, setChampion] = useState<Media | null>(null);
  const [lastOutcome, setLastOutcome] = useState<GameRoundOutcome | null>(null);

  useEffect(() => {
    if (pairIdx === 0 && winners.length === 0 && !champion) {
      setRoundList(shuffle(pool).slice(0, 8));
    }
  }, [pool, pairIdx, winners.length, champion]);

  const stageLabel =
    roundList.length === 8
      ? "Quart de finale"
      : roundList.length === 4
        ? "Demi-finale"
        : "Grande Finale";

  const left = roundList[pairIdx * 2];
  const right = roundList[pairIdx * 2 + 1];

  const handleVote = (winner: Media) => {
    const nextWinners = [...winners, winner];
    const totalPairs = Math.floor(roundList.length / 2);

    if (pairIdx + 1 < totalPairs) {
      setWinners(nextWinners);
      setPairIdx((i) => i + 1);
      return;
    }

    if (nextWinners.length === 1) {
      setChampion(nextWinners[0]!);
      const outcome = recordGameRound("tournament", "Tournoi 1v1", 250, 7);
      setLastOutcome(outcome);
      fireCelebration(confettiEnabled);
      return;
    }

    setRoundList(nextWinners);
    setWinners([]);
    setPairIdx(0);
  };

  const replay = () => {
    onRefreshPool?.();
    setSeed((s) => s + 1);
    setRoundList(shuffle(pool).slice(0, 8));
    setWinners([]);
    setPairIdx(0);
    setChampion(null);
    setLastOutcome(null);
  };

  void seed;

  if (champion) {
    return (
      <div className="rounded-3xl border border-primary/35 bg-surface p-6 text-center sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/20 px-3.5 py-1 text-xs font-semibold text-primary">
          <Sparkles className="h-3.5 w-3.5" />
          Champion du Tournoi (+{lastOutcome?.xpGain ?? 250} XP)
        </span>
        {lastOutcome ? (
          <p className="mt-2 font-mono text-xs text-muted-foreground tabular-nums">
            {lastOutcome.rankedUp
              ? `Rang supérieur ! Rang ${lastOutcome.nextRank.level}/${lastOutcome.nextRank.maxLevel} · ${lastOutcome.nextRank.label}`
              : `Rang ${lastOutcome.nextRank.level}/${lastOutcome.nextRank.maxLevel} · ${lastOutcome.nextRank.label} (${lastOutcome.nextRank.progressPct}%)`}
          </p>
        ) : null}
        <img
          src={champion.coverImage.extraLarge ?? champion.coverImage.large ?? ""}
          alt={titleOf(champion)}
          className="mx-auto mt-5 h-64 w-44 rounded-2xl border border-primary/40 object-cover shadow-[0_24px_60px_-14px_var(--primary)]"
        />
        <h2 className="mt-5 font-serif text-3xl font-medium text-foreground">
          {titleOf(champion)}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {champion.seasonYear ?? "—"} · {champion.genres.slice(0, 3).map(genreLabel).join(" · ")}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/anime/$id"
            params={{ id: String(champion.id) }}
            search={{ season: undefined, episode: undefined }}
            className="nx-gradient-btn inline-flex h-11 items-center gap-2 rounded-full px-6 text-xs font-semibold"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Regarder le champion
          </Link>
          <button
            type="button"
            onClick={replay}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Nouveau tournoi
          </button>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
          >
            Arcade
          </button>
        </div>
      </div>
    );
  }

  if (!left || !right) {
    return (
      <div className="rounded-3xl border border-white/[0.1] bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Pas assez d'animés dans ce tirage pour former un tableau de 8.
        </p>
        <button
          type="button"
          onClick={() => onRefreshPool?.()}
          className="nx-gradient-btn mt-4 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Nouveau tirage AniList
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.1] bg-surface p-5 sm:p-7">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/18 px-3 py-1 font-semibold text-primary">
          <Swords className="h-3.5 w-3.5" />
          {stageLabel}
        </span>
        <span className="font-mono text-muted-foreground tabular-nums">
          Duel {pairIdx + 1} / {Math.floor(roundList.length / 2)}
        </span>
      </div>

      <p className="mt-4 text-center font-serif text-xl text-foreground">
        Quel animé mérite de passer au tour suivant ?
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {[left, right].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => handleVote(m)}
            className="group overflow-hidden rounded-3xl border border-white/[0.1] bg-background/60 p-4 text-left transition-all hover:border-primary/55 hover:bg-primary/12 active:scale-[0.98]"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-black/40">
              <img
                src={m.bannerImage ?? m.coverImage.extraLarge ?? m.coverImage.large ?? ""}
                alt={titleOf(m)}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                <p className="line-clamp-2 font-serif text-lg font-medium text-white">
                  {titleOf(m)}
                </p>
                {scoreOf(m) ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/70 px-2.5 py-0.5 font-mono text-xs text-white backdrop-blur-md">
                    <Star className="h-3 w-3 fill-primary text-primary" />
                    {scoreOf(m)}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>{m.genres.slice(0, 2).map(genreLabel).join(" · ")}</span>
              <span className="font-semibold text-primary">Choisir →</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
