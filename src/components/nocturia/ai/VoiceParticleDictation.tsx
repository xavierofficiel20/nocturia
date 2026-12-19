import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { AlertCircle, Check, Loader2, Mic, RotateCcw, Square, X } from "lucide-react";
import {
  buildAsciiSoundMountain,
  formatVoiceElapsed,
  scrambleRevealingWord,
} from "@/lib/ai-orb-math";
import {
  MIN_TRANSCRIBE_AUDIO_BYTES,
  cleanTranscribedText,
  extensionForAudioMime,
  isFatalSpeechRecognitionError,
  normalizeAudioMimeType,
  pickPreferredRecorderMimeType,
} from "@/lib/ai-transcribe";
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

type VoicePhase = "listening" | "transcribing" | "tidying" | "error";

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

  const [sessionKey, setSessionKey] = useState(0);
  const [phase, setPhase] = useState<VoicePhase>("listening");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [asciiLines, setAsciiLines] = useState<string[]>(() =>
    buildAsciiSoundMountain({ columns: 44, rows: 6, level: 0.35, phase: 0 }),
  );
  const [scrambleTick, setScrambleTick] = useState(0);
  const [sparks, setSparks] = useState<
    Array<{ id: number; glyph: string; xPct: number; delayMs: number }>
  >([]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderMimeRef = useRef<string>("audio/webm");
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqBinsRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);

  const phaseRef = useRef<VoicePhase>("listening");
  const finalTextRef = useRef("");
  const interimTextRef = useRef("");
  const sparkIdRef = useRef(0);
  const speechFailedRef = useRef(false);
  const speechRestartCountRef = useRef(0);
  const finishingRef = useRef(false);
  const mountedRef = useRef(true);

  phaseRef.current = phase;
  finalTextRef.current = finalText;
  interimTextRef.current = interimText;

  const releaseMediaHardware = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          /* ignore */
        }
      }
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    freqBinsRef.current = null;
  }, []);

  const stopAllHardware = useCallback(() => {
    finishingRef.current = true;
    transcribeAbortRef.current?.abort();
    transcribeAbortRef.current = null;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        /* ignore */
      }
      mediaRecorderRef.current = null;
    }

    releaseMediaHardware();
  }, [releaseMediaHardware]);

  const stopRecorderAndCollectBlob = useCallback(async (): Promise<Blob | null> => {
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;

    if (!recorder) {
      const existing = audioChunksRef.current;
      return existing.length > 0 ? new Blob(existing, { type: recorderMimeRef.current }) : null;
    }

    if (recorder.state === "inactive") {
      const existing = audioChunksRef.current;
      return existing.length > 0 ? new Blob(existing, { type: recorderMimeRef.current }) : null;
    }

    return await new Promise<Blob | null>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        const chunks = audioChunksRef.current;
        resolve(chunks.length > 0 ? new Blob(chunks, { type: recorderMimeRef.current }) : null);
      };

      const timeoutId = window.setTimeout(done, 1500);
      recorder.addEventListener("stop", done, { once: true });
      try {
        recorder.requestData();
      } catch {
        /* some browsers throw if requestData is called right before stop */
      }
      try {
        recorder.stop();
      } catch {
        done();
      }
    });
  }, []);

  const stopRecognitionAndFlush = useCallback(async (): Promise<void> => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (!rec) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timerId);
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        resolve();
      };
      const timerId = window.setTimeout(done, 240);
      rec.onend = done;
      try {
        rec.stop();
      } catch {
        done();
      }
    });
  }, []);

  // Démarrage micro : MediaRecorder (transcription serveur fiable) + AnalyserNode + Web Speech API en aperçu temps réel
  useEffect(() => {
    mountedRef.current = true;
    let active = true;
    finishingRef.current = false;
    speechFailedRef.current = false;
    speechRestartCountRef.current = 0;
    audioChunksRef.current = [];
    setPhase("listening");
    setElapsedSec(0);
    setFinalText("");
    setInterimText("");
    setErrorMessage(null);
    setStatusHint("Je t'écoute… parle puis clique sur ■ pour transcrire.");

    const startSpeechPreview = (hasRecorder: boolean) => {
      if (!active || finishingRef.current) return;
      const SpeechCtor = getSpeechRecognitionCtor();
      if (!SpeechCtor) {
        if (!hasRecorder) {
          setPhase("error");
          setErrorMessage("La dictée vocale n'est pas prise en charge par ce navigateur.");
        }
        return;
      }

      try {
        const rec = new SpeechCtor();
        rec.lang = "fr-FR";
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          if (!active) return;
          speechRestartCountRef.current = 0;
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
          if (isFatalSpeechRecognitionError(ev.error)) {
            speechFailedRef.current = true;
            if (!hasRecorder) {
              if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
                setPhase("error");
                setErrorMessage("Accès micro refusé — autorise le micro dans ton navigateur.");
              } else {
                setPhase("error");
                setErrorMessage("La reconnaissance vocale du navigateur a échoué.");
              }
            }
          }
        };
        rec.onend = () => {
          if (
            active &&
            !finishingRef.current &&
            phaseRef.current === "listening" &&
            !speechFailedRef.current &&
            speechRestartCountRef.current < 3
          ) {
            speechRestartCountRef.current += 1;
            try {
              rec.start();
            } catch {
              speechFailedRef.current = true;
            }
          }
        };
        recognitionRef.current = rec;
        rec.start();
      } catch {
        speechFailedRef.current = true;
      }
    };

    const startCapture = async () => {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (!active) {
            for (const track of stream.getTracks()) track.stop();
            return;
          }
          mediaStreamRef.current = stream;

          // Visualiseur sonore ASCII
          if (typeof window !== "undefined" && window.AudioContext) {
            try {
              const ctx = new window.AudioContext();
              if (ctx.state === "suspended") {
                void ctx.resume().catch(() => undefined);
              }
              const source = ctx.createMediaStreamSource(stream);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 64;
              source.connect(analyser);
              audioCtxRef.current = ctx;
              analyserRef.current = analyser;
              freqBinsRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
            } catch {
              /* fallback animation */
            }
          }

          // Enregistrement réel via MediaRecorder pour transcription serveur fiable
          let hasRecorder = false;
          if (typeof MediaRecorder !== "undefined") {
            try {
              const preferredMime = pickPreferredRecorderMimeType((mime) =>
                typeof MediaRecorder.isTypeSupported === "function"
                  ? MediaRecorder.isTypeSupported(mime)
                  : false,
              );
              const recorder = preferredMime
                ? new MediaRecorder(stream, { mimeType: preferredMime })
                : new MediaRecorder(stream);
              recorderMimeRef.current = recorder.mimeType || preferredMime || "audio/webm";
              recorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) {
                  audioChunksRef.current.push(ev.data);
                }
              };
              recorder.start(250);
              mediaRecorderRef.current = recorder;
              hasRecorder = true;
            } catch {
              hasRecorder = false;
            }
          }

          // Lancer l'aperçu Web Speech après capture micro pour éviter les conflits d'accès audio
          startSpeechPreview(hasRecorder);
          return;
        } catch (err) {
          if (!active) return;
          const errName = err instanceof DOMException ? err.name : "";
          if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
            setPhase("error");
            setErrorMessage("Accès micro refusé — autorise le microphone dans ton navigateur.");
            return;
          }
          if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
            setPhase("error");
            setErrorMessage("Aucun microphone détecté sur cet appareil.");
            return;
          }
          // Repli Web Speech seul si getUserMedia échoue pour une autre raison
          startSpeechPreview(false);
          return;
        }
      }

      startSpeechPreview(false);
    };

    void startCapture();

    return () => {
      active = false;
      mountedRef.current = false;
      stopAllHardware();
    };
  }, [sessionKey, stopAllHardware]);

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
        } else if (phaseRef.current === "transcribing") {
          level = 0.28 + 0.12 * Math.sin(elapsed * 4.5);
        } else if (phaseRef.current === "tidying" || phaseRef.current === "error") {
          level = 0.14;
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

  const commitTextWithReveal = useCallback(
    (cleaned: string) => {
      if (!mountedRef.current) return;
      setFinalText(cleaned);
      setInterimText("");
      setPhase("tidying");
      window.setTimeout(() => {
        if (!mountedRef.current) return;
        onCommit(cleaned);
      }, 260);
    },
    [onCommit],
  );

  const handleFinish = useCallback(async () => {
    if (phaseRef.current === "transcribing" || phaseRef.current === "tidying") return;
    finishingRef.current = true;

    const [audioBlob] = await Promise.all([
      stopRecorderAndCollectBlob(),
      stopRecognitionAndFlush(),
    ]);
    releaseMediaHardware();

    if (!mountedRef.current) return;

    const liveRaw = cleanTranscribedText(`${finalTextRef.current} ${interimTextRef.current}`);
    if (liveRaw) {
      commitTextWithReveal(liveRaw);
      return;
    }

    if (!audioBlob || audioBlob.size < MIN_TRANSCRIBE_AUDIO_BYTES) {
      setPhase("error");
      setErrorMessage("Aucune voix enregistrée. Parle quelques secondes avant d'arrêter.");
      return;
    }

    setPhase("transcribing");
    setErrorMessage(null);
    setStatusHint("Transcription audio en cours…");

    const controller = new AbortController();
    transcribeAbortRef.current = controller;

    try {
      const normalizedMime =
        normalizeAudioMimeType(audioBlob.type || recorderMimeRef.current) ?? "audio/webm";
      const ext = extensionForAudioMime(normalizedMime);
      const formData = new FormData();
      formData.append("audio", audioBlob, `dictation.${ext}`);
      formData.append("language", "fr");

      const response = await fetch("/api/ai/transcribe", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        text?: string;
        error?: string;
      };

      if (!mountedRef.current) return;

      if (!response.ok || payload.ok === false) {
        setPhase("error");
        setErrorMessage(
          payload.error || "Impossible de transcrire l'audio. Réessaie dans un instant.",
        );
        return;
      }

      const transcribed = cleanTranscribedText(payload.text ?? "");
      if (!transcribed) {
        setPhase("error");
        setErrorMessage("Aucune parole détectée. Essaie de parler plus près du micro.");
        return;
      }

      commitTextWithReveal(transcribed);
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      setPhase("error");
      setErrorMessage("Erreur réseau pendant la transcription. Réessaie.");
    } finally {
      transcribeAbortRef.current = null;
    }
  }, [
    commitTextWithReveal,
    releaseMediaHardware,
    stopRecognitionAndFlush,
    stopRecorderAndCollectBlob,
  ]);

  const handleRetry = useCallback(() => {
    stopAllHardware();
    setSessionKey((k) => k + 1);
  }, [stopAllHardware]);

  const handleClose = useCallback(() => {
    stopAllHardware();
    onCancel();
  }, [onCancel, stopAllHardware]);

  const interimWords = interimText ? interimText.split(/\s+/).filter(Boolean) : [];
  const hasTranscript = Boolean(finalText.trim() || interimText.trim());
  const isBusyProcessing = phase === "transcribing" || phase === "tidying";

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
          {phase === "transcribing" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-white/80" />
          ) : phase === "error" ? (
            <AlertCircle className="h-3.5 w-3.5 text-amber-300" />
          ) : (
            <Mic className="h-3.5 w-3.5 text-white/65" />
          )}
          <span>
            {phase === "transcribing"
              ? "Transcription en cours…"
              : phase === "tidying"
                ? "Mise au propre…"
                : phase === "error"
                  ? "Dictée vocale"
                  : "Dictée vocale"}
          </span>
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
        {phase === "error" && errorMessage ? (
          <p className="text-xs leading-relaxed text-amber-200/95">{errorMessage}</p>
        ) : hasTranscript ? (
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
          {phase === "transcribing"
            ? "Analyse de ta voix…"
            : phase === "tidying"
              ? "Un instant…"
              : phase === "error"
                ? "Tu peux réessayer ou fermer"
                : hasTranscript
                  ? "Arrête pour garder le texte"
                  : "En écoute"}
        </span>

        <div className="flex items-center gap-1.5">
          {phase === "error" ? (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/28 bg-white/[0.18] px-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.28]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Réessayer</span>
            </button>
          ) : (
            <>
              {hasTranscript && !isBusyProcessing ? (
                <button
                  type="button"
                  onClick={() => void handleFinish()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/28 bg-white/[0.22] px-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.32]"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Valider</span>
                </button>
              ) : null}
              <button
                type="button"
                disabled={isBusyProcessing}
                onClick={() => void handleFinish()}
                aria-label="Arrêter et transcrire la dictée vocale"
                className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.16] bg-white/[0.1] text-white transition-colors hover:bg-white/[0.18] disabled:cursor-wait disabled:opacity-55"
              >
                {isBusyProcessing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Square className="h-3 w-3 fill-current" />
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}
