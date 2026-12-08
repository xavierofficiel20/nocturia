import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  AtSign,
  BookOpen,
  Bot,
  ChevronRight,
  CircleAlert,
  Globe,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Square,
  User,
  Wand2,
} from "lucide-react";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { BorderBeam } from "@/components/ui/border-beam";

export const Route = createFileRoute("/ia")({
  head: () => ({
    meta: [
      { title: "Assistant IA — Nocturia" },
      {
        name: "description",
        content:
          "Demande à Nocturia IA de trouver un animé, d'explorer le catalogue ou de te conseiller selon ton historique.",
      },
      { property: "og:title", content: "Assistant IA — Nocturia" },
      { property: "og:description", content: "Recherche et recommandations d'animés par IA." },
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

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: Step[];
  anime?: AiAnime[];
  sources?: WebResult[];
  error?: string;
}

const STORAGE_KEY = "nocturia.ai.conversation";

const SUGGESTIONS = [
  "Trouve-moi un animé sombre et psychologique en 12 épisodes",
  "Quels sont les animés les plus populaires cette saison ?",
  "Conseille-moi une suite à ce que j'ai regardé récemment",
  "Quelles sont les sorties annoncées pour l'anime de l'année ?",
];

const STEP_ICONS: Record<string, typeof Search> = {
  search_catalogue: Search,
  anime_details: BookOpen,
  trending: Sparkles,
  web_search: Globe,
  my_account: User,
};

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/* ------------------------------------------------------- rendu du texte IA */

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

function RichText({ text }: { text: string }) {
  const blocks = useMemo(() => text.split(/\n{2,}/).filter((block) => block.trim()), [text]);
  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-muted-foreground">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n").filter((line) => line.trim());
        const isList = lines.every((line) => /^\s*[-*•]\s+/.test(line));
        if (isList) {
          return (
            <ul key={blockIndex} className="space-y-1.5">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex} className="flex gap-2.5">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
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
}

/* ------------------------------------------------------------------ orbe */

function ThinkingOrb({ active }: { active: boolean }) {
  return (
    <div className="relative grid h-11 w-11 shrink-0 place-items-center" aria-hidden={!active}>
      <span
        className={`nx-orb-core absolute inset-0 rounded-full ${active ? "nx-orb-live" : ""}`}
      />
      <span className="nx-orb-ring absolute inset-0 rounded-full" />
      <span className="relative z-10 grid h-6 w-6 place-items-center rounded-full bg-background/70 backdrop-blur">
        <Sparkles className={`h-3.5 w-3.5 ${active ? "animate-pulse text-primary" : "text-muted-foreground"}`} />
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ vues */

function ToolTimeline({ steps }: { steps: Step[] }) {
  if (steps.length === 0) return null;
  return (
    <ol className="mt-3 space-y-1.5">
      {steps.map((step) => {
        const Icon = STEP_ICONS[step.name] ?? Sparkles;
        const running = step.status === "running";
        const failed = step.status === "error";
        return (
          <li
            key={step.key}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition ${
              failed
                ? "border-red-500/25 bg-red-500/5 text-red-300"
                : running
                  ? "border-primary/25 bg-primary/[0.07] text-foreground"
                  : "border-white/10 bg-white/[0.03] text-muted-foreground"
            }`}
          >
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${
                failed ? "bg-red-500/15" : running ? "bg-primary/15 text-primary" : "bg-white/[0.06]"
              }`}
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
            </span>
            <span className="font-medium">{step.label}</span>
            {step.summary ? <span className="text-muted-foreground/80">— {step.summary}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

function AnimeResultCard({ anime }: { anime: AiAnime }) {
  return (
    <Link
      to="/anime/$id"
      params={{ id: String(anime.id) }}
      className="group flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-2.5 transition hover:border-primary/40 hover:bg-primary/[0.06]"
    >
      <div className="h-[86px] w-[60px] shrink-0 overflow-hidden rounded-xl bg-white/5">
        {anime.cover ? (
          <img
            src={anime.cover}
            alt={anime.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{anime.title}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {[anime.year, anime.format, anime.episodes ? `${anime.episodes} ép.` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {anime.genres.slice(0, 2).map((genre) => (
            <span
              key={genre}
              className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-muted-foreground"
            >
              {genre}
            </span>
          ))}
          {anime.score ? (
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
              {anime.score}%
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------------ page */

function AssistantIa() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ configured: boolean; authenticated: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) setMessages(JSON.parse(saved) as Message[]);
    } catch {
      /* stockage indisponible */
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      /* stockage indisponible */
    }
  }, [messages]);

  useEffect(() => {
    void fetch("/api/ai/status", { credentials: "same-origin", cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { configured?: boolean; authenticated?: boolean } | null) => {
        if (payload) setStatus({ configured: Boolean(payload.configured), authenticated: Boolean(payload.authenticated) });
      })
      .catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const patchLastAssistant = useCallback((patch: (message: Message) => Message) => {
    setMessages((current) => {
      const next = [...current];
      for (let index = next.length - 1; index >= 0; index -= 1) {
        const candidate = next[index];
        if (candidate && candidate.role === "assistant") {
          next[index] = patch(candidate);
          break;
        }
      }
      return next;
    });
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || busy) return;
      setError(null);
      setInput("");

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
          if (type === "step") {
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
            const failure = String(event["message"] ?? "Erreur inconnue");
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
            content: message.content || "Recherche interrompue.",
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
    [busy, messages, patchLastAssistant],
  );

  const reset = () => {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setInput("");
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  const empty = messages.length === 0;

  return (
    <div>
      <PageHeader eyebrow="Intelligence" title="Assistant IA">
        Pose une question sur n'importe quel animé du catalogue. L'assistant fouille le site, le web et ton
        historique pour répondre.
      </PageHeader>

      <div className="mx-auto max-w-[1100px] px-5 pb-16 sm:px-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status?.configured ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {status == null
              ? "Connexion à l'assistant…"
              : status.configured
                ? "Groq connecté · catalogue, web et compte"
                : "Clé Groq manquante (GROQ_API_KEY)"}
            {status?.authenticated ? <span className="text-primary">· session active</span> : null}
          </div>
          {!empty ? (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:border-white/20 hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" /> Nouvelle discussion
            </button>
          ) : null}
        </div>

        <div className="glass relative overflow-hidden rounded-3xl">
          <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-primary/20 blur-[110px]" />
          <div
            ref={scrollRef}
            className="relative max-h-[62vh] min-h-[320px] overflow-y-auto px-5 py-6 sm:px-7"
          >
            {empty ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center text-center">
                <ThinkingOrb active={busy} />
                <h2 className="mt-5 text-xl font-bold tracking-tight">Que veux-tu regarder ce soir ?</h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  L'assistant connaît tout le catalogue Nocturia, ton historique de visionnage et peut aussi
                  vérifier l'actualité sur internet.
                </p>
                <div className="mt-6 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void send(suggestion)}
                      className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left text-[13px] text-muted-foreground transition hover:border-primary/40 hover:bg-primary/[0.06] hover:text-foreground"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((message) =>
                  message.role === "user" ? (
                    <div key={message.id} className="flex justify-end">
                      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary/15 px-4 py-2.5 text-[15px] text-foreground ring-1 ring-primary/20">
                        {message.content}
                      </p>
                    </div>
                  ) : (
                    <div key={message.id} className="flex gap-3">
                      <ThinkingOrb active={busy && !message.content && !message.error} />
                      <div className="min-w-0 flex-1">
                        <ToolTimeline steps={message.steps ?? []} />

                        {message.content ? (
                          <div className="mt-3">
                            <RichText text={message.content} />
                          </div>
                        ) : null}

                        {message.error ? (
                          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/5 px-3 py-2 text-xs text-red-300">
                            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{message.error}</span>
                          </div>
                        ) : null}

                        {message.anime?.length ? (
                          <div className="mt-4 grid gap-2 sm:grid-cols-2">
                            {message.anime.slice(0, 8).map((anime) => (
                              <AnimeResultCard key={anime.id} anime={anime} />
                            ))}
                          </div>
                        ) : null}

                        {message.sources?.length ? (
                          <div className="mt-4 space-y-1.5">
                            <p className="nx-label text-[10px] text-muted-foreground">Sources web</p>
                            {message.sources.slice(0, 4).map((source) => (
                              <a
                                key={source.url}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block truncate rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-muted-foreground transition hover:border-primary/30 hover:text-foreground"
                              >
                                <span className="font-semibold text-foreground/90">{source.title}</span>
                                <span className="ml-2 text-[10px] uppercase tracking-wide">{source.source}</span>
                              </a>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
          </div>

          <div className="relative border-t border-white/10 bg-background/40 p-4 sm:p-5">
            <BorderBeam
              size="md"
              colorVariant="colorful"
              radius={18}
              duration={7}
              className="bg-white/[0.04] backdrop-blur"
            >
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void send(input);
                }}
                className="flex flex-col gap-1.5 p-2"
              >
                <div className="flex items-center gap-1.5 px-0.5">
                  <span className="nx-chip" title="Contexte envoyé avec la question">
                    <AtSign className="h-3.5 w-3.5" />
                    <span className="sr-only">Contexte</span>
                  </span>
                  <span className="nx-chip" title="Mode agent : catalogue, fiches, tendances, web et compte">
                    Agent
                    <ChevronRight className="h-3 w-3" />
                  </span>
                  <span className="nx-chip" title="Le modèle est choisi automatiquement côté serveur">
                    Auto
                    <ChevronRight className="h-3 w-3" />
                  </span>
                </div>
                <div className="flex items-end gap-2">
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
                placeholder="Ex. Un thriller psychologique court, dans le style de Monster"
                className="max-h-32 min-h-[42px] flex-1 resize-none bg-transparent px-3 py-2.5 text-[15px] text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
              />
              {busy ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-muted-foreground transition hover:text-foreground"
                  aria-label="Arrêter la recherche"
                >
                  <Square className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[var(--accent-light)] to-[var(--accent-deep)] text-background transition disabled:opacity-40"
                  aria-label="Envoyer la question"
                >
                  <ArrowUp className="h-4 w-4" strokeWidth={2.6} />
                </button>
              )}
                </div>
              </form>
            </BorderBeam>
            <p className="mt-2 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground/80">
              <Bot className="h-3 w-3" />
              Mémoire limitée à cette conversation · les réponses peuvent contenir des erreurs
              {error ? null : null}
            </p>
          </div>
        </div>

        {status && !status.configured ? (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-400/25 bg-amber-400/5 px-4 py-3 text-xs text-amber-200">
            <Wand2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Ajoute la variable d'environnement <code className="font-mono">GROQ_API_KEY</code> dans
              Settings → Environment variables, puis redéploie pour activer l'assistant.
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
