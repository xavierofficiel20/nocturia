import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Clock, Square } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AiPromptBoxProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  busy: boolean;
  disabled?: boolean;
  cooldownRemainingMs: number;
  cooldownTotalMs: number;
  placeholder?: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

/**
 * Zone de rédaction éditoriale épurée (sans paramètres exposés, sans bordure néon),
 * avec barre de rechargement fine entre deux requêtes pour préserver le quota Groq.
 */
export function AiPromptBox({
  value,
  onChange,
  onSubmit,
  onStop,
  busy,
  disabled = false,
  cooldownRemainingMs,
  cooldownTotalMs,
  placeholder = "Décrivez une ambiance, un studio, une époque ou une envie…",
  inputRef,
}: AiPromptBoxProps) {
  const internalRef = React.useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? internalRef;

  const coolingDown = !busy && cooldownRemainingMs > 0;
  const cooldownSeconds = Math.ceil(cooldownRemainingMs / 1000);
  const cooldownProgress =
    cooldownTotalMs > 0
      ? Math.min(
          100,
          Math.max(0, ((cooldownTotalMs - cooldownRemainingMs) / cooldownTotalMs) * 100),
        )
      : 100;

  const canSubmit = !busy && !disabled && !coolingDown && value.trim().length > 0;

  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value, textareaRef]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSubmit) onSubmit();
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.11] bg-[#111115]/92 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.8)] backdrop-blur-2xl transition-colors duration-200 focus-within:border-white/25">
      {/* Ligne fine de rechargement entre deux requêtes */}
      <AnimatePresence>
        {coolingDown ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="h-[2px] w-full bg-white/[0.06]"
          >
            <div
              className="h-full bg-primary transition-[width] duration-100 ease-linear"
              style={{ width: `${cooldownProgress}%` }}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="px-4 pb-3 pt-3.5 sm:px-5">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          aria-label="Message pour le programmateur"
          className="max-h-[180px] min-h-[30px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-foreground outline-hidden placeholder:text-muted-foreground/70 disabled:opacity-50"
        />

        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-2.5">
          <div className="min-w-0 flex-1">
            <AnimatePresence mode="wait" initial={false}>
              {coolingDown ? (
                <motion.p
                  key="cooldown"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.16 }}
                  className="flex items-center gap-2 truncate font-mono text-[11px] text-muted-foreground tabular-nums"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>Nouvelle demande disponible dans {cooldownSeconds} s</span>
                </motion.p>
              ) : busy ? (
                <motion.p
                  key="busy"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.16 }}
                  className="truncate text-xs text-muted-foreground"
                >
                  Recherche en cours dans le catalogue…
                </motion.p>
              ) : (
                <motion.p
                  key="hint"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.16 }}
                  className="truncate text-[11.5px] text-muted-foreground/70"
                >
                  Entrée pour envoyer · Maj + Entrée pour un saut de ligne
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {busy ? (
            <motion.button
              type="button"
              onClick={onStop}
              whileTap={{ scale: 0.96 }}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.07] px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.14]"
            >
              <Square className="h-3 w-3 fill-current" />
              Arrêter
            </motion.button>
          ) : (
            <motion.button
              type="button"
              onClick={onSubmit}
              disabled={!canSubmit}
              whileTap={canSubmit ? { scale: 0.96 } : {}}
              aria-label={
                coolingDown ? `Rechargement (${cooldownSeconds} secondes)` : "Envoyer le message"
              }
              className={cn(
                "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-xs font-semibold transition-all duration-150",
                canSubmit
                  ? "bg-primary text-primary-foreground shadow-[0_8px_22px_-8px_var(--primary-glow)] hover:brightness-110"
                  : "cursor-not-allowed bg-white/[0.06] text-muted-foreground/70",
              )}
            >
              {coolingDown ? (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  <span className="font-mono tabular-nums">{cooldownSeconds}s</span>
                </>
              ) : (
                <>
                  <span>Envoyer</span>
                  <ArrowUp className="h-3.5 w-3.5" />
                </>
              )}
            </motion.button>
          )}
        </div>
      </div>
    </div>
  );
}
