import * as React from "react";
import {
  ArrowUp,
  CalendarClock,
  ChevronDown,
  Globe,
  Image as ImageIcon,
  Link2,
  Music,
  Paperclip,
  Sparkles,
  Square,
  Swords,
  X,
  Zap,
} from "lucide-react";
import type { ReasoningLevel } from "@/lib/ai.catalog";
import { cn } from "@/lib/utils";

export type ComposerModeId = "conseil" | "musiques" | "comparateur" | "marathon" | "general";

export interface ComposerAttachment {
  kind: "file" | "url";
  label: string;
  url?: string;
  file?: File;
}

export interface ComposerModelPreset {
  id: string;
  label: string;
  note: string;
  model: string;
  reasoning: ReasoningLevel;
}

export const COMPOSER_MODEL_PRESETS: readonly ComposerModelPreset[] = [
  {
    id: "rapide",
    label: "Rapide",
    note: "Réponse immédiate (Nemotron Lightning)",
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    reasoning: "off",
  },
  {
    id: "equilibre",
    label: "Équilibré",
    note: "Rapide et polyvalent (Nemotron Nano)",
    model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    reasoning: "low",
  },
  {
    id: "approfondi",
    label: "Approfondi",
    note: "Analyse détaillée (Llama 3.3 70B)",
    model: "meta/llama-3.3-70b-instruct",
    reasoning: "medium",
  },
  {
    id: "expert",
    label: "Expert",
    note: "Raisonnement avancé (Nemotron Ultra)",
    model: "nvidia/nemotron-3-ultra-550b-a55b",
    reasoning: "high",
  },
] as const;

interface ModeItem {
  id: ComposerModeId;
  label: string;
  icon: typeof Sparkles;
  prompts: string[];
}

const MODE_ITEMS: readonly ModeItem[] = [
  {
    id: "conseil",
    label: "Conseil",
    icon: Sparkles,
    prompts: [
      "Conseille-moi un animé court et marquant en 12 épisodes pour ce soir...",
      "Un thriller psychologique sombre dans la veine de Death Note ou Monster...",
      "Un animé contemplatif et apaisant à regarder le soir...",
    ],
  },
  {
    id: "general",
    label: "Outils & Web",
    icon: Globe,
    prompts: [
      "Quelle météo fait-il à Tokyo cette semaine et quelle heure est-il là-bas ?...",
      "Convertis 120 EUR en JPY et résume les dernières actus tech...",
      "Trouve les meilleurs dépôts GitHub TypeScript du moment en tableau...",
    ],
  },
  {
    id: "musiques",
    label: "Musiques",
    icon: Music,
    prompts: [
      "Fais-moi écouter les openings les plus connus de Jujutsu Kaisen...",
      "Quels sont les génériques cultes signés Hiroyuki Sawano ?",
      "Retrouve les thèmes principaux de Attack on Titan avec extraits...",
    ],
  },
  {
    id: "comparateur",
    label: "Comparateur",
    icon: Swords,
    prompts: [
      "Aide-moi à choisir entre Frieren et Vinland Saga pour ma prochaine série...",
      "Compare Chainsaw Man et Jujutsu Kaisen sur le rythme et l'animation...",
      "Entre Steins;Gate et Re:Zero, lequel correspond le mieux à mes goûts ?",
    ],
  },
  {
    id: "marathon",
    label: "Marathon",
    icon: CalendarClock,
    prompts: [
      "Combien de temps pour voir Hunter x Hunter à 4 épisodes par jour ?",
      "Planifie mon marathon Fullmetal Alchemist Brotherhood sur deux semaines...",
      "Combien de soirées pour terminer Cyberpunk Edgerunners d'une traite ?",
    ],
  },
];

export interface PromptComposerProps {
  value: string;
  onChange: (value: string) => void;
  mode: ComposerModeId;
  onModeChange: (mode: ComposerModeId) => void;
  presetId: string;
  onPresetChange: (presetId: string) => void;
  attachment: ComposerAttachment | null;
  onAttachmentChange: (attachment: ComposerAttachment | null) => void;
  onSubmit: () => void;
  onStop: () => void;
  busy: boolean;
  disabled?: boolean;
  cooldownRemainingMs: number;
  cooldownTotalMs: number;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  className?: string;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * Compositeur de requête en verre dépoli inspiré de PromptComposer :
 * reflet dynamique au survol, placeholder animé en français, modes dédiés,
 * sélecteur de cadence/modèle réel, pièce jointe scène et bouton d'envoi actif.
 */
export function PromptComposer({
  value,
  onChange,
  mode,
  onModeChange,
  presetId,
  onPresetChange,
  attachment,
  onAttachmentChange,
  onSubmit,
  onStop,
  busy,
  disabled = false,
  cooldownRemainingMs,
  cooldownTotalMs,
  inputRef,
  className,
}: PromptComposerProps) {
  const reduced = usePrefersReducedMotion();
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const cardRef = React.useRef<HTMLFormElement | null>(null);
  const internalRef = React.useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? internalRef;
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const modelBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const attachBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const attachPopoverRef = React.useRef<HTMLDivElement | null>(null);

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [attachOpen, setAttachOpen] = React.useState(false);
  const [urlDraft, setUrlDraft] = React.useState("");
  const [urlError, setUrlError] = React.useState<string | null>(null);
  const [typed, setTyped] = React.useState("");
  const [focused, setFocused] = React.useState(false);
  const [nudge, setNudge] = React.useState(false);

  const activeMode = MODE_ITEMS.find((item) => item.id === mode) ?? MODE_ITEMS[0]!;
  const activePreset =
    COMPOSER_MODEL_PRESETS.find((item) => item.id === presetId) ?? COMPOSER_MODEL_PRESETS[1]!;

  const coolingDown = !busy && cooldownRemainingMs > 0;
  const cooldownSeconds = Math.ceil(cooldownRemainingMs / 1000);
  const cooldownProgress =
    cooldownTotalMs > 0
      ? Math.min(
          100,
          Math.max(0, ((cooldownTotalMs - cooldownRemainingMs) / cooldownTotalMs) * 100),
        )
      : 100;

  const hasContent = value.trim().length > 0 || attachment !== null;
  const canSubmit = !busy && !disabled && !coolingDown && hasContent;

  // Auto-redimensionnement fluide de la zone de texte
  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value, textareaRef]);

  // Placeholder dactylographié quand le champ est vide et non focalisé
  const promptKey = activeMode.prompts.join("|");
  React.useEffect(() => {
    const prompts = activeMode.prompts;
    if (!prompts.length) return;
    if (reduced) {
      setTyped(prompts[0] ?? "");
      return;
    }
    let idx = 0;
    let charCount = 0;
    let deleting = false;
    let timerId = 0;

    const tick = () => {
      const full = prompts[idx % prompts.length] ?? "";
      if (!deleting) {
        charCount += 1;
        setTyped(full.slice(0, charCount));
        if (charCount >= full.length) {
          deleting = true;
          timerId = window.setTimeout(tick, 2200);
          return;
        }
        timerId = window.setTimeout(tick, 26 + Math.random() * 34);
      } else {
        charCount = Math.max(0, charCount - 3);
        setTyped(full.slice(0, charCount));
        if (charCount === 0) {
          deleting = false;
          idx += 1;
          timerId = window.setTimeout(tick, 360);
          return;
        }
        timerId = window.setTimeout(tick, 14);
      }
    };

    timerId = window.setTimeout(tick, 600);
    return () => window.clearTimeout(timerId);
  }, [promptKey, reduced, activeMode.prompts]);

  // Fermeture du menu modèle au clic extérieur ou Échap
  React.useEffect(() => {
    if (!menuOpen) return;
    const first = menuRef.current?.querySelector("[role=menuitemradio]") as HTMLElement | null;
    first?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || modelBtnRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        modelBtnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  // Fermeture du tiroir pièce jointe au clic extérieur ou Échap
  React.useEffect(() => {
    if (!attachOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (attachPopoverRef.current?.contains(target) || attachBtnRef.current?.contains(target)) {
        return;
      }
      setAttachOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAttachOpen(false);
        attachBtnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [attachOpen]);

  const handleMenuKeys = (event: React.KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = Array.from(
      menuRef.current?.querySelectorAll("[role=menuitemradio]") ?? [],
    ) as HTMLElement[];
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    const nextIndex =
      (currentIndex + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLFormElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    el.style.setProperty("--mx", `${((event.clientX - rect.left) / rect.width) * 100}%`);
    el.style.setProperty("--my", `${((event.clientY - rect.top) / rect.height) * 100}%`);
  };

  const handleFormSubmit = (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    if (busy) return;
    if (!hasContent) {
      setNudge(true);
      window.setTimeout(() => setNudge(false), 450);
      textareaRef.current?.focus();
      return;
    }
    if (coolingDown || disabled) return;
    onSubmit();
  };

  const handleAttachUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      setUrlError("Collez un lien d'image http:// ou https://");
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        setUrlError("Seuls les liens http(s) sont acceptés.");
        return;
      }
      onAttachmentChange({
        kind: "url",
        label: parsed.hostname.replace(/^www\./, ""),
        url: parsed.toString(),
      });
      setUrlDraft("");
      setUrlError(null);
      setAttachOpen(false);
    } catch {
      setUrlError("Lien invalide.");
    }
  };

  const menuId = `${uid}-model-menu`;
  const inputId = `${uid}-prompt-input`;
  const isEmpty = value.length === 0;

  return (
    <div className={cn("flex w-full flex-col items-center gap-3", className)}>
      <form
        ref={cardRef}
        onSubmit={handleFormSubmit}
        onPointerMove={handlePointerMove}
        aria-label="Composer une demande à l'assistant"
        className={cn(
          "relative w-full overflow-visible rounded-[24px] border border-white/[0.12] bg-[#16161d]/80 px-5 pb-3.5 pt-5 backdrop-blur-2xl transition-shadow duration-300",
          "shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_24px_64px_-20px_rgba(0,0,0,0.72)]",
          "focus-within:border-white/[0.24] focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_0_5px_rgba(255,255,255,0.03),0_24px_68px_-20px_rgba(0,0,0,0.78)]",
          nudge && "nx-nudge",
        )}
      >
        {/* Reflet vitré subtil qui suit le curseur */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-90"
          style={{
            background:
              "radial-gradient(420px circle at var(--mx, 50%) var(--my, 0%), rgba(255,255,255,0.07), transparent 55%)",
          }}
        />

        {/* Barre fine de rechargement entre deux requêtes */}
        {coolingDown ? (
          <div
            aria-hidden="true"
            className="absolute inset-x-5 top-0 h-[2px] overflow-hidden rounded-full bg-white/[0.06]"
          >
            <div
              className="h-full bg-primary transition-[width] duration-100 ease-linear"
              style={{ width: `${cooldownProgress}%` }}
            />
          </div>
        ) : null}

        {/* Zone de saisie + placeholder animé */}
        <div className="relative">
          <label htmlFor={inputId} className="sr-only">
            Votre message pour l&apos;assistant Nocturia
          </label>
          <textarea
            ref={textareaRef}
            id={inputId}
            rows={2}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                handleFormSubmit();
              }
            }}
            disabled={disabled}
            className="relative z-10 block max-h-[180px] min-h-[50px] w-full resize-none bg-transparent text-[15.5px] leading-relaxed text-foreground outline-hidden disabled:opacity-50"
          />
          {isEmpty ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 line-clamp-2 text-[15.5px] leading-relaxed text-[#888892]"
            >
              {coolingDown
                ? `Un instant… prêt dans ${cooldownSeconds} s`
                : focused
                  ? "Décrivez ce dont vous avez envie : un genre, un générique, un duel…"
                  : typed}
              {!focused && !coolingDown ? (
                <i className="nx-caret-blink ml-0.5 inline-block h-[1.05em] w-[2px] align-[-2px] bg-primary" />
              ) : null}
            </span>
          ) : null}
        </div>

        {/* Puce de pièce jointe active (capture ou lien d'image) */}
        {attachment ? (
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Image jointe">
            <li className="inline-flex max-w-[260px] items-center gap-1.5 rounded-[9px] border border-white/[0.09] bg-white/[0.07] py-1 pl-2.5 pr-1.5 text-xs text-foreground/90">
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate">{attachment.label}</span>
              <button
                type="button"
                aria-label={`Retirer ${attachment.label}`}
                onClick={() => onAttachmentChange(null)}
                className="grid h-4 w-4 place-items-center rounded text-muted-foreground transition-colors hover:bg-white/[0.12] hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          </ul>
        ) : null}

        {/* Barre inférieure : modes à gauche, modèle + trombone + bouton d'envoi à droite */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="radiogroup"
            aria-label="Orientation de l'assistant"
            className="flex flex-wrap gap-1.5"
          >
            {MODE_ITEMS.map((item) => {
              const Icon = item.icon;
              const selected = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={busy}
                  onClick={() => onModeChange(item.id)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] font-medium transition-all duration-150 active:scale-[0.97] disabled:opacity-50",
                    selected
                      ? "border border-white/20 bg-gradient-to-b from-white/[0.16] to-white/[0.08] text-foreground shadow-xs"
                      : "border border-white/[0.07] bg-gradient-to-b from-white/[0.08] to-white/[0.03] text-[#a1a1aa] hover:border-white/[0.14] hover:text-foreground",
                  )}
                >
                  <Icon className={cn("h-3.5 w-3.5", selected ? "text-primary" : "text-current")} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-1.5">
            {/* Menu sélecteur de modèle / niveau d'analyse */}
            <div className="relative mr-auto sm:mr-0">
              <button
                ref={modelBtnRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={menuId}
                title={`Cadence : ${activePreset.label} — ${activePreset.note}`}
                disabled={busy}
                onClick={() => {
                  setAttachOpen(false);
                  setMenuOpen((open) => !open);
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] font-medium text-[#a3a3ab] transition-colors hover:bg-white/[0.07] hover:text-foreground disabled:opacity-50",
                  menuOpen && "bg-white/[0.07] text-foreground",
                )}
              >
                <Zap className="h-3.5 w-3.5 text-primary" />
                <span>{activePreset.label}</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-200",
                    menuOpen && "rotate-180",
                  )}
                />
              </button>

              {menuOpen ? (
                <div
                  ref={menuRef}
                  id={menuId}
                  role="menu"
                  aria-label="Cadence et modèle de l'assistant"
                  onKeyDown={handleMenuKeys}
                  className="nx-popover-pop absolute bottom-[calc(100%+10px)] left-0 z-30 min-w-[232px] rounded-[14px] border border-white/[0.11] bg-[#16161b]/95 p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.62)] backdrop-blur-xl sm:left-auto sm:right-0"
                >
                  {COMPOSER_MODEL_PRESETS.map((preset) => {
                    const checked = preset.id === activePreset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={checked}
                        onClick={() => {
                          onPresetChange(preset.id);
                          setMenuOpen(false);
                          modelBtnRef.current?.focus();
                        }}
                        className="flex w-full items-baseline justify-between gap-4 rounded-[9px] px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-white/[0.08] focus-visible:bg-white/[0.08] focus-visible:outline-hidden"
                      >
                        <span
                          className={cn(
                            "font-medium",
                            checked ? "text-primary" : "text-foreground",
                          )}
                        >
                          {preset.label}
                        </span>
                        <small className="text-[11px] text-muted-foreground">{preset.note}</small>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {/* Bouton pièce jointe (capture d'écran ou lien d'image pour identifier une scène) */}
            <div className="relative">
              <button
                ref={attachBtnRef}
                type="button"
                disabled={busy}
                aria-label="Joindre une capture ou un lien d'image"
                aria-expanded={attachOpen}
                onClick={() => {
                  setMenuOpen(false);
                  setUrlError(null);
                  setAttachOpen((open) => !open);
                }}
                className={cn(
                  "grid h-8.5 w-8.5 place-items-center rounded-[10px] transition-colors hover:bg-white/[0.07] disabled:opacity-50",
                  attachment || attachOpen
                    ? "bg-white/[0.07] text-primary"
                    : "text-[#a6a6ad] hover:text-foreground",
                )}
              >
                <Paperclip className="h-[17px] w-[17px]" />
              </button>

              {attachOpen ? (
                <div
                  ref={attachPopoverRef}
                  className="nx-popover-pop absolute bottom-[calc(100%+10px)] right-0 z-30 w-[280px] rounded-[14px] border border-white/[0.11] bg-[#16161b]/95 p-3 shadow-[0_18px_50px_rgba(0,0,0,0.62)] backdrop-blur-xl"
                >
                  <p className="text-xs font-medium text-foreground">Identifier une scène</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    Joignez une capture d&apos;écran ou son lien pour retrouver l&apos;animé.
                  </p>

                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="mt-2.5 flex w-full items-center gap-2 rounded-[9px] border border-white/[0.1] bg-white/[0.05] px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.1]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-primary" />
                    <span>Choisir une image sur cet appareil</span>
                  </button>

                  <div className="mt-2.5 border-t border-white/[0.08] pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <div className="relative min-w-0 flex-1">
                        <Link2 className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                          type="url"
                          value={urlDraft}
                          onChange={(event) => {
                            setUrlDraft(event.target.value);
                            if (urlError) setUrlError(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              handleAttachUrl();
                            }
                          }}
                          placeholder="https://…/capture.png"
                          aria-label="URL d'image publique"
                          className="h-8 w-full rounded-[8px] border border-white/[0.1] bg-black/40 pl-7 pr-2 text-xs text-foreground outline-hidden placeholder:text-muted-foreground/60 focus:border-primary/60"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAttachUrl}
                        className="h-8 shrink-0 rounded-[8px] bg-primary px-2.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                      >
                        OK
                      </button>
                    </div>
                    {urlError ? <p className="mt-1 text-[11px] text-red-300">{urlError}</p> : null}
                  </div>
                </div>
              ) : null}

              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => {
                  const picked = event.target.files?.[0];
                  if (picked) {
                    onAttachmentChange({
                      kind: "file",
                      label: picked.name,
                      file: picked,
                    });
                    setAttachOpen(false);
                  }
                  event.target.value = "";
                }}
              />
            </div>

            {/* Bouton circulaire Envoyer / Arrêter / Compte à rebours */}
            {busy ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Arrêter la recherche"
                title="Arrêter la recherche"
                className="ml-1 grid h-9.5 w-9.5 shrink-0 place-items-center rounded-full border border-white/20 bg-white/[0.1] text-foreground transition-transform hover:scale-105 hover:bg-white/[0.16] active:scale-95"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : coolingDown ? (
              <button
                type="button"
                disabled
                aria-label={`Rechargement (${cooldownSeconds} secondes)`}
                className="ml-1 grid h-9.5 w-9.5 shrink-0 cursor-not-allowed place-items-center rounded-full border border-white/[0.08] bg-white/[0.06] font-mono text-[11px] text-muted-foreground tabular-nums"
              >
                {cooldownSeconds}s
              </button>
            ) : (
              <button
                type="submit"
                disabled={disabled}
                aria-label="Envoyer le message"
                data-ready={canSubmit ? "true" : "false"}
                className={cn(
                  "ml-1 grid h-9.5 w-9.5 shrink-0 place-items-center rounded-full transition-all duration-200 hover:scale-105 active:scale-95",
                  canSubmit
                    ? "nx-send-breathe bg-gradient-to-br from-white/90 via-primary to-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_4px_16px_var(--primary-glow)]"
                    : "bg-white/[0.12] text-foreground/55 brightness-90",
                )}
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </form>

      <p className="hidden text-center text-xs text-muted-foreground/80 sm:block">
        <kbd className="rounded-[5px] border border-white/[0.14] bg-[#141418]/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground/85">
          Entrée
        </kbd>{" "}
        pour envoyer <span aria-hidden="true">/</span>{" "}
        <kbd className="rounded-[5px] border border-white/[0.14] bg-[#141418]/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground/85">
          Maj
        </kbd>{" "}
        +{" "}
        <kbd className="rounded-[5px] border border-white/[0.14] bg-[#141418]/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground/85">
          Entrée
        </kbd>{" "}
        pour une nouvelle ligne
      </p>
    </div>
  );
}
