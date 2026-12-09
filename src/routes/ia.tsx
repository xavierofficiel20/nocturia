import { createFileRoute, Link } from "@tanstack/react-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Check,
  CircleAlert,
  Globe,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  TrendingUp,
  User,
} from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { BorderBeam } from "@/components/ui/border-beam";
import {
  AI_MODELS,
  DEFAULT_PROVIDER,
  DEFAULT_REASONING,
  type AiModelInfo,
  type ProviderId,
  type ReasoningLevel,
} from "@/lib/ai.catalog";

export const Route = createFileRoute("/ia")({
  head: () => ({
    meta: [
      { title: "Assistant — Nocturia" },
      {
        name: "description",
        content:
          "Demande un animé par ambiance, studio ou nombre d'épisodes : l'assistant fouille le catalogue, le web et ton historique.",
      },
      { property: "og:title", content: "Assistant — Nocturia" },
      { property: "og:description", content: "Trouver un animé à regarder, sans tourner en rond." },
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

interface Step {
  key: string;
  name: string;
  label: string;
  status: "running" | "done" | "error";
  summary: string;
}

interface AssistantMeta {
  provider: string;
  providerLabel: string;
  model: string;
  reasoning: string;
  reason: string;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: Step[];
  anime?: AiAnime[];
  sources?: WebResult[];
  error?: string;
  meta?: AssistantMeta;
}

interface AiStatus {
  configured: boolean;
  authenticated: boolean;
  providers?: { groq: boolean; nvidia: boolean; available: string[] };
  defaults?: { provider: ProviderId; reasoning: ReasoningLevel };
  /** Catalogue réellement servi par les fournisseurs (modèles retirés exclus). */
  models?: AiModelInfo[];
}

interface AiSettings {
  provider: ProviderId;
  model: string;
  reasoning: ReasoningLevel;
}

const STORAGE_KEY = "nocturia.ai.conversation";
const SETTINGS_KEY = "nocturia.ai.settings";

const DEFAULT_SETTINGS: AiSettings = {
  provider: DEFAULT_PROVIDER,
  model: "",
  reasoning: DEFAULT_REASONING,
};

const PROVIDERS: Array<{ id: ProviderId; label: string; hint: string }> = [
  { id: "auto", label: "Auto", hint: "Choisit Groq ou NVIDIA selon la demande" },
  { id: "groq", label: "Groq", hint: "Réponses rapides" },
  { id: "nvidia", label: "NVIDIA", hint: "Modèles plus posés" },
];

const REASONING: Array<{ id: ReasoningLevel; label: string }> = [
  { id: "off", label: "Direct" },
  { id: "low", label: "Léger" },
  { id: "medium", label: "Normal" },
  { id: "high", label: "Poussé" },
];

const START_IDEAS = [
  "Un thriller psychologique en douze épisodes",
  "La suite de ce que j'ai regardé cette semaine",
  "Les sorties de la saison qui valent le détour",
  "Un animé court pour ce soir",
];

const STEP_ICONS: Record<string, typeof Search> = {
  search_catalogue: Search,
  anime_details: BookOpen,
  trending: TrendingUp,
  web_search: Globe,
  my_account: User,
};

function loadSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    const provider: ProviderId =
      parsed.provider === "groq" || parsed.provider === "nvidia" || parsed.provider === "auto"
        ? parsed.provider
        : DEFAULT_SETTINGS.provider;
    const reasoning: ReasoningLevel =
      parsed.reasoning === "off" ||
      parsed.reasoning === "low" ||
      parsed.reasoning === "medium" ||
      parsed.reasoning === "high"
        ? parsed.reasoning
        : DEFAULT_SETTINGS.reasoning;
    return { provider, reasoning, model: typeof parsed.model === "string" ? parsed.model : "" };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function providerSummary(status: AiStatus): string {
  const groq = status.providers?.groq ?? false;
  const nvidia = status.providers?.nvidia ?? false;
  if (groq && nvidia) return "Groq et NVIDIA connectés";
  if (nvidia) return "NVIDIA connecté";
  if (groq) return "Groq connecté";
  return "Aucun fournisseur configuré";
}

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function shortModel(model: string): string {
  if (!model) return "";
  const base = model.includes("/") ? model.slice(model.indexOf("/") + 1) : model;
  return base.length > 34 ? `${base.slice(0, 32)}…` : base;
}

function reasoningLabel(level: string): string {
  return REASONING.find((item) => item.id === level)?.label ?? "Normal";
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
          className="mx-0.5 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary transition hover:bg-primary/20"
        >
          Voir la fiche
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
    <div className="space-y-3 text-[15px] leading-[1.7] text-muted-foreground">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n").filter((line) => line.trim());
        const isList = lines.length > 0 && lines.every((line) => /^\s*[-*•]\s+/.test(line));
        if (isList) {
          return (
            <ul key={blockIndex} className="space-y-1.5">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex} className="flex gap-2.5">
                  <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-primary/80" />
                  <span>{renderInline(line.replace(/^\s*[-*•]\s+/, ""), `${blockIndex}-${lineIndex}`)}</span>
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

/* ------------------------------------------------------------------ orbe */

function AssistantOrb({ active, size = "md" }: { active: boolean; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  const icon = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <span className={`relative grid ${box} shrink-0 place-items-center`} aria-hidden="true">
      <span className={`nx-orb-core absolute inset-0 rounded-full ${active ? "nx-orb-live" : ""}`} />
      <span className="nx-orb-ring absolute inset-0 rounded-full" />
      <span className="relative z-10 grid h-1/2 w-1/2 place-items-center rounded-full bg-background/70 backdrop-blur">
        <Sparkles className={`${icon} ${active ? "animate-pulse text-primary" : "text-muted-foreground"}`} />
      </span>
    </span>
  );
}

/* --------------------------------------------------------------- morceaux */

const ToolStrip = memo(function ToolStrip({ steps }: { steps: Step[] }) {
  if (steps.length === 0) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-1.5">
      {steps.map((step) => {
        const Icon = STEP_ICONS[step.name] ?? Sparkles;
        const running = step.status === "running";
        const failed = step.status === "error";
        return (
          <li
            key={step.key}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${
              failed
                ? "border-red-500/25 bg-red-500/[0.07] text-red-300"
                : running
                  ? "border-primary/30 bg-primary/[0.08] text-foreground"
                  : "border-white/[0.08] bg-white/[0.03] text-muted-foreground"
            }`}
          >
            {running ? (
              <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
            ) : failed ? (
              <CircleAlert className="h-3 w-3 shrink-0" />
            ) : (
              <Icon className="h-3 w-3 shrink-0" />
            )}
            <span className="truncate font-medium">{step.label}</span>
            {step.summary ? (
              <span className="truncate text-muted-foreground/70">· {step.summary}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
});

const AnimeResultCard = memo(function AnimeResultCard({ anime }: { anime: AiAnime }) {
  return (
    <Link
      to="/anime/$id"
      params={{ id: String(anime.id) }}
      className="group flex gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-2.5 transition hover:border-primary/40 hover:bg-primary/[0.05]"
    >
      <div className="h-[80px] w-[56px] shrink-0 overflow-hidden rounded-lg bg-white/5">
        {anime.cover ? (
          <img
            src={anime.cover}
            alt=""
            width={56}
            height={80}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <p className="truncate text-[13px] font-semibold text-foreground">{anime.title}</p>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {[anime.year, anime.format, anime.episodes ? `${anime.episodes} ép.` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {anime.genres.slice(0, 2).map((genre) => (
            <span key={genre} className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-muted-foreground">
              {genre}
            </span>
          ))}
          {anime.score ? (
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
              {Math.round(anime.score)}%
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
});

const SourceList = memo(function SourceList({ sources }: { sources: WebResult[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-4 border-t border-white/[0.06] pt-3">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
        Sources
      </p>
      <ul className="space-y-1">
        {sources.slice(0, 5).map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-baseline gap-2 rounded-lg px-1.5 py-1 text-[12px] text-muted-foreground transition hover:bg-white/[0.04] hover:text-foreground"
            >
              <span className="shrink-0 text-[10px] uppercase tracking-wide text-primary/70">
                {source.source}
              </span>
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
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md border border-primary/25 bg-primary/[0.12] px-4 py-2.5 text-[14px] leading-relaxed text-foreground">
          {message.content}
        </p>
      </div>
    );
  }

  const pending = !message.content && !message.error;
  return (
    <div className="flex gap-3">
      <AssistantOrb active={pending} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold text-foreground">Nocturia</span>
          {message.meta ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-muted-foreground">
              {shortModel(message.meta.model) || message.meta.providerLabel}
              <span className="text-muted-foreground/50">·</span>
              {reasoningLabel(message.meta.reasoning)}
            </span>
          ) : null}
        </div>

        <ToolStrip steps={message.steps ?? []} />

        {message.error ? (
          <p className="flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-[13px] text-red-300">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {message.error}
          </p>
        ) : message.content ? (
          <RichText text={message.content} />
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Je cherche…
          </p>
        )}

        {message.anime && message.anime.length > 0 ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {message.anime.slice(0, 8).map((anime) => (
              <AnimeResultCard key={anime.id} anime={anime} />
            ))}
          </div>
        ) : null}

        <SourceList sources={message.sources ?? []} />
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ page */

function AssistantIa() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [settings, setSettings] = useState<AiSettings>(DEFAULT_SETTINGS);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const stickRef = useRef(true);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) setMessages(JSON.parse(saved) as Message[]);
    } catch {
      /* stockage indisponible */
    }
  }, []);

  useEffect(() => {
    setSettings(loadSettings());
  }, []);

  // L'écriture dans sessionStorage est différée : pendant un flux, elle
  // re-sérialisait toute la conversation à chaque fragment de texte.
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
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* stockage indisponible */
    }
  }, [settings]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/ai/status", { credentials: "same-origin", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: AiStatus | null) => {
        if (!payload) return;
        setStatus({
          configured: Boolean(payload.configured),
          authenticated: Boolean(payload.authenticated),
          ...(payload.providers ? { providers: payload.providers } : {}),
          ...(payload.defaults ? { defaults: payload.defaults } : {}),
          ...(Array.isArray(payload.models) && payload.models.length > 0
            ? { models: payload.models }
            : {}),
        });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // Défilement : on ne suit le flux que si l'utilisateur est déjà en bas,
  // et on le fait dans une frame pour éviter un recalcul à chaque fragment.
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
      if (!question || busy) return;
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

      try {
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: history.map((message) => ({ role: message.role, content: message.content })),
            provider: settings.provider,
            model: settings.model || undefined,
            reasoning: settings.reasoning,
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const payload = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error ?? `Erreur ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let text = "";

        const handleEvent = (event: Record<string, unknown>) => {
          const type = String(event["type"] ?? "");
          if (type === "meta") {
            const meta: AssistantMeta = {
              provider: String(event["provider"] ?? ""),
              providerLabel: String(event["providerLabel"] ?? ""),
              model: String(event["model"] ?? ""),
              reasoning: String(event["reasoning"] ?? ""),
              reason: String(event["reason"] ?? ""),
            };
            patchLastAssistant((message) => ({ ...message, meta }));
          } else if (type === "step") {
            const step: Step = {
              key: newId(),
              name: String(event["name"] ?? ""),
              label: String(event["label"] ?? ""),
              status:
                event["status"] === "error" ? "error" : event["status"] === "done" ? "done" : "running",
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
        inputRef.current?.focus();
      }
    },
    [busy, messages, patchLastAssistant, settings],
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

  const catalogue = status?.models?.length ? status.models : AI_MODELS;
  const availableModels = useMemo(() => {
    if (settings.provider === "auto") return catalogue;
    return catalogue.filter((model) => model.provider === settings.provider);
  }, [catalogue, settings.provider]);

  const empty = messages.length === 0;

  return (
    <div>
      <PageHeader eyebrow="Assistant" title="Trouver quoi regarder">
        Décris ce qui te tente : une ambiance, un studio, un nombre d'épisodes. L'assistant regarde dans
        le catalogue, sur le web et dans ton historique avant de répondre.
      </PageHeader>

      <div className="mx-auto max-w-[1240px] px-4 pb-14 sm:px-8">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          {/* ------------------------------------------------ conversation */}
          <section className="relative flex min-h-[68vh] flex-col overflow-hidden rounded-[24px] border border-white/[0.08] bg-[#12131a]/80 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <AssistantOrb active={busy} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-foreground">Nocturia</p>
                  <p className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        status == null
                          ? "bg-white/30"
                          : status.configured
                            ? "bg-emerald-400"
                            : "bg-amber-400"
                      }`}
                    />
                    {status == null
                      ? "Connexion…"
                      : status.configured
                        ? providerSummary(status)
                        : "Clé manquante : GROQ_API_KEY ou NVIDIA_API_KEY"}
                  </p>
                </div>
              </div>
              {!empty ? (
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground transition hover:border-white/20 hover:text-foreground"
                >
                  <RotateCcw className="h-3 w-3" /> Repartir de zéro
                </button>
              ) : null}
            </div>

            <div
              ref={scrollRef}
              onScroll={onScroll}
              className="relative flex-1 overflow-y-auto px-4 py-5 sm:px-6"
            >
              {empty ? (
                <div className="flex min-h-[38vh] flex-col justify-center py-6">
                  <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-foreground sm:text-[30px]">
                    Qu'est-ce qu'on regarde
                    <span className="block bg-gradient-to-r from-primary to-primary/40 bg-clip-text text-transparent">
                      ce soir ?
                    </span>
                  </h2>
                  <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted-foreground">
                    Pas besoin de titre exact. Une envie suffit : « un truc court et sombre », « la suite
                    de ce que j'ai vu », « ce qui sort cette saison ».
                  </p>
                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    {START_IDEAS.map((idea) => (
                      <button
                        key={idea}
                        type="button"
                        onClick={() => void send(idea)}
                        className="group flex items-start gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-left text-[12.5px] leading-snug text-muted-foreground transition hover:border-primary/35 hover:bg-primary/[0.05] hover:text-foreground"
                      >
                        <ArrowUp className="mt-0.5 h-3 w-3 shrink-0 rotate-45 text-primary/60 transition group-hover:text-primary" />
                        {idea}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {messages.map((message) => (
                    <MessageRow key={message.id} message={message} />
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-white/[0.06] bg-[#0e0f15]/60 px-3 pb-3 pt-3 sm:px-4">
              {error && !messages.some((message) => message.error) ? (
                <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] text-red-300">
                  <CircleAlert className="h-3 w-3" /> {error}
                </p>
              ) : null}
              <BorderBeam size="sm" colorVariant="primary" radius={18} duration={9}>
                <div className="rounded-[18px] border border-white/[0.08] bg-[#15161d]">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void send(input);
                      }
                    }}
                    rows={1}
                    placeholder="Écris ce que tu cherches…"
                    className="max-h-32 w-full resize-none bg-transparent px-4 pt-3.5 text-[14px] leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
                    <p className="hidden text-[10.5px] text-muted-foreground/60 sm:block">
                      Entrée pour envoyer · Maj + Entrée pour aller à la ligne
                    </p>
                    {busy ? (
                      <button
                        type="button"
                        onClick={stop}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-foreground transition hover:bg-white/10"
                      >
                        <Square className="h-2.5 w-2.5" /> Arrêter
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void send(input)}
                        disabled={!input.trim()}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-[11px] font-bold text-primary-foreground transition disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        Envoyer <ArrowUp className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </BorderBeam>
            </div>
          </section>

          {/* ----------------------------------------------------- réglages */}
          <aside className="space-y-3 lg:sticky lg:top-24">
            <div className="rounded-[20px] border border-white/[0.08] bg-[#12131a]/80 p-4 backdrop-blur-xl">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
                Réglages
              </p>

              <p className="mb-1.5 text-[11px] font-medium text-foreground">Fournisseur</p>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.04] p-1">
                {PROVIDERS.map((provider) => {
                  const active = settings.provider === provider.id;
                  const offline =
                    provider.id === "groq"
                      ? status != null && !status.providers?.groq
                      : provider.id === "nvidia"
                        ? status != null && !status.providers?.nvidia
                        : false;
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      title={offline ? "Aucune clé configurée pour ce fournisseur" : provider.hint}
                      onClick={() =>
                        setSettings((current) => ({ ...current, provider: provider.id, model: "" }))
                      }
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                        active
                          ? "bg-primary/20 text-foreground shadow-[inset_0_0_0_1px] shadow-primary/30"
                          : "text-muted-foreground hover:text-foreground"
                      } ${offline ? "opacity-40" : ""}`}
                    >
                      {provider.label}
                    </button>
                  );
                })}
              </div>

              <label className="mt-3.5 block text-[11px] font-medium text-foreground" htmlFor="ia-model">
                Modèle
              </label>
              <select
                id="ia-model"
                value={settings.model}
                onChange={(event) =>
                  setSettings((current) => ({ ...current, model: event.target.value }))
                }
                className="mt-1.5 w-full appearance-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[12px] text-foreground outline-none transition hover:border-white/15 focus:border-primary/50"
              >
                <option value="">Automatique</option>
                {availableModels.map((model) => (
                  <option key={`${model.provider}-${model.id}`} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </select>

              <p className="mt-3.5 mb-1.5 text-[11px] font-medium text-foreground">Réflexion</p>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.04] p-1">
                {REASONING.map((level) => (
                  <button
                    key={level.id}
                    type="button"
                    onClick={() => setSettings((current) => ({ ...current, reasoning: level.id }))}
                    className={`rounded-lg px-1 py-1.5 text-[10.5px] font-semibold transition ${
                      settings.reasoning === level.id
                        ? "bg-primary/20 text-foreground shadow-[inset_0_0_0_1px] shadow-primary/30"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {level.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground/70">
                Plus de réflexion : réponses mieux argumentées, un peu plus lentes.
              </p>
            </div>

            <div className="rounded-[20px] border border-white/[0.08] bg-[#12131a]/80 p-4 backdrop-blur-xl">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
                Pour démarrer
              </p>
              <ul className="space-y-1">
                {START_IDEAS.map((idea) => (
                  <li key={idea}>
                    <button
                      type="button"
                      onClick={() => void send(idea)}
                      className="w-full rounded-lg px-1.5 py-1.5 text-left text-[12px] leading-snug text-muted-foreground transition hover:bg-white/[0.04] hover:text-foreground"
                    >
                      {idea}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <p className="flex items-start gap-1.5 px-1 text-[10.5px] leading-relaxed text-muted-foreground/60">
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-primary/60" />
              La conversation reste dans cet onglet et disparaît quand tu le fermes.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
