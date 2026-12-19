import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  ArrowUpRight,
  AtSign,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Globe,
  Mic,
  Paperclip,
  RotateCcw,
  Smile,
  Square,
  Star,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isSafeInternalRoute, safeExternalUrl, type AiSiteAction } from "@/lib/ai-tools-engine";
import { ORB_MODEL_PRESETS, getOrbModelPreset, type OrbChatPresetId } from "@/lib/ai-orb-math";
import { RunCheck, type RunCheckStatus } from "./RunCheck";
import { VoiceParticleDictation } from "./VoiceParticleDictation";

const LIVE_ROUTE_PREFIXES = [
  "/catalogue",
  "/ma-liste",
  "/profil",
  "/parametres",
  "/profils",
  "/connexion",
  "/mentions-legales",
  "/cgu",
  "/anime/",
  "/membre/",
];

function isLiveSiteRoute(href: string): boolean {
  if (!isSafeInternalRoute(href)) return false;
  const path = href.split("?")[0]?.split("#")[0] ?? href;
  if (path === "/") return true;
  return LIVE_ROUTE_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix));
}

export interface ChatStepItem {
  key: string;
  name: string;
  label: string;
  status: RunCheckStatus;
  summary: string;
}

export interface ChatAnimeCard {
  id: number;
  title: string;
  cover?: string | null;
  score?: number | null;
  year?: number | null;
  episodes?: number | null;
  genres?: string[];
}

export interface ChatSourceLink {
  title: string;
  url: string;
  snippet?: string;
  source?: string;
}

export interface ChatThreadMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: ChatStepItem[];
  animes?: ChatAnimeCard[];
  sources?: ChatSourceLink[];
  actions?: AiSiteAction[];
  error?: boolean;
}

interface AttachedFileChip {
  id: string;
  name: string;
  excerpt: string;
}

export interface MentionOption {
  id: string;
  label: string;
  detail: string;
  insertText: string;
}

interface NocturiaAiChatPanelProps {
  open: boolean;
  messages: ChatThreadMessage[];
  busy: boolean;
  presetId: OrbChatPresetId;
  greeting: string;
  onPresetChange: (preset: OrbChatPresetId) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onReset: () => void;
  onClose: () => void;
  onOpenAnime: (animeId: number) => void;
  onNavigateInternal: (to: string) => void;
  mentionOptions: MentionOption[];
  prefillPrompt?: string | null;
  onConsumePrefill?: () => void;
}

const EMOJI_SHORTLIST = ["✨", "🎬", "🔥", "💜", "🎧", "⚡", "🌙", "🍿", "🎯", "🙌", "🤔", "👀"];

/* ------------------------------------------- Safe React Markdown Renderer */

function renderInlineFormatting(
  line: string,
  onOpenAnime: (animeId: number) => void,
  keyPrefix: string,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe =
    /(\[anime:(\d+)\]|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const key = `${keyPrefix}-${idx++}`;
    if (match[2]) {
      const animeId = Number(match[2]);
      nodes.push(
        <button
          key={key}
          type="button"
          onClick={() => onOpenAnime(animeId)}
          className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-white/[0.14] bg-white/[0.08] px-1.5 py-0.5 text-[11px] font-medium text-white transition-colors hover:bg-white/[0.16]"
        >
          <span>Voir la fiche</span>
        </button>,
      );
    } else if (match[3]) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-white/[0.09] px-1 py-0.5 font-mono text-[11.5px] text-white/90"
        >
          {match[3]}
        </code>,
      );
    } else if (match[4]) {
      nodes.push(
        <strong key={key} className="font-semibold text-white">
          {match[4]}
        </strong>,
      );
    } else if (match[5]) {
      nodes.push(
        <em key={key} className="italic text-white/85">
          {match[5]}
        </em>,
      );
    } else if (match[6] && match[7]) {
      const cleanUrl = safeExternalUrl(match[7]);
      if (cleanUrl) {
        nodes.push(
          <a
            key={key}
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-white underline decoration-white/35 underline-offset-2 hover:decoration-white"
          >
            {match[6]}
          </a>,
        );
      } else {
        nodes.push(match[6]);
      }
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

function SafeRichMessage({
  content,
  onOpenAnime,
}: {
  content: string;
  onOpenAnime: (animeId: number) => void;
}) {
  const cleaned = content
    .replace(/\{(?:color|badge|bg|gradient):[^}]+\}/g, "")
    .replace(/\{\/(?:color|badge|bg|gradient)\}/g, "");

  const blocks = cleaned.split(/```/);
  return (
    <div className="space-y-2 text-[13px] leading-relaxed text-white/90">
      {blocks.map((block, blockIdx) => {
        if (blockIdx % 2 === 1) {
          const firstNewline = block.indexOf("\n");
          const codeBody = firstNewline >= 0 ? block.slice(firstNewline + 1) : block;
          return (
            <pre
              key={`code-${blockIdx}`}
              className="overflow-x-auto rounded-xl border border-white/14 bg-white/[0.08] p-2.5 font-mono text-[11.5px] leading-snug text-white/95"
            >
              <code>{codeBody.trimEnd()}</code>
            </pre>
          );
        }

        const lines = block.split("\n");
        return (
          <div key={`txt-${blockIdx}`} className="space-y-1.5">
            {lines.map((rawLine, lineIdx) => {
              const line = rawLine.trim();
              if (!line) return null;
              const k = `${blockIdx}-${lineIdx}`;
              if (line.startsWith("### ")) {
                return (
                  <h4 key={k} className="pt-1 text-xs font-semibold text-white">
                    {renderInlineFormatting(line.slice(4), onOpenAnime, k)}
                  </h4>
                );
              }
              if (line.startsWith("## ")) {
                return (
                  <h3 key={k} className="pt-1 text-[13.5px] font-semibold text-white">
                    {renderInlineFormatting(line.slice(3), onOpenAnime, k)}
                  </h3>
                );
              }
              if (line.startsWith("- ") || line.startsWith("* ")) {
                return (
                  <div key={k} className="flex items-start gap-2 pl-1">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-white/45" />
                    <span className="min-w-0 flex-1">
                      {renderInlineFormatting(line.slice(2), onOpenAnime, k)}
                    </span>
                  </div>
                );
              }
              if (line.startsWith("> ")) {
                return (
                  <blockquote
                    key={k}
                    className="border-l-2 border-white/25 pl-2.5 text-xs text-white/70"
                  >
                    {renderInlineFormatting(line.slice(2), onOpenAnime, k)}
                  </blockquote>
                );
              }
              return (
                <p key={k} className="break-words">
                  {renderInlineFormatting(line, onOpenAnime, k)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------- RunCheck Steps Timeline Card */

function StepsRunCheckCard({ steps }: { steps: ChatStepItem[] }) {
  const hasRunning = steps.some((s) => s.status === "running" || s.status === "queued");
  const [expanded, setExpanded] = useState(true);

  if (steps.length === 0) return null;

  const doneCount = steps.filter((s) => s.status === "done").length;
  const hasError = steps.some((s) => s.status === "error");
  const headerStatus: RunCheckStatus = hasRunning ? "running" : hasError ? "error" : "done";

  return (
    <div
      data-testid="nocturia-ai-steps-card"
      className="mb-2 overflow-hidden rounded-2xl border border-white/16 bg-white/[0.08]"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-white/[0.04]"
      >
        <span className="flex min-w-0 items-center gap-2 text-[11.5px] font-medium text-white/85">
          <RunCheck status={headerStatus} size={15} />
          <span className="truncate">
            {hasRunning
              ? "En cours…"
              : hasError
                ? "Interrompu"
                : `${doneCount}/${steps.length} vérifié${steps.length > 1 ? "s" : ""}`}
          </span>
        </span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-white/45" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/45" />
        )}
      </button>

      {expanded ? (
        <div className="space-y-1.5 border-t border-white/[0.07] px-3 py-2">
          {steps.map((step) => (
            <div key={step.key} className="flex items-start gap-2 text-[11.5px]">
              <RunCheck status={step.status} size={14} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-white/85">{step.label}</p>
                {step.summary ? (
                  <p className="truncate text-[10.5px] text-white/50">{step.summary}</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------- Level Bars (Preset Switcher) */

function LevelBars({ level, active }: { level: 1 | 2 | 3; active?: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px]" aria-hidden="true">
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          className={cn(
            "w-[2.5px] rounded-full transition-colors",
            bar <= level ? (active ? "bg-white" : "bg-white/75") : "bg-white/20",
          )}
          style={{ height: `${5 + bar * 2.5}px` }}
        />
      ))}
    </span>
  );
}

/* ------------------------------------------- Main Side Chat Panel */

export function NocturiaAiChatPanel({
  open,
  messages,
  busy,
  presetId,
  greeting,
  onPresetChange,
  onSend,
  onStop,
  onReset,
  onClose,
  onOpenAnime,
  onNavigateInternal,
  mentionOptions,
  prefillPrompt,
  onConsumePrefill,
}: NocturiaAiChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<AttachedFileChip[]>([]);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [mentionMenuOpen, setMentionMenuOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const activePreset = getOrbModelPreset(presetId);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (prefillPrompt && open) {
      setDraft(prefillPrompt);
      onConsumePrefill?.();
      textareaRef.current?.focus();
    }
  }, [prefillPrompt, open, onConsumePrefill]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy, open]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft]);

  const filteredMentions = useMemo(() => {
    const q = mentionQuery.trim().toLowerCase();
    if (!q) return mentionOptions.slice(0, 6);
    return mentionOptions
      .filter((m) => m.label.toLowerCase().includes(q) || m.detail.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionOptions, mentionQuery]);

  const handleDraftChange = (value: string) => {
    setDraft(value);
    const mentionMatch = /@([^\s@]{0,24})$/.exec(value);
    if (mentionMatch) {
      setMentionQuery(mentionMatch[1] ?? "");
      setMentionMenuOpen(true);
      setEmojiMenuOpen(false);
      setPresetMenuOpen(false);
    } else if (mentionMenuOpen) {
      setMentionMenuOpen(false);
      setMentionQuery("");
    }
  };

  const insertMention = (option: MentionOption) => {
    const replaced = draft.replace(/@[^\s@]{0,24}$/, `${option.insertText} `);
    setDraft(replaced === draft ? `${draft}${draft ? " " : ""}${option.insertText} ` : replaced);
    setMentionMenuOpen(false);
    setMentionQuery("");
    textareaRef.current?.focus();
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const next: AttachedFileChip[] = [];
    for (const file of Array.from(fileList).slice(0, 3)) {
      const id = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      let excerpt = `Fichier joint : ${file.name} (${Math.max(1, Math.round(file.size / 1024))} Ko)`;
      if (file.type.startsWith("text/") || /\.(json|md|txt|csv|ts|tsx|js)$/i.test(file.name)) {
        try {
          const rawText = await file.text();
          excerpt = `Contenu de ${file.name} :\n${rawText.slice(0, 2200)}`;
        } catch {
          /* keep metadata */
        }
      }
      next.push({ id, name: file.name, excerpt });
    }
    setAttachments((prev) => [...prev, ...next].slice(0, 3));
  };

  const submitCurrent = useCallback(() => {
    const trimmed = draft.trim();
    if ((!trimmed && attachments.length === 0) || busy) return;
    const attachmentBlock =
      attachments.length > 0
        ? `\n\n${attachments.map((a) => `[Pièce jointe: ${a.name}]\n${a.excerpt}`).join("\n\n")}`
        : "";
    onSend(`${trimmed}${attachmentBlock}`.trim());
    setDraft("");
    setAttachments([]);
    setMentionMenuOpen(false);
    setEmojiMenuOpen(false);
    setPresetMenuOpen(false);
  }, [attachments, busy, draft, onSend]);

  const canSend = (draft.trim().length > 0 || attachments.length > 0) && !busy;

  return (
    <AnimatePresence>
      {open ? (
        <motion.section
          data-testid="nocturia-ai-chat-panel"
          aria-label="Discussion avec Yume"
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.97 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-[162px] left-4 z-[56] flex h-[min(520px,calc(100vh-11.5rem))] w-[min(410px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[28px] border border-white/22 bg-white/[0.10] text-white shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-2xl lg:bottom-[104px] lg:left-6 [text-shadow:0_1px_6px_rgba(0,0,0,0.32)]"
        >
          {/* En-tête sobre alignée sur la navbar et la recherche du site */}
          <header className="flex items-center justify-between gap-3 border-b border-white/14 px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/24"
                style={{
                  backgroundColor: "#0b0618",
                  backgroundImage:
                    "radial-gradient(circle at 38% 32%, rgba(56,189,248,0.55), rgba(139,92,246,0.85) 55%, rgba(17,12,34,1) 100%)",
                }}
              >
                <span className="flex items-center gap-[3px]">
                  <span className="h-2 w-[3px] rounded-full bg-white" />
                  <span className="h-2 w-[3px] rounded-full bg-white" />
                </span>
              </span>
              <h2 className="truncate font-serif text-[15px] font-medium tracking-tight text-white">
                Yume
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {messages.length > 0 ? (
                <button
                  type="button"
                  onClick={onReset}
                  title="Nouvelle discussion"
                  aria-label="Nouvelle discussion"
                  className="grid h-8 w-8 place-items-center rounded-full text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                title="Fermer"
                aria-label="Fermer la discussion"
                className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.12] bg-white/[0.06] text-white/75 transition-colors hover:border-white/[0.24] hover:bg-white/[0.12] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          {/* Fil de conversation */}
          <div className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="my-auto px-3 text-center">
                <p className="font-serif text-[18px] font-medium tracking-tight text-white">
                  {greeting}
                </p>
                <p className="mt-1.5 text-xs text-white/80">
                  Pose une question ou demande une idée d'animé.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  return (
                    <div
                      key={msg.id}
                      className={cn("flex flex-col", isUser ? "items-end" : "items-start")}
                    >
                      {isUser ? (
                        <div className="max-w-[86%] rounded-2xl rounded-br-md border border-white/24 bg-white/[0.20] px-3.5 py-2.5 text-[13px] font-medium leading-relaxed text-white backdrop-blur-md">
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        </div>
                      ) : (
                        <div className="w-full max-w-[94%]">
                          {msg.steps && msg.steps.length > 0 ? (
                            <StepsRunCheckCard steps={msg.steps} />
                          ) : null}

                          {msg.content ? (
                            <div
                              className={cn(
                                "rounded-2xl rounded-bl-md border px-3.5 py-2.5",
                                msg.error
                                  ? "border-rose-300/30 bg-rose-500/[0.14] text-rose-50"
                                  : "border-white/16 bg-white/[0.08]",
                              )}
                            >
                              <SafeRichMessage content={msg.content} onOpenAnime={onOpenAnime} />
                            </div>
                          ) : null}

                          {/* Cartes d'animés cliquables */}
                          {msg.animes && msg.animes.length > 0 ? (
                            <div className="mt-2 grid grid-cols-1 gap-1.5">
                              {msg.animes.slice(0, 4).map((anime) => (
                                <button
                                  key={anime.id}
                                  type="button"
                                  onClick={() => onOpenAnime(anime.id)}
                                  className="flex items-center gap-2.5 rounded-2xl border border-white/16 bg-white/[0.08] p-2 text-left transition-colors hover:border-white/30 hover:bg-white/[0.14]"
                                >
                                  {anime.cover ? (
                                    <img
                                      src={anime.cover}
                                      alt={anime.title}
                                      className="h-12 w-9 shrink-0 rounded-lg object-cover"
                                    />
                                  ) : null}
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium text-white">
                                      {anime.title}
                                    </p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] text-white/65">
                                      {anime.score ? (
                                        <span className="inline-flex items-center gap-0.5 text-amber-300">
                                          <Star className="h-2.5 w-2.5 fill-current" />
                                          {(anime.score / 10).toFixed(1)}
                                        </span>
                                      ) : null}
                                      {anime.year ? <span>{anime.year}</span> : null}
                                      {anime.episodes ? <span>{anime.episodes} ép.</span> : null}
                                    </div>
                                  </div>
                                </button>
                              ))}
                            </div>
                          ) : null}

                          {/* Raccourcis sûrs vers les pages existantes du site */}
                          {msg.actions && msg.actions.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {msg.actions
                                .filter((act) => isLiveSiteRoute(act.href))
                                .slice(0, 4)
                                .map((act) => (
                                  <button
                                    key={act.id}
                                    type="button"
                                    onClick={() => onNavigateInternal(act.href)}
                                    className="inline-flex items-center gap-1 rounded-full border border-white/18 bg-white/[0.1] px-2.5 py-1 text-[11px] font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.18] hover:text-white"
                                  >
                                    <span>{act.label}</span>
                                    <ArrowUpRight className="h-3 w-3 opacity-75" />
                                  </button>
                                ))}
                            </div>
                          ) : null}

                          {/* Sources web vérifiées */}
                          {msg.sources && msg.sources.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {msg.sources.slice(0, 4).map((src, sIdx) => {
                                const clean = safeExternalUrl(src.url);
                                if (!clean) return null;
                                return (
                                  <a
                                    key={`${clean}-${sIdx}`}
                                    href={clean}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-2.5 py-1 text-[10.5px] text-white/80 transition-colors hover:border-white/30 hover:bg-white/[0.14] hover:text-white"
                                  >
                                    <Globe className="h-3 w-3 shrink-0 opacity-75" />
                                    <span className="max-w-[160px] truncate">{src.title}</span>
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-65" />
                                  </a>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={scrollEndRef} />
              </div>
            )}
          </div>

          {/* Zone de saisie sobre */}
          <div className="relative border-t border-white/14 p-3">
            {/* Popover @mentions */}
            <AnimatePresence>
              {mentionMenuOpen && filteredMentions.length > 0 ? (
                <motion.div
                  data-testid="nocturia-ai-mention-menu"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="mb-2 max-h-44 overflow-y-auto rounded-2xl border border-white/24 bg-white/[0.16] p-1.5 text-white shadow-[0_8px_28px_-10px_rgba(0,0,0,0.42)] backdrop-blur-2xl"
                >
                  {filteredMentions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => insertMention(opt)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.14]"
                    >
                      <span className="truncate text-xs font-medium text-white">{opt.label}</span>
                      <span className="shrink-0 text-[10.5px] text-white/75">{opt.detail}</span>
                    </button>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>

            {/* Popover sélecteur de rythme */}
            <AnimatePresence>
              {presetMenuOpen ? (
                <motion.div
                  data-testid="nocturia-ai-preset-menu"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="mb-2 space-y-1 rounded-2xl border border-white/24 bg-white/[0.16] p-1.5 text-white shadow-[0_8px_28px_-10px_rgba(0,0,0,0.42)] backdrop-blur-2xl"
                >
                  {ORB_MODEL_PRESETS.map((preset) => {
                    const selected = preset.id === presetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onPresetChange(preset.id);
                          setPresetMenuOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                          selected ? "bg-white/[0.22] text-white" : "hover:bg-white/[0.12]",
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <LevelBars level={preset.level} active={selected} />
                            <span className="text-xs font-medium text-white">{preset.label}</span>
                          </div>
                          <p className="mt-0.5 truncate text-[10.5px] text-white/80">
                            {preset.description}
                          </p>
                        </div>
                        {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-white" /> : null}
                      </button>
                    );
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>

            {/* Popover émojis */}
            <AnimatePresence>
              {emojiMenuOpen ? (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="mb-2 flex flex-wrap gap-1 rounded-2xl border border-white/24 bg-white/[0.16] p-2 text-white shadow-[0_8px_28px_-10px_rgba(0,0,0,0.42)] backdrop-blur-2xl"
                >
                  {EMOJI_SHORTLIST.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => `${prev}${emoji}`);
                        setEmojiMenuOpen(false);
                        textareaRef.current?.focus();
                      }}
                      className="grid h-8 w-8 place-items-center rounded-lg text-base transition-colors hover:bg-white/[0.1]"
                    >
                      {emoji}
                    </button>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {voiceOpen ? (
                <VoiceParticleDictation
                  key="voice-dictation"
                  onCommit={(transcript) => {
                    setDraft((prev) => (prev ? `${prev} ${transcript}` : transcript));
                    setVoiceOpen(false);
                    window.setTimeout(() => textareaRef.current?.focus(), 60);
                  }}
                  onCancel={() => setVoiceOpen(false)}
                />
              ) : (
                <motion.div
                  key="text-composer"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="rounded-2xl border border-white/18 bg-white/[0.08] p-2 transition-colors focus-within:border-white/34"
                >
                  {/* Pièces jointes */}
                  {attachments.length > 0 ? (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {attachments.map((file) => (
                        <span
                          key={file.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.07] px-2.5 py-0.5 text-[11px] text-white/85"
                        >
                          <FileText className="h-3 w-3 text-white/60" />
                          <span className="max-w-[140px] truncate">{file.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((item) => item.id !== file.id))
                            }
                            aria-label={`Retirer ${file.name}`}
                            className="text-white/55 hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <textarea
                    ref={textareaRef}
                    data-testid="nocturia-ai-input"
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        submitCurrent();
                      }
                    }}
                    rows={1}
                    placeholder="Écrire un message…"
                    className="max-h-32 min-h-[36px] w-full resize-none bg-transparent px-1.5 py-1 text-[13.5px] leading-relaxed text-white placeholder:text-white/65 focus:outline-none"
                  />

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleFilesSelected(e.target.files);
                      e.target.value = "";
                    }}
                  />

                  {/* Barre d'outils composer */}
                  <div className="mt-1.5 flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Joindre un fichier"
                        aria-label="Joindre un fichier"
                        className="grid h-7 w-7 place-items-center rounded-full text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMentionMenuOpen((prev) => !prev);
                          setEmojiMenuOpen(false);
                          setPresetMenuOpen(false);
                        }}
                        title="Mentionner"
                        aria-label="Mentionner"
                        className="grid h-7 w-7 place-items-center rounded-full text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white"
                      >
                        <AtSign className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEmojiMenuOpen((prev) => !prev);
                          setMentionMenuOpen(false);
                          setPresetMenuOpen(false);
                        }}
                        title="Ajouter un émoji"
                        aria-label="Ajouter un émoji"
                        className="grid h-7 w-7 place-items-center rounded-full text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white"
                      >
                        <Smile className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        data-testid="nocturia-ai-preset-trigger"
                        onClick={() => {
                          setPresetMenuOpen((prev) => !prev);
                          setEmojiMenuOpen(false);
                          setMentionMenuOpen(false);
                        }}
                        className="ml-1 inline-flex h-7 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-2.5 text-[11px] font-medium text-white/80 transition-colors hover:border-white/[0.2] hover:bg-white/[0.1] hover:text-white"
                      >
                        <LevelBars level={activePreset.level} active />
                        <span>{activePreset.label}</span>
                        <ChevronDown className="h-3 w-3 text-white/45" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {draft.length > 0 ? (
                        <span className="font-mono text-[10px] text-white/40 tabular-nums">
                          {draft.length}
                        </span>
                      ) : null}

                      <button
                        type="button"
                        data-testid="nocturia-ai-mic-button"
                        onClick={() => {
                          setVoiceOpen(true);
                          setPresetMenuOpen(false);
                          setEmojiMenuOpen(false);
                          setMentionMenuOpen(false);
                        }}
                        title="Dictée vocale"
                        aria-label="Activer la dictée vocale"
                        className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.12] bg-white/[0.06] text-white/75 transition-colors hover:border-white/[0.24] hover:bg-white/[0.12] hover:text-white"
                      >
                        <Mic className="h-3.5 w-3.5" />
                      </button>

                      {busy ? (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.92 }}
                          onClick={onStop}
                          aria-label="Arrêter"
                          className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.16] text-white transition-colors hover:bg-white/[0.24]"
                        >
                          <Square className="h-3 w-3 fill-current" />
                        </motion.button>
                      ) : (
                        <motion.button
                          type="button"
                          data-testid="nocturia-ai-send-button"
                          whileTap={{ scale: 0.92 }}
                          disabled={!canSend}
                          onClick={submitCurrent}
                          aria-label="Envoyer"
                          className={cn(
                            "grid h-8 w-8 place-items-center rounded-full transition-colors",
                            canSend
                              ? "border border-white/30 bg-white/[0.24] text-white hover:bg-white/[0.34]"
                              : "cursor-not-allowed bg-white/[0.08] text-white/40",
                          )}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </motion.button>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.section>
      ) : null}
    </AnimatePresence>
  );
}
