import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Compass, Heart, Sparkles } from "lucide-react";
import { buildAnimeSlugParam } from "@/lib/seo";
import type { TasteCompatibilityResult } from "@/lib/taste-compatibility";
import { cn } from "@/lib/utils";

interface TasteCompatibilityCardProps {
  memberName: string;
  compatibility: TasteCompatibilityResult;
  isOwnProfile: boolean;
}

const TONE_STYLES: Record<
  TasteCompatibilityResult["tier"]["tone"],
  { stroke: string; text: string; bar: string }
> = {
  emerald: { stroke: "stroke-emerald-400", text: "text-emerald-300", bar: "bg-emerald-400" },
  violet: { stroke: "stroke-primary", text: "text-primary", bar: "bg-primary" },
  sky: { stroke: "stroke-sky-400", text: "text-sky-300", bar: "bg-sky-400" },
  amber: { stroke: "stroke-amber-400", text: "text-amber-300", bar: "bg-amber-400" },
  neutral: { stroke: "stroke-white/30", text: "text-muted-foreground", bar: "bg-white/30" },
};

export function TasteCompatibilityCard({
  memberName,
  compatibility,
  isOwnProfile,
}: TasteCompatibilityCardProps) {
  const score = compatibility.score;
  const tone = TONE_STYLES[compatibility.tier.tone];
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    score === null ? circumference : circumference * (1 - Math.max(0, Math.min(100, score)) / 100);

  return (
    <section
      aria-label="Compatibilité de goûts"
      className="mt-6 rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 sm:gap-5">
          {/* Anneau de compatibilité SVG net */}
          <div className="relative grid h-20 w-20 shrink-0 place-items-center">
            <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden="true">
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                strokeWidth="5"
                className="stroke-white/[0.08]"
              />
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className={cn("transition-[stroke-dashoffset] duration-500", tone.stroke)}
              />
            </svg>
            <span className="absolute font-mono text-lg font-semibold text-foreground tabular-nums">
              {score === null ? "—" : `${score}%`}
            </span>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              {isOwnProfile
                ? "Aperçu de ta compatibilité publique"
                : `Compatibilité avec ${memberName}`}
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-medium text-foreground sm:text-2xl">
              {isOwnProfile ? "Ton profil d'affinité" : compatibility.tier.label}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {isOwnProfile
                ? "Les autres membres verront ici leur pourcentage d'animés en commun avec ta liste."
                : compatibility.summary}
            </p>
            {score !== null && !isOwnProfile ? (
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span className={cn("font-semibold", tone.text)}>
                  {compatibility.sharedCount} animé{compatibility.sharedCount > 1 ? "s" : ""} en
                  commun
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Ta liste : {compatibility.viewerCount} · Sa liste : {compatibility.memberCount}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {score === null && compatibility.viewerCount === 0 && !isOwnProfile ? (
          <Link
            to="/catalogue"
            className="nx-gradient-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5" />
            Enrichir Ma Liste
          </Link>
        ) : null}
      </div>

      {/* Animés en commun */}
      {!isOwnProfile && compatibility.sharedAnimes.length > 0 ? (
        <div className="mt-5 border-t border-white/[0.07] pt-4">
          <p className="text-xs font-medium text-muted-foreground">
            Animés en commun ({compatibility.sharedAnimes.length})
          </p>
          <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto pb-1">
            {compatibility.sharedAnimes.slice(0, 8).map((item) => (
              <Link
                key={item.animeId}
                to="/anime/$id"
                params={{ id: buildAnimeSlugParam(item.animeId, item.title) }}
                search={{ season: undefined, episode: undefined }}
                className="group flex w-44 shrink-0 items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-background/60 p-2 transition-colors hover:border-primary/45"
              >
                <div className="h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-surface">
                  {item.coverImage ? (
                    <img
                      src={item.coverImage}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground group-hover:text-primary">
                    {item.title}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                    {item.isFavorite ? (
                      <>
                        <Heart className="h-3 w-3 fill-primary text-primary" />
                        <span>Favori commun</span>
                      </>
                    ) : (
                      <span className="truncate">{item.status}</span>
                    )}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* Recommandations issues de la liste du membre */}
      {!isOwnProfile && compatibility.uniqueMemberPicks.length > 0 ? (
        <div className="mt-5 border-t border-white/[0.07] pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />À découvrir depuis la liste de{" "}
              {memberName}
            </p>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {compatibility.uniqueMemberPicks.map((item) => (
              <Link
                key={item.animeId}
                to="/anime/$id"
                params={{ id: buildAnimeSlugParam(item.animeId, item.title) }}
                search={{ season: undefined, episode: undefined }}
                className="group flex min-h-[56px] items-center gap-3 rounded-2xl border border-white/[0.07] bg-background/45 p-2.5 transition-colors hover:border-primary/40"
              >
                <div className="h-11 w-8 shrink-0 overflow-hidden rounded-md bg-surface">
                  {item.coverImage ? (
                    <img
                      src={item.coverImage}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground group-hover:text-primary">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {item.isFavorite ? "Coup de cœur" : item.status}
                  </p>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
