import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  Building2,
  Cake,
  ExternalLink,
  Heart,
  Loader2,
  Newspaper,
  Search,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface CharacterItem {
  id: number;
  name: string;
  nativeName: string | null;
  image: string | null;
  favourites: number;
  age: string | null;
  birthday: string | null;
  bio: string | null;
  anime: { id: number; title: string; cover: string | null } | null;
}

interface StudioItem {
  id: number;
  name: string;
  favourites: number;
  topAnime: Array<{
    id: number;
    title: string;
    cover: string | null;
    score: number | null;
    year: number | null;
  }>;
}

interface CrossIntelData {
  kitsu: {
    rating: number | null;
    ratingRank: number | null;
    popularityRank: number | null;
    ageRating: string | null;
    ageRatingGuide: string | null;
    episodeCount: number | null;
    url: string | null;
  } | null;
  wikipedia: {
    title: string;
    extract: string;
    url: string | null;
    thumbnail: string | null;
  } | null;
}

interface NewsItem {
  id: string;
  source: string;
  title: string;
  excerpt: string;
  link: string;
  pubDate: string;
  image: string | null;
}

type SubTab = "characters" | "birthdays" | "studios" | "intel" | "news";

const SUB_TABS = [
  { id: "characters", label: "Personnages", icon: Users },
  { id: "birthdays", label: "Anniversaires", icon: Cake },
  { id: "studios", label: "Studios", icon: Building2 },
  { id: "intel", label: "Dossiers & Notes", icon: BookOpen },
  { id: "news", label: "Actualités", icon: Newspaper },
] as const;

export function EncyclopediaTool() {
  const [subTab, setSubTab] = useState<SubTab>("characters");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const [characters, setCharacters] = useState<CharacterItem[]>([]);
  const [studios, setStudios] = useState<StudioItem[]>([]);
  const [intelQuery, setIntelQuery] = useState("Frieren");
  const [intel, setIntel] = useState<CrossIntelData | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);

  const loadCharacters = async (mode: "top" | "birthday", q = "") => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hub/characters?mode=${mode}&q=${encodeURIComponent(q.trim())}`);
      const data = (await res.json()) as { ok?: boolean; characters?: CharacterItem[] };
      if (data.ok) setCharacters(data.characters ?? []);
    } finally {
      setLoading(false);
    }
  };

  const loadStudios = async (q = "") => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hub/studios?q=${encodeURIComponent(q.trim())}`);
      const data = (await res.json()) as { ok?: boolean; studios?: StudioItem[] };
      if (data.ok) setStudios(data.studios ?? []);
    } finally {
      setLoading(false);
    }
  };

  const loadIntel = async (q: string) => {
    if (!q.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/hub/intel?q=${encodeURIComponent(q.trim())}`);
      const data = (await res.json()) as { ok?: boolean } & CrossIntelData;
      if (data.ok) setIntel({ kitsu: data.kitsu, wikipedia: data.wikipedia });
    } finally {
      setLoading(false);
    }
  };

  const loadNews = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hub/news");
      const data = (await res.json()) as { ok?: boolean; items?: NewsItem[] };
      if (data.ok) setNews(data.items ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === "characters") void loadCharacters("top", query);
    else if (subTab === "birthdays") void loadCharacters("birthday");
    else if (subTab === "studios") void loadStudios(query);
    else if (subTab === "intel") void loadIntel(intelQuery);
    else if (subTab === "news") void loadNews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab]);

  return (
    <div className="space-y-6">
      {/* Sous-navigation claire et barre de recherche */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5">
          {SUB_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors",
                subTab === id
                  ? "border-primary/45 bg-primary/16 text-foreground"
                  : "border-transparent bg-transparent text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5 text-primary" />
              {label}
            </button>
          ))}
        </div>

        {(subTab === "characters" || subTab === "studios" || subTab === "intel") && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (subTab === "characters") void loadCharacters("top", query);
              else if (subTab === "studios") void loadStudios(query);
              else void loadIntel(intelQuery);
            }}
            className="flex w-full gap-2 sm:w-auto"
          >
            <input
              type="text"
              value={subTab === "intel" ? intelQuery : query}
              onChange={(e) =>
                subTab === "intel" ? setIntelQuery(e.target.value) : setQuery(e.target.value)
              }
              placeholder={
                subTab === "studios"
                  ? "Un studio (MAPPA, Madhouse…)"
                  : subTab === "intel"
                    ? "Un animé (Frieren, Vinland Saga…)"
                    : "Un personnage (Gojo, Levi, Luffy…)"
              }
              className="h-9 flex-1 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 text-xs text-foreground placeholder:text-muted-foreground/55 focus:border-primary/60 focus:outline-none sm:w-64"
            />
            <button
              type="submit"
              disabled={loading}
              className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Rechercher
            </button>
          </form>
        )}
      </div>

      {/* Personnages & Anniversaires */}
      {(subTab === "characters" || subTab === "birthdays") &&
        (loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-white/[0.04]" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {characters.map((char) => (
              <div
                key={char.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02] transition-colors hover:border-white/[0.18]"
              >
                <div className="relative aspect-[4/4.3] overflow-hidden bg-black/40">
                  {char.image ? (
                    <img
                      src={char.image}
                      alt={char.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover object-top"
                    />
                  ) : null}
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0c0c12] to-transparent" />
                  <div className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-black/80 px-2 py-0.5 font-mono text-[11px] text-foreground tabular-nums">
                    <Heart className="h-3 w-3 fill-primary text-primary" />
                    {new Intl.NumberFormat("fr-FR").format(char.favourites)}
                  </div>
                  {char.birthday ? (
                    <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-black/80 px-2 py-0.5 font-mono text-[11px] text-foreground tabular-nums">
                      <Cake className="h-3 w-3 text-amber-300" />
                      {char.birthday}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <h3 className="truncate font-serif text-base font-medium text-foreground">
                    {char.name}
                  </h3>
                  {char.nativeName ? (
                    <p className="truncate text-[11px] text-muted-foreground">{char.nativeName}</p>
                  ) : null}
                  {char.bio ? (
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                      {char.bio}
                    </p>
                  ) : null}
                  {char.anime ? (
                    <Link
                      to="/anime/$id"
                      params={{ id: String(char.anime.id) }}
                      search={{ season: undefined, episode: undefined }}
                      className="mt-auto inline-flex items-center gap-1.5 pt-3 text-xs font-medium text-primary hover:underline"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{char.anime.title}</span>
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* Studios */}
      {subTab === "studios" &&
        (loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-52 animate-pulse rounded-2xl bg-white/[0.04]" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {studios.map((studio) => (
              <div
                key={studio.id}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-xl font-medium text-foreground">
                      {studio.name}
                    </h3>
                    <p className="font-mono text-xs text-muted-foreground tabular-nums">
                      {new Intl.NumberFormat("fr-FR").format(studio.favourites)} favoris
                    </p>
                  </div>
                  <Building2 className="h-4.5 w-4.5 text-primary" />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {studio.topAnime.map((anime) => (
                    <Link
                      key={anime.id}
                      to="/anime/$id"
                      params={{ id: String(anime.id) }}
                      search={{ season: undefined, episode: undefined }}
                      className="group overflow-hidden rounded-xl bg-white/[0.025] transition-colors hover:bg-white/[0.05]"
                    >
                      <div className="aspect-[2/3] overflow-hidden">
                        {anime.cover ? (
                          <img
                            src={anime.cover}
                            alt={anime.title}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : null}
                      </div>
                      <div className="p-2">
                        <p className="truncate text-[11px] font-medium text-foreground">
                          {anime.title}
                        </p>
                        {anime.score ? (
                          <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-primary tabular-nums">
                            <Star className="h-2.5 w-2.5 fill-primary" />
                            {(anime.score / 10).toFixed(1)}
                          </p>
                        ) : null}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* Dossiers & Notes */}
      {subTab === "intel" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6">
            <p className="text-xs font-medium text-primary">Notes et classement</p>
            {loading ? (
              <div className="mt-4 h-32 animate-pulse rounded-xl bg-white/[0.04]" />
            ) : intel?.kitsu ? (
              <div className="mt-4 space-y-5">
                <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-y border-white/[0.07] py-4">
                  <div className="pr-3">
                    <p className="text-xs text-muted-foreground">Note globale</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-foreground tabular-nums">
                      {intel.kitsu.rating ? `${intel.kitsu.rating}%` : "—"}
                    </p>
                  </div>
                  <div className="px-3">
                    <p className="text-xs text-muted-foreground">Classement</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-foreground tabular-nums">
                      {intel.kitsu.ratingRank ? `#${intel.kitsu.ratingRank}` : "—"}
                    </p>
                  </div>
                  <div className="pl-3">
                    <p className="text-xs text-muted-foreground">Popularité</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-foreground tabular-nums">
                      {intel.kitsu.popularityRank ? `#${intel.kitsu.popularityRank}` : "—"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    Public conseillé :{" "}
                    <strong className="text-foreground">
                      {intel.kitsu.ageRating ?? "Non précisé"}{" "}
                      {intel.kitsu.ageRatingGuide ? `(${intel.kitsu.ageRatingGuide})` : ""}
                    </strong>
                  </span>
                  {intel.kitsu.url ? (
                    <a
                      href={intel.kitsu.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Voir la fiche externe <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                Saisissez le nom d&apos;un animé ci-dessus pour consulter sa note et son classement.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6">
            <p className="text-xs font-medium text-primary">Résumé Wikipédia</p>
            {loading ? (
              <div className="mt-4 h-32 animate-pulse rounded-xl bg-white/[0.04]" />
            ) : intel?.wikipedia ? (
              <div className="mt-3 space-y-3">
                <h3 className="font-serif text-xl font-medium text-foreground">
                  {intel.wikipedia.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {intel.wikipedia.extract}
                </p>
                {intel.wikipedia.url ? (
                  <a
                    href={intel.wikipedia.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                  >
                    Lire l&apos;article complet <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                Aucun article Wikipédia en français trouvé pour ce titre.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Actualités animé en français */}
      {subTab === "news" &&
        (loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-white/[0.04]" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {news.map((item) => (
              <a
                key={item.id}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 transition-colors hover:border-primary/35 hover:bg-white/[0.04]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-primary">
                    <span>{item.source}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                  <h3 className="mt-2 font-serif text-lg font-medium leading-snug text-foreground group-hover:text-primary">
                    {item.title}
                  </h3>
                  {item.excerpt ? (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {item.excerpt}
                    </p>
                  ) : null}
                </div>
                {item.pubDate ? (
                  <p className="font-mono text-[10.5px] text-muted-foreground/75">
                    {new Date(item.pubDate).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                ) : null}
              </a>
            ))}
          </div>
        ))}
    </div>
  );
}
