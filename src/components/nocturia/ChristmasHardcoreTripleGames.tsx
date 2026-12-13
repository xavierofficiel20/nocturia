"use client";

import { useState, useEffect } from "react";
import {
  Sparkles,
  Trophy,
  RotateCcw,
  Play,
  Flame,
  HelpCircle,
  Film,
  Brain,
  KeyRound,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";
import { addXp } from "@/lib/nocturia-extras";
import confetti from "canvas-confetti";

interface ChristmasHardcoreTripleGamesProps {
  onClose?: () => void;
}

interface TriviaQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const HARDCORE_TRIVIA: TriviaQuestion[] = [
  {
    question:
      "Dans quel animé le protagoniste se nomme-t-il Subaru Natsuki et subit-il la 'Mort par Boucle' ?",
    options: [
      "Sword Art Online",
      "Re:Zero - Starting Life in Another World",
      "Steins;Gate",
      "Konosuba",
    ],
    correctIndex: 1,
    explanation: "Subaru subit de multiples souffrances temporelles dans Re:Zero.",
  },
  {
    question: "Quel studio d'animation a produit le chef-d'œuvre violet 'Violet Evergarden' ?",
    options: ["Ufotable", "MAPPA", "Kyoto Animation", "Wit Studio"],
    correctIndex: 2,
    explanation:
      "Kyoto Animation est réputé pour la beauté visuelle bouleversante de Violet Evergarden.",
  },
  {
    question:
      "Quelle est la date exacte de la Grande Chute (The Rumbling) dans L'Attaque des Titans ?",
    options: ["An 854", "An 845", "An 850", "An 860"],
    correctIndex: 0,
    explanation: "Le grand piétinement commence en l'an 854 du calendrier Eldien.",
  },
  {
    question:
      "Quel est le véritable nom du Shinigami dans Death Note avant qu'il ne perde son carnet ?",
    options: ["Ryuk", "Rem", "Gelus", "Sidoh"],
    correctIndex: 0,
    explanation: "Ryuk est le dieu de la mort qui laisse tomber son Death Note sur Terre.",
  },
];

const HARDCORE_EMOJI_PUZZLES = [
  {
    emoji: "⚔️🧣🕊️",
    title: "L'Attaque des Titans",
    hint: "Le combat contre les Titans et la liberté.",
  },
  {
    emoji: "🧙‍♂️💍🌋",
    title: "Frieren",
    hint: "Un voyage elfique nostalgique après la défaite du Roi Demon.",
  },
  {
    emoji: "🍎📓📝",
    title: "Death Note",
    hint: "Un carnet maudit et un duel d'intelligence légendaire.",
  },
  {
    emoji: "🧪⚡️🤖",
    title: "Fullmetal Alchemist",
    hint: "L'alchimie, l'équivalence d'échange et la quête de la pierre philosophale.",
  },
];

const HARDCORE_TRAILERS = [
  {
    title: "Demon Slayer : Le Train de l'Infini",
    options: ["Demon Slayer", "Jujutsu Kaisen", "Chainsaw Man", "Bleach"],
    correct: 0,
    hint: "Akaza et Kyojuro Rengoku s'affrontent dans un train à vapeur mystique.",
  },
  {
    title: "Steins;Gate",
    options: ["Steins;Gate", "Erased", "Tokyo Revengers", "Summer Time Rendering"],
    correct: 0,
    hint: "Un four à micro-ondes transformé en machine à voyager dans le temps par un mad scientist.",
  },
];

export function ChristmasHardcoreTripleGames({ onClose }: ChristmasHardcoreTripleGamesProps) {
  const [selectedSubGame, setSelectedSubGame] = useState<"menu" | "trivia" | "emoji" | "trailer">(
    "menu",
  );
  const [score, setScore] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false);

  const startTrivia = () => {
    setSelectedSubGame("trivia");
    setScore(0);
    setCurrentIndex(0);
    setSelectedOpt(null);
    setIsAnswered(false);
    setGameOver(false);
    setGameWon(false);
  };

  const startEmoji = () => {
    setSelectedSubGame("emoji");
    setScore(0);
    setCurrentIndex(0);
    setSelectedOpt(null);
    setIsAnswered(false);
    setGameOver(false);
    setGameWon(false);
  };

  const startTrailer = () => {
    setSelectedSubGame("trailer");
    setScore(0);
    setCurrentIndex(0);
    setSelectedOpt(null);
    setIsAnswered(false);
    setGameOver(false);
    setGameWon(false);
  };

  const handleAnswerTrivia = (idx: number) => {
    if (isAnswered) return;
    setSelectedOpt(idx);
    setIsAnswered(true);
    const q = HARDCORE_TRIVIA[currentIndex];
    if (q && idx === q.correctIndex) {
      setScore((s) => s + 250);
      addXp(250);
    }
  };

  const handleNextTrivia = () => {
    if (currentIndex < HARDCORE_TRIVIA.length - 1) {
      setCurrentIndex((i) => i + 1);
      setSelectedOpt(null);
      setIsAnswered(false);
    } else {
      setGameWon(true);
      confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 } });
    }
  };

  const handleAnswerEmoji = (guessedTitle: string) => {
    if (isAnswered) return;
    setIsAnswered(true);
    const p = HARDCORE_EMOJI_PUZZLES[currentIndex];
    if (p && guessedTitle === p.title) {
      setScore((s) => s + 300);
      addXp(300);
    }
  };

  const handleNextEmoji = () => {
    if (currentIndex < HARDCORE_EMOJI_PUZZLES.length - 1) {
      setCurrentIndex((i) => i + 1);
      setIsAnswered(false);
    } else {
      setGameWon(true);
      confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 } });
    }
  };

  const handleAnswerTrailer = (optIdx: number) => {
    if (isAnswered) return;
    setSelectedOpt(optIdx);
    setIsAnswered(true);
    const t = HARDCORE_TRAILERS[currentIndex];
    if (t && optIdx === t.correct) {
      setScore((s) => s + 400);
      addXp(400);
    }
  };

  const handleNextTrailer = () => {
    if (currentIndex < HARDCORE_TRAILERS.length - 1) {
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
              Nocturia Noël : 3 Jeux Hardcore
            </h3>
            <span className="text-xs text-red-300">Événement Spécial Fêtes · Très Difficile</span>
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
        {selectedSubGame === "menu" && (
          <div className="my-auto text-center space-y-6 max-w-2xl mx-auto py-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 font-bold text-xs">
              🎄 Trilogy Hardcore de Noël · 3 Défis Suprêmes
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-red-400 via-amber-200 to-pink-400">
              Êtes-vous un Otaku d'Élite pour Noël ?
            </h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              Choisissez l'un de nos 3 jeux extrêmement exigeants réservés aux plus grands
              connaisseurs d'animés. Gagnez un maximum de points et d'XP !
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
                  <h4 className="font-bold text-white text-base">1. Quiz Hardcore</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Questions pointues sur les détails cachés.
                  </p>
                </div>
                <span className="mt-4 text-xs font-bold text-red-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Lancer <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                onClick={startEmoji}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900 hover:border-amber-500/50 hover:bg-slate-800 text-left transition-all flex flex-col justify-between group"
              >
                <div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-500/20 text-amber-300 mb-3">
                    <KeyRound className="w-5 h-5" />
                  </span>
                  <h4 className="font-bold text-white text-base">2. Cipher Emojis</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Devinez l'animé par les symboles d'hiver.
                  </p>
                </div>
                <span className="mt-4 text-xs font-bold text-amber-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Lancer <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                onClick={startTrailer}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900 hover:border-pink-500/50 hover:bg-slate-800 text-left transition-all flex flex-col justify-between group"
              >
                <div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink-500/20 text-pink-300 mb-3">
                    <Film className="w-5 h-5" />
                  </span>
                  <h4 className="font-bold text-white text-base">3. Blind Test Extrait</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Reconnaître l'œuvre à partir des indices.
                  </p>
                </div>
                <span className="mt-4 text-xs font-bold text-pink-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Lancer <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>
        )}

        {selectedSubGame === "trivia" && !gameWon && (
          <div className="my-auto space-y-6 max-w-2xl mx-auto w-full">
            <div className="text-center">
              <span className="text-xs uppercase tracking-widest font-mono text-red-400 font-semibold">
                Défi 1 sur 3 · Quiz Hardcore ({currentIndex + 1}/{HARDCORE_TRIVIA.length})
              </span>
              <h3 className="text-xl font-bold text-white mt-2">
                {HARDCORE_TRIVIA[currentIndex]?.question}
              </h3>
            </div>

            <div className="grid gap-3">
              {HARDCORE_TRIVIA[currentIndex]?.options.map((opt, idx) => {
                const isSelected = selectedOpt === idx;
                const isCorrectOpt = idx === HARDCORE_TRIVIA[currentIndex]?.correctIndex;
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
                    onClick={() => handleAnswerTrivia(idx)}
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
              <div className="pt-4 text-center space-y-4">
                <p className="text-xs text-slate-300 italic">
                  {HARDCORE_TRIVIA[currentIndex]?.explanation}
                </p>
                <button
                  onClick={handleNextTrivia}
                  className="px-8 py-3 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-400 hover:to-rose-500 text-white font-bold text-xs shadow-lg shadow-red-500/30 transition-all inline-flex items-center gap-2"
                >
                  Question Suivante <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {selectedSubGame === "emoji" && !gameWon && (
          <div className="my-auto space-y-6 max-w-2xl mx-auto w-full text-center">
            <span className="text-xs uppercase tracking-widest font-mono text-amber-400 font-semibold">
              Défi 2 sur 3 · Cipher Emojis ({currentIndex + 1}/{HARDCORE_EMOJI_PUZZLES.length})
            </span>
            <div className="p-6 rounded-3xl bg-slate-900/90 border border-amber-500/30 text-5xl tracking-widest my-4">
              {HARDCORE_EMOJI_PUZZLES[currentIndex]?.emoji}
            </div>
            <p className="text-xs text-slate-400 italic">
              Indice : {HARDCORE_EMOJI_PUZZLES[currentIndex]?.hint}
            </p>

            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              {HARDCORE_EMOJI_PUZZLES.map((puzzle, idx) => {
                const isCorrect = puzzle.title === HARDCORE_EMOJI_PUZZLES[currentIndex]?.title;
                return (
                  <button
                    key={idx}
                    disabled={isAnswered}
                    onClick={() => handleAnswerEmoji(puzzle.title)}
                    className={`p-4 rounded-2xl border text-sm font-semibold transition-all ${
                      isAnswered
                        ? isCorrect
                          ? "border-emerald-500 bg-emerald-500/20 text-emerald-200"
                          : "border-slate-800 bg-slate-900/40 text-slate-500 opacity-50"
                        : "border-white/10 bg-slate-900 text-slate-200 hover:border-amber-500/50"
                    }`}
                  >
                    {puzzle.title}
                  </button>
                );
              })}
            </div>

            {isAnswered && (
              <div className="pt-4">
                <button
                  onClick={handleNextEmoji}
                  className="px-8 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/30 transition-all inline-flex items-center gap-2"
                >
                  Suivant <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {selectedSubGame === "trailer" && !gameWon && (
          <div className="my-auto space-y-6 max-w-2xl mx-auto w-full">
            <div className="text-center">
              <span className="text-xs uppercase tracking-widest font-mono text-pink-400 font-semibold">
                Défi 3 sur 3 · Blind Test Extrait ({currentIndex + 1}/{HARDCORE_TRAILERS.length})
              </span>
              <p className="text-sm text-slate-300 mt-2 p-4 rounded-2xl bg-slate-900 border border-pink-500/30 italic">
                "{HARDCORE_TRAILERS[currentIndex]?.hint}"
              </p>
            </div>

            <div className="grid gap-3">
              {HARDCORE_TRAILERS[currentIndex]?.options.map((opt, idx) => {
                const isSelected = selectedOpt === idx;
                const isCorrectOpt = idx === HARDCORE_TRAILERS[currentIndex]?.correct;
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
                    onClick={() => handleAnswerTrailer(idx)}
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
                  onClick={handleNextTrailer}
                  className="px-8 py-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-400 hover:to-rose-500 text-white font-bold text-xs shadow-lg shadow-pink-500/30 transition-all inline-flex items-center gap-2"
                >
                  Continuer <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {gameWon && (
          <div className="my-auto text-center space-y-6 max-w-lg mx-auto py-6">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-red-500/20 to-amber-500/20 border border-red-500/50 flex items-center justify-center mx-auto text-amber-400 shadow-xl">
              <Trophy className="w-10 h-10 animate-bounce" />
            </div>

            <h2 className="text-3xl font-black text-white">🎄 Trilogie de Noël Validée !</h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              Score total exceptionnel :{" "}
              <span className="text-amber-400 font-bold text-lg">{score} points</span>. Vous avez
              prouvé votre maîtrise absolue de l'animation !
            </p>

            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                onClick={() => setSelectedSubGame("menu")}
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-400 hover:to-rose-500 text-white font-bold text-xs shadow-lg shadow-red-500/30 transition-all inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Choisir un autre Jeu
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
          <span>Nocturia Hardcore Christmas Edition</span>
          <button
            onClick={() => setSelectedSubGame("menu")}
            className="text-red-400 hover:underline font-semibold"
          >
            Retour au Menu des 3 Jeux
          </button>
        </div>
      </div>
    </div>
  );
}
