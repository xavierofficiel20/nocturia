import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Copy, Scale, Star, Trash2, Trophy, X } from "lucide-react";
import { CINEMA_EASE } from "./CinemaMotion";
import {
  clearCompareAnime,
  toggleCompareAnime,
  type CompareAnimeItem,
} from "@/lib/nocturia-extras";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

export function AnimeComparatorModal({
  open,
  onClose,
  items,
}: {
  open: boolean;
  onClose: () => void;
  items: CompareAnimeItem[];
}) {
  const [copied, setCopied] = useState(false);

  const a = items[0] ?? null;
  const b = items[1] ?? null;

  const scoreWinner =
    a?.score != null && b?.score != null
      ? a.score > b.score
        ? "a"
        : b.score > a.score
          ? "b"
          : "tie"
      : null;

  const popWinner =
    a?.popularity != null && b?.popularity != null
      ? a.popularity > b.popularity
        ? "a"
        : b.popularity > a.popularity
          ? "b"
          : "tie"
      : null;

  const sharedGenres = a && b ? a.genres.filter((g) => b.genres.includes(g)) : [];

  const handleCopySummary = async () => {
    if (!a) return;
    const lines = [
      "Duel Animé Nocturia",
      `${a.title} (${a.score ? `${(a.score / 10).toFixed(1)}/10` : "N/A"} · ${a.episodes || "?"} ép. · ${a.year ?? "?"})`,
    ];
    if (b) {
      lines.push("VS");
      lines.push(
        `${b.title} (${b.score ? `${(b.score / 10).toFixed(1)}/10` : "N/A"} · ${b.episodes || "?"} ép. · ${b.year ?? "?"})`,
      );
      if (sharedGenres.length > 0) {
        lines.push(`Genres en commun : ${sharedGenres.join(", ")}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Comparateur d'animés 1v1"
          className="fixed inset-0 z-[85] flex items-center justify-center p-4"
        >
          <motion.button
            type="button"
            aria-label="Fermer le comparateur"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/78 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.24, ease: CINEMA_EASE }}
            className="relative z-10 max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/[0.12] bg-[#111119] p-5 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.95)] sm:p-7"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/18 text-primary">
                  <Scale className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-serif text-xl font-medium text-foreground sm:text-2xl">
                    Comparer deux animés
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Mettez deux séries côte à côte pour choisir plus facilement.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopySummary()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.1]"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? "Copié" : "Partager"}
                    </button>
                    <button
                      type="button"
                      onClick={clearCompareAnime}
                      aria-label="Vider le comparateur"
                      className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer"
                  className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-6 py-12 text-center">
                <p className="font-serif text-lg text-foreground">Aucun animé sélectionné</p>
                <p className="mx-auto mt-1.5 max-w-sm text-xs text-muted-foreground">
                  Ouvre une fiche d'animé et clique sur le bouton « Comparer » pour l'ajouter au
                  duel (jusqu'à 2 animés).
                </p>
                <Link
                  to="/catalogue"
                  onClick={onClose}
                  className="nx-gradient-btn mt-5 inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
                >
                  Explorer le catalogue
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  {[a, b].map((item, idx) =>
                    item ? (
                      <div
                        key={item.id}
                        className={cn(
                          "relative overflow-hidden rounded-2xl border bg-background/60 p-4",
                          (idx === 0 && scoreWinner === "a") || (idx === 1 && scoreWinner === "b")
                            ? "border-primary/45 ring-1 ring-primary/20"
                            : "border-white/[0.09]",
                        )}
                      >
                        <div className="flex gap-3.5">
                          <div className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-white/[0.1] bg-surface">
                            {item.coverImage ? (
                              <img
                                src={item.coverImage}
                                alt={item.title}
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-2 font-serif text-base font-medium leading-snug text-foreground">
                                {item.title}
                              </p>
                              <button
                                type="button"
                                onClick={() => toggleCompareAnime(item)}
                                aria-label={`Retirer ${item.title}`}
                                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/[0.05] text-muted-foreground hover:text-foreground"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5",
                                  (idx === 0 && scoreWinner === "a") ||
                                    (idx === 1 && scoreWinner === "b")
                                    ? "bg-primary text-primary-foreground font-semibold"
                                    : "bg-white/[0.07] text-foreground",
                                )}
                              >
                                {((idx === 0 && scoreWinner === "a") ||
                                  (idx === 1 && scoreWinner === "b")) && (
                                  <Trophy className="h-3 w-3" />
                                )}
                                <Star className="h-3 w-3 fill-current" />
                                {item.score ? (item.score / 10).toFixed(1) : "—"}
                              </span>
                              <span className="text-muted-foreground">
                                {item.year ?? "—"} · {item.format ?? "TV"}
                              </span>
                            </div>

                            <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                              <div className="rounded-xl bg-white/[0.04] px-2.5 py-1.5">
                                <span className="block text-muted-foreground">Épisodes</span>
                                <span className="font-mono font-semibold text-foreground tabular-nums">
                                  {item.episodes > 0 ? `${item.episodes} ép.` : "En cours"}
                                </span>
                              </div>
                              <div className="rounded-xl bg-white/[0.04] px-2.5 py-1.5">
                                <span className="block text-muted-foreground">Studio</span>
                                <span className="block truncate font-medium text-foreground">
                                  {item.studio ?? "—"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {item.genres.slice(0, 5).map((g) => (
                            <span
                              key={g}
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-[11px]",
                                sharedGenres.includes(g)
                                  ? "bg-primary/20 text-foreground"
                                  : "bg-white/[0.05] text-muted-foreground",
                              )}
                            >
                              {g}
                            </span>
                          ))}
                        </div>

                        <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.07] pt-3">
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {item.popularity
                              ? `${item.popularity.toLocaleString("fr-FR")} membres`
                              : ""}
                            {((idx === 0 && popWinner === "a") ||
                              (idx === 1 && popWinner === "b")) &&
                              " · + populaire"}
                          </span>
                          <Link
                            to="/anime/$id"
                            params={{ id: buildAnimeSlugParam(item.id, item.title) }}
                            search={{ season: undefined, episode: undefined }}
                            onClick={onClose}
                            className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                          >
                            Voir la fiche
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div
                        key={`empty-${idx}`}
                        className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-6 text-center"
                      >
                        <p className="text-sm font-medium text-foreground">Ajoute un 2ᵉ animé</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Clique sur « Comparer » sur une autre fiche pour lancer le duel.
                        </p>
                        <Link
                          to="/catalogue"
                          onClick={onClose}
                          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
                        >
                          Choisir un animé
                        </Link>
                      </div>
                    ),
                  )}
                </div>

                {a && b ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-xs">
                    <span className="text-muted-foreground">
                      {sharedGenres.length > 0
                        ? `Points communs : ${sharedGenres.join(" · ")}`
                        : "Deux univers très différents — idéal selon ton humeur du soir."}
                    </span>
                    {scoreWinner && scoreWinner !== "tie" ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                        <Trophy className="h-3.5 w-3.5" />
                        Mieux noté : {scoreWinner === "a" ? a.title : b.title}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
