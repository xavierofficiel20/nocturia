import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { scoreOf, titleOf, type Media } from "@/lib/anilist";
import { setAmbientMusicDucked } from "@/lib/ambient-duck";
import {
  formatDailyShareText,
  getDailyChallengeSeed,
  getDailyDateKey,
  seededShuffle,
} from "@/lib/nocturia-tools";
import { cn } from "@/lib/utils";

interface BlindTestPrompt {
  anime: string;
  query: string;
  hint: string;
}

const BLIND_TEST_POOL: BlindTestPrompt[] = [
  { anime: "Frieren: Beyond Journey's End", query: "YOASOBI Yuusha", hint: "Opening 1 · YOASOBI" },
  { anime: "Oshi no Ko", query: "YOASOBI Idol", hint: "Opening 1 · YOASOBI" },
  { anime: "Dandadan", query: "Creepy Nuts Otonoke", hint: "Opening 1 · Creepy Nuts" },
  { anime: "Jujutsu Kaisen", query: "King Gnu SPECIALZ", hint: "Opening 4 · King Gnu" },
  { anime: "Demon Slayer", query: "LiSA Gurenge", hint: "Opening 1 · LiSA" },
  {
    anime: "Attack on Titan",
    query: "Linked Horizon Guren no Yumiya",
    hint: "Opening 1 · Linked Horizon",
  },
  { anime: "Chainsaw Man", query: "Kenshi Yonezu KICK BACK", hint: "Opening 1 · Kenshi Yonezu" },
  { anime: "Mashle", query: "Creepy Nuts Bling-Bang-Bang-Born", hint: "Opening 2 · Creepy Nuts" },
  { anime: "Tokyo Ghoul", query: "TK from Ling tosite sigure unravel", hint: "Opening 1 · TK" },
  { anime: "Naruto Shippuden", query: "KANA-BOON Silhouette", hint: "Opening 16 · KANA-BOON" },
  { anime: "Fullmetal Alchemist: Brotherhood", query: "YUI Again", hint: "Opening 1 · YUI" },
  { anime: "Death Note", query: "Nightmare the WORLD", hint: "Opening 1 · Nightmare" },
  {
    anime: "Evangelion",
    query: "Yoko Takahashi Cruel Angel's Thesis",
    hint: "Opening · Yoko Takahashi",
  },
  { anime: "Cowboy Bebop", query: "Seatbelts Tank!", hint: "Opening · The Seatbelts" },
  {
    anime: "Solo Leveling",
    query: "SawanoHiroyuki[nZk] LEveL",
    hint: "Opening 1 · Sawano & TOMORROW X TOGETHER",
  },
  {
    anime: "Spy x Family",
    query: "Official HIGE DANdism Mixed Nuts",
    hint: "Opening 1 · Official HIGE DANdism",
  },
  {
    anime: "Vinland Saga",
    query: "Survive Said The Prophet MUKANJYO",
    hint: "Opening 1 · Survive Said The Prophet",
  },
  { anime: "Mob Psycho 100", query: "MOB CHOIR 99", hint: "Opening 1 · MOB CHOIR" },
  { anime: "Bleach", query: "ORANGE RANGE Asterisk", hint: "Opening 1 · ORANGE RANGE" },
  { anime: "Hunter x Hunter", query: "Masatoshi Ono departure!", hint: "Opening · Masatoshi Ono" },
  { anime: "One Piece", query: "Hiroshi Kitadani We Are!", hint: "Opening 1 · Hiroshi Kitadani" },
  { anime: "Steins;Gate", query: "Kanako Ito Hacking to the Gate", hint: "Opening · Kanako Ito" },
];

interface BlindTestRound {
  answer: string;
  hint: string;
  trackTitle: string;
  artist: string;
  previewUrl: string;
  options: string[];
}

export function BlindTestGame({
  pool = [],
  onFinish,
}: {
  pool?: Media[];
  onFinish: (score: number, won: boolean) => void;
}) {
  const [rounds, setRounds] = useState<BlindTestRound[]>([]);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadGame = async () => {
    setLoading(true);
    setIndex(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
    audioRef.current?.pause();
    setAmbientMusicDucked(false);

    // Mix random AniList titles from the live pool with curated fallback prompts
    const dynamicPrompts: BlindTestPrompt[] = [...pool]
      .filter((m) => (m.popularity ?? 0) >= 15000)
      .sort(() => Math.random() - 0.5)
      .slice(0, 4)
      .map((m) => {
        const displayTitle = titleOf(m);
        const searchTitle = m.title.romaji ?? m.title.english ?? displayTitle;
        return {
          anime: displayTitle,
          query: `${searchTitle} anime opening`,
          hint: `Tirage AniList${m.seasonYear ? ` · ${m.seasonYear}` : ""}`,
        };
      });

    const curated = [...BLIND_TEST_POOL]
      .filter((p) => !dynamicPrompts.some((d) => d.anime.toLowerCase() === p.anime.toLowerCase()))
      .sort(() => Math.random() - 0.5)
      .slice(0, 6);

    const candidates = [...dynamicPrompts, ...curated].sort(() => Math.random() - 0.5);
    const distractorUniverse = Array.from(
      new Set([...pool.map((m) => titleOf(m)), ...BLIND_TEST_POOL.map((p) => p.anime)]),
    );

    const loaded: BlindTestRound[] = [];
    const results = await Promise.allSettled(
      candidates.map(async (item) => {
        const res = await fetch(`/api/hub/themes?q=${encodeURIComponent(item.query)}&limit=1`);
        const data = (await res.json()) as {
          ok?: boolean;
          tracks?: Array<{ title: string; artist: string; previewUrl: string }>;
        };
        const track = data.tracks?.[0];
        if (!track?.previewUrl) return null;
        const distractors = distractorUniverse
          .filter((name) => name !== item.anime)
          .sort(() => Math.random() - 0.5)
          .slice(0, 3);
        const options = [item.anime, ...distractors].sort(() => Math.random() - 0.5);
        return {
          answer: item.anime,
          hint: item.hint,
          trackTitle: track.title,
          artist: track.artist,
          previewUrl: track.previewUrl,
          options,
        } satisfies BlindTestRound;
      }),
    );

    for (const r of results) {
      if (r.status === "fulfilled" && r.value) loaded.push(r.value);
      if (loaded.length >= 5) break;
    }
    setRounds(loaded);
    setLoading(false);
  };

  useEffect(() => {
    void loadGame();
    return () => {
      audioRef.current?.pause();
      setAmbientMusicDucked(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = rounds[index];

  const togglePlay = () => {
    if (!current) return;
    if (audioRef.current && isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
      setAmbientMusicDucked(false);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(current.previewUrl);
    audio.volume = 0.7;
    audio.onended = () => {
      setIsPlaying(false);
      setAmbientMusicDucked(false);
    };
    audioRef.current = audio;
    setAmbientMusicDucked(true);
    void audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const handleChoose = (opt: string) => {
    if (!current || selected) return;
    setSelected(opt);
    const correct = opt === current.answer;
    const nextScore = correct ? score + 250 : score;
    if (correct) setScore(nextScore);

    window.setTimeout(() => {
      audioRef.current?.pause();
      setIsPlaying(false);
      setAmbientMusicDucked(false);
      if (index + 1 >= rounds.length) {
        setFinished(true);
        onFinish(nextScore, nextScore >= 750);
      } else {
        setIndex((i) => i + 1);
        setSelected(null);
      }
    }, 1350);
  };

  if (loading) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 rounded-3xl border border-white/[0.08] bg-white/[0.02] p-8 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Chargement des génériques audio…</p>
      </div>
    );
  }

  if (rounds.length === 0) {
    return (
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Impossible de charger les pistes audio pour le moment.
        </p>
        <button
          type="button"
          onClick={() => void loadGame()}
          className="nx-gradient-btn mt-4 rounded-full px-5 py-2 text-xs font-semibold"
        >
          Réessayer
        </button>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="rounded-3xl border border-primary/30 bg-white/[0.02] p-8 text-center">
        <Trophy className="mx-auto h-10 w-10 text-primary" />
        <h3 className="mt-3 font-serif text-2xl font-medium text-foreground">
          Blind Test terminé !
        </h3>
        <p className="mt-1 font-mono text-lg text-primary tabular-nums">{score} pts</p>
        <button
          type="button"
          onClick={() => void loadGame()}
          className="nx-gradient-btn mt-6 inline-flex h-10 items-center gap-2 rounded-full px-6 text-xs font-semibold"
        >
          <RotateCcw className="h-4 w-4" />
          Nouvelle playlist
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-primary">
          <Music2 className="h-4 w-4" />
          Manche {index + 1} / {rounds.length}
        </span>
        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
          {score} pts
        </span>
      </div>

      <div className="my-7 flex flex-col items-center text-center">
        <button
          type="button"
          onClick={togglePlay}
          className={cn(
            "nx-gradient-btn grid h-20 w-20 place-items-center rounded-full shadow-[0_0_40px_rgba(139,92,246,0.45)] transition-transform active:scale-95",
            isPlaying && "ring-4 ring-primary/35",
          )}
          aria-label={isPlaying ? "Pause" : "Écouter l'extrait"}
        >
          {isPlaying ? <Pause className="h-8 w-8" /> : <Play className="h-8 w-8 pl-1" />}
        </button>
        <p className="mt-4 text-sm font-medium text-foreground">
          {isPlaying
            ? "Écoute en cours… De quel animé provient ce générique ?"
            : "Clique pour lancer l'extrait audio"}
        </p>
        {selected ? (
          <p className="mt-1 text-xs text-primary">
            <Disc3 className="mr-1 inline h-3.5 w-3.5" />
            {current?.trackTitle} — {current?.artist} ({current?.hint})
          </p>
        ) : null}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {current?.options.map((opt) => {
          const isCorrect = opt === current.answer;
          const isPicked = opt === selected;
          return (
            <button
              key={opt}
              type="button"
              disabled={Boolean(selected)}
              onClick={() => handleChoose(opt)}
              className={cn(
                "min-h-[52px] rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-colors",
                !selected
                  ? "border-white/[0.1] bg-white/[0.03] text-foreground hover:border-primary/50 hover:bg-primary/12"
                  : isCorrect
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
                    : isPicked
                      ? "border-rose-400/60 bg-rose-500/20 text-rose-100"
                      : "border-white/[0.06] bg-white/[0.02] text-muted-foreground/50",
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Devine le Personnage (Live AniList Characters) ─────────────────────────

interface CharEntry {
  id: number;
  name: string;
  image: string | null;
  anime: { title: string } | null;
}

export function CharacterQuizGame({
  onFinish,
}: {
  onFinish: (score: number, won: boolean) => void;
}) {
  const [pool, setPool] = useState<CharEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [roundIdx, setRoundIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const loadPool = async () => {
    setLoading(true);
    setRoundIdx(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
    try {
      const pageA = Math.floor(Math.random() * 18) + 1;
      const pageB = Math.floor(Math.random() * 22) + 19;
      const responses = await Promise.allSettled([
        fetch(`/api/hub/characters?mode=top&page=${pageA}`).then(
          (r) => r.json() as Promise<{ ok?: boolean; characters?: CharEntry[] }>,
        ),
        fetch(`/api/hub/characters?mode=top&page=${pageB}`).then(
          (r) => r.json() as Promise<{ ok?: boolean; characters?: CharEntry[] }>,
        ),
      ]);
      const byId = new Map<number, CharEntry>();
      for (const res of responses) {
        if (res.status !== "fulfilled") continue;
        for (const c of res.value.characters ?? []) {
          if (c && c.id && c.image && c.name) {
            byId.set(c.id, c);
          }
        }
      }
      setPool(Array.from(byId.values()).sort(() => Math.random() - 0.5));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPool();
  }, []);

  const targets = useMemo(() => pool.slice(0, 6), [pool]);
  const current = targets[roundIdx];

  const options = useMemo(() => {
    if (!current) return [];
    const others = pool
      .filter((c) => c.id !== current.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3)
      .map((c) => c.name);
    return [current.name, ...others].sort(() => Math.random() - 0.5);
  }, [current, pool]);

  const handleChoose = (name: string) => {
    if (!current || selected) return;
    setSelected(name);
    const ok = name === current.name;
    const nextScore = ok ? score + 200 : score;
    if (ok) setScore(nextScore);

    window.setTimeout(() => {
      if (roundIdx + 1 >= targets.length) {
        setFinished(true);
        onFinish(nextScore, nextScore >= 800);
      } else {
        setRoundIdx((r) => r + 1);
        setSelected(null);
      }
    }, 1100);
  };

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center rounded-3xl border border-white/[0.08] bg-white/[0.02]">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }

  if (finished) {
    return (
      <div className="rounded-3xl border border-primary/30 bg-white/[0.02] p-8 text-center">
        <Trophy className="mx-auto h-10 w-10 text-primary" />
        <h3 className="mt-3 font-serif text-2xl font-medium text-foreground">
          Quiz Personnages terminé !
        </h3>
        <p className="mt-1 font-mono text-lg text-primary tabular-nums">{score} pts</p>
        <button
          type="button"
          onClick={() => void loadPool()}
          className="nx-gradient-btn mt-6 inline-flex h-10 items-center gap-2 rounded-full px-6 text-xs font-semibold"
        >
          <RotateCcw className="h-4 w-4" />
          Rejouer
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-primary">
          <Users className="h-4 w-4" />
          Portrait {roundIdx + 1} / {targets.length}
        </span>
        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
          {score} pts
        </span>
      </div>

      {current ? (
        <div className="mt-6 grid items-center gap-6 md:grid-cols-[220px_1fr]">
          <div className="mx-auto aspect-[3/4] w-48 overflow-hidden rounded-3xl border border-white/15 bg-black/40 md:w-full">
            {current.image ? (
              <img
                src={current.image}
                alt="Personnage mystère"
                className="h-full w-full object-cover object-top"
              />
            ) : null}
          </div>

          <div className="space-y-4">
            <div>
              <h3 className="font-serif text-xl font-medium text-foreground">
                Qui est ce personnage ?
              </h3>
              {selected && current.anime ? (
                <p className="mt-1 text-xs text-primary">Animé : {current.anime.title}</p>
              ) : null}
            </div>

            <div className="grid gap-2.5">
              {options.map((opt) => {
                const isCorrect = opt === current.name;
                const isPicked = opt === selected;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={Boolean(selected)}
                    onClick={() => handleChoose(opt)}
                    className={cn(
                      "min-h-[48px] rounded-2xl border px-4 py-2.5 text-left text-sm font-medium transition-colors",
                      !selected
                        ? "border-white/[0.1] bg-white/[0.03] text-foreground hover:border-primary/50 hover:bg-primary/12"
                        : isCorrect
                          ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
                          : isPicked
                            ? "border-rose-400/60 bg-rose-500/20 text-rose-100"
                            : "border-white/[0.06] bg-white/[0.02] text-muted-foreground/50",
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ─── Défi du Jour (Deterministic Daily 5-Question Challenge) ────────────────

export function DailyChallengeGame({
  pool,
  onFinish,
}: {
  pool: Media[];
  onFinish: (score: number, won: boolean) => void;
}) {
  const [dateKey, setDateKey] = useState("2026-01-01");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDateKey(getDailyDateKey());
  }, []);

  const questions = useMemo(() => {
    if (pool.length < 10) return [];
    const seed = getDailyChallengeSeed(dateKey);
    const ordered = seededShuffle(
      pool.filter((m) => m.seasonYear && m.averageScore),
      seed,
    );
    return ordered.slice(0, 5).map((media, idx) => {
      const year = media.seasonYear!;
      if (idx % 2 === 0) {
        const opts = seededShuffle(
          [String(year), String(year - 2), String(year + 1), String(year - 4)],
          seed + idx,
        );
        return {
          media,
          prompt: `En quelle année est sorti « ${titleOf(media)} » ?`,
          answer: String(year),
          options: opts,
        };
      }
      const rival = ordered[idx + 5] ?? ordered[0]!;
      const winner =
        (media.averageScore ?? 0) >= (rival.averageScore ?? 0) ? titleOf(media) : titleOf(rival);
      return {
        media,
        prompt: `Lequel a la meilleure note AniList (${scoreOf(media)} vs ?) ?`,
        answer: winner,
        options: [titleOf(media), titleOf(rival)],
      };
    });
  }, [dateKey, pool]);

  const current = questions[step];
  const done = questions.length > 0 && answers.length >= questions.length;
  const score = answers.filter(Boolean).length;

  const choose = (opt: string) => {
    if (!current || picked) return;
    setPicked(opt);
    const ok = opt === current.answer;
    const nextAnswers = [...answers, ok];
    setAnswers(nextAnswers);

    window.setTimeout(() => {
      setPicked(null);
      if (step + 1 >= questions.length) {
        const finalCorrect = nextAnswers.filter(Boolean).length;
        onFinish(finalCorrect * 250, finalCorrect >= 3);
      } else {
        setStep((s) => s + 1);
      }
    }, 950);
  };

  const handleShare = async () => {
    const text = formatDailyShareText({
      dateKey,
      answers,
      score,
      maxScore: questions.length,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (questions.length === 0) {
    return (
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-8 text-center text-sm text-muted-foreground">
        Chargement du défi du jour…
      </div>
    );
  }

  if (done) {
    return (
      <div className="rounded-3xl border border-primary/30 bg-white/[0.02] p-8 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-primary" />
        <p className="mt-2 font-mono text-xs text-muted-foreground">Défi du {dateKey}</p>
        <h3 className="mt-1 font-serif text-2xl font-medium text-foreground">
          {score} / {questions.length} bonnes réponses
        </h3>
        <div className="mt-4 flex justify-center gap-2 text-2xl" aria-label="Résultat quotidien">
          {answers.map((ok, i) => (
            <span key={i}>{ok ? "🟪" : "⬛"}</span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleShare()}
          className="nx-gradient-btn mt-6 inline-flex h-10 items-center gap-2 rounded-full px-6 text-xs font-semibold"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Grille copiée !" : "Partager ma grille du jour"}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-xs text-primary">
          Défi du {dateKey} · Question {step + 1}/{questions.length}
        </span>
        <div className="flex gap-1">
          {questions.map((_, idx) => (
            <span
              key={idx}
              className={cn(
                "h-2 w-6 rounded-full",
                idx < answers.length
                  ? answers[idx]
                    ? "bg-primary"
                    : "bg-rose-500/60"
                  : idx === step
                    ? "bg-white/60"
                    : "bg-white/10",
              )}
            />
          ))}
        </div>
      </div>

      {current ? (
        <div className="mt-6 space-y-5">
          <div className="flex items-center gap-4">
            {current.media.coverImage.large ? (
              <img
                src={current.media.coverImage.large}
                alt={titleOf(current.media)}
                className="h-24 w-16 shrink-0 rounded-xl object-cover"
              />
            ) : null}
            <h3 className="font-serif text-xl font-medium text-foreground">{current.prompt}</h3>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {current.options.map((opt) => {
              const isCorrect = opt === current.answer;
              const isPicked = opt === picked;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(picked)}
                  onClick={() => choose(opt)}
                  className={cn(
                    "min-h-[50px] rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-colors",
                    !picked
                      ? "border-white/[0.1] bg-white/[0.03] text-foreground hover:border-primary/50 hover:bg-primary/12"
                      : isCorrect
                        ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
                        : isPicked
                          ? "border-rose-400/60 bg-rose-500/20 text-rose-100"
                          : "border-white/[0.06] bg-white/[0.02] text-muted-foreground/50",
                  )}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
