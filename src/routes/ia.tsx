import { createFileRoute, Link } from "@tanstack/react-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, CircleAlert, RotateCcw } from "lucide-react";
import { AiPromptBox } from "@/components/ui/ai-prompt-box";
import { AiToolSteps, type AiToolStep } from "@/components/ui/ai-tool-steps";
import { TextShimmer } from "@/components/ui/text-shimmer";
import { CINEMA_EASE, CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { AI_STARTER_PROMPT_KEY, buildClientUserContext } from "@/lib/ai-user-context";

export const Route = createFileRoute("/ia")({
  head: () => ({
    meta: [
      { title: "Programmateur — Nocturia" },
      {
        name: "description",
        content:
          "Décrivez une ambiance, un studio ou une durée : le programmateur Nocturia explore le catalogue et votre historique.",
      },
      { property: "og:title", content: "Programmateur — Nocturia" },
      { property: "og:description", content: "Trouver un animé à regarder ce soir." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AssistantIa,
});

/* ------------------------------------------------------------------ types */

interface AiAnime {
  id: number;
  title: string;
  cover?: string | null;
  description?: string | null;
  score?: number | null;
  genres: string[];
  episodes?: number | null;
  format?: string | null;
  status?: string | null;
  year?: number | null;
  studio?: string | null;
}

interface WebResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: AiToolStep[];
  anime?: AiAnime[];
  sources?: WebResult[];
  error?: string;
}

interface AiStatus {
  configured: boolean;
  cooldownMs: number;
}

const STORAGE_KEY = "nocturia.ai.conversation";
const COOLDOWN_KEY = "nocturia.ai.cooldown_until";
const DEFAULT_COOLDOWN_MS = 8_000;

const CURATED_PROMPTS = [
  {
    index: "01",
    title: "Thriller psychologique court",
    prompt: "Un thriller psychologique en douze épisodes avec une vraie tension",
  },
  {
    index: "02",
    title: "Dans la lignée de mes séances",
    prompt: "Des animés proches de ce que j'ai regardé récemment",
  },
  {
    index: "03",
    title: "Sorties marquantes de la saison",
    prompt: "Les sorties de la saison en cours qui valent vraiment le détour",
  },
  {
    index: "04",
    title: "Un film ou une série pour ce soir",
    prompt: "Un animé court et marquant à commencer ce soir",
  },
] as const;

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/* ------------------------------------------------------- rendu du texte */

function renderInline(text: string, keyPrefix: string) {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[anime:\d+\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={key} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const id = Number(token.slice(7, -1));
      nodes.push(
        <Link
          key={key}
          to="/anime/$id"
          params={{ id: String(id) }}
          className="mx-0.5 inline-flex items-center gap-0.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
        >
          Voir la fiche
          <ArrowUpRight className="h-3 w-3" />
        </Link>,
      );
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

const RichText = memo(function RichText({ text }: { text: string }) {
  const blocks = useMemo(() => text.split(/\n{2,}/).filter((block) => block.trim()), [text]);
  return (
    <div className="space-y-3 text-[15px] leading-[1.72] text-foreground/85">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n").filter((line) => line.trim());
        const isList = lines.length > 0 && lines.every((line) => /^\s*[-*•]\s+/.test(line));
        if (isList) {
          return (
            <ul key={blockIndex} className="space-y-2">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex} className="flex gap-3">
                  <span className="mt-[10px] h-[3px] w-2 shrink-0 bg-primary/80" />
                  <span>
                    {renderInline(line.replace(/^\s*[-*•]\s+/, ""), `${blockIndex}-${lineIndex}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={blockIndex} className="whitespace-pre-wrap">
            {renderInline(block, String(blockIndex))}
          </p>
        );
      })}
    </div>
  );
});

/* --------------------------------------------------------------- résultats */

const AnimeResultCard = memo(function AnimeResultCard({ anime }: { anime: AiAnime }) {
  const metaParts = [
    anime.year,
    anime.format,
    anime.episodes ? `${anime.episodes} ép.` : null,
    anime.score ? `${Math.round(anime.score)}%` : null,
  ].filter(Boolean);

  return (
    <Link
      to="/anime/$id"
      params={{ id: String(anime.id) }}
      className="group flex gap-3.5 rounded-xl border border-white/[0.09] bg-[#131318] p-2.5 transition-colors duration-150 hover:border-white/25 hover:bg-[#18181e]"
    >
      <div className="h-[80px] w-[56px] shrink-0 overflow-hidden rounded-lg bg-white/[0.05]">
        {anime.cover ? (
          <img
            src={anime.cover}
            alt={anime.title}
            width={56}
            height={80}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center py-0.5">
        <p className="truncate text-[14px] font-semibold text-foreground transition-colors group-hover:text-primary">
          {anime.title}
        </p>
        {metaParts.length > 0 ? (
          <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground tabular-nums">
            {metaParts.join(" · ")}
          </p>
        ) : null}
        {anime.genres.length > 0 ? (
          <p className="mt-1 truncate text-[11.5px] text-muted-foreground/75">
            {anime.genres.slice(0, 3).join(" / ")}
          </p>
        ) : null}
      </div>
    </Link>
  );
});

const SourceList = memo(function SourceList({ sources }: { sources: WebResult[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-4 border-t border-white/[0.08] pt-3">
      <p className="mb-1.5 font-mono text-[10.5px] tracking-[0.14em] text-muted-foreground/80 uppercase">
        Sources consultées
      </p>
      <ul className="space-y-1">
        {sources.slice(0, 5).map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-baseline gap-2.5 rounded-lg px-1.5 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground"
            >
              <span className="shrink-0 font-mono text-[10.5px] text-primary">{source.source}</span>
              <span className="truncate">{source.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
});

const MessageRow = memo(function MessageRow({ message }: { message: Message }) {
  if (message.role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: CINEMA_EASE }}
        className="flex justify-end"
      >
        <div className="max-w-[86%] rounded-2xl rounded-br-sm border border-white/[0.1] bg-white/[0.06] px-4 py-3 text-[14.5px] leading-relaxed text-foreground sm:max-w-[74%]">
          {message.content}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: CINEMA_EASE }}
      className="border-t border-white/[0.07] pt-5 first:border-t-0 first:pt-0"
    >
      <p className="mb-2.5 font-mono text-[10.5px] tracking-[0.16em] text-primary uppercase">
        Programmateur Nocturia
      </p>

      <AiToolSteps steps={message.steps ?? []} />

      {message.error ? (
        <p className="flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.07] px-3.5 py-2.5 text-[13px] text-red-300">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message.error}</span>
        </p>
      ) : message.content ? (
        <RichText text={message.content} />
      ) : (
        <TextShimmer className="text-[13.5px] font-medium">
          Consultation du catalogue et des archives…
        </TextShimmer>
      )}

      {message.anime && message.anime.length > 0 ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {message.anime.slice(0, 8).map((anime) => (
            <AnimeResultCard key={anime.id} anime={anime} />
          ))}
        </div>
      ) : null}

      <SourceList sources={message.sources ?? []} />
    </motion.div>
  );
});

/* ------------------------------------------------------------------ page */

function AssistantIa() {
  const { user } = useAuth();
  const { activeProfile, watchList, watchHistory } = useProfile();
  const { preferences } = useThemePreferences();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus>({
    configured: true,
    cooldownMs: DEFAULT_COOLDOWN_MS,
  });
  const [error, setError] = useState<string | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownRemainingMs, setCooldownRemainingMs] = useState<number>(0);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const stickRef = useRef(true);

  const startCooldown = useCallback((durationMs: number) => {
    const until = Date.now() + Math.max(0, durationMs);
    setCooldownUntil(until);
    setCooldownRemainingMs(Math.max(0, durationMs));
    try {
      sessionStorage.setItem(COOLDOWN_KEY, String(until));
    } catch {
      /* stockage indisponible */
    }
  }, []);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) setMessages(JSON.parse(saved) as Message[]);
      const savedUntil = Number(sessionStorage.getItem(COOLDOWN_KEY) ?? 0);
      if (Number.isFinite(savedUntil) && savedUntil > Date.now()) {
        setCooldownUntil(savedUntil);
        setCooldownRemainingMs(savedUntil - Date.now());
      }
      const starterPrompt = sessionStorage.getItem(AI_STARTER_PROMPT_KEY);
      if (starterPrompt) {
        sessionStorage.removeItem(AI_STARTER_PROMPT_KEY);
        setInput(starterPrompt);
      }
    } catch {
      /* stockage indisponible */
    }
  }, []);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownRemainingMs(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, cooldownUntil - Date.now());
      setCooldownRemainingMs(remaining);
      if (remaining === 0) setCooldownUntil(0);
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  useEffect(() => {
    if (busy) return;
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-20)));
      } catch {
        /* stockage indisponible */
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [messages, busy]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/ai/status", { credentials: "same-origin", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { configured?: boolean; cooldownMs?: number } | null) => {
        if (!payload) return;
        setStatus({
          configured: Boolean(payload.configured),
          cooldownMs:
            typeof payload.cooldownMs === "number" && payload.cooldownMs > 0
              ? payload.cooldownMs
              : DEFAULT_COOLDOWN_MS,
        });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!stickRef.current) return;
    const node = scrollRef.current;
    if (!node) return;
    const frame = window.requestAnimationFrame(() => {
      node.scrollTop = node.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages]);

  const onScroll = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    stickRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 140;
  }, []);

  const patchLastAssistant = useCallback((patch: (message: Message) => Message) => {
    setMessages((current) => {
      for (let index = current.length - 1; index >= 0; index -= 1) {
        const candidate = current[index];
        if (candidate && candidate.role === "assistant") {
          const next = [...current];
          next[index] = patch(candidate);
          return next;
        }
      }
      return current;
    });
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || busy || cooldownRemainingMs > 0) return;
      setError(null);
      setInput("");
      stickRef.current = true;

      const userMessage: Message = { id: newId(), role: "user", content: question };
      const assistantId = newId();
      const history = [...messages, userMessage];
      setMessages([...history, { id: assistantId, role: "assistant", content: "", steps: [] }]);
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let nextCooldown = status.cooldownMs;

      try {
        const clientContext = buildClientUserContext({
          activeProfile,
          fallbackName: user?.globalName ?? user?.discordUsername ?? user?.username ?? null,
          watchList,
          watchHistory,
          preferredLanguage: preferences.defaultLanguage,
          theme: preferences.theme,
          currentPath: "/ia",
        });

        const response = await fetch("/api/ai/chat", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: history.map((message) => ({ role: message.role, content: message.content })),
            clientContext,
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const payload = (await response.json().catch(() => ({}))) as {
            error?: string;
            retryAfterMs?: number;
          };
          if (typeof payload.retryAfterMs === "number" && payload.retryAfterMs > 0) {
            nextCooldown = payload.retryAfterMs;
          }
          throw new Error(payload.error ?? `Erreur ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let text = "";

        const handleEvent = (event: Record<string, unknown>) => {
          const type = String(event["type"] ?? "");
          if (type === "step") {
            const step: AiToolStep = {
              key: newId(),
              name: String(event["name"] ?? ""),
              label: String(event["label"] ?? ""),
              status:
                event["status"] === "error"
                  ? "error"
                  : event["status"] === "done"
                    ? "done"
                    : "running",
              summary: String(event["summary"] ?? ""),
            };
            patchLastAssistant((message) => {
              const steps = [...(message.steps ?? [])];
              const runningIndex = steps.findIndex(
                (item) => item.name === step.name && item.status === "running",
              );
              const existing = runningIndex >= 0 ? steps[runningIndex] : undefined;
              if (step.status === "running") steps.push(step);
              else if (existing) steps[runningIndex] = { ...step, key: existing.key };
              else steps.push(step);
              return { ...message, steps };
            });
          } else if (type === "text") {
            text = String(event["text"] ?? "");
            patchLastAssistant((message) => ({ ...message, content: text }));
          } else if (type === "anime") {
            const items = (event["items"] ?? []) as AiAnime[];
            patchLastAssistant((message) => {
              const merged = new Map<number, AiAnime>();
              for (const item of message.anime ?? []) merged.set(item.id, item);
              for (const item of items) merged.set(item.id, item);
              return { ...message, anime: [...merged.values()] };
            });
          } else if (type === "sources") {
            const items = (event["items"] ?? []) as WebResult[];
            patchLastAssistant((message) => {
              const seen = new Set((message.sources ?? []).map((item) => item.url));
              const merged = [...(message.sources ?? [])];
              for (const item of items) {
                if (!seen.has(item.url)) {
                  merged.push(item);
                  seen.add(item.url);
                }
              }
              return { ...message, sources: merged };
            });
          } else if (type === "error") {
            const failure = String(event["message"] ?? "Une erreur est survenue");
            patchLastAssistant((current) => ({ ...current, error: failure }));
            setError(failure);
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              handleEvent(JSON.parse(line) as Record<string, unknown>);
            } catch {
              /* ligne partielle */
            }
          }
        }
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          patchLastAssistant((message) => ({
            ...message,
            content: message.content || "Recherche arrêtée.",
          }));
        } else {
          const message = caught instanceof Error ? caught.message : "Erreur inattendue";
          setError(message);
          patchLastAssistant((current) => ({ ...current, error: message }));
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
        startCooldown(nextCooldown);
        inputRef.current?.focus();
      }
    },
    [
      activeProfile,
      busy,
      cooldownRemainingMs,
      messages,
      patchLastAssistant,
      preferences.defaultLanguage,
      preferences.theme,
      startCooldown,
      status.cooldownMs,
      user?.discordUsername,
      user?.globalName,
      user?.username,
      watchHistory,
      watchList,
    ],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setInput("");
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const empty = messages.length === 0;
  const coolingDown = !busy && cooldownRemainingMs > 0;

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-8 pt-20 sm:px-6 lg:px-10 lg:pb-16 lg:pt-28">
      <CinemaReveal
        immediate
        className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0e0e12]/90 backdrop-blur-2xl lg:grid lg:min-h-[76vh] lg:grid-cols-[320px_minmax(0,1fr)]"
      >
        {/* ——— RAIL ÉDITORIAL GAUCHE (Desktop uniquement) ——— */}
        <aside className="hidden flex-col justify-between border-r border-white/[0.08] bg-[#0b0b0e] p-7 lg:flex">
          <div>
            <p className="nx-eyebrow text-primary">Conseil sur mesure</p>
            <h1 className="mt-2.5 font-serif text-3xl font-medium leading-tight text-foreground">
              Programmateur
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Décrivez une atmosphère, un studio ou une durée. Nous croisons le catalogue AniList et
              votre historique pour trouver votre prochaine séance.
            </p>
            {!status.configured ? (
              <p className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/[0.07] px-3 py-2 text-xs text-amber-200">
                Clé GROQ_API_KEY requise dans les variables d&apos;environnement.
              </p>
            ) : null}

            <div className="mt-8 border-t border-white/[0.08] pt-6">
              <p className="mb-3 font-mono text-[10.5px] tracking-[0.14em] text-muted-foreground uppercase">
                Idées de séances
              </p>
              <div className="divide-y divide-white/[0.06]">
                {CURATED_PROMPTS.map((item) => (
                  <button
                    key={item.index}
                    type="button"
                    disabled={busy || coolingDown}
                    onClick={() => void send(item.prompt)}
                    className="group flex w-full items-start gap-3 py-3 text-left transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span className="mt-0.5 font-mono text-[11px] text-primary tabular-nums">
                      {item.index}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-medium text-foreground/90 transition-colors group-hover:text-primary">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block line-clamp-2 text-xs text-muted-foreground">
                        {item.prompt}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <AnimatePresence>
            {!empty ? (
              <motion.button
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={reset}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-white/[0.11] bg-white/[0.04] text-xs font-semibold text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Nouvelle conversation
              </motion.button>
            ) : null}
          </AnimatePresence>
        </aside>

        {/* ——— ESPACE DE CONVERSATION PRINCIPAL (Desktop & Mobile) ——— */}
        <section className="flex min-h-[calc(100dvh-10.5rem)] flex-col lg:min-h-0">
          {/* En-tête compact Mobile uniquement */}
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 lg:hidden">
            <div className="min-w-0">
              <h1 className="font-serif text-xl font-medium text-foreground">Programmateur</h1>
              <p className="truncate text-xs text-muted-foreground">
                {status.configured ? "Conseils d'animés sur mesure" : "Clé GROQ_API_KEY requise"}
              </p>
            </div>
            {!empty ? (
              <button
                type="button"
                onClick={reset}
                aria-label="Nouvelle conversation"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.11] bg-white/[0.04] px-3.5 text-xs font-medium text-muted-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Réinitialiser</span>
              </button>
            ) : null}
          </div>

          {/* Fil de discussion */}
          <div
            ref={scrollRef}
            onScroll={onScroll}
            className="flex-1 overflow-y-auto px-4 py-6 sm:px-7 lg:px-10 lg:py-9"
          >
            {empty ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col justify-center py-4">
                <p className="nx-eyebrow text-primary lg:hidden">Séance du soir</p>
                <h2 className="mt-2 font-serif text-3xl font-medium leading-[1.12] tracking-tight text-balance text-foreground sm:text-4xl">
                  Quelle œuvre aimeriez-vous découvrir ce soir&nbsp;?
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                  Indiquez une ambiance, une époque, un réalisateur ou le temps dont vous disposez —
                  nous sélectionnons quelques titres précis plutôt qu&apos;une liste interminable.
                </p>

                {/* Suggestions tactiles rapides sur Mobile (sur Desktop elles sont dans le rail gauche) */}
                <div className="mt-7 divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#121217] lg:hidden">
                  {CURATED_PROMPTS.map((item) => (
                    <button
                      key={item.index}
                      type="button"
                      disabled={busy || coolingDown}
                      onClick={() => void send(item.prompt)}
                      className="flex min-h-[58px] w-full items-center gap-3.5 px-4 py-3 text-left active:bg-white/[0.05] disabled:opacity-45"
                    >
                      <span className="font-mono text-xs text-primary tabular-nums">
                        {item.index}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-foreground">
                          {item.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.prompt}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-8">
                {messages.map((message) => (
                  <MessageRow key={message.id} message={message} />
                ))}
              </div>
            )}
          </div>

          {/* Zone de saisie ancrée en bas */}
          <div className="border-t border-white/[0.08] bg-[#0a0a0d]/80 px-3 py-3.5 backdrop-blur-xl sm:px-6 lg:px-10 lg:py-5">
            <div className="mx-auto max-w-3xl">
              {error && !messages.some((message) => message.error) ? (
                <p className="mb-2.5 flex items-center gap-1.5 px-1 text-xs text-red-300">
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </p>
              ) : null}

              <AiPromptBox
                value={input}
                onChange={setInput}
                onSubmit={() => void send(input)}
                onStop={stop}
                busy={busy}
                cooldownRemainingMs={cooldownRemainingMs}
                cooldownTotalMs={status.cooldownMs}
                inputRef={inputRef}
              />
            </div>
          </div>
        </section>
      </CinemaReveal>
    </div>
  );
}
