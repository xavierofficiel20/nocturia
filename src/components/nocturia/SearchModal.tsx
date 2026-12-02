import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Loader2, Search, Star, X } from "lucide-react";
import { genreLabel, scoreOf, searchQuery, titleOf } from "@/lib/anilist";

export function SearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 280);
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

  const { data, isFetching, isError } = useQuery({
    ...searchQuery(debounced),
    enabled: open && debounced.length > 1,
  });

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche"
    >
      <button
        aria-label="Fermer la recherche"
        onClick={onClose}
        className="absolute inset-0 bg-background/70 backdrop-blur-sm animate-in fade-in"
      />
      <div className="glass relative w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl animate-in fade-in zoom-in-95">
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Rechercher un animé…"
            className="h-14 w-full bg-transparent text-base outline-hidden placeholder:text-muted-foreground"
          />
          {isFetching ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" /> : null}
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {debounced.length < 2 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              Tape au moins 2 caractères pour chercher dans AniList.
            </p>
          ) : isError ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              La recherche est indisponible pour le moment.
            </p>
          ) : data && data.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              Aucun résultat pour « {debounced} ».
            </p>
          ) : (
            data?.map((m) => (
              <Link
                key={m.id}
                to="/anime/$id"
                params={{ id: String(m.id) }}
                search={{ season: undefined, episode: undefined }}
                onClick={onClose}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-xl p-2.5 transition hover:bg-accent focus-visible:bg-accent focus-visible:outline-hidden"
              >
                <img
                  src={m.coverImage.large ?? ""}
                  alt=""
                  className="h-16 w-11 rounded-md object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{titleOf(m)}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[m.format, m.seasonYear, genreLabel(m.genres[0])].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {scoreOf(m) ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold">
                    <Star className="h-3 w-3 fill-primary text-primary" />
                    {scoreOf(m)}
                  </span>
                ) : (
                  <span />
                )}
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
