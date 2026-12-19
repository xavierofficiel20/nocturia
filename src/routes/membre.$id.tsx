import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Share2 } from "lucide-react";
import type { Media } from "@/lib/anilist";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { ProfileMarkdownBio } from "@/components/profiles/ProfileMarkdownBio";
import type { PublicProfileData } from "@/lib/community-hub.routes";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "@/lib/discord-avatar";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { buildPublicPageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/membre/$id")({
  head: ({ params }) =>
    buildPublicPageHead({
      title: "Profil Membre — Nocturia",
      description: "Découvre la liste d'animés et le profil d'un membre Nocturia.",
      path: `/membre/${params.id}`,
      type: "profile",
    }),
  component: MembrePublicPage,
});

const DEFAULT_GRADIENT = "bg-gradient-to-br from-primary via-purple-700 to-indigo-950";

function toMedia(item: { animeId: number; title: string; coverImage: string | null }): Media {
  return {
    id: item.animeId,
    title: { romaji: item.title, english: null, native: null, userPreferred: item.title },
    coverImage: { extraLarge: item.coverImage, large: item.coverImage, color: null },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    season: null,
    format: null,
    episodes: null,
    status: null,
    description: null,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

function MembrePublicPage() {
  const { id } = Route.useParams();
  const { activeProfile, watchList } = useProfile();
  const { user } = useAuth();
  const { preferences } = useThemePreferences();
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);

  const isLocalOwner = Boolean(
    (activeProfile && activeProfile.id === id) || (user && user.discordId === id),
  );

  const localFallbackProfile = useMemo(() => {
    if (!isLocalOwner || !activeProfile) return null;
    const episodesWatched = watchList.reduce((sum, e) => sum + Math.max(0, e.episode), 0);
    const avatarUrl =
      activeProfile.avatarSource === "anilist"
        ? activeProfile.avatarUrl
        : activeProfile.avatarSource === "discord"
          ? (buildDiscordAvatarUrl(user?.discordId, activeProfile.avatarUrl ?? user?.avatar, 256) ??
            user?.discordAvatarUrl ??
            null)
          : null;
    const bannerUrl =
      activeProfile.bannerSource === "anilist"
        ? activeProfile.bannerUrl
        : activeProfile.bannerSource === "discord"
          ? (activeProfile.bannerUrl ??
            user?.discordBannerUrl ??
            buildDiscordBannerUrl(user?.discordId, user?.banner, 1024) ??
            null)
          : null;

    return {
      displayName: activeProfile.name,
      bio: activeProfile.bio ?? "",
      avatarUrl,
      bannerUrl,
      accentGradient: activeProfile.accentGradient || DEFAULT_GRADIENT,
      watchListCount: watchList.length,
      episodesWatched,
      showcase: [...watchList]
        .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.episode - a.episode)
        .slice(0, 12)
        .map((e) => ({
          animeId: e.animeId,
          title: e.title,
          coverImage: e.coverImage,
        })),
    };
  }, [activeProfile, isLocalOwner, user, watchList]);

  const remoteQuery = useQuery({
    queryKey: ["public-profile", id],
    queryFn: async () => {
      const res = await fetch(`/api/hub/profile/${encodeURIComponent(id)}`);
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        profile?: PublicProfileData;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.profile) {
        throw new Error(json?.error ?? "Profil introuvable.");
      }
      return json.profile;
    },
    retry: 1,
    staleTime: 60_000,
  });

  const profile = useMemo(() => {
    if (remoteQuery.data) {
      const p = remoteQuery.data;
      const seen = new Set<number>();
      const showcase: Array<{ animeId: number; title: string; coverImage: string | null }> = [];
      for (const item of [...(p.pinnedTop5 ?? []), ...(p.topShowcase ?? [])]) {
        if (!seen.has(item.animeId)) {
          seen.add(item.animeId);
          showcase.push({
            animeId: item.animeId,
            title: item.title,
            coverImage: item.coverImage,
          });
        }
      }
      return {
        displayName: p.displayName,
        bio: p.bio ?? "",
        avatarUrl: p.avatarUrl,
        bannerUrl: p.bannerUrl,
        accentGradient: p.accentGradient || DEFAULT_GRADIENT,
        watchListCount: p.watchListCount,
        episodesWatched: p.episodesWatched,
        showcase: showcase.slice(0, 12),
      };
    }
    return localFallbackProfile;
  }, [localFallbackProfile, remoteQuery.data]);

  const handleCopyProfileLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      data-testid="membre-page"
      className="relative isolate min-h-screen overflow-x-clip pb-28"
      style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
    >
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute -top-32 left-[-8%] h-[600px] w-[760px] rounded-full blur-[140px]"
            style={{ background: atmospheric.topGlowRgba }}
          />
          <div
            className="absolute top-[20%] right-[-8%] h-[540px] w-[620px] rounded-full blur-[150px]"
            style={{ background: atmospheric.midGlowRgba }}
          />
          <div
            className="absolute bottom-[-8%] left-[22%] h-[500px] w-[720px] rounded-full blur-[160px]"
            style={{ background: atmospheric.bottomGlowRgba }}
          />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      {remoteQuery.isLoading && !profile ? (
        <div className="mx-auto max-w-[1440px] px-4 pt-28 sm:px-8 lg:px-10">
          <div className="h-72 animate-pulse rounded-[28px] border border-white/10 bg-white/[0.04]" />
        </div>
      ) : !profile ? (
        <div className="mx-auto flex min-h-[78svh] max-w-[1440px] items-center justify-center px-4 pt-24 sm:px-8 lg:px-10">
          <CinemaReveal
            immediate
            className={cn(
              "w-full max-w-md rounded-[26px] border p-8 text-center backdrop-blur-xl",
              isLightTheme
                ? "border-black/10 bg-white/80"
                : "border-white/14 bg-white/[0.05] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
            )}
          >
            <h1
              className={cn(
                "font-display text-3xl font-bold tracking-[-0.03em]",
                isLightTheme ? "text-foreground" : "text-white",
              )}
            >
              Profil introuvable
            </h1>
            <p
              className={cn(
                "mt-2.5 text-sm",
                isLightTheme ? "text-muted-foreground" : "text-white/68",
              )}
            >
              Ce membre n&apos;existe pas ou n&apos;a pas encore partagé son profil.
            </p>
            <Link
              to="/catalogue"
              className={cn(
                "mt-7 inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-sm font-semibold transition-all active:scale-[0.98]",
                isLightTheme
                  ? "bg-foreground text-background hover:bg-foreground/90"
                  : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
              )}
            >
              Parcourir le catalogue
            </Link>
          </CinemaReveal>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[1440px] px-4 pt-24 sm:px-8 sm:pt-28 lg:px-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <Link
              to="/catalogue"
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium backdrop-blur-md transition-all",
                isLightTheme
                  ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                  : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12] hover:text-white",
              )}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Catalogue</span>
            </Link>

            {isLocalOwner ? (
              <Link
                to="/profil"
                className={cn(
                  "inline-flex h-10 items-center rounded-full px-4 text-xs font-semibold transition-all",
                  isLightTheme
                    ? "bg-foreground text-background"
                    : "bg-[#f5f0e6] text-[#111318] hover:bg-white",
                )}
              >
                Mon profil
              </Link>
            ) : null}
          </div>

          <section
            className={cn(
              "overflow-hidden rounded-[28px] border backdrop-blur-xl",
              isLightTheme
                ? "border-black/10 bg-white/78"
                : "border-white/12 bg-white/[0.045] shadow-[0_28px_70px_-30px_rgba(0,0,0,0.78)]",
            )}
          >
            <div className="relative h-44 w-full overflow-hidden sm:h-56 lg:h-64">
              {profile.bannerUrl ? (
                <img
                  src={profile.bannerUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className={cn("h-full w-full opacity-90", profile.accentGradient)} />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
            </div>

            <div className="relative px-6 pb-7 pt-0 sm:px-8 sm:pb-8">
              <div className="-mt-14 flex flex-col gap-5 sm:-mt-16 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-5">
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-[22px] border-2 border-white/25 bg-[#111524] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] sm:h-28 sm:w-28">
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt={profile.displayName}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className={cn(
                          "flex h-full w-full items-center justify-center font-display text-4xl font-bold text-white",
                          profile.accentGradient,
                        )}
                      >
                        {profile.displayName.trim().charAt(0).toUpperCase() || "?"}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 pb-0.5">
                    <h1
                      className={cn(
                        "truncate font-display text-3xl font-bold leading-tight tracking-[-0.03em] sm:text-4xl",
                        isLightTheme ? "text-foreground" : "text-white",
                      )}
                    >
                      {profile.displayName}
                    </h1>
                    {profile.bio ? (
                      <div className="mt-2 max-w-xl">
                        <ProfileMarkdownBio content={profile.bio} isLightTheme={isLightTheme} />
                      </div>
                    ) : null}
                    <p
                      className={cn(
                        "mt-2.5 font-mono text-xs tabular-nums",
                        isLightTheme ? "text-muted-foreground" : "text-white/58",
                      )}
                    >
                      {profile.watchListCount} {profile.watchListCount > 1 ? "animés" : "animé"} ·{" "}
                      {profile.episodesWatched} ép.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyProfileLink()}
                  className={cn(
                    "inline-flex h-10 w-fit items-center gap-2 rounded-full border px-5 text-xs font-medium backdrop-blur-md transition-all active:scale-[0.97]",
                    isLightTheme
                      ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                      : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12] hover:text-white",
                  )}
                >
                  {copiedUrl ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedUrl ? "Lien copié" : "Partager"}</span>
                </button>
              </div>
            </div>
          </section>

          {profile.showcase.length > 0 ? (
            <section className="mt-10">
              <h2
                className={cn(
                  "mb-5 font-display text-2xl font-bold tracking-[-0.025em]",
                  isLightTheme ? "text-foreground" : "text-white",
                )}
              >
                Dans sa liste
              </h2>
              <div className="anime-grid">
                {profile.showcase.map((item, idx) => (
                  <AnimeCard
                    key={item.animeId}
                    media={toMedia(item)}
                    staggerIndex={idx}
                    staggerMode="grid"
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
