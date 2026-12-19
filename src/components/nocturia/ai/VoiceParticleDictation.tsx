import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, Mic, Square, X } from "lucide-react";
import {
  buildAsciiSoundMountain,
  formatVoiceElapsed,
  scrambleRevealingWord,
} from "@/lib/ai-orb-math";
import { useThemePreferences } from "@/lib/theme";

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0?: { transcript?: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

interface VoiceParticleDictationProps {
  onCommit: (transcript: string) => void;
  onCancel: () => void;
}

type VoicePhase = "listening" | "tidying" | "ready";

const SPARK_GLYPHS = ["+", "*", ":", ".", ";", "#", "%"];

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as Record<string, unknown>;
  const ctor = win["SpeechRecognition"] ?? win["webkitSpeechRecognition"];
  return typeof ctor === "function" ? (ctor as SpeechRecognitionCtor) : null;
}

export function VoiceParticleDictation({ onCommit, onCancel }: VoiceParticleDictationProps) {
  const { preferences } = useThemePreferences();
  const reducedMotion = preferences.reducedMotion === true;

  const [phase, setPhase] = useState<VoicePhase>("listening");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [asciiLines, setAsciiLines] = useState<string[]>(() =>
    buildAsciiSoundMountain({ columns: 44, rows: 6, level: 0.35, phase: 0 }),
  );
  const [scrambleTick, setScrambleTick] = useState(0);
  const [sparks, setSparks] = useState<
    Array<{ id: number; glyph: string; xPct: number; delayMs: number }>
  >([]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqBinsRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const phaseRef = useRef<VoicePhase>("listening");
  const finalTextRef = useRef("");
  const interimTextRef = useRef("");
  const sparkIdRef = useRef(0);

  phaseRef.current = phase;
  finalTextRef.current = finalText;
  interimTextRef.current = interimText;

  const stopHardware = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) track.stop();
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    freqBinsRef.current = null;
  }, []);

  // Démarrage micro (Web Audio AnalyserNode + Web Speech API fr-FR, repli visuel doux si bloqué)
  useEffect(() => {
    let active = true;

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.lang = "fr-FR";
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          if (!active) return;
          let committed = finalTextRef.current;
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const res = event.results[i];
            const piece = res?.[0]?.transcript?.trim() ?? "";
            if (!piece) continue;
            if (res?.isFinal) {
              committed = committed ? `${committed} ${piece}` : piece;
            } else {
              interim = interim ? `${interim} ${piece}` : piece;
            }
          }
          setFinalText(committed);
          setInterimText(interim);
          if (interim) {
            const nextSparks = Array.from({ length: 4 }, (_, idx) => {
              sparkIdRef.current += 1;
              return {
                id: sparkIdRef.current,
                glyph: SPARK_GLYPHS[(sparkIdRef.current + idx) % SPARK_GLYPHS.length] ?? "*",
                xPct: 24 + ((sparkIdRef.current * 17 + idx * 19) % 52),
                delayMs: idx * 45,
              };
            });
            setSparks(nextSparks);
          }
        };
        rec.onerror = (ev) => {
          if (!active) return;
          if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
            setStatusHint("Accès micro refusé — tu peux toujours écrire ci-dessous.");
          }
        };
        rec.onend = () => {
          if (active && phaseRef.current === "listening") {
            try {
              rec.start();
            } catch {
              /* ignore */
            }
          }
        };
        recognitionRef.current = rec;
        rec.start();
      } catch {
        setStatusHint("Dictée vocale en mode aperçu sur ce navigateur.");
      }
    } else {
      setStatusHint("Reconnaissance vocale non supportée sur ce navigateur.");
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          if (!active) {
            for (const track of stream.getTracks()) track.stop();
            return;
          }
          mediaStreamRef.current = stream;
          const AudioCtx = window.AudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          freqBinsRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        })
        .catch(() => {
          /* repli organique sans bloquer l'interface */
        });
    }

    return () => {
      active = false;
      stopHardware();
    };
  }, [stopHardware]);

  // Compteur de durée en secondes (0:00)
  useEffect(() => {
    if (phase !== "listening") return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Animation de la montagne ASCII sonore + scintillement des mots en cours
  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;
    const t0 = performance.now();

    const frame = (now: number) => {
      const interval = reducedMotion ? 240 : 65;
      if (now - lastDraw >= interval) {
        lastDraw = now;
        const elapsed = (now - t0) / 1000;
        let level = 0.24 + 0.18 * Math.sin(elapsed * 2.8) + 0.1 * Math.cos(elapsed * 5.2);
        let spectrum: number[] | undefined;

        const analyser = analyserRef.current;
        const bins = freqBinsRef.current;
        if (analyser && bins && phaseRef.current === "listening") {
          analyser.getByteFrequencyData(bins);
          let sum = 0;
          const normalized: number[] = [];
          for (let i = 0; i < bins.length; i += 1) {
            const v = (bins[i] ?? 0) / 255;
            sum += v;
            normalized.push(v);
          }
          const avg = sum / Math.max(1, bins.length);
          level = Math.max(0.14, Math.min(1, avg * 2.15 + 0.08));
          spectrum = normalized;
        } else if (phaseRef.current === "tidying") {
          level = 0.16;
        }

        setAsciiLines(
          buildAsciiSoundMountain({
            columns: 44,
            rows: 6,
            level,
            phase: elapsed,
            ...(spectrum ? { spectrum } : {}),
          }),
        );
        setScrambleTick((t) => (t + 1) % 60);
      }
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  const handleFinish = useCallback(() => {
    if (phase === "tidying") return;
    stopHardware();
    const raw = `${finalTextRef.current} ${interimTextRef.current}`.replace(/\s+/g, " ").trim();
    if (!raw) {
      onCancel();
      return;
    }
    setPhase("tidying");
    window.setTimeout(() => {
      const cleaned = raw.charAt(0).toUpperCase() + raw.slice(1);
      onCommit(cleaned);
    }, 340);
  }, [onCancel, onCommit, phase, stopHardware]);

  const handleClose = useCallback(() => {
    stopHardware();
    onCancel();
  }, [onCancel, stopHardware]);

  const interimWords = interimText ? interimText.split(/\s+/).filter(Boolean) : [];
  const hasTranscript = Boolean(finalText.trim() || interimText.trim());

  return (
    <motion.div
      data-testid="nocturia-ai-voice-panel"
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-2xl border border-white/18 bg-white/[0.08] p-3.5 text-white/95 backdrop-blur-md"
    >
      {/* En-tête dictée */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-white/85">
          <Mic className="h-3.5 w-3.5 text-white/65" />
          <span>{phase === "tidying" ? "Mise au propre…" : "Dictée vocale"}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-medium text-white/55 tabular-nums">
            {formatVoiceElapsed(elapsedSec)}
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Annuler la dictée vocale"
            className="grid h-6 w-6 place-items-center rounded-full text-white/50 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Zone de texte dicté avec cristallisation des mots */}
      <div className="mt-2.5 min-h-[44px] text-[13.5px] leading-relaxed text-white/95">
        {hasTranscript ? (
          <p className="break-words">
            <span>{finalText}</span>
            {finalText && interimWords.length > 0 ? " " : null}
            {interimWords.map((word, idx) => {
              const isLast = idx === interimWords.length - 1;
              const displayed =
                isLast && !reducedMotion ? scrambleRevealingWord(word, 0.65, scrambleTick) : word;
              return (
                <span key={`${word}-${idx}`} className="text-white/65">
                  {idx > 0 ? " " : ""}
                  {displayed}
                </span>
              );
            })}
          </p>
        ) : (
          <p className="text-xs text-white/80">{statusHint ?? "Je t'écoute…"}</p>
        )}
      </div>

      {/* Particules ascendantes + montagne sonore ASCII centrée */}
      <div className="relative mt-2 overflow-hidden rounded-xl border border-white/14 bg-white/[0.06] px-2 pb-1.5 pt-3">
        {!reducedMotion &&
          sparks.map((spark) => (
            <motion.span
              key={spark.id}
              aria-hidden="true"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: [0, 0.85, 0], y: -22 }}
              transition={{ duration: 0.75, delay: spark.delayMs / 1000, ease: "easeOut" }}
              className="pointer-events-none absolute bottom-3 font-mono text-[10px] text-white/75"
              style={{ left: `${spark.xPct}%` }}
            >
              {spark.glyph}
            </motion.span>
          ))}

        <pre
          data-testid="nocturia-ai-voice-ascii"
          aria-hidden="true"
          className="select-none overflow-hidden bg-gradient-to-t from-white/45 via-white/80 to-white bg-clip-text text-center font-mono text-[9.5px] leading-[1.08] tracking-[0.06em] text-transparent"
        >
          {asciiLines.join("\n")}
        </pre>
      </div>

      {/* Contrôles bas */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[11px] text-white/75">
          {phase === "tidying"
            ? "Un instant…"
            : hasTranscript
              ? "Arrête pour garder le texte"
              : "En écoute"}
        </span>

        <div className="flex items-center gap-1.5">
          {hasTranscript ? (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/28 bg-white/[0.22] px-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.32]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Valider</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleFinish}
            aria-label="Arrêter la dictée vocale"
            className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.16] bg-white/[0.1] text-white transition-colors hover:bg-white/[0.18]"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
