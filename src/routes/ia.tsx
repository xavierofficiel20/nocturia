import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Building2,
  CalendarClock,
  CircleAlert,
  Clock,
  Dices,
  Info,
  Lock,
  Music,
  Newspaper,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Wrench,
  X,
} from "lucide-react";
import { AiThinkingCard } from "@/components/ui/ai-thinking-card";
import { AiRichMarkdown } from "@/components/ui/ai-rich-markdown";
import type { AiToolStep } from "@/components/ui/ai-tool-steps";
import { ChatReasoning } from "@/components/ui/chat-reasoning";
import {
  COMPOSER_MODEL_PRESETS,
  PromptComposer,
  type ComposerAttachment,
  type ComposerModeId,
} from "@/components/ui/prompt-composer";
import { CINEMA_EASE, CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { useSiteConfig } from "@/lib/site-config";
import { useThemePreferences } from "@/lib/theme";
import { AI_STARTER_PROMPT_KEY, buildClientUserContext } from "@/lib/ai-user-context";
import aiObservatoryImg from "@/assets/images/nocturia_ai_observatory_1797425825910.jpg";
import {
  AI_TOOL_COOLDOWN_MS,
  SITE_TOOL_CATALOG,
  isSafeInternalRoute,
  type AiSiteAction,
} from "@/lib/ai-tools-engine";
import { setAmbientMusicDucked } from "@/lib/ambient-duck";
import { buildPublicPageHead } from "@/lib/seo";
import { formatSuspensionCountdown } from "@/lib/content-safety";
import {
  AI_SAFETY_RULES_CATALOG,
  isActiveAiSuspension,
  type AiAccessStatusPayload,
  type AiSafetyNotice,
} from "@/lib/ai-safety";

export const Route = createFileRoute("/ia")({
  head: () =>
    buildPublicPageHead({
      title: "Assistant Conseiller Animés — Nocturia",
      description:
        "Trouve ton prochain animé en quelques secondes : recommandations sur mesure par genre, durée, ambiance ou studio sur Nocturia.",
      path: "/ia",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Assistant", path: "/ia" },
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

interface ThemeTrackResult {
  id: number;
  title: string;
  artist: string;
  album: string;
  previewUrl: string | null;
  artwork: string | null;
  releaseYear: string | null;
}

interface CharacterResult {
  id: number;
  name: string;
  nativeName: string | null;
  image: string | null;
  favourites: number;
  age: string | null;
  birthday: string | null;
  bio: string | null;
  anime: {
    id: number;
    title: string;
    cover: string | null;
  } | null;
}

interface StudioResult {
  id: number;
  name: string;
  favourites: number;
  siteUrl: string | null;
  topAnime: Array<{
    id: number;
    title: string;
    cover: string | null;
    score: number | null;
    year: number | null;
  }>;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps?: AiToolStep[];
  anime?: AiAnime[];
  sources?: WebResult[];
  themes?: ThemeTrackResult[];
  characters?: CharacterResult[];
  studios?: StudioResult[];
  actions?: AiSiteAction[];
  safety?: AiSafetyNotice;
  error?: string;
}

interface AiStatus {
  configured: boolean;
  cooldownMs: number;
  toolCooldownMs: number;
  toolsCount: number;
}

const STORAGE_KEY = "nocturia.ai.conversation";
const COOLDOWN_KEY = "nocturia.ai.cooldown_until";
const DEFAULT_COOLDOWN_MS = 0;

const CURATED_PROMPTS = [
  {
    index: "01",
    title: "Une pépite pour ce soir",
    mode: "conseil" as ComposerModeId,
    prompt: "Conseille-moi un animé court et marquant en 12 épisodes à commencer ce soir",
  },
  {
    index: "02",
    title: "Météo, heure & devises",
    mode: "general" as ComposerModeId,
    prompt:
      "Donne-moi la météo à Tokyo cette semaine, l'heure actuelle là-bas et combien font 150 EUR en JPY",
  },
  {
    index: "03",
    title: "Départager deux séries",
    mode: "comparateur" as ComposerModeId,
    prompt: "Aide-moi à choisir entre Frieren et Vinland Saga avec un tableau comparatif coloré",
  },
  {
    index: "04",
    title: "Actus tech & dépôts GitHub",
    mode: "general" as ComposerModeId,
    prompt:
      "Quelles sont les dernières actualités tech du moment et les meilleurs projets GitHub en IA ?",
  },
] as const;

const FEATURED_TOOL_SHORTCUTS = [
  { id: "jukebox", icon: Music, mode: "musiques" as ComposerModeId },
  { id: "comparateur", icon: Swords, mode: "comparateur" as ComposerModeId },
  { id: "actus", icon: Newspaper, mode: "conseil" as ComposerModeId },
  { id: "planificateur", icon: CalendarClock, mode: "marathon" as ComposerModeId },
  { id: "studios", icon: Building2, mode: "conseil" as ComposerModeId },
  { id: "roue", icon: Dices, mode: "conseil" as ComposerModeId },
] as const;

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/* ------------------------------------------------------- rendu du texte */

const RichText = memo(function RichText({ text }: { text: string }) {
  const renderAnimeLink = useCallback(
    (animeId: number, key: string) => (
      <Link
        key={key}
        to="/anime/$id"
        params={{ id: String(animeId) }}
        className="mx-0.5 inline-flex items-center gap-0.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
      >
        Voir la fiche
        <ArrowUpRight className="h-3 w-3" />
      </Link>
    ),
    [],
  );

  const renderInternalLink = useCallback(
    (href: string, children: React.ReactNode, key: string) => (
      <Link
        key={key}
        to={href}
        className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
      >
        {children}
      </Link>
    ),
    [],
  );

  return (
    <AiRichMarkdown
      text={text}
      onRenderAnimeLink={renderAnimeLink}
      onRenderInternalLink={renderInternalLink}
    />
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

function toSafeHttpHref(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const SourceList = memo(function SourceList({ sources }: { sources: WebResult[] }) {
  const safeSources = sources
    .slice(0, 5)
    .map((source) => ({ ...source, safeHref: toSafeHttpHref(source.url) }))
    .filter((source): source is WebResult & { safeHref: string } => Boolean(source.safeHref));
  if (safeSources.length === 0) return null;
  return (
    <div className="mt-4 border-t border-white/[0.08] pt-3">
      <p className="mb-1.5 font-mono text-[10.5px] tracking-[0.14em] text-muted-foreground/80 uppercase">
        Sources consultées
      </p>
      <ul className="space-y-1">
        {safeSources.map((source) => (
          <li key={source.safeHref}>
            <a
              href={source.safeHref}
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

const ThemeTrackList = memo(function ThemeTrackList({ tracks }: { tracks: ThemeTrackResult[] }) {
  const [playingId, setPlayingId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setAmbientMusicDucked(false);
    };
  }, []);

  const togglePlay = useCallback(
    (track: ThemeTrackResult) => {
      if (!track.previewUrl) return;
      if (playingId === track.id && audioRef.current) {
        audioRef.current.pause();
        setPlayingId(null);
        setAmbientMusicDucked(false);
        return;
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(track.previewUrl);
      audio.volume = 0.72;
      audio.onended = () => {
        setPlayingId(null);
        setAmbientMusicDucked(false);
      };
      audio.onerror = () => {
        setPlayingId(null);
        setAmbientMusicDucked(false);
      };
      audioRef.current = audio;
      setAmbientMusicDucked(true);
      setPlayingId(track.id);
      void audio.play().catch(() => {
        setPlayingId(null);
        setAmbientMusicDucked(false);
      });
    },
    [playingId],
  );

  if (tracks.length === 0) return null;

  return (
    <div className="mt-4 border-t border-white/[0.08] pt-3.5">
      <p className="mb-2 font-mono text-[10.5px] tracking-[0.14em] text-muted-foreground/80 uppercase">
        Extraits musicaux
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {tracks.slice(0, 6).map((track) => {
          const active = playingId === track.id;
          return (
            <div
              key={track.id}
              className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-2.5 transition-colors hover:border-primary/40"
            >
              <button
                type="button"
                onClick={() => togglePlay(track)}
                disabled={!track.previewUrl}
                aria-label={active ? `Mettre en pause ${track.title}` : `Écouter ${track.title}`}
                className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/[0.06] text-foreground transition-transform active:scale-95 disabled:opacity-40"
              >
                {track.artwork ? (
                  <img
                    src={track.artwork}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover opacity-55"
                  />
                ) : null}
                <span className="relative grid h-7 w-7 place-items-center rounded-full bg-black/70 text-primary">
                  {active ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5 pl-0.5" />
                  )}
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-foreground">{track.title}</p>
                <p className="truncate text-[11.5px] text-muted-foreground">
                  {track.artist}
                  {track.releaseYear ? ` · ${track.releaseYear}` : ""}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

const CharacterResultList = memo(function CharacterResultList({
  characters,
}: {
  characters: CharacterResult[];
}) {
  if (characters.length === 0) return null;
  return (
    <div className="mt-4 border-t border-white/[0.08] pt-3.5">
      <p className="mb-2 font-mono text-[10.5px] tracking-[0.14em] text-muted-foreground/80 uppercase">
        Personnages
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {characters.slice(0, 6).map((character) => (
          <div
            key={character.id}
            className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-2.5"
          >
            <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-white/[0.05]">
              {character.image ? (
                <img
                  src={character.image}
                  alt={character.name}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-foreground">{character.name}</p>
              <p className="mt-0.5 truncate font-mono text-[10.5px] text-muted-foreground">
                {[
                  character.birthday ? `Anniv. ${character.birthday}` : null,
                  character.favourites > 0
                    ? `${character.favourites.toLocaleString("fr-FR")} fav.`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {character.anime ? (
                <Link
                  to="/anime/$id"
                  params={{ id: String(character.anime.id) }}
                  className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[11.5px] text-primary hover:underline"
                >
                  <span className="truncate">{character.anime.title}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </Link>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

const StudioResultList = memo(function StudioResultList({ studios }: { studios: StudioResult[] }) {
  if (studios.length === 0) return null;
  return (
    <div className="mt-4 border-t border-white/[0.08] pt-3.5">
      <p className="mb-2 font-mono text-[10.5px] tracking-[0.14em] text-muted-foreground/80 uppercase">
        Studios d&apos;animation
      </p>
      <div className="space-y-2.5">
        {studios.slice(0, 4).map((studio) => (
          <div
            key={studio.id}
            className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[13.5px] font-semibold text-foreground">{studio.name}</p>
              <span className="font-mono text-[10.5px] text-muted-foreground">
                {studio.favourites.toLocaleString("fr-FR")} favoris
              </span>
            </div>
            {studio.topAnime.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {studio.topAnime.slice(0, 4).map((work) => (
                  <Link
                    key={work.id}
                    to="/anime/$id"
                    params={{ id: String(work.id) }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11.5px] text-foreground/90 transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <span className="max-w-[180px] truncate">{work.title}</span>
                    {work.score ? (
                      <span className="font-mono text-[10px] text-primary">{work.score}%</span>
                    ) : null}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
});

const SiteActionList = memo(function SiteActionList({ actions }: { actions: AiSiteAction[] }) {
  const router = useRouter();
  const safeActions = actions.filter((action) => isSafeInternalRoute(action.href));
  if (safeActions.length === 0) return null;

  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.08] pt-3.5">
      {safeActions.slice(0, 4).map((action) => (
        <button
          key={action.id}
          type="button"
          onClick={() => router.history.push(action.href)}
          className="inline-flex items-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:bg-primary/20"
        >
          <Wrench className="h-3.5 w-3.5 text-primary" />
          <span>{action.label}</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-primary" />
        </button>
      ))}
    </div>
  );
});

const SAFETY_CARD_STYLE: Record<
  AiSafetyNotice["level"],
  {
    container: string;
    label: string;
    icon: typeof ShieldAlert;
    badgeText: string;
  }
> = {
  danger: {
    container: "border border-rose-500/35 bg-rose-500/[0.08] text-rose-100",
    label: "text-rose-300",
    icon: ShieldAlert,
    badgeText: "Demande bloquée",
  },
  warning: {
    container: "border border-amber-500/35 bg-amber-500/[0.08] text-amber-100",
    label: "text-amber-300",
    icon: AlertTriangle,
    badgeText: "Rappel de modération",
  },
  attention: {
    container: "border border-sky-400/30 bg-sky-400/[0.08] text-sky-100",
    label: "text-sky-300",
    icon: Info,
    badgeText: "Information utile",
  },
};

const AiSafetyNoticeCard = memo(function AiSafetyNoticeCard({
  notice,
}: {
  notice: AiSafetyNotice;
}) {
  const style = SAFETY_CARD_STYLE[notice.level];
  const Icon = style.icon;

  return (
    <div
      role={notice.level === "attention" ? "status" : "alert"}
      className={`mb-3.5 rounded-xl p-4 ${style.container}`}
    >
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 shrink-0 ${style.label}`}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`font-mono text-[11px] font-semibold tracking-wider uppercase ${style.label}`}
            >
              {style.badgeText}
            </span>
            <span className="font-mono text-[11px] text-white/60 tabular-nums">
              {notice.ruleId} · {notice.ruleTitle}
            </span>
          </div>

          <p className="text-[13.5px] font-semibold leading-snug text-white">
            {notice.preventionTitle}
          </p>
          <p className="text-[13px] leading-relaxed text-white/85">{notice.preventionMessage}</p>
          {notice.preventionAdvice ? (
            <p className="text-[12px] leading-relaxed text-white/70">{notice.preventionAdvice}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 font-mono text-[11px] text-white/70 tabular-nums">
            <span>Incident transmis au bot de modération</span>
            {typeof notice.warningCount === "number" &&
            typeof notice.warningThreshold === "number" ? (
              <span>
                Avertissements 24h : {notice.warningCount}/{notice.warningThreshold}
              </span>
            ) : null}
            {notice.aiSuspended ? (
              <span className="font-semibold text-red-300">
                Accès IA suspendu ({notice.durationLabel ?? "temporaire"})
              </span>
            ) : null}
            {notice.founderBypass ? (
              <span className="text-emerald-300">Aperçu Fondateur · suspension non appliquée</span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
});

const MessageRow = memo(function MessageRow({
  message,
  isStreaming = false,
  showReasoningAccordion = true,
  onStop,
}: {
  message: Message;
  isStreaming?: boolean;
  showReasoningAccordion?: boolean;
  onStop: () => void;
}) {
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

  const steps = message.steps ?? [];
  const activeStep =
    [...steps].reverse().find((s) => s.status === "waiting" || s.status === "running") ??
    steps[steps.length - 1] ??
    null;
  const isWaitingReply =
    isStreaming && !message.content && !message.error && !message.safety?.blocked;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: CINEMA_EASE }}
      className="border-t border-white/[0.07] pt-5 first:border-t-0 first:pt-0"
    >
      <p className="mb-2 text-xs font-medium text-primary">Assistant Nocturia</p>

      {message.safety ? <AiSafetyNoticeCard notice={message.safety} /> : null}

      {showReasoningAccordion && steps.length > 0 ? (
        <ChatReasoning partsInAccordion={steps} isRunning={isWaitingReply} className="mb-3" />
      ) : null}

      {message.error ? (
        <p className="flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.07] px-3.5 py-2.5 text-[13px] text-red-300">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message.error}</span>
        </p>
      ) : message.content ? (
        <RichText text={message.content} />
      ) : message.safety?.blocked ? null : (
        <AiThinkingCard activeStep={activeStep} onStop={onStop} />
      )}

      {message.anime && message.anime.length > 0 ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {message.anime.slice(0, 8).map((anime) => (
            <AnimeResultCard key={anime.id} anime={anime} />
          ))}
        </div>
      ) : null}

      <ThemeTrackList tracks={message.themes ?? []} />
      <CharacterResultList characters={message.characters ?? []} />
      <StudioResultList studios={message.studios ?? []} />
      <SiteActionList actions={message.actions ?? []} />
      <SourceList sources={message.sources ?? []} />
    </motion.div>
  );
});

/* ------------------------------------------------------------------ page */

function tierToPresetId(tier: "fast" | "balanced" | "reasoning"): string {
  if (tier === "balanced") return "equilibre";
  if (tier === "reasoning") return "approfondi";
  return "rapide";
}

function AssistantIa() {
  const { user } = useAuth();
  const { activeProfile, watchList, watchHistory } = useProfile();
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<ComposerModeId>("conseil");
  const [presetId, setPresetId] = useState<string>(() =>
    tierToPresetId(siteConfig.aiDefaultModelTier),
  );
  const [presetCustomized, setPresetCustomized] = useState(false);
  const [attachment, setAttachment] = useState<ComposerAttachment | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus>({
    configured: true,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    toolCooldownMs: AI_TOOL_COOLDOWN_MS,
    toolsCount: SITE_TOOL_CATALOG.length,
  });
  const [error, setError] = useState<string | null>(null);
  const [aiAccessStatus, setAiAccessStatus] = useState<AiAccessStatusPayload | null>(null);
  const [suspensionNowMs, setSuspensionNowMs] = useState<number>(() => Date.now());
  const [showSafetyRules, setShowSafetyRules] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownRemainingMs, setCooldownRemainingMs] = useState<number>(0);

  useEffect(() => {
    if (!presetCustomized) {
      setPresetId(tierToPresetId(siteConfig.aiDefaultModelTier));
    }
  }, [presetCustomized, siteConfig.aiDefaultModelTier]);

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
    if (!showSafetyRules) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowSafetyRules(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSafetyRules]);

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

  const refreshAiStatus = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/ai/status", {
        credentials: "same-origin",
        cache: "no-store",
        ...(signal ? { signal } : {}),
      });
      if (!response.ok) return;
      const payload = (await response.json()) as {
        enabled?: boolean;
        configured?: boolean;
        cooldownMs?: number;
        toolCooldownMs?: number;
        toolsCount?: number;
        aiAccessStatus?: AiAccessStatusPayload;
      } | null;
      if (!payload) return;
      setStatus({
        configured: payload.enabled !== false && Boolean(payload.configured),
        cooldownMs:
          typeof payload.cooldownMs === "number" && payload.cooldownMs >= 0
            ? payload.cooldownMs
            : DEFAULT_COOLDOWN_MS,
        toolCooldownMs:
          typeof payload.toolCooldownMs === "number" && payload.toolCooldownMs >= 0
            ? payload.toolCooldownMs
            : AI_TOOL_COOLDOWN_MS,
        toolsCount:
          typeof payload.toolsCount === "number" && payload.toolsCount > 0
            ? payload.toolsCount
            : SITE_TOOL_CATALOG.length,
      });
      if (payload.aiAccessStatus) {
        setAiAccessStatus(payload.aiAccessStatus);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshAiStatus(controller.signal);
    return () => controller.abort();
  }, [refreshAiStatus, siteConfig.aiEnabled, siteConfig.aiRequireAuth, user?.discordId]);

  const isAiSuspended = useMemo(
    () =>
      Boolean(
        aiAccessStatus?.suspended &&
        isActiveAiSuspension(aiAccessStatus.suspension, suspensionNowMs),
      ),
    [aiAccessStatus, suspensionNowMs],
  );

  useEffect(() => {
    if (!aiAccessStatus?.suspended) return;
    setSuspensionNowMs(Date.now());
    const timer = window.setInterval(() => {
      const now = Date.now();
      setSuspensionNowMs(now);
      if (
        aiAccessStatus.suspension?.expiresAt &&
        !isActiveAiSuspension(aiAccessStatus.suspension, now)
      ) {
        void refreshAiStatus();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [aiAccessStatus, refreshAiStatus]);

  useEffect(() => {
    if (!stickRef.current || messages.length === 0) return;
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
    async (
      raw: string,
      overrides?: { mode?: ComposerModeId; attachment?: ComposerAttachment | null },
    ) => {
      const activeAttachment =
        overrides && "attachment" in overrides ? (overrides.attachment ?? null) : attachment;
      const activeMode = overrides?.mode ?? mode;
      const trimmed = raw.trim();
      if ((!trimmed && !activeAttachment) || busy || cooldownRemainingMs > 0 || isAiSuspended) {
        return;
      }

      const question =
        trimmed ||
        (activeAttachment
          ? `Identifie l'animé présent sur cette image (${activeAttachment.label}).`
          : "");
      const displayQuestion = activeAttachment
        ? `${question}${trimmed ? `\n[Image jointe : ${activeAttachment.label}]` : ""}`
        : question;

      setError(null);
      setInput("");
      setAttachment(null);
      stickRef.current = true;

      const userMessage: Message = { id: newId(), role: "user", content: displayQuestion };
      const assistantId = newId();
      const history = [...messages, userMessage];
      setMessages([...history, { id: assistantId, role: "assistant", content: "", steps: [] }]);
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let nextCooldown = status.cooldownMs;

      const upsertStep = (step: AiToolStep) => {
        patchLastAssistant((current) => {
          const prev = current.steps ?? [];
          const existingIdx = prev.findIndex((item) => item.key === step.key);
          const nextSteps =
            existingIdx >= 0
              ? prev.map((item, idx) => (idx === existingIdx ? step : item))
              : [...prev, step];
          return { ...current, steps: nextSteps };
        });
      };

      try {
        let modelUserMessage = question;
        let attachedImageUrl: string | undefined =
          activeAttachment?.kind === "url" ? activeAttachment.url : undefined;

        if (activeAttachment?.kind === "file" && activeAttachment.file) {
          upsertStep({
            key: "local_scene_trace",
            name: "identify_anime_scene",
            label: "Analyse de la capture jointe",
            status: "running",
            summary: "",
          });
          const fd = new FormData();
          fd.append("image", activeAttachment.file);
          fd.append("cutBorders", "true");
          const traceRes = await fetch("/api/hub/trace", {
            method: "POST",
            body: fd,
            signal: controller.signal,
          });
          const traceData = (await traceRes.json().catch(() => null)) as {
            ok?: boolean;
            error?: string;
            matches?: Array<{
              anilistId: number | null;
              title: string;
              episode: number | string | null;
              similarity: number;
            }>;
          } | null;

          const top = traceData?.matches?.[0];
          if (traceRes.ok && traceData?.ok && top) {
            const pct = Math.round(top.similarity * 100);
            upsertStep({
              key: "local_scene_trace",
              name: "identify_anime_scene",
              label: "Analyse de la capture jointe",
              status: "done",
              summary: `${top.title} (${pct}%)`,
            });
            modelUserMessage = `${question}\nRésultat d'identification de la capture jointe : "${top.title}"${top.anilistId ? ` (AniList ID ${top.anilistId})` : ""}${top.episode ? `, épisode ${top.episode}` : ""}, fiabilité ${pct}%. Présente cet animé clairement à l'utilisateur et utilise anime_details si tu as son ID.`;
            attachedImageUrl = undefined;
          } else {
            upsertStep({
              key: "local_scene_trace",
              name: "identify_anime_scene",
              label: "Analyse de la capture jointe",
              status: "error",
              summary: traceData?.error ?? "Aucune correspondance fiable",
            });
            modelUserMessage = `${question}\nNote : l'analyse automatique de la capture jointe n'a trouvé aucune correspondance fiable.`;
          }
        }

        const activePreset =
          COMPOSER_MODEL_PRESETS.find((item) => item.id === presetId) ?? COMPOSER_MODEL_PRESETS[1]!;

        const clientContext = buildClientUserContext({
          activeProfile,
          fallbackName: user?.globalName ?? user?.discordUsername ?? user?.username ?? null,
          watchList,
          watchHistory,
          preferredLanguage: preferences.defaultLanguage,
          theme: preferences.theme,
          currentPath: "/ia",
        });

        const outgoingMessages = history.map((message, idx) => ({
          role: message.role,
          content: idx === history.length - 1 ? modelUserMessage : message.content,
        }));

        const response = await fetch("/api/ai/chat", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: outgoingMessages,
            model: activePreset.model,
            reasoning: activePreset.reasoning,
            mode: attachedImageUrl ? "scene" : activeMode,
            ...(attachedImageUrl ? { imageUrl: attachedImageUrl } : {}),
            clientContext,
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const payload = (await response.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
            retryAfterMs?: number;
            safety?: AiSafetyNotice;
            aiAccessStatus?: AiAccessStatusPayload;
          };
          if (typeof payload.retryAfterMs === "number" && payload.retryAfterMs > 0) {
            nextCooldown = payload.retryAfterMs;
          }
          if (payload.aiAccessStatus) {
            setAiAccessStatus(payload.aiAccessStatus);
            setSuspensionNowMs(Date.now());
          }
          const responseSafety = payload.safety;
          if (responseSafety) {
            patchLastAssistant((current) => ({
              ...current,
              safety: responseSafety,
            }));
            return;
          }
          if (payload.code === "AI_SUSPENDED") {
            setMessages((current) => current.slice(0, -1));
            return;
          }
          throw new Error(payload.error ?? `Erreur ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const pendingAnime = new Map<number, AiAnime>();
        const pendingSources: WebResult[] = [];
        const pendingSourceUrls = new Set<string>();
        const pendingThemes = new Map<number, ThemeTrackResult>();
        const pendingCharacters = new Map<number, CharacterResult>();
        const pendingStudios = new Map<number, StudioResult>();
        const pendingActions = new Map<string, AiSiteAction>();
        let pendingSafety: AiSafetyNotice | undefined;
        let pendingText = "";
        let pendingError: string | undefined;
        let published = false;

        const flushPending = () => {
          if (published) return;
          published = true;
          patchLastAssistant((message) => {
            const next: Message = {
              id: message.id,
              role: message.role,
              content: pendingText,
            };
            if (message.steps && message.steps.length > 0) next.steps = message.steps;
            const resolvedSafety = pendingSafety ?? message.safety;
            if (resolvedSafety) next.safety = resolvedSafety;
            if (pendingAnime.size > 0) next.anime = [...pendingAnime.values()];
            if (pendingSources.length > 0) next.sources = pendingSources;
            if (pendingThemes.size > 0) next.themes = [...pendingThemes.values()];
            if (pendingCharacters.size > 0) next.characters = [...pendingCharacters.values()];
            if (pendingStudios.size > 0) next.studios = [...pendingStudios.values()];
            if (pendingActions.size > 0) next.actions = [...pendingActions.values()];
            if (pendingError) next.error = pendingError;
            return next;
          });
          if (pendingError) setError(pendingError);
        };

        const handleEvent = (event: Record<string, unknown>) => {
          const type = String(event["type"] ?? "");
          if (type === "ping" || type === "meta") {
            return;
          } else if (type === "safety") {
            const rawSafety = event["safety"] as AiSafetyNotice | undefined;
            if (rawSafety) {
              pendingSafety = rawSafety;
              patchLastAssistant((message) => ({ ...message, safety: rawSafety }));
              void refreshAiStatus();
            }
          } else if (type === "step") {
            const rawStep = event["step"] as Partial<AiToolStep> | undefined;
            if (!rawStep || !rawStep.key || !rawStep.label) return;
            const step: AiToolStep = {
              key: String(rawStep.key),
              name: String(rawStep.name ?? rawStep.key),
              label: String(rawStep.label),
              status:
                rawStep.status === "waiting" ||
                rawStep.status === "running" ||
                rawStep.status === "error"
                  ? rawStep.status
                  : "done",
              summary: typeof rawStep.summary === "string" ? rawStep.summary : "",
            };
            upsertStep(step);
          } else if (type === "text") {
            pendingText = String(event["text"] ?? "");
          } else if (type === "anime") {
            const items = (event["items"] ?? []) as AiAnime[];
            for (const item of items) pendingAnime.set(item.id, item);
          } else if (type === "sources") {
            const items = (event["items"] ?? []) as WebResult[];
            for (const item of items) {
              if (item?.url && !pendingSourceUrls.has(item.url)) {
                pendingSourceUrls.add(item.url);
                pendingSources.push(item);
              }
            }
          } else if (type === "themes") {
            const items = (event["items"] ?? []) as ThemeTrackResult[];
            for (const item of items) pendingThemes.set(item.id, item);
          } else if (type === "characters") {
            const items = (event["items"] ?? []) as CharacterResult[];
            for (const item of items) pendingCharacters.set(item.id, item);
          } else if (type === "studios") {
            const items = (event["items"] ?? []) as StudioResult[];
            for (const item of items) pendingStudios.set(item.id, item);
          } else if (type === "actions") {
            const items = (event["items"] ?? []) as AiSiteAction[];
            for (const item of items) {
              if (isSafeInternalRoute(item.href)) pendingActions.set(item.id, item);
            }
          } else if (type === "error") {
            pendingError = String(event["message"] ?? "Une erreur est survenue");
          } else if (type === "done") {
            flushPending();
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
        if (buffer.trim()) {
          try {
            handleEvent(JSON.parse(buffer) as Record<string, unknown>);
          } catch {
            /* ignore */
          }
        }
        flushPending();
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
      attachment,
      busy,
      cooldownRemainingMs,
      isAiSuspended,
      messages,
      mode,
      patchLastAssistant,
      preferences.defaultLanguage,
      preferences.theme,
      presetId,
      refreshAiStatus,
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
    setAttachment(null);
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
  const authBlocked = siteConfig.aiRequireAuth && !user;

  if (!siteConfig.aiEnabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-28 sm:px-8">
        <div className="rounded-3xl border border-white/[0.1] bg-[#0e0e13] p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-amber-400/25 bg-amber-500/10 text-amber-300">
            <Bot className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-serif text-2xl font-medium text-foreground">
            Assistant IA temporairement désactivé
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            L&apos;assistant IA est momentanément mis en pause par l&apos;administration du site.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
            >
              Retour à l&apos;accueil
            </Link>
            <Link
              to="/catalogue"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-xs font-semibold text-foreground"
            >
              Explorer le catalogue
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-8 pt-20 sm:px-6 lg:px-10 lg:pb-16 lg:pt-28">
      <CinemaReveal immediate>
        <div className="nx-ai-living-frame">
          <div aria-hidden="true" className="nx-ai-living-glow" />
          <div className="nx-ai-living-inner relative overflow-hidden lg:grid lg:min-h-[76vh] lg:grid-cols-[310px_minmax(0,1fr)]">
            {/* ——— RAIL ÉDITORIAL GAUCHE (Desktop uniquement) ——— */}
            <aside className="hidden flex-col justify-between border-r border-white/[0.08] bg-black/30 p-7 lg:flex">
              <div>
                <p className="nx-eyebrow text-emerald-400">Assistant · Nocturia</p>
                <h1 className="mt-2.5 font-serif text-3xl font-medium leading-tight text-foreground">
                  Assistant
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Conseils animés, ordres de visionnage sans spoilers, recherche web, génériques et
                  fiches détaillées au même endroit.
                </p>
                {!status.configured ? (
                  <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-3 py-2 text-xs text-amber-200">
                    L&apos;assistant est momentanément indisponible.
                  </p>
                ) : null}

                <div className="mt-7 border-t border-white/[0.08] pt-5">
                  <p className="mb-2.5 text-xs font-medium text-muted-foreground">
                    Idées pour commencer
                  </p>
                  <div className="divide-y divide-white/[0.06]">
                    {CURATED_PROMPTS.map((item) => (
                      <button
                        key={item.index}
                        type="button"
                        disabled={busy || coolingDown || isAiSuspended}
                        onClick={() => {
                          setMode(item.mode);
                          void send(item.prompt, { mode: item.mode });
                        }}
                        className="group flex w-full items-start gap-3 py-2.5 text-left transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <span className="mt-0.5 font-mono text-[11px] text-primary tabular-nums">
                          {item.index}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-medium text-foreground/90 transition-colors group-hover:text-primary">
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

              <div className="space-y-3 border-t border-white/[0.07] pt-4">
                <button
                  type="button"
                  onClick={() => setShowSafetyRules(true)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-left text-[11.5px] text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground"
                >
                  <span className="flex items-center gap-2 whitespace-nowrap font-medium text-foreground/85">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>Charte d&apos;utilisation</span>
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </button>

                <p className="flex items-center gap-2 text-[11.5px] leading-snug text-muted-foreground/80">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
                  <span>
                    {status.toolCooldownMs > 0
                      ? `Pause de ${
                          Number.isInteger(status.toolCooldownMs / 1000)
                            ? String(status.toolCooldownMs / 1000)
                            : (status.toolCooldownMs / 1000).toFixed(1).replace(".", ",")
                        } s entre deux recherches.`
                      : "Catalogue, génériques et recherche reliés en direct."}
                  </span>
                </p>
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
                      Nouvelle discussion
                    </motion.button>
                  ) : null}
                </AnimatePresence>
              </div>
            </aside>

            {/* ——— ESPACE DE CONVERSATION PRINCIPAL (Desktop & Mobile) ——— */}
            <section className="flex h-[calc(100dvh-10rem)] flex-col lg:h-auto lg:min-h-0">
              {/* En-tête compact Mobile uniquement */}
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3 lg:hidden">
                <div className="min-w-0">
                  <h1 className="font-serif text-lg font-medium text-foreground">Assistant</h1>
                  <p className="truncate text-xs text-muted-foreground">
                    {status.configured
                      ? "Animés, web, météo, code & outils"
                      : "Momentanément indisponible"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSafetyRules(true)}
                    aria-label="Règles de sécurité IA"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.11] bg-white/[0.04] px-3 text-xs font-medium text-muted-foreground"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    <span>Sécurité</span>
                  </button>
                  {!empty ? (
                    <button
                      type="button"
                      onClick={reset}
                      aria-label="Nouvelle discussion"
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.11] bg-white/[0.04] px-3 text-xs font-medium text-muted-foreground"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Recommencer</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Fil de discussion */}
              <div
                ref={scrollRef}
                onScroll={onScroll}
                className="flex-1 overflow-y-auto px-4 py-5 sm:px-7 lg:px-10 lg:py-9"
              >
                {empty ? (
                  <div className="mx-auto flex max-w-2xl flex-col py-1 lg:h-full lg:justify-center lg:py-4">
                    <div className="nx-liquid-glass relative overflow-hidden rounded-2xl p-6 sm:p-7">
                      <img
                        src={aiObservatoryImg}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0a0c15]/92 via-[#0a0c15]/78 to-[#0a0c15]/48"
                      />
                      <div className="relative z-10">
                        <h2 className="font-serif text-2xl font-medium leading-[1.14] tracking-tight text-balance text-white sm:text-4xl">
                          Que veux-tu explorer ce soir&nbsp;?
                        </h2>
                        <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-white/80 sm:text-[15px]">
                          Demande une recommandation sur mesure, un ordre de visionnage sans
                          spoilers, un générique ou une recherche rapide sur le web.
                        </p>
                      </div>
                    </div>

                    {/* Raccourcis simples et humains */}
                    <div className="mt-6 lg:mt-7">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <p className="text-xs font-medium text-muted-foreground">
                          Exemples de demandes
                        </p>
                        <Link
                          to="/outils"
                          className="hidden shrink-0 items-center gap-1 text-xs font-medium text-emerald-400 hover:underline lg:inline-flex"
                        >
                          <span>Ouvrir l&apos;Atelier</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
                        {FEATURED_TOOL_SHORTCUTS.map(({ id, icon: Icon, mode: shortcutMode }) => {
                          const tool = SITE_TOOL_CATALOG.find((item) => item.id === id);
                          if (!tool) return null;
                          return (
                            <button
                              key={tool.id}
                              type="button"
                              disabled={busy || coolingDown || isAiSuspended}
                              onClick={() => {
                                setMode(shortcutMode);
                                setInput(tool.examplePrompt);
                                inputRef.current?.focus();
                              }}
                              className="nx-liquid-glass-subtle group flex flex-col items-start gap-1.5 rounded-xl p-3 text-left transition-colors hover:border-emerald-400/40 disabled:opacity-45 sm:gap-2 sm:p-3.5"
                            >
                              <Icon className="h-4 w-4 text-emerald-400" />
                              <span className="text-[12.5px] font-semibold leading-tight text-foreground group-hover:text-emerald-300 sm:text-[13px]">
                                {tool.label}
                              </span>
                              <span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground sm:text-[11.5px]">
                                {tool.description}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto max-w-3xl space-y-8">
                    {messages.map((message, index) => (
                      <MessageRow
                        key={message.id}
                        message={message}
                        isStreaming={busy && index === messages.length - 1}
                        showReasoningAccordion={siteConfig.aiReasoningAccordion}
                        onStop={stop}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Zone de saisie ancrée en bas */}
              <div className="border-t border-white/[0.08] bg-[#0b0b0f] px-3 py-3.5 sm:px-6 lg:px-10 lg:py-5">
                <div className="mx-auto max-w-3xl">
                  {isAiSuspended && aiAccessStatus?.suspension ? (
                    <div
                      role="alert"
                      className="nx-liquid-glass-subtle rounded-2xl border-rose-500/35 p-5"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-300">
                            <ShieldAlert className="h-5 w-5" />
                          </span>
                          <div className="min-w-0 space-y-1">
                            <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-rose-300 uppercase">
                              Accès assistant mis en pause
                            </p>
                            <h3 className="font-serif text-lg font-medium text-foreground">
                              L&apos;assistant reprendra automatiquement après le décompte
                            </h3>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {aiAccessStatus.suspension.preventionMessage}
                            </p>
                            <p className="pt-0.5 text-[11.5px] text-foreground/75">
                              Motif : {aiAccessStatus.suspension.reason}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 rounded-xl border border-rose-400/25 bg-black/30 px-4 py-2.5 text-center sm:min-w-[136px]">
                          <p className="font-mono text-[10px] tracking-wider text-rose-300/85 uppercase">
                            Reprise dans
                          </p>
                          <p className="mt-0.5 font-mono text-lg font-semibold text-white tabular-nums">
                            {aiAccessStatus.suspension.expiresAt
                              ? formatSuspensionCountdown(
                                  aiAccessStatus.suspension.expiresAt,
                                  suspensionNowMs,
                                )
                              : "Temporaire"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
                        <button
                          type="button"
                          onClick={() => setShowSafetyRules(true)}
                          className="text-xs font-medium text-muted-foreground underline decoration-white/25 underline-offset-4 hover:text-foreground"
                        >
                          Consulter la charte d&apos;utilisation
                        </button>
                        <Link
                          to="/catalogue"
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.12]"
                        >
                          <span>Retourner au catalogue</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <>
                      {authBlocked ? (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
                          <span className="flex items-center gap-2">
                            <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                            Connexion Discord requise par l&apos;administration pour discuter avec
                            l&apos;assistant.
                          </span>
                          <a
                            href="/api/auth/discord/login?next=%2Fia"
                            className="inline-flex h-8 items-center rounded-full bg-amber-400/20 px-3 font-semibold text-amber-100 transition hover:bg-amber-400/30"
                          >
                            Se connecter avec Discord
                          </a>
                        </div>
                      ) : null}

                      {error && !messages.some((message) => message.error) ? (
                        <p className="mb-2.5 flex items-center gap-1.5 px-1 text-xs text-red-300">
                          <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                          <span>{error}</span>
                        </p>
                      ) : null}

                      <PromptComposer
                        value={input}
                        onChange={setInput}
                        mode={mode}
                        onModeChange={setMode}
                        presetId={presetId}
                        onPresetChange={(nextId) => {
                          setPresetCustomized(true);
                          setPresetId(nextId);
                        }}
                        attachment={attachment}
                        onAttachmentChange={setAttachment}
                        onSubmit={() => {
                          if (authBlocked || isAiSuspended) return;
                          void send(input);
                        }}
                        onStop={stop}
                        busy={busy || authBlocked || isAiSuspended}
                        cooldownRemainingMs={cooldownRemainingMs}
                        cooldownTotalMs={status.cooldownMs}
                        inputRef={inputRef}
                      />
                    </>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </CinemaReveal>

      {showSafetyRules ? (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowSafetyRules(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Charte d'utilisation de l'assistant Nocturia"
            className="nx-liquid-glass max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div>
                <p className="font-mono text-[11px] tracking-wider text-primary uppercase">
                  Charte d&apos;utilisation · Nocturia
                </p>
                <h2 className="mt-1 font-serif text-xl font-medium text-white">
                  Règles de modération de l&apos;assistant
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Ces repères protègent la communauté et rappellent simplement ce qui peut être
                  traité dans le chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSafetyRules(false)}
                aria-label="Fermer les règles de sécurité"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.1] text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {(["danger", "warning", "attention"] as const).map((lvl) => {
                const rules = AI_SAFETY_RULES_CATALOG.filter((r) => r.level === lvl);
                const meta = SAFETY_CARD_STYLE[lvl];
                const LevelIcon = meta.icon;
                return (
                  <div key={lvl} className={`rounded-xl p-4 ${meta.container}`}>
                    <div className="flex items-center gap-2">
                      <LevelIcon className={`h-4 w-4 ${meta.label}`} />
                      <h3 className={`font-mono text-xs font-semibold uppercase ${meta.label}`}>
                        {meta.badgeText}
                      </h3>
                    </div>
                    <ul className="mt-3 space-y-2.5">
                      {rules.map((rule) => (
                        <li
                          key={rule.id}
                          className="border-t border-white/[0.08] pt-2.5 first:border-t-0 first:pt-0"
                        >
                          <p className="text-xs font-semibold text-white">
                            <span className="font-mono text-[11px] text-white/60">{rule.id}</span> ·{" "}
                            {rule.title}
                          </p>
                          <p className="mt-0.5 text-[11.5px] leading-relaxed text-white/80">
                            {rule.description}
                          </p>
                          <p className="mt-0.5 font-mono text-[10.5px] text-white/60">
                            Sanction : {rule.actionSummary}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
