import { useEffect, useState } from "react";
import { AlertTriangle, Eye, MessageSquarePlus, Send, Star, ThumbsUp, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import type { CommunityReview } from "@/lib/pro-features.routes";
import { cn } from "@/lib/utils";

interface CommunityReviewsPanelProps {
  animeId: number;
  animeTitle: string;
  animeCover: string | null;
  totalEpisodes: number;
}

export function CommunityReviewsPanel({
  animeId,
  animeTitle,
  animeCover,
  totalEpisodes,
}: CommunityReviewsPanelProps) {
  const { user } = useAuth();
  const { activeProfile } = useProfile();

  const [reviews, setReviews] = useState<CommunityReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});

  const [rating, setRating] = useState<number>(8);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [hasSpoilers, setHasSpoilers] = useState(false);
  const [episodeNumber, setEpisodeNumber] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/reviews?animeId=${animeId}`, { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { ok?: boolean; reviews?: CommunityReview[] } | null) => {
        if (!active) return;
        if (payload?.ok && Array.isArray(payload.reviews)) {
          setReviews(payload.reviews);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [animeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedBody = body.trim();
    if (trimmedBody.length < 10) {
      setError("Écris au moins 10 caractères pour partager ton avis.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          animeId,
          animeTitle,
          animeCover,
          authorName: activeProfile?.name ?? user?.discordUsername ?? "Spectateur Nocturia",
          rating,
          title: title.trim(),
          body: trimmedBody,
          hasSpoilers,
          episodeNumber: episodeNumber.trim() ? Number(episodeNumber) : null,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        error?: string;
        review?: CommunityReview;
      };
      if (!res.ok || !payload.ok || !payload.review) {
        setError(payload.error ?? "Impossible de publier l'avis.");
        return;
      }
      const created = payload.review;
      setReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      setTitle("");
      setBody("");
      setEpisodeNumber("");
      setHasSpoilers(false);
    } catch {
      setError("Erreur réseau lors de la publication.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleHelpful = async (reviewId: string) => {
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}/helpful`, {
        method: "POST",
        credentials: "include",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        voted?: boolean;
        helpfulCount?: number;
      };
      if (res.ok && payload.ok) {
        setReviews((prev) =>
          prev.map((r) =>
            r.id === reviewId
              ? {
                  ...r,
                  viewerVotedHelpful: Boolean(payload.voted),
                  helpfulCount: payload.helpfulCount ?? r.helpfulCount,
                }
              : r,
          ),
        );
      }
    } catch {
      // Ignore transient failure
    }
  };

  const handleDelete = async (reviewId: string) => {
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}`, {
        method: "DELETE",
        credentials: "include",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
      if (res.ok) {
        setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      }
    } catch {
      // Ignore
    }
  };

  const avgScore =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  return (
    <section
      aria-label="Avis de la communauté"
      className="mt-8 rounded-2xl border border-white/[0.09] bg-surface p-6 sm:p-7"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="font-serif text-xl font-medium text-foreground">Avis de la communauté</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Partage une critique publique ou un commentaire d&apos;épisode — les spoilers sont
            floutés automatiquement.
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground tabular-nums">
          <span>
            {reviews.length} avis{reviews.length > 1 ? "" : ""}
          </span>
          {avgScore ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                {avgScore}/10
              </span>
            </>
          ) : null}
        </div>
      </div>

      {/* Formulaire de publication */}
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted-foreground">Note :</span>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                aria-pressed={rating === n}
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors",
                  rating === n
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-white/[0.09] bg-background/60 text-muted-foreground hover:border-white/25 hover:text-foreground",
                )}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <span>Épisode (optionnel)</span>
              <input
                type="number"
                min={1}
                max={Math.max(999, totalEpisodes)}
                value={episodeNumber}
                onChange={(e) => setEpisodeNumber(e.target.value)}
                placeholder="Tous"
                className="h-8 w-20 rounded-lg border border-white/[0.1] bg-background/70 px-2.5 text-center font-mono text-xs text-foreground outline-hidden focus:border-primary"
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={hasSpoilers}
                onChange={(e) => setHasSpoilers(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 accent-primary"
              />
              <span>Contient des spoilers</span>
            </label>
          </div>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={100}
          placeholder="Titre court de ton avis (optionnel)…"
          aria-label="Titre de l'avis"
          className="h-10 w-full rounded-xl border border-white/[0.1] bg-background/65 px-3.5 text-sm text-foreground outline-hidden placeholder:text-muted-foreground/70 focus:border-primary"
        />

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Qu'as-tu pensé de l'animation, de l'histoire ou de cet épisode ?"
          aria-label="Texte de ton avis communautaire"
          className="w-full resize-y rounded-xl border border-white/[0.1] bg-background/65 p-3.5 text-sm text-foreground outline-hidden placeholder:text-muted-foreground/70 focus:border-primary"
        />

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {body.length} / 2000 caractères
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-lg px-5 text-xs font-semibold disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? "Publication…" : "Publier mon avis"}
          </button>
        </div>
      </form>

      {/* Liste des avis */}
      <div className="mt-7 divide-y divide-white/[0.08]">
        {loading ? (
          <div className="space-y-3 py-4">
            <div className="h-20 animate-pulse rounded-xl bg-white/[0.03]" />
            <div className="h-20 animate-pulse rounded-xl bg-white/[0.03]" />
          </div>
        ) : reviews.length === 0 ? (
          <div className="py-8 text-center">
            <MessageSquarePlus className="mx-auto h-6 w-6 text-muted-foreground/60" />
            <p className="mt-2 text-sm text-muted-foreground">
              Aucun avis communautaire sur cet animé pour l&apos;instant. Sois le premier à donner
              le tien.
            </p>
          </div>
        ) : (
          reviews.map((review) => {
            const isBlurred = review.hasSpoilers && !revealedSpoilers[review.id];
            const canDelete = Boolean(user && review.userId === user.discordId);
            return (
              <article key={review.id} className="py-5 first:pt-2 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-xs">
                    <span className="font-semibold text-foreground">{review.authorName}</span>
                    <span aria-hidden="true" className="text-muted-foreground">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-primary tabular-nums">
                      {review.rating}/10
                    </span>
                    {review.episodeNumber ? (
                      <>
                        <span aria-hidden="true" className="text-muted-foreground">
                          ·
                        </span>
                        <span className="font-mono text-muted-foreground tabular-nums">
                          Ép. {review.episodeNumber}
                        </span>
                      </>
                    ) : null}
                    <span aria-hidden="true" className="text-muted-foreground">
                      ·
                    </span>
                    <time className="text-muted-foreground">
                      {new Date(review.createdAt).toLocaleDateString("fr-FR")}
                    </time>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleHelpful(review.id)}
                      aria-pressed={review.viewerVotedHelpful}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                        review.viewerVotedHelpful
                          ? "border-primary/50 bg-primary/15 text-foreground"
                          : "border-white/[0.08] bg-background/50 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <ThumbsUp className="h-3 w-3" />
                      <span>Utile</span>
                      <span className="font-mono tabular-nums">{review.helpfulCount}</span>
                    </button>
                    {canDelete ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(review.id)}
                        aria-label="Supprimer mon avis"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>

                {review.title ? (
                  <h3 className="mt-2 text-sm font-semibold text-foreground">{review.title}</h3>
                ) : null}

                {isBlurred ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] px-4 py-3">
                    <span className="inline-flex items-center gap-2 text-xs text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Cet avis contient des spoilers — masqué par sécurité.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedSpoilers((prev) => ({ ...prev, [review.id]: true }))
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-400/35 bg-background/70 px-3 text-xs font-semibold text-foreground hover:bg-background"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Afficher quand même
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-foreground/85">{review.body}</p>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
