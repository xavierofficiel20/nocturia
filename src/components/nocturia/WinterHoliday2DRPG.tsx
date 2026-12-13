"use client";

import { useState, useEffect } from "react";
import {
  Sparkles,
  Trophy,
  Shield,
  Sword,
  Heart,
  Scroll,
  RotateCcw,
  Play,
  CheckCircle2,
  Award,
  ChevronRight,
  MessageSquare,
} from "lucide-react";
import { addXp } from "@/lib/nocturia-extras";
import confetti from "canvas-confetti";

interface WinterHoliday2DRPGProps {
  onClose?: () => void;
}

interface Quest {
  id: number;
  title: string;
  description: string;
  dialogue: { speaker: string; text: string }[];
  choice: {
    question: string;
    options: { text: string; correct: boolean; rewardText: string }[];
  };
  xpReward: number;
}

const QUESTS: Quest[] = [
  {
    id: 1,
    title: "Chapitre 1 : La Forêt Givrée de l'Hiver",
    description:
      "Vous arrivez dans la forêt enchantée où le froid magique a endormi les esprits des animés.",
    dialogue: [
      {
        speaker: "Kitsune des Neiges",
        text: "Halte là, voyageur ! Le grand givre menace de geler tous les épisodes de Nocturia pour l'éternité.",
      },
      {
        speaker: "Héros Nocturia",
        text: "Je ne laisserai pas faire ! Comment puis-je réchauffer la vallée et briser le sortilège ?",
      },
      {
        speaker: "Kitsune des Neiges",
        text: "Tu dois prouver ta bravoure en répondant à mon énigme ancestrale !",
      },
    ],
    choice: {
      question: "Quel est le secret pour raviver la flamme des fans d'animés en hiver ?",
      options: [
        {
          text: "Regarder des marathons d'animés bien au chaud sous un plaid",
          correct: true,
          rewardText: "La Kitsune sourit et vous confie le Cristal de Saphir !",
        },
        {
          text: "Éteindre tous les écrans et dormir",
          correct: false,
          rewardText: "Le froid s'intensifie... Essayez encore !",
        },
        {
          text: "Manger uniquement des glaçons",
          correct: false,
          rewardText: "Ce n'est pas très réconfortant...",
        },
      ],
    },
    xpReward: 300,
  },
  {
    id: 2,
    title: "Chapitre 2 : Le Sanctuaire du Dragon Céleste",
    description:
      "Le deuxième cristal gardé par le Dragon des Glaces bloque l'accès au portail du Nouvel An.",
    dialogue: [
      {
        speaker: "Dragon Céleste",
        text: "Roar ! Humain insignifiant, pourquoi perturbes-tu mon sommeil glacial ?",
      },
      {
        speaker: "Héros Nocturia",
        text: "Je rassemble les reliques pour célébrer le Nouvel An sur Nocturia et libérer le catalogue !",
      },
      {
        speaker: "Dragon Céleste",
        text: "Si tu survis à mon épreuve de mémoire otaku, je m'inclinerai.",
      },
    ],
    choice: {
      question: "Quel élément caractérise le mieux une grande épopée d'animation réussie ?",
      options: [
        {
          text: "Des émotions intimes, de l'amitié et un dépassement de soi",
          correct: true,
          rewardText: "Le Dragon s'incline et libère le Cristal d'Or !",
        },
        {
          text: "Des personnages qui ne font rien pendant 12 épisodes",
          correct: false,
          rewardText: "Le dragon souffle un air glacial... Mauvaise réponse !",
        },
        {
          text: "Uniquement des effets spéciaux sans scénario",
          correct: false,
          rewardText: "Le dragon baille d'ennui.",
        },
      ],
    },
    xpReward: 500,
  },
  {
    id: 3,
    title: "Chapitre 3 : Le Portail du Solstice de Fin d'Année",
    description:
      "Le portail final brille de mille feux. Le Gardien du Temps attend votre ultime décision.",
    dialogue: [
      {
        speaker: "Gardien du Temps",
        text: "Tu es parvenu jusqu'ici, brave héros. Les deux cristaux brillent dans ton inventaire.",
      },
      {
        speaker: "Héros Nocturia",
        text: "Je suis prêt à ouvrir le portail pour offrir la plus belle fin d'année à toute la communauté !",
      },
      {
        speaker: "Gardien du Temps",
        text: "Prononce le serment final pour activer la magie de Nocturia.",
      },
    ],
    choice: {
      question: "Quel est notre engagement pour l'année à venir sur Nocturia ?",
      options: [
        {
          text: "Continuer à partager notre passion gratuitement, sans pubs et entre passionnés",
          correct: true,
          rewardText: "Le portail s'illumine ! La fête de fin d'année commence !",
        },
        {
          text: "Fermer le site le 31 décembre",
          correct: false,
          rewardText: "Le temps se fige... Ce n'est pas l'esprit !",
        },
        {
          text: "Ne plus jamais regarder d'animés",
          correct: false,
          rewardText: "Le portail refuse de s'ouvrir.",
        },
      ],
    },
    xpReward: 800,
  },
];

export function WinterHoliday2DRPG({ onClose }: WinterHoliday2DRPGProps) {
  const [currentQuestIndex, setCurrentQuestIndex] = useState(0);
  const [gameState, setGameState] = useState<"menu" | "story" | "choice" | "feedback" | "victory">(
    "menu",
  );
  const [dialogueStep, setDialogueStep] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [isCorrect, setIsCorrect] = useState(false);
  const [totalXpEarned, setTotalXpEarned] = useState(0);
  const [heroHp, setHeroHp] = useState(100);

  const quest = QUESTS[currentQuestIndex]!;

  const startAdventure = () => {
    setCurrentQuestIndex(0);
    setDialogueStep(0);
    setTotalXpEarned(0);
    setHeroHp(100);
    setGameState("story");
  };

  const handleNextDialogue = () => {
    if (dialogueStep < quest.dialogue.length - 1) {
      setDialogueStep((s) => s + 1);
    } else {
      setGameState("choice");
    }
  };

  const handleChooseOption = (optIndex: number) => {
    const opt = quest.choice.options[optIndex]!;
    setSelectedOption(optIndex);
    setIsCorrect(opt.correct);
    setFeedbackMessage(opt.rewardText);
    setGameState("feedback");

    if (opt.correct) {
      const earned = quest.xpReward;
      setTotalXpEarned((t) => t + earned);
      addXp(earned);
    } else {
      setHeroHp((h) => Math.max(10, h - 30));
    }
  };

  const handleNextQuest = () => {
    setSelectedOption(null);
    if (currentQuestIndex < QUESTS.length - 1) {
      setCurrentQuestIndex((i) => i + 1);
      setDialogueStep(0);
      setGameState("story");
    } else {
      setGameState("victory");
      confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    }
  };

  return (
    <div className="relative w-full max-w-4xl mx-auto rounded-3xl overflow-hidden bg-slate-950 border border-cyan-500/40 shadow-2xl flex flex-col font-sans">
      {/* Top Header */}
      <div className="flex items-center justify-between p-4 px-6 bg-slate-900/90 border-b border-white/10 text-white">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300">
            <Scroll className="w-5 h-5" />
          </span>
          <div>
            <h3 className="font-serif text-lg font-bold text-white">
              Nocturia RPG : La Légende du Solstice
            </h3>
            <span className="text-xs text-cyan-300">Quête 2D Narrative & Aventure</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-red-500/25 border border-red-500/45 text-red-300 text-xs font-bold">
            <Heart className="w-3.5 h-3.5 fill-current" /> PV : {heroHp}%
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-pink-500/25 border border-pink-500/45 text-pink-300 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" /> XP : {totalXpEarned}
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

      {/* Main Screen Content */}
      <div className="relative min-h-[460px] p-6 sm:p-8 flex flex-col justify-between bg-gradient-to-b from-slate-900 via-slate-950 to-indigo-950/70">
        {gameState === "menu" && (
          <div className="my-auto text-center space-y-4 max-w-lg mx-auto py-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold text-xs">
              <Sparkles className="w-4 h-4" /> Événement Narratif 2D · Fêtes de Fin d'Année
            </div>
            <h2 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-white to-pink-400">
              Le Sauvetage du Solstice d'Hiver
            </h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              Lancez-vous dans une véritable aventure RPG en 2D ! Suivez l'histoire, discutez avec
              les gardiens des mondes animés, résolvez des choix cornéliens et gagnez de l'XP pour
              devenir le Héros Suprême de Nocturia.
            </p>
            <div className="pt-4">
              <button
                onClick={startAdventure}
                className="px-8 py-4 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black shadow-lg shadow-cyan-500/30 transition-all inline-flex items-center gap-2.5 text-base"
              >
                <Play className="w-5 h-5 fill-current" /> Commencer l'Aventure
              </button>
            </div>
          </div>
        )}

        {gameState === "story" && (
          <div className="my-auto space-y-6">
            <div className="text-center">
              <span className="text-xs uppercase tracking-widest font-mono text-cyan-400 font-semibold">
                {quest.title}
              </span>
              <p className="text-xs text-slate-400 mt-1">{quest.description}</p>
            </div>

            {/* Dialogue Box */}
            <div className="max-w-2xl mx-auto rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-6 shadow-xl backdrop-blur-md relative">
              <div className="absolute -top-3 left-6 px-3 py-1 rounded-full bg-cyan-500 text-slate-950 font-black text-xs uppercase tracking-wider">
                {quest.dialogue[dialogueStep]?.speaker}
              </div>
              <p className="text-white text-base sm:text-lg mt-2 leading-relaxed">
                "{quest.dialogue[dialogueStep]?.text}"
              </p>
              <div className="mt-6 flex justify-end">
                <button
                  onClick={handleNextDialogue}
                  className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-all flex items-center gap-2 shadow-md shadow-cyan-500/20"
                >
                  Continuer <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {gameState === "choice" && (
          <div className="my-auto space-y-6 max-w-2xl mx-auto w-full">
            <div className="text-center">
              <span className="text-xs uppercase tracking-widest font-mono text-pink-400 font-semibold">
                Épreuve du Chapitre {currentQuestIndex + 1}
              </span>
              <h3 className="text-xl font-bold text-white mt-1">{quest.choice.question}</h3>
            </div>

            <div className="grid gap-3">
              {quest.choice.options.map((opt, idx) => (
                <button
                  key={idx}
                  onClick={() => handleChooseOption(idx)}
                  className="w-full text-left p-4 rounded-2xl border border-white/10 bg-slate-900/80 hover:border-cyan-500/50 hover:bg-slate-800/90 text-slate-200 text-sm font-medium transition-all flex items-center justify-between group"
                >
                  <span>{opt.text}</span>
                  <ChevronRight className="w-4 h-4 text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))}
            </div>
          </div>
        )}

        {gameState === "feedback" && (
          <div className="my-auto text-center space-y-6 max-w-lg mx-auto py-6">
            <div
              className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border ${
                isCorrect
                  ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-400"
                  : "bg-red-500/20 border-red-500/50 text-red-400"
              }`}
            >
              {isCorrect ? <CheckCircle2 className="w-8 h-8" /> : <Shield className="w-8 h-8" />}
            </div>

            <h3 className="text-2xl font-bold text-white">
              {isCorrect ? "✨ Victoire !" : "❄️ Échec de l'Épreuve"}
            </h3>
            <p className="text-slate-300 text-sm leading-relaxed">{feedbackMessage}</p>

            {isCorrect && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-pink-500/20 border border-pink-500/40 text-pink-300 font-bold text-sm">
                <Sparkles className="w-4 h-4" /> +{quest.xpReward} XP Gagnés !
              </div>
            )}

            <div className="pt-2">
              {isCorrect ? (
                <button
                  onClick={handleNextQuest}
                  className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-sm shadow-lg shadow-cyan-500/30 transition-all inline-flex items-center gap-2"
                >
                  Chapitre Suivant <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => setGameState("choice")}
                  className="px-8 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition-all inline-flex items-center gap-2"
                >
                  Réessayer le Choix
                </button>
              )}
            </div>
          </div>
        )}

        {gameState === "victory" && (
          <div className="my-auto text-center space-y-6 max-w-lg mx-auto py-6">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-cyan-500/20 to-pink-500/20 border border-cyan-500/50 flex items-center justify-center mx-auto text-amber-400 shadow-xl">
              <Trophy className="w-10 h-10 animate-bounce" />
            </div>

            <h2 className="text-3xl font-black text-white">🌟 Quête du Solstice Accomplie !</h2>
            <p className="text-slate-300 text-sm leading-relaxed">
              Félicitations, Héros ! Vous avez unifié les royaumes de l'animation pour les fêtes de
              fin d'année et accumulé un total de{" "}
              <span className="text-pink-400 font-bold">{totalXpEarned} XP</span> !
            </p>

            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                onClick={startAdventure}
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-xs shadow-lg shadow-cyan-500/30 transition-all inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Rejouer l'Aventure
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

        {/* Footer Quest Progress */}
        <div className="flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-4 mt-4">
          <span>Progression : Chapitre {Math.min(3, currentQuestIndex + 1)} sur 3</span>
          <span>Nocturia Winter Fest 2026</span>
        </div>
      </div>
    </div>
  );
}
