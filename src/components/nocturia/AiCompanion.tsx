import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, MessageSquare, RefreshCw, Sparkles, X } from "lucide-react";
import { CINEMA_EASE } from "./CinemaMotion";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { useNocturiaExtras } from "@/lib/nocturia-extras";
import { fetchProactiveMessage } from "@/lib/ai-client";
import {
  AI_STARTER_PROMPT_KEY,
  buildClientUserContext,
  trackAndReadLastVisit,
} from "@/lib/ai-user-context";
import type { ProactiveAiMessage, ProactiveKind } from "@/lib/ai.insight.types";

const DISMISSED_KEY = "nocturia.ai.companion_dismissed";
const CACHED_MSG_KEY = "nocturia.ai.companion_message";

const KIND_LABELS: Record<ProactiveKind, string> = {
  comeback: "Bon retour",
  recommendation: "Pour toi",
  resume: "À reprendre",
  milestone: "Parcours",
  discovery: "Découverte",
};

function isSuppressedPath(pathname: string): boolean {
  return (
    pathname.startsWith("/connexion") ||
    pathname.startsWith("/profils") ||
    pathname.startsWith("/ia") ||
    pathname === "/anime" ||
    pathname.startsWith("/anime/")
  );
}

export function AiCompanion({ pathname }: { pathname: string }) {
  const { user, loading: isAuthLoading, isAuthenticated } = useAuth();
  const { activeProfile, watchList, watchHistory, isCloudReady } = useProfile();
  const { preferences } = useThemePreferences();
  const extras = useNocturiaExtras();
  const navigate = useNavigate();

  const [proactive, setProactive] = useState<ProactiveAiMessage | null>(null);
  const [visible, setVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const seenAnimeIdsRef = useRef<number[]>([]);
  const fetchedRef = useRef(false);

  const suppressed = isSuppressedPath(pathname) || preferences.showAiCompanion === false;

  // Enregistre toujours la visite au montage, même si l'utilisateur atterrit sur une fiche animé
  useEffect(() => {
    trackAndReadLastVisit();
  }, []);

  const buildContext = useCallback(
    () =>
      buildClientUserContext({
        activeProfile,
        fallbackName: user?.globalName ?? user?.discordUsername ?? user?.username ?? null,
        watchList,
        watchHistory,
        preferredLanguage: preferences.defaultLanguage,
        theme: preferences.theme,
        currentPath: pathname,
      }),
    [
      activeProfile,
      pathname,
      preferences.defaultLanguage,
      preferences.theme,
      user?.discordUsername,
      user?.globalName,
      user?.username,
      watchHistory,
      watchList,
    ],
  );

  useEffect(() => {
    if (suppressed) return;
    if (isAuthLoading) return;
    if (isAuthenticated && !isCloudReady) return;
    if (fetchedRef.current) return;

    let cancelled = false;

    try {
      if (window.sessionStorage.getItem(DISMISSED_KEY) === "1") {
        fetchedRef.current = true;
        return;
      }
      const cachedRaw = window.sessionStorage.getItem(CACHED_MSG_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as ProactiveAiMessage;
        if (cached && cached.message && cached.headline) {
          fetchedRef.current = true;
          void fetch("/api/ai/status", { credentials: "same-origin", cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((statusPayload: { aiAccessStatus?: { suspended?: boolean } } | null) => {
              if (cancelled) return;
              if (statusPayload?.aiAccessStatus?.suspended) {
                window.sessionStorage.removeItem(CACHED_MSG_KEY);
                return;
              }
              if (cached.anime?.id) seenAnimeIdsRef.current.push(cached.anime.id);
              setProactive(cached);
              setVisible(true);
            })
            .catch(() => {
              if (cancelled) return;
              if (cached.anime?.id) seenAnimeIdsRef.current.push(cached.anime.id);
              setProactive(cached);
              setVisible(true);
            });
          return () => {
            cancelled = true;
          };
        }
      }
    } catch {
      /* stockage session indisponible */
    }

    fetchedRef.current = true;

    const timer = window.setTimeout(() => {
      void fetchProactiveMessage({ clientContext: buildContext() })
        .then((result) => {
          if (cancelled) return;
          if (result.anime?.id) {
            seenAnimeIdsRef.current = [...new Set([...seenAnimeIdsRef.current, result.anime.id])];
          }
          setProactive(result);
          setVisible(true);
          try {
            window.sessionStorage.setItem(CACHED_MSG_KEY, JSON.stringify(result));
          } catch {
            /* ignore */
          }
        })
        .catch(() => {
          try {
            window.sessionStorage.removeItem(CACHED_MSG_KEY);
          } catch {
            /* ignore */
          }
        });
    }, 3200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [buildContext, isAuthLoading, isAuthenticated, isCloudReady, suppressed]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  const handleRefresh = useCallback(() => {
    if (refreshing) return;
    setRefreshing(true);
    void fetchProactiveMessage({
      clientContext: buildContext(),
      force: true,
      excludeAnimeIds: seenAnimeIdsRef.current,
    })
      .then((result) => {
        if (result.anime?.id) {
          seenAnimeIdsRef.current = [...new Set([...seenAnimeIdsRef.current, result.anime.id])];
        }
        setProactive(result);
        try {
          window.sessionStorage.setItem(CACHED_MSG_KEY, JSON.stringify(result));
        } catch {
          /* ignore */
        }
      })
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  }, [buildContext, refreshing]);

  const handleTalkInIa = useCallback(() => {
    if (!proactive) return;
    try {
      window.sessionStorage.setItem(AI_STARTER_PROMPT_KEY, proactive.followUpPrompt);
    } catch {
      /* ignore */
    }
    setVisible(false);
    void navigate({ to: "/ia" });
  }, [navigate, proactive]);

  const bottomOffsetClass =
    extras.compareItems.length > 0
      ? "bottom-[134px] lg:bottom-[72px]"
      : "bottom-[84px] lg:bottom-6";

  return (
    <AnimatePresence>
      {!suppressed && visible && proactive ? (
        <motion.aside
          key={proactive.id}
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ duration: 0.28, ease: CINEMA_EASE }}
          role="complementary"
          aria-label="Suggestion Nocturia IA"
          className={`fixed left-4 right-4 z-[64] hidden sm:right-auto sm:w-[372px] lg:left-6 lg:block ${bottomOffsetClass}`}
        >
          <div className="relative overflow-hidden rounded-3xl border border-white/[0.13] bg-[#111118]/96 p-4 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-primary/70 to-transparent"
            />

            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="font-medium text-primary">Conseil du soir</span>
                    <span aria-hidden="true">·</span>
                    <span>{KIND_LABELS[proactive.kind]}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[13.5px] font-semibold text-foreground">
                    {proactive.headline}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Fermer la suggestion IA"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.08] hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
              {proactive.message}
            </p>

            {proactive.anime ? (
              <Link
                to="/anime/$id"
                params={{ id: String(proactive.anime.id) }}
                search={{ season: undefined, episode: undefined }}
                onClick={() => setVisible(false)}
                className="group mt-3 flex items-center gap-3 rounded-2xl border border-white/[0.09] bg-white/[0.03] p-2 transition-colors hover:border-primary/40 hover:bg-white/[0.06]"
              >
                <div className="h-[58px] w-[42px] shrink-0 overflow-hidden rounded-lg bg-white/[0.06]">
                  {proactive.anime.coverImage ? (
                    <img
                      src={proactive.anime.coverImage}
                      alt={proactive.anime.title}
                      width={42}
                      height={58}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-foreground transition-colors group-hover:text-primary">
                    {proactive.anime.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {[
                      proactive.anime.seasonYear,
                      proactive.anime.averageScore
                        ? `${Math.round(proactive.anime.averageScore)}%`
                        : null,
                      proactive.anime.genres.slice(0, 2).join(" · "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <ArrowUpRight className="mr-1 h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
              </Link>
            ) : null}

            <div className="mt-3 flex items-center gap-2">
              {proactive.anime ? (
                <Link
                  to="/anime/$id"
                  params={{ id: String(proactive.anime.id) }}
                  search={{ season: undefined, episode: undefined }}
                  onClick={() => setVisible(false)}
                  className="nx-gradient-btn inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold"
                >
                  <span>{proactive.ctaLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setVisible(false);
                    void navigate({ to: proactive.ctaTo });
                  }}
                  className="nx-gradient-btn inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold"
                >
                  <span>{proactive.ctaLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleTalkInIa}
                className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3 text-xs font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.1]"
              >
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                <span>En parler</span>
              </button>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                aria-label="Proposer une autre idée"
                title="Proposer une autre idée"
                className="grid h-8.5 w-8.5 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-primary" : ""}`}
                />
              </button>
            </div>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
