import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useProfile } from "@/lib/profiles";
import { useNocturiaExtras } from "@/lib/nocturia-extras";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import type { ClientUserContext, ProactiveAiMessage } from "@/lib/ai.insight.types";
import {
  createOrbAnimeReaction,
  getOrbModelPreset,
  pickAnimeReactionSentiment,
  resolveFrenchTimeOfDay,
  shouldTriggerHoverAnimeReaction,
  YUME_ANIME_REACTION_EVENT,
  type OrbAnimeReaction,
  type OrbChatPresetId,
  type YumeAnimeReactionEventDetail,
} from "@/lib/ai-orb-math";
import { isSafeInternalRoute, type AiSiteAction } from "@/lib/ai-tools-engine";
import { buildAnimeSlugParam, lookupCachedAnimeIdBySlug, parseAnimeIdParam } from "@/lib/seo";
import { OrbCompanionTrigger, type ProactiveBubblePayload } from "./OrbCompanionTrigger";
import {
  NocturiaAiChatPanel,
  type ChatStepItem,
  type ChatThreadMessage,
  type MentionOption,
} from "./NocturiaAiChatPanel";
import type { RunCheckStatus } from "./RunCheck";

const BASE_MENTIONS: MentionOption[] = [
  {
    id: "m-catalogue",
    label: "@Catalogue",
    detail: "Parcourir les animés",
    insertText: "@Catalogue",
  },
  { id: "m-actus", label: "@Actualités", detail: "Actualités animé", insertText: "@Actualités" },
  { id: "m-liste", label: "@MaListe", detail: "Ma liste et mes favoris", insertText: "@MaListe" },
  {
    id: "m-comparateur",
    label: "@Comparateur",
    detail: "Comparer deux animés",
    insertText: "@Comparateur",
  },
  { id: "m-marathon", label: "@Marathon", detail: "Prévoir un marathon", insertText: "@Marathon" },
  { id: "m-musiques", label: "@OST", detail: "Openings et musiques", insertText: "@OST" },
];

function mapStepStatus(raw: unknown): RunCheckStatus {
  if (raw === "running") return "running";
  if (raw === "done") return "done";
  if (raw === "error") return "error";
  return "queued";
}

function makeMessageId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function NocturiaAiWidget() {
  const { activeProfile, watchList, watchHistory } = useProfile();
  const extras = useNocturiaExtras();
  const allNotes = useAllAnimeNotes();
  const { preferences } = useThemePreferences();
  const { siteStatus, siteConfig } = useSiteConfig();
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [presetId, setPresetId] = useState<OrbChatPresetId>("Balanced");
  const [messages, setMessages] = useState<ChatThreadMessage[]>([]);
  const [bubble, setBubble] = useState<ProactiveBubblePayload | null>(null);
  const [prefillPrompt, setPrefillPrompt] = useState<string | null>(null);
  const [reaction, setReaction] = useState<OrbAnimeReaction | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seenAnimeIdsRef = useRef<number[]>([]);
  const dismissedUntilRef = useRef<number>(0);
  const promptedAnimeKeyRef = useRef<string | null>(null);
  const reactionClearTimerRef = useRef<number | null>(null);
  const lastHoverReactionAtRef = useRef<number>(0);
  const lastAnimePageMetaRef = useRef<{
    animeId: number | null;
    title: string | null;
    averageScore: number | null;
  }>({ animeId: null, title: null, averageScore: null });

  const pathname = location.pathname;
  const hiddenRoute =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/assistant") ||
    pathname.startsWith("/maintenance");
  const animeRouteMatch = /^\/anime\/([^/]+)(?:\/|$)/.exec(pathname);
  const currentAnimeParam = animeRouteMatch?.[1] ? decodeURIComponent(animeRouteMatch[1]) : null;
  const currentAnimeId = currentAnimeParam
    ? (lookupCachedAnimeIdBySlug(currentAnimeParam) ?? parseAnimeIdParam(currentAnimeParam))
    : null;

  const greeting = useMemo(() => {
    const period = resolveFrenchTimeOfDay(new Date().getHours());
    const salutation = period === "soir" || period === "nuit" ? "Bonsoir" : "Bonjour";
    const name = activeProfile?.name?.trim();
    return name ? `${salutation} ${name}, je suis Yume.` : `${salutation}, je suis Yume.`;
  }, [activeProfile?.name]);

  // Contexte complet du compte / navigateur envoyé silencieusement au moteur IA
  const clientContext = useMemo<ClientUserContext>(() => {
    const safeList = Array.isArray(watchList) ? watchList : [];
    const safeHistory = Array.isArray(watchHistory) ? watchHistory : [];
    const safeRecent = Array.isArray(extras.recentlyViewed) ? extras.recentlyViewed : [];
    const safeCollections = Array.isArray(extras.collections) ? extras.collections : [];

    const notesList = Object.entries(allNotes ?? {})
      .map(([idKey, entry]) => ({
        animeId: Number(idKey) || 0,
        rating: entry?.rating ?? null,
        note: typeof entry?.note === "string" ? entry.note.slice(0, 240) : "",
      }))
      .filter((n) => n.animeId > 0 && (n.rating != null || n.note.trim().length > 0))
      .slice(0, 30);

    return {
      profileName: activeProfile?.name ?? null,
      currentPath: pathname,
      timeOfDay: resolveFrenchTimeOfDay(new Date().getHours()),
      preferredLanguage: preferences.defaultLanguage ?? "vostfr",
      theme: preferences.theme ?? "nocturia",
      streakDays: extras.streakDays ?? 0,
      bestStreakDays: extras.bestStreakDays ?? 0,
      yearlyGoalEpisodes: extras.yearlyGoalEpisodes ?? 0,
      collections: safeCollections.slice(0, 12).map((c) => ({
        name: c.name,
        count: Array.isArray(c.animeIds) ? c.animeIds.length : 0,
      })),
      recentlyViewed: safeRecent.slice(0, 10).map((item) => ({
        id: item.id,
        title: item.title,
        score: item.score ?? null,
        year: item.year ?? null,
      })),
      watchList: safeList.slice(0, 60).map((item) => ({
        animeId: item.animeId,
        title: item.title,
        status: item.status,
        isFavorite: Boolean(item.isFavorite),
        episode: item.episode ?? 0,
        totalEpisodes: item.totalEpisodes ?? 0,
      })),
      watchHistory: safeHistory.slice(0, 30).map((item) => ({
        animeId: item.animeId,
        title: item.title,
        season: item.season ?? 1,
        episode: item.episode ?? 1,
        totalEpisodes: item.totalEpisodes ?? 0,
        updatedAt: item.updatedAt ?? 0,
      })),
      notes: notesList,
      tagsByAnime: extras.tagsByAnime ?? {},
    };
  }, [
    activeProfile?.name,
    allNotes,
    extras.bestStreakDays,
    extras.collections,
    extras.recentlyViewed,
    extras.streakDays,
    extras.tagsByAnime,
    extras.yearlyGoalEpisodes,
    pathname,
    preferences.defaultLanguage,
    preferences.theme,
    watchHistory,
    watchList,
  ]);

  const clientContextRef = useRef<ClientUserContext>(clientContext);
  clientContextRef.current = clientContext;

  // Options @mention (sections utiles + derniers animés du profil)
  const mentionOptions = useMemo<MentionOption[]>(() => {
    const dynamic: MentionOption[] = [];
    const seen = new Set<string>();
    for (const item of [...(watchHistory ?? []).slice(0, 4), ...(watchList ?? []).slice(0, 4)]) {
      if (!item?.title || seen.has(item.title)) continue;
      seen.add(item.title);
      dynamic.push({
        id: `anime-${item.animeId}`,
        label: `@${item.title}`,
        detail: "Dans ton profil",
        insertText: item.title,
      });
    }
    return [...BASE_MENTIONS, ...dynamic];
  }, [watchHistory, watchList]);

  // Bulle proactive périodique connectée à /api/ai/proactive
  const fetchProactiveWhisper = useCallback(async () => {
    if (hiddenRoute || isOpen || Date.now() < dismissedUntilRef.current) return;
    try {
      const response = await fetch("/api/ai/proactive", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientContext: clientContextRef.current,
          excludeAnimeIds: seenAnimeIdsRef.current.slice(-15),
        }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        ok?: boolean;
        proactive?: ProactiveAiMessage | null;
      };
      const proactive = data?.proactive;
      if (!proactive || !proactive.message) return;

      if (proactive.anime?.id) {
        seenAnimeIdsRef.current = [...seenAnimeIdsRef.current.slice(-14), proactive.anime.id];
      }

      setBubble({
        id: proactive.id || `proactive-${Date.now()}`,
        headline: proactive.headline || "Une idée pour ce soir",
        message: proactive.message,
        ctaLabel: proactive.ctaLabel || "Voir la fiche",
        animeId: proactive.anime?.id ?? null,
        animeTitle: proactive.anime?.title ?? null,
        animeCover: proactive.anime?.coverImage ?? null,
        prompt: proactive.followUpPrompt || `Parle-moi de ${proactive.anime?.title ?? "cet animé"}`,
      });
    } catch {
      /* discret si réseau indisponible */
    }
  }, [hiddenRoute, isOpen]);

  // Bulle proactive spécifique sur une fiche d'animé : propose un résumé sans spoiler
  useEffect(() => {
    if (!currentAnimeParam) {
      promptedAnimeKeyRef.current = null;
      setBubble((prev) => (prev?.id.startsWith("anime-summary-") ? null : prev));
      return;
    }
    const summaryBubbleId = `anime-summary-${currentAnimeParam}`;
    setBubble((prev) =>
      prev?.id.startsWith("anime-summary-") && prev.id !== summaryBubbleId ? null : prev,
    );
    if (hiddenRoute || isOpen || promptedAnimeKeyRef.current === currentAnimeParam) return;

    const resolveAnimeMeta = (): {
      id: number | null;
      title: string;
      cover: string | null;
    } | null => {
      const resolvedId =
        currentAnimeId ??
        lookupCachedAnimeIdBySlug(currentAnimeParam) ??
        parseAnimeIdParam(currentAnimeParam);
      if (resolvedId) {
        const fromRecent = (extras.recentlyViewed ?? []).find((item) => item.id === resolvedId);
        if (fromRecent?.title) {
          return {
            id: resolvedId,
            title: fromRecent.title,
            cover: fromRecent.coverImage ?? null,
          };
        }
        const fromList = (watchList ?? []).find((item) => item.animeId === resolvedId);
        if (fromList?.title) {
          return { id: resolvedId, title: fromList.title, cover: fromList.coverImage ?? null };
        }
        const fromHistory = (watchHistory ?? []).find((item) => item.animeId === resolvedId);
        if (fromHistory?.title) {
          return {
            id: resolvedId,
            title: fromHistory.title,
            cover: fromHistory.coverImage ?? null,
          };
        }
      }
      if (typeof document !== "undefined") {
        const heading = document.querySelector("h1")?.textContent?.trim() ?? "";
        if (heading && heading !== "Animé introuvable") {
          return { id: resolvedId ?? null, title: heading, cover: null };
        }
        const docTitle = document.title.split(" en VOSTFR")[0]?.trim() ?? "";
        if (docTitle && !docTitle.toLowerCase().includes("nocturia")) {
          return { id: resolvedId ?? null, title: docTitle, cover: null };
        }
      }
      return null;
    };

    const timer = window.setTimeout(() => {
      if (promptedAnimeKeyRef.current === currentAnimeParam) return;
      const meta = resolveAnimeMeta();
      if (!meta) return;
      promptedAnimeKeyRef.current = currentAnimeParam;
      setBubble({
        id: summaryBubbleId,
        headline: "Yume",
        message: `Tu veux un résumé de « ${meta.title} » sans spoiler ?`,
        askLabel: "Oui, résume-le",
        dismissLabel: "Plus tard",
        hideOpenAnimeCta: true,
        autoSend: true,
        animeId: meta.id,
        animeTitle: meta.title,
        animeCover: meta.cover,
        prompt: `Fais-moi un résumé de ${meta.title} sans spoiler.`,
      });
    }, 1_400);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    currentAnimeId,
    currentAnimeParam,
    extras.recentlyViewed,
    hiddenRoute,
    isOpen,
    watchHistory,
    watchList,
  ]);

  const triggerAnimeReaction = useCallback(
    (input: {
      animeId?: number | null;
      title?: string | null;
      averageScore?: number | null;
      sentiment?: "like" | "dislike";
    }) => {
      if (hiddenRoute || isOpen) return;
      const sentiment =
        input.sentiment ??
        pickAnimeReactionSentiment({
          averageScore: input.averageScore ?? null,
        });
      const next = createOrbAnimeReaction({
        sentiment,
        animeId: input.animeId ?? null,
        animeTitle: input.title ?? null,
        key: Date.now() + Math.floor(Math.random() * 1000),
      });
      setReaction(next);
      if (reactionClearTimerRef.current !== null) {
        window.clearTimeout(reactionClearTimerRef.current);
      }
      reactionClearTimerRef.current = window.setTimeout(() => {
        setReaction((curr) => (curr?.key === next.key ? null : curr));
        reactionClearTimerRef.current = null;
      }, next.durationMs);
    },
    [hiddenRoute, isOpen],
  );

  // Nettoyage du minuteur de réaction à la destruction ou à l'ouverture du chat
  useEffect(() => {
    if (isOpen) {
      if (reactionClearTimerRef.current !== null) {
        window.clearTimeout(reactionClearTimerRef.current);
        reactionClearTimerRef.current = null;
      }
      setReaction(null);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (reactionClearTimerRef.current !== null) {
        window.clearTimeout(reactionClearTimerRef.current);
      }
    };
  }, []);

  // Écoute les événements des cartes animé (survol rare) et des fiches animé
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleReactionEvent = (event: Event) => {
      const detail = (event as CustomEvent<YumeAnimeReactionEventDetail>).detail;
      if (!detail || hiddenRoute || isOpen) return;

      if (detail.source === "anime_page") {
        lastAnimePageMetaRef.current = {
          animeId: detail.animeId ?? null,
          title: detail.title ?? null,
          averageScore: detail.averageScore ?? null,
        };
        if (detail.force) {
          triggerAnimeReaction({
            animeId: detail.animeId ?? null,
            title: detail.title ?? null,
            averageScore: detail.averageScore ?? null,
            ...(detail.sentiment ? { sentiment: detail.sentiment } : {}),
          });
        }
        return;
      }

      if (detail.source === "card_hover") {
        const now = Date.now();
        if (
          !detail.force &&
          !shouldTriggerHoverAnimeReaction({
            lastReactionAtMs: lastHoverReactionAtRef.current,
            nowMs: now,
          })
        ) {
          return;
        }
        lastHoverReactionAtRef.current = now;
        triggerAnimeReaction({
          animeId: detail.animeId ?? null,
          title: detail.title ?? null,
          averageScore: detail.averageScore ?? null,
          ...(detail.sentiment ? { sentiment: detail.sentiment } : {}),
        });
      }
    };

    window.addEventListener(YUME_ANIME_REACTION_EVENT, handleReactionEvent);
    return () => {
      window.removeEventListener(YUME_ANIME_REACTION_EVENT, handleReactionEvent);
    };
  }, [hiddenRoute, isOpen, triggerAnimeReaction]);

  // Réaction de Yume (bouche + oui/non de la tête) de temps en temps sur la fiche d'un animé
  useEffect(() => {
    if (!currentAnimeParam || hiddenRoute || isOpen) {
      lastAnimePageMetaRef.current = { animeId: null, title: null, averageScore: null };
      return;
    }

    let canceled = false;
    let repeatTimer = 0;

    const readCurrentAnimeMeta = () => {
      const fromEvent = lastAnimePageMetaRef.current;
      if (fromEvent.title || fromEvent.averageScore !== null) {
        return fromEvent;
      }
      const resolvedId =
        currentAnimeId ??
        lookupCachedAnimeIdBySlug(currentAnimeParam) ??
        parseAnimeIdParam(currentAnimeParam);
      if (resolvedId) {
        const fromRecent = (extras.recentlyViewed ?? []).find((item) => item.id === resolvedId);
        if (fromRecent) {
          return {
            animeId: resolvedId,
            title: fromRecent.title ?? null,
            averageScore: fromRecent.score ?? null,
          };
        }
      }
      const heading =
        typeof document !== "undefined"
          ? document.querySelector("h1")?.textContent?.trim() || null
          : null;
      return {
        animeId: resolvedId ?? null,
        title: heading && heading !== "Animé introuvable" ? heading : null,
        averageScore: null,
      };
    };

    const scheduleNext = (delayMs: number) => {
      repeatTimer = window.setTimeout(() => {
        if (canceled) return;
        const meta = readCurrentAnimeMeta();
        triggerAnimeReaction(meta);
        scheduleNext(26_000 + Math.random() * 18_000);
      }, delayMs);
    };

    scheduleNext(2_600);

    return () => {
      canceled = true;
      window.clearTimeout(repeatTimer);
    };
  }, [
    currentAnimeId,
    currentAnimeParam,
    extras.recentlyViewed,
    hiddenRoute,
    isOpen,
    triggerAnimeReaction,
  ]);

  useEffect(() => {
    if (hiddenRoute || isOpen || currentAnimeParam) return;
    const initialTimer = window.setTimeout(() => {
      void fetchProactiveWhisper();
    }, 14_000);
    const interval = window.setInterval(() => {
      void fetchProactiveWhisper();
    }, 210_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [currentAnimeParam, fetchProactiveWhisper, hiddenRoute, isOpen]);

  const handleOpenAnime = useCallback(
    (animeId: number, animeTitle?: string | null) => {
      if (!Number.isInteger(animeId) || animeId <= 0) return;
      const resolvedTitle =
        animeTitle ??
        (bubble?.animeId === animeId ? bubble.animeTitle : null) ??
        watchList?.find((w) => w.animeId === animeId)?.title ??
        watchHistory?.find((w) => w.animeId === animeId)?.title ??
        extras.recentlyViewed?.find((w) => w.id === animeId)?.title ??
        null;
      setBubble(null);
      void navigate({
        to: "/anime/$id",
        params: { id: buildAnimeSlugParam(animeId, resolvedTitle) },
        search: { season: undefined, episode: undefined },
      });
    },
    [bubble?.animeId, bubble?.animeTitle, extras.recentlyViewed, navigate, watchHistory, watchList],
  );

  const handleNavigateInternal = useCallback(
    (to: string) => {
      if (!isSafeInternalRoute(to)) return;
      void navigate({ to: to as "/" });
    },
    [navigate],
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  }, []);

  const handleSend = useCallback(
    async (rawText: string) => {
      const content = rawText.trim();
      if (!content || busy) return;

      setBubble(null);
      const userMsg: ChatThreadMessage = {
        id: makeMessageId(),
        role: "user",
        content,
      };
      const assistantId = makeMessageId();
      const initialSteps: ChatStepItem[] = [
        {
          key: "init",
          name: "analyze",
          label: "Réflexion en cours",
          status: "running",
          summary: "",
        },
      ];
      const assistantPlaceholder: ChatThreadMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        steps: initialSteps,
      };

      const historyPayload = [...messages, userMsg].slice(-20).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;

      const updateAssistant = (updater: (msg: ChatThreadMessage) => ChatThreadMessage) => {
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? updater(m) : m)));
      };

      try {
        const preset = getOrbModelPreset(presetId);
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          credentials: "same-origin",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: historyPayload,
            provider: preset.provider,
            model: preset.model,
            reasoning: preset.reasoning,
            clientContext: clientContextRef.current,
          }),
        });

        if (!response.ok || !response.body) {
          let errText = "Je n'arrive pas à répondre pour le moment. Réessaie dans un instant.";
          try {
            const payload = (await response.json()) as { error?: string };
            if (payload?.error) errText = payload.error;
          } catch {
            /* ignore */
          }
          updateAssistant((msg) => ({
            ...msg,
            content: errText,
            error: true,
            steps: (msg.steps ?? []).filter((s) => s.key !== "init"),
          }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const applyLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          let event: Record<string, unknown>;
          try {
            event = JSON.parse(trimmed) as Record<string, unknown>;
          } catch {
            return;
          }

          const type = event["type"];
          if (type === "meta") {
            updateAssistant((msg) => ({
              ...msg,
              steps: (msg.steps ?? []).map((s) =>
                s.key === "init" ? { ...s, status: "done", summary: "" } : s,
              ),
            }));
          } else if (type === "step" && event["step"] && typeof event["step"] === "object") {
            const rawStep = event["step"] as Record<string, unknown>;
            const stepKey = String(rawStep["key"] ?? rawStep["name"] ?? Date.now());
            const nextStep: ChatStepItem = {
              key: stepKey,
              name: String(rawStep["name"] ?? "tool"),
              label: String(rawStep["label"] ?? "Vérification"),
              status: mapStepStatus(rawStep["status"]),
              summary: typeof rawStep["summary"] === "string" ? rawStep["summary"] : "",
            };
            updateAssistant((msg) => {
              const existing = (msg.steps ?? []).filter((s) => s.key !== "init");
              const idx = existing.findIndex((s) => s.key === stepKey);
              const nextSteps =
                idx >= 0
                  ? existing.map((s, i) => (i === idx ? nextStep : s))
                  : [...existing, nextStep];
              return { ...msg, steps: nextSteps };
            });
          } else if (type === "text" && typeof event["text"] === "string") {
            const textChunk = event["text"];
            updateAssistant((msg) => ({
              ...msg,
              content: msg.content ? `${msg.content}\n${textChunk}` : textChunk,
            }));
          } else if (type === "anime" && Array.isArray(event["items"])) {
            const cards = (event["items"] as Array<Record<string, unknown>>)
              .map((a) => ({
                id: Number(a["id"]) || 0,
                title: String(a["title"] ?? ""),
                cover: typeof a["cover"] === "string" ? a["cover"] : null,
                score: typeof a["score"] === "number" ? a["score"] : null,
                year: typeof a["year"] === "number" ? a["year"] : null,
                episodes: typeof a["episodes"] === "number" ? a["episodes"] : null,
                genres: Array.isArray(a["genres"])
                  ? (a["genres"].filter((g): g is string => typeof g === "string") as string[])
                  : [],
              }))
              .filter((a) => a.id > 0 && a.title);
            if (cards.length > 0) {
              updateAssistant((msg) => ({ ...msg, animes: cards }));
            }
          } else if (type === "sources" && Array.isArray(event["items"])) {
            const links = (event["items"] as Array<Record<string, unknown>>)
              .map((s) => ({
                title: String(s["title"] ?? ""),
                url: String(s["url"] ?? ""),
                ...(typeof s["snippet"] === "string" ? { snippet: s["snippet"] } : {}),
                ...(typeof s["source"] === "string" ? { source: s["source"] } : {}),
              }))
              .filter((s) => s.title && s.url);
            if (links.length > 0) {
              updateAssistant((msg) => ({ ...msg, sources: links }));
            }
          } else if (type === "actions" && Array.isArray(event["items"])) {
            const actions = event["items"] as AiSiteAction[];
            if (actions.length > 0) {
              updateAssistant((msg) => ({ ...msg, actions }));
            }
          } else if (type === "error" && typeof event["message"] === "string") {
            const errMsg = event["message"];
            updateAssistant((msg) => ({
              ...msg,
              content: msg.content || errMsg,
              error: true,
              steps: (msg.steps ?? [])
                .filter((s) => s.key !== "init")
                .map((s) =>
                  s.status === "running" || s.status === "queued"
                    ? { ...s, status: "error", summary: "" }
                    : s,
                ),
            }));
          } else if (type === "done") {
            updateAssistant((msg) => ({
              ...msg,
              steps: (msg.steps ?? []).map((s) =>
                s.status === "running" || s.status === "queued"
                  ? { ...s, status: msg.error ? "error" : "done" }
                  : s,
              ),
            }));
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) applyLine(line);
        }
        if (buffer.trim()) applyLine(buffer);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") {
          updateAssistant((msg) => ({
            ...msg,
            content: msg.content || "Réponse interrompue.",
            steps: (msg.steps ?? []).map((s) =>
              s.status === "running" ? { ...s, status: "error", summary: "Arrêté" } : s,
            ),
          }));
        } else {
          updateAssistant((msg) => ({
            ...msg,
            content: "Impossible de répondre pour le moment. Réessaie un peu plus tard.",
            error: true,
            steps: (msg.steps ?? []).filter((s) => s.key !== "init"),
          }));
        }
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    [busy, messages, presetId],
  );

  if (
    hiddenRoute ||
    siteStatus.isLocked ||
    !siteConfig.aiEnabled ||
    !siteConfig.aiCompanionEnabled
  ) {
    return null;
  }

  return (
    <>
      <OrbCompanionTrigger
        isOpen={isOpen}
        isBusy={busy}
        bubble={bubble}
        reaction={reaction}
        onToggleOpen={() => {
          setIsOpen((prev) => !prev);
          setBubble(null);
          setReaction(null);
        }}
        onDismissBubble={() => {
          setBubble(null);
          dismissedUntilRef.current = Date.now() + 300_000;
        }}
        onOpenAnime={handleOpenAnime}
        onAskAboutBubble={(prompt, options) => {
          setBubble(null);
          setIsOpen(true);
          if (options?.autoSend) {
            void handleSend(prompt);
          } else {
            setPrefillPrompt(prompt);
          }
        }}
      />

      <NocturiaAiChatPanel
        open={isOpen}
        messages={messages}
        busy={busy}
        presetId={presetId}
        greeting={greeting}
        onPresetChange={setPresetId}
        onSend={(text) => {
          void handleSend(text);
        }}
        onStop={handleStop}
        onReset={() => {
          handleStop();
          setMessages([]);
        }}
        onClose={() => setIsOpen(false)}
        onOpenAnime={handleOpenAnime}
        onNavigateInternal={handleNavigateInternal}
        mentionOptions={mentionOptions}
        prefillPrompt={prefillPrompt}
        onConsumePrefill={() => setPrefillPrompt(null)}
      />
    </>
  );
}
