import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Clock, Loader2, Search, Star, X } from "lucide-react";
import { FORMAT_LABELS, genreLabel, scoreOf, searchQuery, titleOf } from "@/lib/anilist";
import { BlockedContentNotice } from "@/components/nocturia/BlockedContentNotice";
import { isBlockedAdultSearchQuery } from "@/lib/content-safety";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeSlugParam } from "@/lib/seo";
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
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { preferences } = useThemePreferences();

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
    const t = window.setTimeout(() => setDebounced(text.trim()), 240);
    return () => window.clearTimeout(t);
  }, [text]);

  const saveRecent = useCallback(
    (term: string) => {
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

  const isBlockedSearch = isBlockedAdultSearchQuery(text) || isBlockedAdultSearchQuery(debounced);

  const { data, isFetching, isError } = useQuery({
    ...searchQuery(debounced),
    enabled: open && !isBlockedSearch && debounced.length >= 2,
  });

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      const listLen = data?.length ?? 0;
      if (listLen <= 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % listLen);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + listLen) % listLen);
      } else if (e.key === "Enter" && data && data.length > 0) {
        const picked = data[activeIndex] ?? data[0];
        if (picked) {
          e.preventDefault();
          const title = titleOf(picked, preferences.titleFormat);
          saveRecent(debounced);
          onClose();
          void navigate({
            to: "/anime/$id",
            params: { id: buildAnimeSlugParam(picked.id, title) },
          });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [activeIndex, data, debounced, navigate, onClose, open, preferences.titleFormat, saveRecent]);

  if (!open) return null;

  return (
    <div
      data-testid="search-modal"
      className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Rechercher un animé"
    >
      <button
        type="button"
        aria-label="Fermer la recherche"
        onClick={onClose}
        className="absolute inset-0 bg-black/52 backdrop-blur-md animate-in fade-in duration-200"
      />

      <div className="relative w-full max-w-xl overflow-hidden rounded-[28px] border border-white/20 bg-[#121624]/62 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Barre de recherche épurée */}
        <div className="flex items-center gap-3 border-b border-white/[0.1] px-5">
          <Search className="h-4.5 w-4.5 shrink-0 text-white/65" />
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Rechercher un animé…"
            aria-label="Rechercher un animé"
            className="h-15 w-full bg-transparent text-[15px] text-white outline-hidden placeholder:text-white/48"
          />
          {isFetching ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#f5f0e6]" /> : null}
          {text ? (
            <button
              type="button"
              onClick={() => {
                setText("");
                inputRef.current?.focus();
              }}
              aria-label="Effacer le texte"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/16 bg-white/[0.08] text-white/80 transition-all hover:border-white/30 hover:bg-white/[0.16] hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corps : uniquement recherches récentes ou résultats */}
        <div className="max-h-[62svh] overflow-y-auto p-3 sm:max-h-[58vh]">
          {isBlockedSearch ? (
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
            recents.length > 0 ? (
              <div className="p-2">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <p className="text-xs font-medium text-white/55">Recherches récentes</p>
                  <button
                    type="button"
                    onClick={clearRecents}
                    className="text-xs text-white/55 transition-colors hover:text-white"
                  >
                    Effacer
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recents.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setText(term)}
                      className="inline-flex h-9 items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3.5 text-xs font-medium text-white/85 transition-all hover:border-white/28 hover:bg-white/[0.12] hover:text-white"
                    >
                      <Clock className="h-3.5 w-3.5 text-white/50" />
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="px-4 py-10 text-center text-sm text-white/50">
                Tape le nom d&apos;un animé pour commencer.
              </p>
            )
          ) : isError ? (
            <p className="px-4 py-10 text-center text-sm text-white/60">
              La recherche est temporairement indisponible.
            </p>
          ) : data && data.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-white/60">
              Aucun animé trouvé pour « {debounced} ».
            </p>
          ) : (
            <div className="space-y-1">
              {data?.map((m, idx) => {
                const selected = idx === activeIndex;
                const title = titleOf(m, preferences.titleFormat);
                const score = scoreOf(m);
                const format = m.format ? (FORMAT_LABELS[m.format] ?? m.format) : null;
                return (
                  <Link
                    key={m.id}
                    to="/anime/$id"
                    params={{ id: buildAnimeSlugParam(m.id, title) }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      saveRecent(debounced);
                      onClose();
                    }}
                    className={cn(
                      "grid min-h-[72px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-2xl px-3 py-2 transition-all focus-visible:outline-hidden",
                      selected
                        ? "bg-white/[0.1] text-white"
                        : "text-white/90 hover:bg-white/[0.06]",
                    )}
                  >
                    {m.coverImage.large || m.coverImage.extraLarge ? (
                      <img
                        src={m.coverImage.large ?? m.coverImage.extraLarge ?? ""}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-14 w-10 rounded-xl object-cover shadow-sm"
                      />
                    ) : (
                      <div className="h-14 w-10 rounded-xl bg-white/[0.06]" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-white">
                        {title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-white/55 tabular-nums">
                        {[format, m.seasonYear, m.genres[0] ? genreLabel(m.genres[0]) : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    {score ? (
                      <span className="inline-flex items-center gap-1 pr-1 font-mono text-xs font-medium text-white/85 tabular-nums">
                        <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                        {score}
                      </span>
                    ) : (
                      <span />
                    )}
                  </Link>
                );
              })}

              {data && data.length > 0 ? (
                <div className="pt-2">
                  <Link
                    to="/catalogue"
                    search={{ q: debounced }}
                    onClick={() => {
                      saveRecent(debounced);
                      onClose();
                    }}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.05] text-xs font-medium text-white/85 transition-all hover:border-white/28 hover:bg-white/[0.12] hover:text-white"
                  >
                    Voir tous les résultats pour « {debounced} »
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Rappel clavier minimal sur desktop */}
        <div className="hidden items-center justify-between border-t border-white/[0.07] px-5 py-2.5 font-mono text-[11px] text-white/45 sm:flex">
          <span>↑↓ naviguer · ↵ ouvrir</span>
          <span>Échap fermer</span>
        </div>
      </div>
    </div>
  );
}
