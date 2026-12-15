import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Award,
  Bookmark,
  Check,
  Flame,
  FolderHeart,
  FolderPlus,
  Pin,
  Play,
  Share2,
  Swords,
} from "lucide-react";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { TasteCompatibilityCard } from "@/components/nocturia/TasteCompatibilityCard";
import type { PublicProfileData } from "@/lib/community-hub.routes";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";
import {
  BADGE_RARITY_META,
  computeNocturiaBadges,
  createCollection,
  getPlayerRank,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam, buildPublicPageHead } from "@/lib/seo";
import {
  computeTasteCompatibility,
  resolvePinnedTopFive,
  type TasteEntry,
} from "@/lib/taste-compatibility";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/membre/$id")({
  head: ({ params }) =>
    buildPublicPageHead({
      title: "Profil Membre — Nocturia",
      description:
        "Découvre la liste d'animés, les badges et les statistiques d'un membre Nocturia.",
      path: `/membre/${params.id}`,
      type: "profile",
    }),
  component: MembrePublicPage,
});

function MembrePublicPage() {
  const { id } = Route.useParams();
  const { activeProfile, watchList } = useProfile();
  const { user } = useAuth();
  const extras = useNocturiaExtras();
  const allNotes = useAllAnimeNotes();

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [clonedCollectionIds, setClonedCollectionIds] = useState<Record<string, boolean>>({});
  const [copiedChallenge, setCopiedChallenge] = useState(false);

  const isLocalOwner = Boolean(
    (activeProfile && activeProfile.id === id) || (user && user.discordId === id),
  );

  const localFallbackProfile: PublicProfileData | null = useMemo(() => {
    if (!isLocalOwner || !activeProfile) return null;
    const episodesWatched = watchList.reduce((sum, e) => sum + e.episode, 0);
    const rank = getPlayerRank(extras.gameStats.totalXp);
    const badges = computeNocturiaBadges({
      watchListCount: watchList.length,
      episodesWatched,
      notesCount: Object.keys(allNotes).length,
      extras,
    });
    const unlocked = badges.filter((b) => b.unlocked);
    const highest = unlocked.sort(
      (a, b) => BADGE_RARITY_META[b.rarity].order - BADGE_RARITY_META[a.rarity].order,
    )[0]?.rarity;

    const avatarUrl =
      activeProfile.avatarSource === "anilist"
        ? activeProfile.avatarUrl
        : activeProfile.avatarSource === "discord"
          ? (buildDiscordAvatarUrl(user?.discordId, activeProfile.avatarUrl ?? user?.avatar, 256) ??
            user?.discordAvatarUrl ??
            null)
          : null;
    const bannerUrl = activeProfile.bannerSource === "anilist" ? activeProfile.bannerUrl : null;

    let localPinnedIds: number[] = [];
    if (typeof window !== "undefined") {
      try {
        const raw =
          window.localStorage.getItem(`nocturia:pinned-top5:${activeProfile.id}`) ??
          window.localStorage.getItem(`nocturia:pinned-top4:${activeProfile.id}`) ??
          "[]";
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localPinnedIds = parsed.filter((n): n is number => typeof n === "number").slice(0, 5);
        }
      } catch {
        // ignore
      }
    }

    const localTasteItems: TasteEntry[] = watchList.map((e) => ({
      animeId: e.animeId,
      title: e.title,
      coverImage: e.coverImage,
      status: e.status,
      isFavorite: e.isFavorite,
      episode: e.episode,
    }));

    const localPinnedTop5 = resolvePinnedTopFive(localPinnedIds, localTasteItems, {
      fallbackToFavorites: true,
    }).map(({ animeId, title, coverImage, status, isFavorite }) => ({
      animeId,
      title,
      coverImage,
      status,
      isFavorite,
    }));

    return {
      profileId: activeProfile.id,
      displayName: activeProfile.name,
      bio: activeProfile.bio ?? "",
      avatarUrl,
      bannerUrl,
      accentGradient: activeProfile.accentGradient,
      joinedAt: new Date(activeProfile.createdAt || Date.now()).toISOString(),
      rankLevel: rank.level,
      maxRank: rank.maxLevel,
      rankLabel: rank.label,
      rankColor: rank.tierColor,
      totalXp: extras.gameStats.totalXp,
      gamesPlayed: extras.gameStats.gamesPlayed,
      bestStreak: extras.gameStats.bestStreak,
      bestScores: extras.gameStats.bestScores,
      watchListCount: watchList.length,
      episodesWatched,
      unlockedBadgesCount: unlocked.length,
      totalBadgesCount: badges.length,
      highestRarityLabel: highest ? BADGE_RARITY_META[highest].label : null,
      topShowcase: [...watchList]
        .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.episode - a.episode)
        .slice(0, 6)
        .map((e) => ({
          animeId: e.animeId,
          title: e.title,
          coverImage: e.coverImage,
          status: e.status,
          isFavorite: e.isFavorite,
        })),
      pinnedTop5: localPinnedTop5,
      watchListItems: localTasteItems,
      collections: extras.collections.map((c) => ({
        id: c.id,
        name: c.name,
        animeIds: c.animeIds,
      })),
    };
  }, [activeProfile, allNotes, extras, isLocalOwner, user, watchList]);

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

  const profile = remoteQuery.data ?? localFallbackProfile;

  const viewerTasteList: TasteEntry[] = useMemo(
    () =>
      watchList.map((e) => ({
        animeId: e.animeId,
        title: e.title,
        coverImage: e.coverImage,
        status: e.status,
        isFavorite: e.isFavorite,
        episode: e.episode,
      })),
    [watchList],
  );

  const memberTasteList: TasteEntry[] = useMemo(() => {
    if (!profile) return [];
    if (Array.isArray(profile.watchListItems) && profile.watchListItems.length > 0) {
      return profile.watchListItems;
    }
    return profile.topShowcase.map((item) => ({
      animeId: item.animeId,
      title: item.title,
      coverImage: item.coverImage,
      status: item.status,
      isFavorite: item.isFavorite,
    }));
  }, [profile]);

  const compatibility = useMemo(
    () => computeTasteCompatibility(viewerTasteList, memberTasteList),
    [viewerTasteList, memberTasteList],
  );

  const pinnedTop5 = useMemo(() => {
    if (!profile) return [];
    if (Array.isArray(profile.pinnedTop5) && profile.pinnedTop5.length > 0) {
      return profile.pinnedTop5.slice(0, 5);
    }
    return profile.topShowcase.filter((item) => item.isFavorite).slice(0, 5);
  }, [profile]);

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

  const handleCopyChallenge = async () => {
    if (typeof window === "undefined" || !profile) return;
    const bestBlur = profile.bestScores["blur"] ?? 450;
    const params = new URLSearchParams({
      challenge: "blur",
      target: String(bestBlur),
      challenger: profile.displayName,
    });
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/jeux?${params.toString()}`);
      setCopiedChallenge(true);
      window.setTimeout(() => setCopiedChallenge(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCloneCollection = (col: { id: string; name: string; animeIds: number[] }) => {
    const created = createCollection(col.name, col.animeIds);
    if (created) {
      setClonedCollectionIds((prev) => ({ ...prev, [col.id]: true }));
    }
  };

  if (remoteQuery.isLoading && !profile) {
    return (
      <div className="mx-auto max-w-[1140px] px-4 pb-20 pt-28 sm:px-8">
        <div className="h-72 animate-pulse rounded-[2rem] border border-white/[0.08] bg-surface" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-20 pt-28 text-center sm:px-8">
        <div className="rounded-3xl border border-white/[0.1] bg-surface p-8">
          <h1 className="font-serif text-2xl font-medium text-foreground">
            Profil public introuvable
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {remoteQuery.error instanceof Error
              ? remoteQuery.error.message
              : "Ce membre n'existe pas ou n'a pas encore synchronisé son profil."}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/jeux"
              className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Classement Arcade
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const initials = profile.displayName.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        {profile.bannerUrl ? (
          <img
            src={profile.bannerUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full scale-110 object-cover opacity-30 blur-2xl"
          />
        ) : null}
        <div className="absolute inset-0 bg-background/85" />
      </div>

      <div className="mx-auto w-full max-w-[1140px] px-4 pb-20 pt-24 sm:px-8 lg:pt-28">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/jeux"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-surface px-4 text-xs font-semibold text-foreground hover:bg-white/[0.08]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour au classement
          </Link>
          {isLocalOwner ? (
            <Link
              to="/profil"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-primary/35 bg-primary/14 px-4 text-xs font-semibold text-foreground hover:bg-primary/22"
            >
              Modifier mon profil
            </Link>
          ) : null}
        </div>

        <CinemaReveal immediate>
          <div className="overflow-hidden rounded-[2rem] border border-white/[0.1] bg-surface/92 shadow-2xl backdrop-blur-md">
            <div className="relative h-44 w-full sm:h-56">
              {profile.bannerUrl ? (
                <img
                  src={profile.bannerUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#14131d] via-primary/25 to-[#0c0c12]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-black/20" />
            </div>

            <div className="relative -mt-14 px-5 pb-6 sm:-mt-16 sm:px-8 sm:pb-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-4 sm:gap-5">
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-3xl bg-background ring-4 ring-surface shadow-2xl sm:h-28 sm:w-28">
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
                          "flex h-full w-full items-center justify-center font-serif text-4xl font-medium text-white",
                          profile.accentGradient,
                        )}
                      >
                        {initials}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 pb-1">
                    <p className="text-xs font-medium text-primary">Membre Nocturia</p>
                    <h1 className="mt-0.5 truncate font-serif text-3xl font-medium text-foreground sm:text-4xl">
                      {profile.displayName}
                    </h1>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
                      <span className="font-medium text-foreground">
                        Rang {profile.rankLevel}/{profile.maxRank} ·{" "}
                        <span className={profile.rankColor}>{profile.rankLabel}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {profile.unlockedBadgesCount}/{profile.totalBadgesCount} badges
                        {profile.highestRarityLabel ? ` (${profile.highestRarityLabel})` : ""}
                      </span>
                    </div>
                    {profile.bio ? (
                      <p className="mt-2 max-w-xl text-sm text-muted-foreground">{profile.bio}</p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyProfileLink()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
                  >
                    {copiedUrl ? (
                      <Check className="h-3.5 w-3.5 text-primary" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5 text-primary" />
                    )}
                    {copiedUrl ? "Lien copié" : "Partager profil"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyChallenge()}
                    className="nx-gradient-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                  >
                    {copiedChallenge ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Swords className="h-3.5 w-3.5" />
                    )}
                    {copiedChallenge ? "Défi copié" : "Défier en Arcade"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </CinemaReveal>

        {/* Statistiques publiques */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: "XP Arcade",
              value: profile.totalXp.toLocaleString("fr-FR"),
              icon: Award,
            },
            { label: "Animés suivis", value: profile.watchListCount, icon: Bookmark },
            { label: "Épisodes vus", value: profile.episodesWatched, icon: Play },
            { label: "Meilleure série", value: profile.bestStreak, icon: Flame },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-surface/85 p-4"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/14 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className="font-mono text-lg font-semibold text-foreground tabular-nums">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Compatibilité de goûts entre membres */}
        <TasteCompatibilityCard
          memberName={profile.displayName}
          compatibility={compatibility}
          isOwnProfile={isLocalOwner}
        />

        {/* Top 5 animés favoris épinglés */}
        <section className="mt-6 rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-serif text-2xl font-medium text-foreground">
                <Pin className="h-4 w-4 text-primary" />
                Top 5 favoris épinglés
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                La sélection signature choisie par {profile.displayName}.
              </p>
            </div>
            {isLocalOwner ? (
              <Link to="/profil" className="text-xs font-semibold text-primary hover:underline">
                Modifier mon Top 5 →
              </Link>
            ) : null}
          </div>

          {pinnedTop5.length === 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Aucun animé favori n&apos;est encore épinglé sur ce profil.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {pinnedTop5.map((item, idx) => (
                <Link
                  key={item.animeId}
                  to="/anime/$id"
                  params={{ id: buildAnimeSlugParam(item.animeId, item.title) }}
                  search={{ season: undefined, episode: undefined }}
                  className="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-background/60 transition-colors hover:border-primary/45"
                >
                  <div className="relative aspect-[2/3] overflow-hidden bg-black/40">
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : null}
                    <span className="absolute left-2 top-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-xs font-medium text-foreground group-hover:text-primary">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{item.status}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Aperçu de la liste suivie */}
        {profile.topShowcase.length > 0 ? (
          <section className="mt-6 rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-6">
            <h2 className="font-serif text-xl font-medium text-foreground sm:text-2xl">
              En ce moment dans sa liste
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {profile.topShowcase.map((item) => (
                <Link
                  key={item.animeId}
                  to="/anime/$id"
                  params={{ id: buildAnimeSlugParam(item.animeId, item.title) }}
                  search={{ season: undefined, episode: undefined }}
                  className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-background/60 transition-colors hover:border-primary/45"
                >
                  <div className="aspect-[2/3] overflow-hidden bg-black/40">
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : null}
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-xs font-medium text-foreground group-hover:text-primary">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{item.status}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {/* Collections publiques clonables */}
        <section className="mt-8 rounded-3xl border border-white/[0.09] bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-serif text-2xl font-medium text-foreground">
                <FolderHeart className="h-5 w-5 text-primary" />
                Collections partagées ({profile.collections.length})
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Clone n&apos;importe quelle sélection directement dans ton espace Ma Liste.
              </p>
            </div>
            <Link to="/ma-liste" className="text-xs font-semibold text-primary hover:underline">
              Ouvrir Ma Liste →
            </Link>
          </div>

          {profile.collections.length === 0 ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Aucune collection créée sur ce profil pour l&apos;instant.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {profile.collections.map((col) => {
                const cloned = Boolean(clonedCollectionIds[col.id]);
                return (
                  <div
                    key={col.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-background/55 p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{col.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {col.animeIds.length} animé{col.animeIds.length > 1 ? "s" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={cloned || col.animeIds.length === 0}
                      onClick={() => handleCloneCollection(col)}
                      className={cn(
                        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors",
                        cloned
                          ? "border border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                          : "nx-gradient-btn disabled:opacity-40",
                      )}
                    >
                      {cloned ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Clonée
                        </>
                      ) : (
                        <>
                          <FolderPlus className="h-3.5 w-3.5" />
                          Cloner
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
