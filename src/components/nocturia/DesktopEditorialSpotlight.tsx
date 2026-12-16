import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Play, Star } from "lucide-react";
import { cleanDescription, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { buildAnimeSlugParam } from "@/lib/seo";
import { CinemaReveal } from "./CinemaMotion";

/**
 * Mise en page magazine éditoriale réservée à l'interface PC (Desktop).
 * Combine une grande projection 16:9 à gauche et un index numéroté de 4 titres à droite.
 */
export function DesktopEditorialSpotlight({ items }: { items: Media[] }) {
  const lead = items[0];
  const picks = items.slice(1, 5);
  if (!lead) return null;

  const leadBg = lead.bannerImage ?? lead.coverImage.extraLarge ?? lead.coverImage.large ?? "";
  const leadScore = scoreOf(lead);

  return (
    <CinemaReveal className="nx-cv-section mx-auto max-w-[1440px] px-10">
      <div className="mb-6 flex items-end justify-between border-t border-white/[0.08] pt-7">
        <div>
          <p className="nx-eyebrow text-primary">Cahier de la semaine</p>
          <h2 className="mt-1.5 font-serif text-[28px] font-medium tracking-tight text-foreground">
            À ne pas manquer cette saison
          </h2>
        </div>
        <Link
          to="/saison"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <span>Voir le calendrier complet</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-12 items-stretch gap-8">
        {/* Grande projection éditoriale 7 colonnes */}
        <Link
          to="/anime/$id"
          params={{
            id: buildAnimeSlugParam(
              lead.id,
              lead.title.english || lead.title.romaji || lead.title.native,
            ),
          }}
          search={{ season: undefined, episode: undefined }}
          className="group relative col-span-7 flex min-h-[420px] flex-col justify-end overflow-hidden rounded-xl border border-white/[0.09] bg-surface"
        >
          <img
            src={leadBg}
            alt={titleOf(lead)}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/55 to-transparent" />
          <div className="relative z-10 p-8">
            <p className="font-mono text-[11px] text-primary tabular-nums">
              Coup de cœur · {lead.seasonYear ?? "Saison"}
              {leadScore ? ` · Note ${leadScore}` : ""}
            </p>
            <h3 className="mt-2 font-serif text-3xl font-medium leading-tight text-foreground text-balance">
              {titleOf(lead)}
            </h3>
            <p className="mt-3 line-clamp-2 max-w-xl text-sm leading-relaxed text-foreground/78">
              {cleanDescription(lead.description)}
            </p>
            <span className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
              <Play className="h-3.5 w-3.5 fill-current" />
              Ouvrir la fiche et regarder
            </span>
          </div>
        </Link>

        {/* Liste éditoriale indexée 5 colonnes */}
        <div className="col-span-5 flex flex-col justify-between divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {picks.map((item, idx) => {
            const s = scoreOf(item);
            return (
              <Link
                key={item.id}
                to="/anime/$id"
                params={{
                  id: buildAnimeSlugParam(
                    item.id,
                    item.title.english || item.title.romaji || item.title.native,
                  ),
                }}
                search={{ season: undefined, episode: undefined }}
                className="group flex flex-1 items-center gap-4 py-3.5 transition-colors hover:bg-white/[0.025]"
              >
                <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <img
                  src={item.coverImage.large ?? ""}
                  alt=""
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="h-[74px] w-[52px] shrink-0 rounded-md object-cover ring-1 ring-white/10 transition-transform duration-300 group-hover:scale-[1.04]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-foreground transition-colors group-hover:text-primary">
                    {titleOf(item)}
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground tabular-nums">
                    {[item.genres.slice(0, 2).map(genreLabel).join(" / "), item.seasonYear]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {s ? (
                  <span className="inline-flex shrink-0 items-center gap-1 pr-2 font-mono text-xs text-foreground/85 tabular-nums">
                    <Star className="h-3 w-3 fill-primary text-primary" />
                    {s}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
    </CinemaReveal>
  );
}
