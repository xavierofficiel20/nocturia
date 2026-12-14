import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock, Delete, Loader2, Search, Space, Trash2, X } from "lucide-react";
import { searchQuery } from "@/lib/anilist";
import { useTV } from "@/lib/tv-context";
import { TVExpandableRow } from "@/components/tv/TVExpandableRow";
import { cn } from "@/lib/utils";

const RECENT_KEY = "nocturia.recent_searches";

const KEYBOARD_ROWS: readonly (readonly string[])[] = [
  ["A", "Z", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["Q", "S", "D", "F", "G", "H", "J", "K", "L", "M"],
  ["W", "X", "C", "V", "B", "N", "1", "2", "3", "4"],
  ["5", "6", "7", "8", "9", "0", "-", "'"],
];

const QUICK_SUGGESTIONS = [
  "Frieren",
  "One Piece",
  "Solo Leveling",
  "Attack on Titan",
  "Jujutsu Kaisen",
  "Demon Slayer",
];

function loadRecents(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === "string").slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

export function TVSearchOverlay() {
  const { searchOpen, setSearchOpen, pushFocusTrap, popFocusTrap, playSound, settings } = useTV();
  const [queryText, setQueryText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [recents, setRecents] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!searchOpen) return;
    setRecents(loadRecents());
    pushFocusTrap("tv-search");
    const timer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 40);
    return () => {
      window.clearTimeout(timer);
      popFocusTrap("tv-search");
    };
  }, [popFocusTrap, pushFocusTrap, searchOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(queryText.trim());
    }, 280);
    return () => window.clearTimeout(timer);
  }, [queryText]);

  const { data: results = [], isFetching } = useQuery({
    ...searchQuery(debounced),
    enabled: searchOpen && debounced.length >= 2,
  });

  const saveRecent = useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecents((prev) => {
      const next = [clean, ...prev.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        6,
      );
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const appendChar = (char: string) => {
    playSound("select");
    setQueryText((prev) => (prev + char).slice(0, 64));
  };

  const backspace = () => {
    playSound("back");
    setQueryText((prev) => prev.slice(0, -1));
  };

  const clearAll = () => {
    playSound("back");
    setQueryText("");
  };

  if (!searchOpen) return null;

  return (
    <div
      data-tv-trap="tv-search"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche TV Nocturia"
      className={cn(
        "fixed inset-0 z-[75] overflow-y-auto",
        settings.performanceMode ? "bg-[#08080c]" : "bg-[#07070b]/96 backdrop-blur-2xl",
      )}
      style={{
        padding: `calc(var(--tv-overscan, 16px) + 2rem) calc(var(--tv-overscan, 16px) + 3rem)`,
      }}
    >
      <div className="mx-auto max-w-[1440px]">
        {/* Header + Search input */}
        <div className="flex items-center gap-4">
          <div className="flex h-16 flex-1 items-center gap-4 rounded-2xl border border-white/[0.15] bg-surface px-5 focus-within:border-primary">
            <Search className="h-6 w-6 shrink-0 text-primary" />
            <input
              ref={inputRef}
              type="text"
              data-tv-focusable="true"
              data-tv-autofocus="true"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Rechercher un animé au clavier ou à la télécommande…"
              aria-label="Champ de recherche TV"
              className="w-full bg-transparent text-xl font-medium text-foreground outline-hidden placeholder:text-muted-foreground/70"
            />
            {isFetching ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : null}
            {queryText ? (
              <button
                type="button"
                data-tv-focusable="true"
                onClick={clearAll}
                aria-label="Effacer la recherche"
                className="tv-focusable grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.08] text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              playSound("back");
              setSearchOpen(false);
            }}
            aria-label="Fermer la recherche"
            className="tv-focusable inline-flex h-16 items-center gap-2 rounded-2xl border border-white/[0.14] bg-white/[0.06] px-6 text-base font-semibold text-foreground"
          >
            <X className="h-5 w-5" />
            <span>Fermer</span>
          </button>
        </div>

        {/* Virtual D-Pad Keyboard + Recent/Quick Searches */}
        <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
          {/* Virtual Keyboard */}
          <div
            data-tv-section="tv-search-keyboard"
            className="rounded-3xl border border-white/[0.09] bg-surface/90 p-5"
          >
            <p className="mb-3 font-mono text-xs text-muted-foreground">
              Clavier télécommande (ou tape directement au clavier physique)
            </p>
            <div className="space-y-2">
              {KEYBOARD_ROWS.map((row, rowIndex) => (
                <div key={rowIndex} className="grid grid-cols-10 gap-2">
                  {row.map((keyChar) => (
                    <button
                      key={keyChar}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`vk-${keyChar}`}
                      onClick={() => appendChar(keyChar.toLowerCase())}
                      className="tv-focusable flex h-12 items-center justify-center rounded-xl border border-white/[0.1] bg-background/80 font-mono text-base font-semibold text-foreground transition-colors"
                    >
                      {keyChar}
                    </button>
                  ))}
                  {rowIndex === 3 ? (
                    <>
                      <button
                        type="button"
                        data-tv-focusable="true"
                        data-tv-id="vk-space"
                        onClick={() => appendChar(" ")}
                        aria-label="Espace"
                        className="tv-focusable flex h-12 items-center justify-center rounded-xl border border-white/[0.1] bg-background/80 text-foreground"
                      >
                        <Space className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        data-tv-focusable="true"
                        data-tv-id="vk-backspace"
                        onClick={backspace}
                        aria-label="Effacer un caractère"
                        className="tv-focusable flex h-12 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.08] text-foreground"
                      >
                        <Delete className="h-5 w-5" />
                      </button>
                    </>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="mt-3 flex gap-2.5">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => appendChar(" ")}
                className="tv-focusable h-11 flex-1 rounded-xl border border-white/[0.1] bg-background/70 text-sm font-semibold text-foreground"
              >
                Espace
              </button>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={backspace}
                className="tv-focusable inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.1] bg-background/70 px-5 text-sm font-semibold text-foreground"
              >
                <Delete className="h-4 w-4" />
                <span>Effacer</span>
              </button>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={clearAll}
                className="tv-focusable inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.1] bg-background/70 px-5 text-sm font-semibold text-muted-foreground"
              >
                <Trash2 className="h-4 w-4" />
                <span>Vider</span>
              </button>
            </div>
          </div>

          {/* History & Suggestions */}
          <div className="space-y-5">
            {recents.length > 0 ? (
              <div
                data-tv-section="tv-search-recents"
                className="rounded-3xl border border-white/[0.09] bg-surface/90 p-5"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Clock className="h-4 w-4 text-primary" />
                    Recherches récentes
                  </span>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      playSound("back");
                      setRecents([]);
                      try {
                        window.localStorage.removeItem(RECENT_KEY);
                      } catch {
                        // ignore
                      }
                    }}
                    className="tv-focusable rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground"
                  >
                    Effacer
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recents.map((term) => (
                    <button
                      key={term}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        setQueryText(term);
                      }}
                      className="tv-focusable h-11 rounded-xl border border-white/[0.1] bg-background/70 px-4 text-sm font-medium text-foreground"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div
              data-tv-section="tv-search-suggestions"
              className="rounded-3xl border border-white/[0.09] bg-surface/90 p-5"
            >
              <p className="mb-3 text-sm font-semibold text-foreground">Suggestions populaires</p>
              <div className="flex flex-wrap gap-2">
                {QUICK_SUGGESTIONS.map((term) => (
                  <button
                    key={term}
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      playSound("select");
                      setQueryText(term);
                      saveRecent(term);
                    }}
                    className="tv-focusable h-11 rounded-xl border border-white/[0.1] bg-background/70 px-4 text-sm font-medium text-foreground"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Instant Results with Push-Expand Panel */}
        <div className="mt-8">
          {debounced.length < 2 ? (
            <p className="text-base text-muted-foreground">
              Saisis au moins 2 lettres ou sélectionne une suggestion pour afficher les résultats.
            </p>
          ) : results.length === 0 && !isFetching ? (
            <div className="rounded-3xl border border-white/[0.08] bg-surface/80 p-8 text-center">
              <p className="text-lg font-medium text-foreground">
                Aucun résultat pour « {debounced} »
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Essaie un autre titre ou le nom japonais (romaji).
              </p>
            </div>
          ) : (
            <TVExpandableRow
              sectionId="tv-search-results"
              title={`Résultats pour « ${debounced} »`}
              eyebrow={`${results.length} animé${results.length > 1 ? "s" : ""} trouvé${results.length > 1 ? "s" : ""}`}
              items={results.map((media) => ({ media }))}
              loading={isFetching}
              onNavigateAway={() => {
                saveRecent(debounced);
                setSearchOpen(false);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
