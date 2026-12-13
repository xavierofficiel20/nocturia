"use client";

import { useState, useEffect } from "react";
import {
  Sparkles,
  Trophy,
  RotateCcw,
  Play,
  Flame,
  Brain,
  KeyRound,
  Film,
  ChevronRight,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { addXp } from "@/lib/nocturia-extras";
import confetti from "canvas-confetti";

interface ChristmasHardcoreTripleGamesProps {
  onClose?: () => void;
}

interface ApiAnime {
  id: number;
  title: string;
  synopsis: string;
  genres: string[];
  score: number | null;
  studio: string;
}

export function ChristmasHardcoreTripleGames({ onClose }: ChristmasHardcoreTripleGamesProps) {
  const [loading, setLoading] = useState(true);
  const [animePool, setAnimePool] = useState<ApiAnime[]>([]);
  const [selectedSubGame, setSelectedSubGame] = useState<"menu" | "trivia" | "cipher" | "blind">(
    "menu",
  );

  const [score, setScore] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [gameWon, setGameWon] = useState(false);

  // Active game questions generated dynamically from API
  const [activeQuestions, setActiveQuestions] = useState<
    { question: string; options: string[]; correctIndex: number; hint: string }[]
  >([]);

  useEffect(() => {
    async function fetchApiData() {
      try {
        const res = await fetch("https://graphql.anilist.co", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: `
              query {
                Page(page: 1, perPage: 30) {
                  media(type: ANIME, sort: [POPULARITY_DESC, SCORE_DESC], isAdult: false) {
                    id
                    title { romaji english }
                    description(asHtml: false)
                    genres
                    averageScore
                    studios(isMain: true) { nodes { name } }
                  }
                }
              }
            `,
          }),
        });
        const json = await res.json();
        const mediaList = (json?.data?.Page?.media ?? []) as Record<string, unknown>[];
        const parsed: ApiAnime[] = mediaList.map((m) => {
          const titleObj = m["title"] as Record<string, string> | undefined;
          const studiosObj = m["studios"] as Record<string, Record<string, string>[]> | undefined;
          return {
            id: Number(m["id"]) || 1,
            title: titleObj?.["english"] ?? titleObj?.["romaji"] ?? "Anime Inconnu",
            synopsis:
              typeof m["description"] === "string"
                ? m["description"].replace(/<[^>]*>?/gm, "").slice(0, 180) + "..."
                : "Aucun synopsis.",
            genres: (m["genres"] as string[] | undefined) ?? [],
            score: typeof m["averageScore"] === "number" ? m["averageScore"] : null,
            studio: studiosObj?.["nodes"]?.[0]?.["name"] ?? "Studio Inconnu",
          };
        });
        setAnimePool(parsed);
      } catch (err) {
        console.warn("[ChristmasGames] Impossible de charger l'API AniList:", err);
      } finally {
        setLoading(false);
      }
    }
    void fetchApiData();
  }, []);

  const startTrivia = () => {
    if (animePool.length < 4) return;
    const shuffled = [...animePool].sort(() => 0.5 - Math.random());
    const generated = shuffled.slice(0, 5).map((anime, idx, arr) => {
      const wrongOpts = arr
        .filter((a) => a.id !== anime.id)
        .sort(() => 0.5 - Math.random())
        .slice(0, 3)
        .map((a) => a.title);
      const options = [...wrongOpts, anime.title].sort(() => 0.5 - Math.random());
      const correctIndex = options.indexOf(anime.title);
      return {
        question: `Quel animé produit par "${anime.studio}" possède le synopsis : "${anime.synopsis}" ?`,
        options,
        correctIndex,
        hint: `Genres associés : ${anime.genres.join(", ")}`,
      };
    });

    setActiveQuestions(generated);
    setSelectedSubGame("trivia");
    setScore(0);
    setCurrentIndex(0);
    setSelectedOpt(null);
    setIsAnswered(false);
    setGameWon(false);
  };

  const startCipher = () => {
    if (animePool.length < 4) return;
    const shuffled = [...animePool].sort(() => 0.5 - Math.random());
    const generated = shuffled.slice(0, 5).map((anime, idx, arr) => {
      const wrongOpts = arr
        .filter((a) => a.id !== anime.id)
        .sort(() => 0.5 - Math.random())
        .slice(0, 3)
        .map((a) => a.title);
      const options = [...wrongOpts, anime.title].sort(() => 0.5 - Math.random());
      const correctIndex = options.indexOf(anime.title);
      return {
        question: `Déchiffrez le titre de cet animé dont la note moyenne est ${anime.score ? anime.score / 10 + "/10" : "N/A"} :`,
        options,
        correctIndex,
        hint: `Studio : ${anime.studio} · Genres : ${anime.genres.slice(0, 2).join(", ")}`,
      };
    });

    setActiveQuestions(generated);
    setSelectedSubGame("cipher");
    setScore(0);
    setCurrentIndex(0);
    setSelectedOpt(null);
    setIsAnswered(false);
    setGameWon(false);
  };

  const startBlind = () => {
    if (animePool.length < 4) return;
    const shuffled = [...animePool].sort(() => 0.5 - Math.random());
    const generated = shuffled.slice(0, 5).map((anime, idx, arr) => {
      const wrongOpts = arr
        .filter((a) => a.id !== anime.id)
        .sort(() => 0.5 - Math.random())
        .slice(0, 3)
        .map((a) => a.title);
      const options = [...wrongOpts, anime.title].sort(() => 0.5 - Math.random());
      const correctIndex = options.indexOf(anime.title);
      return {
        question: `Blind Test Extrait API : Quel est cet œuvre du studio ${anime.studio} ?`,
        options,
        correctIndex,
        hint: `Extrait thématique : "${anime.synopsis.slice(0, 90)}..."`,
      };
    });

    setActiveQuestions(generated);
    setSelectedSubGame("blind");
    setScore(0);
    setCurrentIndex(0);
    setSelectedOpt(null);
    setIsAnswered(false);
    setGameWon(false);
  };

  const handleAnswer = (idx: number) => {
    if (isAnswered) return;
    setSelectedOpt(idx);
    setIsAnswered(true);
    const q = activeQuestions[currentIndex];
    if (q && idx === q.correctIndex) {
      setScore((s) => {
        const next = s + 300;
        addXp(300);
        return next;
      });
    }
  };

  const handleNext = () => {
    if (currentIndex < activeQuestions.length - 1) {
      setCurrentIndex((i) => i + 1);
      setSelectedOpt(null);
      setIsAnswered(false);
    } else {
      setGameWon(true);
      confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    }
  };

  return (
    <div className="relative w-full max-w-4xl mx-auto rounded-3xl overflow-hidden bg-slate-950 border border-red-500/40 shadow-2xl flex flex-col font-sans">
      {/* Top Header */}
      <div className="flex items-center justify-between p-4 px-6 bg-slate-900/90 border-b border-white/10 text-white">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-500/20 border border-red-500/40 text-red-300">
            <Flame className="w-5 h-5" />
          </span>
          <div>
            <h3 className="font-serif text-lg font-bold text-white">
              Nocturia Noël : 3 Jeux API Aléatoires
            </h3>
            <span className="text-xs text-red-300">Généré en direct via l'API AniList</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
            <Trophy className="w-3.5 h-3.5" /> Score : {score}
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all"
            >
              Fermer
            </button>
          )}
        </div>
      </div>

      {/* Content Area */}
      <div className="relative min-h-[480px] p-6 sm:p-8 flex flex-col justify-between bg-gradient-to-b from-slate-900 via-slate-950 to-rose-950/40">
        {loading ? (
          <div className="my-auto text-center space-y-4 py-16">
            <Loader2 className="w-10 h-10 animate-spin text-red-400 mx-auto" />
            <p className="text-xs text-slate-400">Chargement des données aléatoires de l'API...</p>
          </div>
        ) : selectedSubGame === "menu" ? (
          <div className="my-auto text-center space-y-6 max-w-2xl mx-auto py-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 font-bold text-xs">
              🎄 3 Jeux Hardcore · Données Dynamiques API
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-red-400 via-amber-200 to-pink-400">
              Trilogie de Noël Otaku Aléatoire
            </h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              Ces 3 jeux génèrent des questions, des indices et des blind tests entièrement
              aléatoires à partir de la base de données AniList en temps réel. Aucun défi ne se
              ressemble !
            </p>

            <div className="grid sm:grid-cols-3 gap-4 pt-4">
              <button
                onClick={startTrivia}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900 hover:border-red-500/50 hover:bg-slate-800 text-left transition-all flex flex-col justify-between group"
              >
                <div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-500/20 text-red-300 mb-3">
                    <Brain className="w-5 h-5" />
                  </span>
                  <h4 className="font-bold text-white text-base">1. Quiz Synopsis API</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Devinez l'animé par son synopsis en direct.
                  </p>
                </div>
                <span className="mt-4 text-xs font-bold text-red-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Lancer <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                onClick={startCipher}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900 hover:border-amber-500/50 hover:bg-slate-800 text-left transition-all flex flex-col justify-between group"
              >
                <div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-500/20 text-amber-300 mb-3">
                    <KeyRound className="w-5 h-5" />
                  </span>
                  <h4 className="font-bold text-white text-base">2. Défi Studio & Notes</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Retrouvez l'œuvre via le studio et le score.
                  </p>
                </div>
                <span className="mt-4 text-xs font-bold text-amber-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Lancer <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                onClick={startBlind}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900 hover:border-pink-500/50 hover:bg-slate-800 text-left transition-all flex flex-col justify-between group"
              >
                <div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink-500/20 text-pink-300 mb-3">
                    <Film className="w-5 h-5" />
                  </span>
                  <h4 className="font-bold text-white text-base">3. Blind Test Extrait API</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Extraits thématiques générés aléatoirement.
                  </p>
                </div>
                <span className="mt-4 text-xs font-bold text-pink-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Lancer <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>
        ) : !gameWon ? (
          <div className="my-auto space-y-6 max-w-2xl mx-auto w-full">
            <div className="text-center">
              <span className="text-xs uppercase tracking-widest font-mono text-red-400 font-semibold">
                Défi Actif ({currentIndex + 1}/{activeQuestions.length})
              </span>
              <h3 className="text-xl font-bold text-white mt-2">
                {activeQuestions[currentIndex]?.question}
              </h3>
              <p className="text-xs text-amber-300 mt-1 italic">
                {activeQuestions[currentIndex]?.hint}
              </p>
            </div>

            <div className="grid gap-3">
              {activeQuestions[currentIndex]?.options.map((opt, idx) => {
                const isSelected = selectedOpt === idx;
                const isCorrectOpt = idx === activeQuestions[currentIndex]?.correctIndex;
                let btnStyle = "border-white/10 bg-slate-900/80 text-slate-200";
                if (isAnswered) {
                  if (isCorrectOpt)
                    btnStyle = "border-emerald-500/60 bg-emerald-500/20 text-emerald-200 font-bold";
                  else if (isSelected) btnStyle = "border-red-500/60 bg-red-500/20 text-red-200";
                }
                return (
                  <button
                    key={idx}
                    disabled={isAnswered}
                    onClick={() => handleAnswer(idx)}
                    className={`w-full text-left p-4 rounded-2xl border text-sm transition-all flex items-center justify-between ${btnStyle}`}
                  >
                    <span>{opt}</span>
                    {isAnswered && isCorrectOpt && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {isAnswered && (
              <div className="pt-4 text-center">
                <button
                  onClick={handleNext}
                  className="px-8 py-3 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-400 hover:to-rose-500 text-white font-bold text-xs shadow-lg shadow-red-500/30 transition-all inline-flex items-center gap-2"
                >
                  Question Suivante <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="my-auto text-center space-y-6 max-w-lg mx-auto py-6">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-red-500/20 to-amber-500/20 border border-red-500/50 flex items-center justify-center mx-auto text-amber-400 shadow-xl">
              <Trophy className="w-10 h-10 animate-bounce" />
            </div>

            <h2 className="text-3xl font-black text-white">🎄 Défi Aléatoire Validé !</h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              Score total : <span className="text-amber-400 font-bold text-lg">{score} points</span>
              . Vos XP ont été crédités avec succès sur votre profil !
            </p>

            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                onClick={() => setSelectedSubGame("menu")}
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-400 hover:to-rose-500 text-white font-bold text-xs shadow-lg shadow-red-500/30 transition-all inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Essayer un autre Jeu
              </button>
              {onClose && (
                <button
                  onClick={onClose}
                  className="px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-all"
                >
                  Quitter
                </button>
              )}
            </div>
          </div>
        )}

        {/* Footer info */}
        <div className="flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-4 mt-4">
          <span>Nocturia Hardcore Christmas Edition (API Live)</span>
          <button
            onClick={() => setSelectedSubGame("menu")}
            className="text-red-400 hover:underline font-semibold"
          >
            Retour au Menu
          </button>
        </div>
      </div>
    </div>
  );
}
