import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  Check,
  Clock,
  Compass,
  Disc3,
  EyeOff,
  Film,
  Gamepad2,
  Loader2,
  Moon,
  Palette,
  Play,
  Scale,
  ScanSearch,
  Search,
  Settings,
  Shield,
  Shuffle,
  Sparkles,
  Star,
  Sun,
  Terminal,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import { genreLabel, scoreOf, searchQuery, titleOf } from "@/lib/anilist";
import { BlockedContentNotice } from "@/components/nocturia/BlockedContentNotice";
import { isBlockedAdultSearchQuery } from "@/lib/content-safety";
import {
  ECLIPSE_THEME_META,
  GEMINI_THEME_META,
  THEMES,
  UNIVERSE_THEMES_META,
  useThemePreferences,
} from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { pickSurpriseAnime } from "@/lib/surprise";
import {
  hasUnlockedEclipseTheme,
  hasUnlockedGeminiTheme,
  hasUnlockedUniverseTheme,
  openComparatorModal,
  setGlobalSleepTimer,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import {
  filterCommandActions,
  isSlashCommandQuery,
  type CommandAction,
} from "@/lib/nocturia-wave2";
import {
  dispatchEasterEggTrigger,
  matchSecretSlashCommands,
  type SecretSlashCommand,
} from "@/lib/easter-eggs";
import { cn } from "@/lib/utils";

const RECENT_KEY = "nocturia.recent_searches";

function loadRecents(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function SearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [recents, setRecents] = useState<string[]>([]);
  const [surpriseLoading, setSurpriseLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    preferences,
    setTheme,
    setCinemaMode,
    setWarmFilter,
    setPrivacyMode,
    setSpoilerFree,
    setFilmGrain,
  } = useThemePreferences();
  const { watchHistory } = useProfile();
  const extras = useNocturiaExtras();

  const lastWatched = watchHistory[0] ?? null;
  const slashMode = isSlashCommandQuery(text);

  const matchedCommands = useMemo(() => {
    if (!slashMode) return [];
    return filterCommandActions(text);
  }, [slashMode, text]);

  const matchedSecretCommands = useMemo(() => {
    if (!slashMode) return [];
    return matchSecretSlashCommands(text);
  }, [slashMode, text]);

  const totalSlashResults = matchedSecretCommands.length + matchedCommands.length;

  useEffect(() => {
    if (open) {
      setRecents(loadRecents());
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [text]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 260);
    return () => clearTimeout(t);
  }, [text]);

  const saveRecent = useCallback(
    (term: string) => {
      const clean = term.trim();
      if (clean.length < 2 || clean.startsWith("/")) return;
      const next = [clean, ...recents.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        5,
      );
      setRecents(next);
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    },
    [recents],
  );

  const clearRecents = () => {
    setRecents([]);
    try {
      window.localStorage.removeItem(RECENT_KEY);
    } catch {
      // ignore
    }
  };

  const handleSurprise = useCallback(async () => {
    if (surpriseLoading) return;
    setSurpriseLoading(true);
    const media = await pickSurpriseAnime(queryClient);
    setSurpriseLoading(false);
    if (media) {
      onClose();
      void navigate({
        to: "/anime/$id",
        params: { id: String(media.id) },
        search: { season: undefined, episode: undefined },
      });
    }
  }, [navigate, onClose, queryClient, surpriseLoading]);

  const runCommandAction = useCallback(
    (cmd: CommandAction) => {
      if (cmd.routeTo) {
        onClose();
        setText("");
        if (cmd.routeTo === "/outils") {
          void navigate({ to: "/outils", search: { tab: cmd.routeTab } });
        } else {
          void navigate({ to: cmd.routeTo as "/" });
        }
        return;
      }

      if (cmd.actionId === "surprise") {
        void handleSurprise();
      } else if (cmd.actionId === "compare") {
        onClose();
        openComparatorModal();
      } else if (cmd.actionId === "cinema") {
        setCinemaMode(!preferences.cinemaMode);
        onClose();
      } else if (cmd.actionId === "warm") {
        setWarmFilter(!preferences.warmFilter);
        onClose();
      } else if (cmd.actionId === "privacy") {
        setPrivacyMode(!preferences.privacyMode);
        onClose();
      } else if (cmd.actionId === "spoiler") {
        setSpoilerFree(!preferences.spoilerFree);
        onClose();
      } else if (cmd.actionId === "grain") {
        setFilmGrain(!preferences.filmGrain);
        onClose();
      } else if (cmd.actionId === "sleep-15") {
        setGlobalSleepTimer(15);
        onClose();
      } else if (cmd.actionId === "sleep-30") {
        setGlobalSleepTimer(30);
        onClose();
      } else if (cmd.actionId === "sleep-60") {
        setGlobalSleepTimer(60);
        onClose();
      } else if (cmd.actionId === "sleep-off") {
        setGlobalSleepTimer(0);
        onClose();
      }
      setText("");
    },
    [
      handleSurprise,
      navigate,
      onClose,
      preferences.cinemaMode,
      preferences.filmGrain,
      preferences.privacyMode,
      preferences.spoilerFree,
      preferences.warmFilter,
      setCinemaMode,
      setFilmGrain,
      setPrivacyMode,
      setSpoilerFree,
      setWarmFilter,
    ],
  );

  const runSecretCommand = useCallback(
    (secretCmd: SecretSlashCommand) => {
      onClose();
      setText("");
      dispatchEasterEggTrigger(secretCmd.effect, "search-command");
    },
    [onClose],
  );

  const isBlockedSearch =
    !slashMode && (isBlockedAdultSearchQuery(text) || isBlockedAdultSearchQuery(debounced));

  const { data, isFetching, isError } = useQuery({
    ...searchQuery(debounced),
    enabled: open && !slashMode && !isBlockedSearch && debounced.length > 1,
  });

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      const listLen = slashMode ? totalSlashResults : (data?.length ?? 0);
      if (listLen <= 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % listLen);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + listLen) % listLen);
      } else if (e.key === "Enter") {
        if (slashMode) {
          if (activeIndex < matchedSecretCommands.length) {
            const secretPicked = matchedSecretCommands[activeIndex];
            if (secretPicked) {
              e.preventDefault();
              runSecretCommand(secretPicked);
              return;
            }
          }
          const normalIdx = activeIndex - matchedSecretCommands.length;
          const picked = matchedCommands[normalIdx] ?? matchedCommands[0];
          if (picked) {
            e.preventDefault();
            runCommandAction(picked);
          }
        } else if (data && data.length > 0) {
          const picked = data[activeIndex] ?? data[0];
          if (picked) {
            e.preventDefault();
            saveRecent(debounced);
            onClose();
            void navigate({
              to: "/anime/$id",
              params: { id: String(picked.id) },
              search: { season: undefined, episode: undefined },
            });
          }
        }
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [
    activeIndex,
    data,
    debounced,
    matchedCommands,
    matchedSecretCommands,
    navigate,
    onClose,
    open,
    runCommandAction,
    runSecretCommand,
    saveRecent,
    slashMode,
    totalSlashResults,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[9vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche et raccourcis"
    >
      <button
        type="button"
        aria-label="Fermer la recherche"
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      />
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-white/[0.11] bg-[#101016] shadow-[0_32px_80px_-16px_rgba(0,0,0,0.9)] animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 sm:px-5">
          {slashMode ? (
            <Terminal className="h-4 w-4 shrink-0 text-primary" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Rechercher un animé ou taper / pour une commande…"
            aria-label="Rechercher un animé ou taper une commande"
            className="h-14 w-full bg-transparent text-[15px] text-foreground outline-hidden placeholder:text-muted-foreground/75"
          />
          {!text ? (
            <button
              type="button"
              onClick={() => {
                setText("/");
                inputRef.current?.focus();
              }}
              title="Afficher toutes les commandes slash"
              className="hidden h-7 shrink-0 items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:inline-flex"
            >
              <span>/</span>
              <span>Commandes</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setText("")}
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Effacer
            </button>
          )}
          {isFetching ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" /> : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-white/[0.05] text-muted-foreground transition hover:text-foreground active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[68svh] overflow-y-auto p-3 sm:max-h-[62vh]">
          {slashMode ? (
            <div className="space-y-1 p-1">
              <p className="mb-2 px-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                Commandes rapides ({totalSlashResults})
              </p>
              {totalSlashResults === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                  Aucune commande ne correspond à « {text} ». Essaie <code>/jukebox</code>,{" "}
                  <code>/scene</code> ou <code>/sommeil-30</code>.
                </p>
              ) : (
                <>
                  {matchedSecretCommands.map((secretCmd, idx) => {
                    const selected = idx === activeIndex;
                    return (
                      <button
                        key={secretCmd.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => runSecretCommand(secretCmd)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors",
                          secretCmd.ultraMythic
                            ? selected
                              ? "border-amber-300/65 bg-amber-400/18 text-foreground"
                              : "border-amber-300/35 bg-amber-400/10 text-foreground/95 hover:bg-amber-400/15"
                            : selected
                              ? "border-primary/50 bg-primary/20 text-foreground"
                              : "border-primary/25 bg-primary/10 text-foreground/95 hover:bg-primary/16",
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Sparkles
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                secretCmd.ultraMythic ? "text-amber-300" : "text-primary",
                              )}
                            />
                            <p className="truncate text-sm font-semibold text-foreground">
                              {secretCmd.label}
                            </p>
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {secretCmd.description}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px]",
                            secretCmd.ultraMythic
                              ? "border-amber-300/45 bg-amber-400/15 text-amber-200"
                              : "border-primary/35 bg-primary/15 text-primary",
                          )}
                        >
                          {secretCmd.slash}
                        </span>
                      </button>
                    );
                  })}
                  {matchedCommands.map((cmd, index) => {
                    const combinedIdx = matchedSecretCommands.length + index;
                    const selected = combinedIdx === activeIndex;
                    return (
                      <button
                        key={cmd.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(combinedIdx)}
                        onClick={() => runCommandAction(cmd)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors",
                          selected
                            ? "bg-primary/18 text-foreground ring-1 ring-primary/40"
                            : "text-foreground/90 hover:bg-white/[0.05]",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {cmd.label}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {cmd.description}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full border border-white/[0.1] bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11px] text-primary">
                          {cmd.slash}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          ) : isBlockedSearch ? (
            <div className="p-2">
              <BlockedContentNotice
                variant="inline"
                query={text.trim()}
                onClear={() => {
                  setText("");
                  inputRef.current?.focus();
                }}
              />
            </div>
          ) : debounced.length < 2 ? (
            <div className="space-y-5 p-1">
              {recents.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between px-2">
                    <p className="text-xs font-medium text-muted-foreground">Recherches récentes</p>
                    <button
                      type="button"
                      onClick={clearRecents}
                      className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Tout effacer
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 px-1">
                    {recents.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setText(term)}
                        className="inline-flex h-9 items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.04] px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/14"
                      >
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {preferences.showRecentlyViewed && extras.recentlyViewed.length > 0 ? (
                <div>
                  <p className="mb-2 px-2 text-xs font-medium text-muted-foreground">
                    Récemment consultés
                  </p>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto px-1 pb-1">
                    {extras.recentlyViewed.slice(0, 6).map((item) => (
                      <Link
                        key={item.id}
                        to="/anime/$id"
                        params={{ id: String(item.id) }}
                        search={{ season: undefined, episode: undefined }}
                        onClick={onClose}
                        className="flex w-44 shrink-0 items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2 transition-colors hover:border-primary/40 hover:bg-primary/12"
                      >
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-11 w-8 shrink-0 rounded-lg object-cover"
                          />
                        ) : null}
                        <span className="line-clamp-2 text-xs font-medium text-foreground">
                          {item.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Thème instantané 1-clic */}
              <div>
                <div className="mb-2 flex items-center justify-between px-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Palette className="h-3.5 w-3.5 text-primary" />
                    Couleur d'accentuation
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setText("/");
                      inputRef.current?.focus();
                    }}
                    className="font-mono text-[11px] text-primary hover:underline"
                  >
                    Toutes les commandes /
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 px-1">
                  {THEMES.map((t) => {
                    const active = preferences.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTheme(t.id)}
                        aria-label={`Appliquer le thème ${t.label}`}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors",
                          active
                            ? "border-white/30 bg-white/[0.1] text-foreground"
                            : "border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:border-white/20 hover:text-foreground",
                        )}
                      >
                        <span
                          className="h-3 w-3 rounded-full ring-1 ring-white/25"
                          style={{ backgroundColor: t.hex }}
                        />
                        <span>{t.label}</span>
                        {active ? <Check className="h-3 w-3 text-primary" /> : null}
                      </button>
                    );
                  })}
                  {hasUnlockedGeminiTheme(extras) ? (
                    <button
                      type="button"
                      onClick={() => setTheme("gemini")}
                      aria-label={`Appliquer le thème ${GEMINI_THEME_META.label}`}
                      aria-pressed={preferences.theme === "gemini"}
                      className={cn(
                        "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors",
                        preferences.theme === "gemini"
                          ? "border-sky-300/60 bg-sky-400/15 text-foreground"
                          : "border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:border-sky-300/35 hover:text-foreground",
                      )}
                    >
                      <span
                        className="h-3 w-3 rounded-full ring-1 ring-white/25"
                        style={{
                          background:
                            "linear-gradient(135deg, #4285F4 0%, #9B72CB 50%, #D96570 100%)",
                        }}
                      />
                      <span>{GEMINI_THEME_META.label}</span>
                      {preferences.theme === "gemini" ? (
                        <Check className="h-3 w-3 text-sky-300" />
                      ) : null}
                    </button>
                  ) : null}
                  {hasUnlockedEclipseTheme(extras) ? (
                    <button
                      type="button"
                      onClick={() => setTheme("eclipse")}
                      aria-label={`Appliquer le thème ${ECLIPSE_THEME_META.label}`}
                      aria-pressed={preferences.theme === "eclipse"}
                      className={cn(
                        "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors",
                        preferences.theme === "eclipse"
                          ? "border-red-400/65 bg-red-500/18 text-foreground"
                          : "border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:border-red-400/40 hover:text-foreground",
                      )}
                    >
                      <span
                        className="h-3 w-3 rounded-full ring-1 ring-red-300/40"
                        style={{
                          background:
                            "linear-gradient(135deg, #7f1d1d 0%, #dc2626 60%, #f97316 100%)",
                        }}
                      />
                      <span>{ECLIPSE_THEME_META.label}</span>
                      {preferences.theme === "eclipse" ? (
                        <Check className="h-3 w-3 text-red-300" />
                      ) : null}
                    </button>
                  ) : null}
                  {UNIVERSE_THEMES_META.filter((u) => hasUnlockedUniverseTheme(extras, u.id)).map(
                    (u) => {
                      const active = preferences.theme === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setTheme(u.id)}
                          aria-label={`Appliquer l'univers ${u.label}`}
                          aria-pressed={active}
                          className={cn(
                            "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors",
                            active
                              ? "border-amber-300/65 bg-amber-400/18 text-foreground"
                              : "border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:border-amber-300/40 hover:text-foreground",
                          )}
                        >
                          <span
                            className="h-3 w-3 rounded-full ring-1 ring-amber-200/45"
                            style={{ background: u.swatchGradient }}
                          />
                          <span>{u.label}</span>
                          {active ? <Check className="h-3 w-3 text-amber-300" /> : null}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Raccourcis Atelier (PC uniquement) */}
              {preferences.showAtelierShortcuts ? (
                <div className="hidden lg:block">
                  <p className="mb-2 px-2 text-xs font-medium text-muted-foreground">Atelier</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Link
                      to="/outils"
                      search={{ tab: "scene" }}
                      onClick={onClose}
                      className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                        <ScanSearch className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          Retrouver une scène
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          Identifier un animé à partir d'une image
                        </span>
                      </span>
                    </Link>

                    <Link
                      to="/outils"
                      search={{ tab: "jukebox" }}
                      onClick={onClose}
                      className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                        <Disc3 className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          Génériques & OST
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          Écouter les musiques et openings
                        </span>
                      </span>
                    </Link>

                    <Link
                      to="/outils"
                      search={{ tab: "tierlist" }}
                      onClick={onClose}
                      className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-primary">
                        <Trophy className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          Classement Tier List
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          Classer vos animés de S à D
                        </span>
                      </span>
                    </Link>

                    <Link
                      to="/outils"
                      search={{ tab: "roue" }}
                      onClick={onClose}
                      className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-primary">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          Roue & bilan
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          Tirage au sort et carte récapitulative
                        </span>
                      </span>
                    </Link>
                  </div>
                </div>
              ) : null}

              <div>
                <p className="mb-2 px-2 text-xs font-medium text-muted-foreground">
                  Actions rapides & confort
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleSurprise()}
                    disabled={surpriseLoading}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                      {surpriseLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Shuffle className="h-4 w-4" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Animé surprise
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Découvrir un titre au hasard
                      </span>
                    </span>
                  </button>

                  {lastWatched ? (
                    <Link
                      to="/anime/$id"
                      params={{ id: String(lastWatched.animeId) }}
                      search={{ season: lastWatched.season, episode: lastWatched.episode }}
                      onClick={onClose}
                      className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          Reprendre : {lastWatched.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          Saison {lastWatched.season} · Épisode {lastWatched.episode}
                        </span>
                      </span>
                    </Link>
                  ) : (
                    <Link
                      to="/ia"
                      onClick={onClose}
                      className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                        <Compass className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          Conseiller animé
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          Trouver quoi regarder ce soir
                        </span>
                      </span>
                    </Link>
                  )}

                  <Link
                    to="/jeux"
                    onClick={onClose}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                      <Gamepad2 className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Arcade Mini-Jeux
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        9 jeux animés · {extras.gameStats.totalXp} XP
                      </span>
                    </span>
                  </Link>

                  <Link
                    to="/saison"
                    onClick={onClose}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-primary">
                      <CalendarDays className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Calendrier de saison
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Sorties hebdo + export .ics
                      </span>
                    </span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openComparatorModal();
                    }}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-primary">
                      <Scale className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Comparateur 1v1
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {extras.compareItems.length}/2 animés épinglés
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGlobalSleepTimer(30);
                      onClose();
                    }}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-primary">
                      <Timer className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Minuteur sommeil 30m
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Pause repos automatique
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCinemaMode(!preferences.cinemaMode)}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-foreground">
                      <Moon className="h-4 w-4 text-primary" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Mode cinéma
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {preferences.cinemaMode ? "Activé" : "Désactivé"}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWarmFilter(!preferences.warmFilter)}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-foreground">
                      <Sun className="h-4 w-4 text-primary" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Filtre nuit chaude
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {preferences.warmFilter ? "Activé" : "Désactivé"}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrivacyMode(!preferences.privacyMode)}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-foreground">
                      <Shield className="h-4 w-4 text-primary" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Mode Discret
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {preferences.privacyMode ? "Affiches floutées" : "Normal"}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpoilerFree(!preferences.spoilerFree)}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-foreground">
                      <EyeOff className="h-4 w-4 text-primary" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Anti-Spoiler
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {preferences.spoilerFree ? "Synopsis masqués" : "Normal"}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilmGrain(!preferences.filmGrain)}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-foreground">
                      <Film className="h-4 w-4 text-primary" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Grain Pellicule 35mm
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {preferences.filmGrain ? "Activé" : "Désactivé"}
                      </span>
                    </span>
                  </button>

                  <Link
                    to="/parametres"
                    onClick={onClose}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-foreground">
                      <Settings className="h-4 w-4 text-muted-foreground" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Paramètres complets
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Apparence, lecteur et confort
                      </span>
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          ) : isError ? (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">
              La recherche est temporairement indisponible.
            </p>
          ) : data && data.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">
              Aucun titre trouvé pour « {debounced} ».
            </p>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {data?.map((m, idx) => {
                const selected = idx === activeIndex;
                return (
                  <Link
                    key={m.id}
                    to="/anime/$id"
                    params={{ id: String(m.id) }}
                    search={{ season: undefined, episode: undefined }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      saveRecent(debounced);
                      onClose();
                    }}
                    className={cn(
                      "grid min-h-[72px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors focus-visible:outline-hidden",
                      selected ? "bg-primary/16 ring-1 ring-primary/35" : "hover:bg-white/[0.05]",
                    )}
                  >
                    <img
                      src={m.coverImage.large ?? ""}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-14 w-10 rounded-lg object-cover ring-1 ring-white/10"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{titleOf(m)}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {[m.format, m.seasonYear, genreLabel(m.genres[0])]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    {scoreOf(m) ? (
                      <span className="inline-flex items-center gap-1 pr-1 font-mono text-xs text-foreground/90 tabular-nums">
                        <Star className="h-3 w-3 fill-primary text-primary" />
                        {scoreOf(m)}
                      </span>
                    ) : (
                      <span />
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Pied de barre clavier discret sur Desktop */}
        <div className="hidden items-center justify-between border-t border-white/[0.06] bg-white/[0.02] px-5 py-2 font-mono text-[11px] text-muted-foreground sm:flex">
          <span>↑↓ naviguer · ↵ ouvrir · / commandes</span>
          <span>Échap fermer</span>
        </div>
      </div>
    </div>
  );
}
