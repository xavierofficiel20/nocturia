import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Scissors,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface TraceMatch {
  anilistId: number | null;
  malId: number | null;
  title: string;
  nativeTitle: string | null;
  episode: number | string | null;
  from: number;
  to: number;
  similarity: number;
  videoUrl: string | null;
  imageUrl: string | null;
}

const SAMPLE_SCENES = [
  {
    label: "Tester avec Frieren",
    url: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg",
  },
  {
    label: "Tester avec Jujutsu Kaisen",
    url: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/113415-jQBSkxWAAk83.jpg",
  },
] as const;

function formatTimestamp(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function SceneFinderTool() {
  const [imageUrl, setImageUrl] = useState("");
  const [cutBorders, setCutBorders] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<TraceMatch[]>([]);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const searchByUrl = async (targetUrl?: string) => {
    const chosen = (targetUrl ?? imageUrl).trim();
    if (!chosen) return;
    setImageUrl(chosen);
    setPreviewSrc(chosen);
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/hub/trace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageUrl: chosen, cutBorders }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        matches?: TraceMatch[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Impossible de reconnaître cette capture.");
        setMatches([]);
      } else {
        setMatches(data.matches ?? []);
      }
    } catch {
      setError("La connexion a échoué pendant l'analyse. Réessayez dans un instant.");
    } finally {
      setLoading(false);
    }
  };

  const searchByFile = async (file: File) => {
    if (file.size > 4 * 1024 * 1024) {
      setError("Cette image dépasse 4 Mo. Choisissez un fichier un peu plus léger.");
      return;
    }
    const localUrl = URL.createObjectURL(file);
    setPreviewSrc(localUrl);
    setError(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      fd.append("cutBorders", String(cutBorders));
      const res = await fetch("/api/hub/trace", { method: "POST", body: fd });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        matches?: TraceMatch[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Impossible de reconnaître cette image.");
        setMatches([]);
      } else {
        setMatches(data.matches ?? []);
      }
    } catch {
      setError("L'envoi de l'image n'a pas abouti. Réessayez dans un instant.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Zone principale épurée */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-7">
        <div className="max-w-2xl">
          <h2 className="font-serif text-2xl font-medium text-foreground">
            Retrouver un animé à partir d&apos;une image
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Glissez une capture d&apos;écran ou collez son lien : nous retrouvons le titre,
            l&apos;épisode et le moment exact de la scène.
          </p>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.25fr]">
          {/* Zone de dépôt */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void searchByFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={cn(
              "flex min-h-[164px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center transition-colors",
              dragOver
                ? "border-primary bg-primary/12"
                : "border-white/[0.15] bg-white/[0.015] hover:border-primary/50 hover:bg-white/[0.035]",
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void searchByFile(file);
              }}
            />
            {previewSrc ? (
              <div className="flex flex-col items-center gap-2">
                <img
                  src={previewSrc}
                  alt="Aperçu de la scène"
                  className="max-h-24 rounded-lg border border-white/10 object-contain"
                />
                <span className="text-xs text-muted-foreground">
                  Cliquer pour changer d&apos;image
                </span>
              </div>
            ) : (
              <>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/15 text-primary">
                  <Upload className="h-4.5 w-4.5" />
                </span>
                <p className="mt-3 text-sm font-medium text-foreground">Déposez une capture ici</p>
                <p className="mt-1 text-xs text-muted-foreground">JPG, PNG ou WebP · max 4 Mo</p>
              </>
            )}
          </div>

          {/* Lien direct & options simples */}
          <div className="flex flex-col justify-between gap-4">
            <div>
              <label
                htmlFor="scene-finder-url"
                className="block text-xs font-medium text-muted-foreground"
              >
                Ou collez le lien d&apos;une image
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  id="scene-finder-url"
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void searchByUrl();
                  }}
                  placeholder="https://exemple.com/capture.jpg"
                  className="h-11 flex-1 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 text-sm text-foreground placeholder:text-muted-foreground/55 focus:border-primary/60 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={loading || !imageUrl.trim()}
                  onClick={() => void searchByUrl()}
                  className="nx-gradient-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  Rechercher
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-3.5">
              <button
                type="button"
                onClick={() => setCutBorders((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  cutBorders
                    ? "border-primary/40 bg-primary/14 text-foreground"
                    : "border-white/[0.1] bg-white/[0.02] text-muted-foreground",
                )}
              >
                <Scissors className="h-3.5 w-3.5 text-primary" />
                Ignorer les bandes noires : {cutBorders ? "Activé" : "Désactivé"}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {SAMPLE_SCENES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    disabled={loading}
                    onClick={() => void searchByUrl(sample.url)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-primary/80" />
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {error ? (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        ) : null}
      </div>

      {/* Résultats */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.03]"
            />
          ))}
        </div>
      ) : matches.length > 0 ? (
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-foreground">
            Scènes trouvées ({matches.length})
          </h3>
          <div className="grid gap-4 lg:grid-cols-2">
            {matches.map((match, idx) => (
              <div
                key={`${match.anilistId ?? idx}-${match.from}`}
                className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.02] transition-colors hover:border-white/[0.18]"
              >
                <div className="relative aspect-video w-full bg-black">
                  {match.videoUrl ? (
                    <video
                      src={match.videoUrl}
                      poster={match.imageUrl ?? undefined}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : match.imageUrl ? (
                    <img
                      src={match.imageUrl}
                      alt={match.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/80 px-2.5 py-1 font-mono text-xs font-semibold text-foreground tabular-nums">
                    <CheckCircle2
                      className={cn(
                        "h-3.5 w-3.5",
                        match.similarity >= 87 ? "text-emerald-400" : "text-amber-400",
                      )}
                    />
                    {match.similarity}%
                  </div>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="truncate font-serif text-lg font-medium text-foreground">
                        {match.title}
                      </h4>
                      {match.nativeTitle ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {match.nativeTitle}
                        </p>
                      ) : null}
                    </div>
                    {match.anilistId ? (
                      <Link
                        to="/anime/$id"
                        params={{ id: String(match.anilistId) }}
                        search={{ season: undefined, episode: undefined }}
                        className="nx-gradient-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                      >
                        Voir la fiche
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground tabular-nums">
                    <span>Épisode {match.episode ?? "?"}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      {formatTimestamp(match.from)} → {formatTimestamp(match.to)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
