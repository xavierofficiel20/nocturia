import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  Clock,
  Compass,
  Gamepad2,
  Loader2,
  Moon,
  Play,
  Scale,
  Search,
  Settings,
  Shield,
  Shuffle,
  Star,
  Sun,
  X,
} from "lucide-react";
import { genreLabel, scoreOf, searchQuery, titleOf } from "@/lib/anilist";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { pickSurpriseAnime } from "@/lib/surprise";
import { openComparatorModal, useNocturiaExtras } from "@/lib/nocturia-extras";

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
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { preferences, setCinemaMode, setWarmFilter, setPrivacyMode } = useThemePreferences();
  const { watchHistory } = useProfile();
  const extras = useNocturiaExtras();

  const lastWatched = watchHistory[0] ?? null;

  useEffect(() => {
    if (open) setRecents(loadRecents());
  }, [open]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 260);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const saveRecent = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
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
  };

  const clearRecents = () => {
    setRecents([]);
    try {
      window.localStorage.removeItem(RECENT_KEY);
    } catch {
      // ignore
    }
  };

  const handleSurprise = async () => {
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
  };

  const { data, isFetching, isError } = useQuery({
    ...searchQuery(debounced),
    enabled: open && debounced.length > 1,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[11vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche et actions rapides"
    >
      <button
        type="button"
        aria-label="Fermer la recherche"
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-xl animate-in fade-in duration-200"
      />
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-white/[0.11] bg-[#101016]/96 shadow-[0_32px_80px_-16px_rgba(0,0,0,0.9)] backdrop-blur-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 sm:px-5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Rechercher un animé, un film ou lancer une action…"
            className="h-14 w-full bg-transparent text-[15px] text-foreground outline-hidden placeholder:text-muted-foreground/75"
          />
          {text ? (
            <button
              type="button"
              onClick={() => setText("")}
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Effacer
            </button>
          ) : null}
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

        <div className="max-h-[68svh] overflow-y-auto p-3 sm:max-h-[60vh]">
          {debounced.length < 2 ? (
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

              <div>
                <p className="mb-2 px-2 text-xs font-medium text-muted-foreground">
                  Actions rapides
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
                        6 jeux animés · {extras.gameStats.totalXp} XP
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
                        Sorties hebdo jour par jour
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
                        {preferences.cinemaMode ? "Activé · Cliquer pour couper" : "Désactivé"}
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

                  <Link
                    to="/parametres"
                    onClick={onClose}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/12 sm:col-span-2"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.07] text-foreground">
                      <Settings className="h-4 w-4 text-muted-foreground" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        Personnaliser tout le site
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Thème, éclairage cinéma, titres et confort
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
              {data?.map((m) => (
                <Link
                  key={m.id}
                  to="/anime/$id"
                  params={{ id: String(m.id) }}
                  search={{ season: undefined, episode: undefined }}
                  onClick={() => {
                    saveRecent(debounced);
                    onClose();
                  }}
                  className="grid min-h-[72px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors hover:bg-white/[0.05] focus-visible:bg-white/[0.05] focus-visible:outline-hidden"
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
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
