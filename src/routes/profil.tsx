import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Bookmark,
  Camera,
  Check,
  Clock,
  Crown,
  Disc3,
  Download,
  ExternalLink,
  Flame,
  HelpCircle,
  Image as ImageIcon,
  Lock,
  Play,
  RefreshCw,
  Settings,
  Share2,
  Sparkles,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import {
  NocturiaWrappedModal,
  ProfileShowcaseAndAnalytics,
} from "@/components/nocturia/ProfileShowcaseAndWrapped";
import { ImportExportModal } from "@/components/nocturia/ImportExportModal";
import { ProfileMediaPicker, type PickerResult } from "@/components/profiles/ProfileMediaPicker";
import { useProfile, type WatchListEntry } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import {
  BADGE_RARITY_META,
  BADGE_RARITY_ORDER,
  computeNocturiaBadges,
  getPlayerRank,
  useNocturiaExtras,
  type BadgeRarity,
} from "@/lib/nocturia-extras";
import {
  buildActivityHeatmap,
  computeStatusBreakdown,
  getUnlockedProfileTitles,
} from "@/lib/nocturia-wave2";
import { buildNoIndexHead } from "@/lib/seo";
import { useTV } from "@/lib/tv-context";
import { TVProfileView } from "@/components/tv/views/TVProfileView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profil")({
  head: () =>
    buildNoIndexHead({
      title: "Mon Profil — Nocturia",
      description: "Ton profil Nocturia : liste, progression et personnalisation.",
    }),
  component: ProfilRoute,
});

function ProfilRoute() {
  const { isTVMode } = useTV();
  if (isTVMode) return <TVProfileView />;
  return <ProfilPage />;
}

function mediaFromEntry(
  entry: Pick<WatchListEntry, "animeId" | "title" | "coverImage" | "totalEpisodes">,
) {
  return {
    id: entry.animeId,
    title: { romaji: entry.title, english: null, native: null, userPreferred: entry.title },
    coverImage: { extraLarge: entry.coverImage, large: entry.coverImage, color: null },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    season: null,
    format: null,
    episodes: entry.totalEpisodes,
    status: null,
    description: null,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

function ProfilPage() {
  const { activeProfile, updateProfile, watchList, watchHistory, isCloudReady } = useProfile();
  const { user } = useAuth();
  const { preferences } = useThemePreferences();
  const navigate = useNavigate();

  const [draft, setDraft] = useState({
    name: activeProfile?.name ?? "",
    bio: activeProfile?.bio ?? "",
  });
  const [savedToast, setSavedToast] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "apercu" | "passeport" | "ma-liste" | "trophees" | "personnalisation"
  >("apercu");
  const [selectedTitleId, setSelectedTitleId] = useState<string>("spectateur");
  const [featuredBadgeId, setFeaturedBadgeId] = useState<string | null>(null);
  const [badgeFilter, setBadgeFilter] = useState<"all" | "unlocked" | BadgeRarity>("all");
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [copiedPublicUrl, setCopiedPublicUrl] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [hydratedNow, setHydratedNow] = useState<number>(0);
  const extras = useNocturiaExtras();
  const allNotes = useAllAnimeNotes();

  useEffect(() => {
    setHydratedNow(Date.now());
  }, []);

  useEffect(() => {
    if (!activeProfile) {
      void navigate({ to: "/profils" });
      return;
    }
    setDraft({ name: activeProfile.name, bio: activeProfile.bio ?? "" });
    try {
      const savedTitle = window.localStorage.getItem(`nocturia:profile-title:${activeProfile.id}`);
      if (savedTitle) setSelectedTitleId(savedTitle);
      const savedBadge = window.localStorage.getItem(`nocturia:featured-badge:${activeProfile.id}`);
      setFeaturedBadgeId(savedBadge || null);
    } catch {
      // ignore storage errors
    }
  }, [activeProfile, navigate]);

  const activeProfileId = activeProfile?.id ?? null;

  const activityTimestamps = useMemo(() => {
    const out: number[] = [];
    for (const h of watchHistory) {
      if (h.updatedAt) out.push(h.updatedAt);
    }
    for (const w of watchList) {
      if (w.updatedAt) out.push(w.updatedAt);
    }
    for (const r of extras.gameStats.recentRounds) {
      if (r.playedAt) out.push(r.playedAt);
    }
    return out;
  }, [extras.gameStats.recentRounds, watchHistory, watchList]);

  const statusBreakdown = useMemo(() => computeStatusBreakdown(watchList), [watchList]);

  const heatmapCells = useMemo(() => {
    if (!hydratedNow) return [];
    return buildActivityHeatmap(activityTimestamps, 28, hydratedNow);
  }, [activityTimestamps, hydratedNow]);

  const handleAvatarSelect = useCallback(
    (result: PickerResult) => {
      if (!activeProfileId) return;
      const patch: Parameters<typeof updateProfile>[1] = {};
      if (result.avatarSource !== undefined) patch.avatarSource = result.avatarSource;
      if (result.avatarUrl !== undefined) patch.avatarUrl = result.avatarUrl;
      if (result.avatarCharacterName !== undefined) {
        patch.avatarCharacterName = result.avatarCharacterName ?? null;
      }
      if (result.accentGradient !== undefined) patch.accentGradient = result.accentGradient;
      void updateProfile(activeProfileId, patch);
      setAvatarPickerOpen(false);
    },
    [activeProfileId, updateProfile],
  );

  const handleBannerSelect = useCallback(
    (result: PickerResult) => {
      if (!activeProfileId) return;
      const patch: Parameters<typeof updateProfile>[1] = {};
      if (result.bannerSource !== undefined) patch.bannerSource = result.bannerSource;
      if (result.bannerUrl !== undefined) patch.bannerUrl = result.bannerUrl;
      if (result.bannerAnimeTitle !== undefined) {
        patch.bannerAnimeTitle = result.bannerAnimeTitle ?? null;
      }
      if (result.accentGradient !== undefined) patch.accentGradient = result.accentGradient;
      void updateProfile(activeProfileId, patch);
      setBannerPickerOpen(false);
    },
    [activeProfileId, updateProfile],
  );

  if (!activeProfile) return null;

  const history = watchHistory;
  const episodesWatched = watchList.reduce((sum, e) => sum + e.episode, 0);
  const estimatedHours = Math.round((episodesWatched * 24) / 60);
  const preferredLanguage = preferences.defaultLanguage ?? "VOSTFR";

  const avatarUrl =
    activeProfile.avatarSource === "anilist"
      ? activeProfile.avatarUrl
      : activeProfile.avatarSource === "discord"
        ? (buildDiscordAvatarUrl(user?.discordId, activeProfile.avatarUrl ?? user?.avatar, 256) ??
          user?.discordAvatarUrl ??
          null)
        : null;
  const bannerUrl = activeProfile.bannerSource === "anilist" ? activeProfile.bannerUrl : null;
  const initials = activeProfile.name.trim().charAt(0).toUpperCase() || "?";

  const handleSaveIdentity = async () => {
    if (!draft.name.trim()) return;
    await updateProfile(activeProfile.id, {
      name: draft.name.trim(),
      bio: draft.bio.trim(),
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2200);
  };

  const notesCount = Object.keys(allNotes).length;
  const badges = computeNocturiaBadges({
    watchListCount: watchList.length,
    episodesWatched,
    notesCount,
    extras,
  });
  const unlockedBadgesCount = badges.filter((b) => b.unlocked).length;
  const featuredBadge = badges.find((b) => b.id === featuredBadgeId && b.unlocked) ?? null;
  const arcadeRank = getPlayerRank(extras.gameStats.totalXp);
  const honorTitles = getUnlockedProfileTitles({
    episodesWatched,
    watchListCount: watchList.length,
    xp: extras.gameStats.totalXp,
    streakDays: extras.streakDays,
    unlockedBadges: unlockedBadgesCount,
  });
  const equippedTitle =
    honorTitles.find((t) => t.id === selectedTitleId && t.unlocked) ?? honorTitles[0]!;

  const equipHonorTitle = (id: string) => {
    setSelectedTitleId(id);
    try {
      window.localStorage.setItem(`nocturia:profile-title:${activeProfile.id}`, id);
    } catch {
      // ignore storage errors
    }
  };

  const toggleFeaturedBadge = (id: string) => {
    const next = featuredBadge?.id === id ? null : id;
    setFeaturedBadgeId(next);
    try {
      if (next) {
        window.localStorage.setItem(`nocturia:featured-badge:${activeProfile.id}`, next);
      } else {
        window.localStorage.removeItem(`nocturia:featured-badge:${activeProfile.id}`);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleDownloadProfileBackup = () => {
    const payload = {
      app: "nocturia",
      version: 2,
      exportedAt: new Date().toISOString(),
      profile: {
        name: activeProfile.name,
        bio: activeProfile.bio,
        honorTitle: equippedTitle.label,
      },
      watchList,
      watchHistory,
      notes: allNotes,
      extras,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nocturia-profil-${activeProfile.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "backup"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupDownloaded(true);
    window.setTimeout(() => setBackupDownloaded(false), 2200);
  };

  const topFiveShowcase = [...watchList]
    .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.episode - a.episode)
    .slice(0, 5);

  const TABS: {
    id: "apercu" | "passeport" | "ma-liste" | "trophees" | "personnalisation";
    label: string;
  }[] = [
    { id: "apercu", label: "Aperçu" },
    { id: "passeport", label: "Passeport" },
    { id: "ma-liste", label: `Ma Liste (${watchList.length})` },
    { id: "trophees", label: `Badges (${unlockedBadgesCount}/${badges.length})` },
    { id: "personnalisation", label: "Personnaliser" },
  ];

  const STATS = [
    { label: "Animés suivis", value: watchList.length, icon: Bookmark },
    { label: "Épisodes vus", value: episodesWatched, icon: Play },
    { label: "Série quotidienne", value: `${extras.streakDays}j`, icon: Flame },
    { label: "Temps estimé", value: `${estimatedHours} h`, icon: Clock },
  ];

  return (
    <div className="relative isolate flex min-h-screen flex-col">
      {/* Halo ambiant issu de la bannière du profil */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        {bannerUrl ? (
          <img
            src={bannerUrl}
            alt=""
            referrerPolicy="no-referrer"
            fetchPriority="high"
            className="h-full w-full scale-110 object-cover opacity-35 blur-2xl"
          />
        ) : null}
        <div className="absolute inset-0 bg-background/85" />
        <div
          className="absolute left-1/2 top-16 h-[26rem] w-[44rem] -translate-x-1/2 rounded-full opacity-15 blur-[150px]"
          style={{ backgroundColor: "var(--primary)" }}
        />
      </div>

      {/* Conteneur principal */}
      <div className="mx-auto w-full max-w-[1200px] px-4 pb-20 pt-24 sm:px-6 lg:px-10 lg:pt-28">
        <CinemaReveal immediate>
          {/* Carte d'en-tête Cinéma : Bannière + Avatar + Identité + Actions */}
          <div className="overflow-hidden rounded-[2rem] border border-white/[0.1] bg-surface/92 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.85)] backdrop-blur-md">
            {/* Bannière */}
            <div className="relative h-44 w-full sm:h-56 lg:h-64">
              {bannerUrl ? (
                <img
                  src={bannerUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#14131d] via-primary/25 to-[#0c0c12]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-black/20" />

              <button
                type="button"
                onClick={() => setBannerPickerOpen(true)}
                className="absolute right-4 top-4 inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.16] bg-black/50 px-4 text-xs font-semibold text-white backdrop-blur-xl transition-colors hover:border-white/35 hover:bg-black/70 active:scale-95"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Changer la bannière</span>
                <span className="sm:hidden">Bannière</span>
              </button>
            </div>

            {/* Identité et boutons d'action */}
            <div className="relative -mt-14 px-5 pb-6 sm:-mt-16 sm:px-8 sm:pb-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-4 sm:gap-5">
                  <button
                    type="button"
                    onClick={() => setAvatarPickerOpen(true)}
                    aria-label="Modifier la photo de profil"
                    className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-3xl bg-background ring-4 ring-surface shadow-2xl sm:h-30 sm:w-30"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={activeProfile.name}
                        referrerPolicy="no-referrer"
                        onError={(event) => {
                          event.currentTarget.src =
                            "https://cdn.discordapp.com/embed/avatars/0.png";
                        }}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : activeProfile.avatarSource === "discord" ? (
                      <div className="flex h-full w-full items-center justify-center bg-discord/20 text-discord">
                        <DiscordIcon className="h-11 w-11" />
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "flex h-full w-full items-center justify-center font-serif text-4xl font-medium text-white",
                          activeProfile.accentGradient,
                        )}
                      >
                        {initials}
                      </div>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 backdrop-blur-[2px] transition-opacity group-hover:opacity-100">
                      <Camera className="h-5 w-5 text-white" />
                    </span>
                  </button>

                  <div className="min-w-0 pb-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-primary">
                        {activeProfile.isPrimary ? "Profil principal" : "Profil Nocturia"}
                      </span>
                      {user?.discordUsername ? (
                        <>
                          <span aria-hidden="true" className="text-muted-foreground/50">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <DiscordIcon className="h-3.5 w-3.5 text-discord" />
                            <span className="truncate">{user.discordUsername}</span>
                          </span>
                        </>
                      ) : null}
                    </div>
                    <h1 className="mt-1 truncate font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
                      {activeProfile.name}
                    </h1>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                      <span className="font-semibold text-primary">
                        Rang {arcadeRank.level} · {arcadeRank.label}
                      </span>
                      <span aria-hidden="true" className="opacity-45">
                        ·
                      </span>
                      <span className="text-foreground/90">{equippedTitle.label}</span>
                      {featuredBadge ? (
                        <>
                          <span aria-hidden="true" className="opacity-45">
                            ·
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 font-medium",
                              BADGE_RARITY_META[featuredBadge.rarity].textClass,
                            )}
                          >
                            <Star className="h-3 w-3 fill-current" />
                            {featuredBadge.title}
                          </span>
                        </>
                      ) : null}
                      <span aria-hidden="true" className="opacity-45">
                        ·
                      </span>
                      <span className="font-mono text-[11px]">{preferredLanguage}</span>
                    </p>
                    {activeProfile.bio ? (
                      <p className="mt-2 line-clamp-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                        {activeProfile.bio}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Actions claires : 2 principales + icônes compactes */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWrappedOpen(true)}
                    className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold active:scale-95"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Wrapped</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncModalOpen(true)}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-white/[0.08] active:scale-95"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-primary" />
                    <span>AniList</span>
                  </button>

                  <span
                    aria-hidden="true"
                    className="mx-0.5 hidden h-5 w-px bg-white/[0.1] sm:block"
                  />

                  <Link
                    to="/membre/$id"
                    params={{ id: activeProfile.id }}
                    aria-label="Voir le profil public"
                    title="Profil public"
                    className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground active:scale-95"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window === "undefined") return;
                      void navigator.clipboard
                        ?.writeText(`${window.location.origin}/membre/${activeProfile.id}`)
                        .then(() => {
                          setCopiedPublicUrl(true);
                          window.setTimeout(() => setCopiedPublicUrl(false), 2000);
                        })
                        .catch(() => {});
                    }}
                    aria-label={copiedPublicUrl ? "Lien du profil copié" : "Partager le profil"}
                    title={copiedPublicUrl ? "Lien copié" : "Partager le profil"}
                    className={cn(
                      "grid h-10 w-10 place-items-center rounded-full border transition-colors active:scale-95",
                      copiedPublicUrl
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : "border-white/[0.1] bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground",
                    )}
                  >
                    {copiedPublicUrl ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Share2 className="h-4 w-4" />
                    )}
                  </button>
                  <Link
                    to="/profils"
                    aria-label="Changer de profil"
                    title="Changer de profil"
                    className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground active:scale-95"
                  >
                    <Users className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/parametres"
                    aria-label="Paramètres"
                    title="Paramètres"
                    className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground active:scale-95"
                  >
                    <Settings className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </CinemaReveal>

        {/* Bandeau de statistiques épuré */}
        <div className="mt-7 grid grid-cols-2 gap-6 border-y border-white/[0.08] py-5 sm:grid-cols-4">
          {STATS.map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex items-center gap-3">
              <Icon className="h-4 w-4 shrink-0 text-primary/80" />
              <div className="min-w-0">
                <p className="font-serif text-2xl font-medium leading-none tabular-nums text-foreground">
                  {value}
                </p>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Onglets éditoriaux */}
        <div className="mt-7">
          <div
            role="tablist"
            aria-label="Sections du profil"
            className="no-scrollbar flex gap-6 overflow-x-auto border-b border-white/[0.08]"
          >
            {TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    "-mb-px shrink-0 whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors",
                    active
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Onglet Aperçu */}
          {activeTab === "apercu" ? (
            <div className="mt-8 space-y-10">
              <ProfileShowcaseAndAnalytics
                profileId={activeProfile.id}
                profileName={activeProfile.name}
                rankLabel={arcadeRank.label}
                rankLevel={arcadeRank.level}
                streakDays={extras.streakDays}
                onOpenWrapped={() => setWrappedOpen(true)}
              />
              <section>
                <div className="mb-4 flex items-center justify-between gap-4">
                  <h2 className="font-serif text-2xl font-medium tracking-tight text-foreground">
                    Reprendre la lecture
                  </h2>
                  <Link
                    to="/ma-liste"
                    className="text-xs font-semibold text-primary hover:underline sm:text-sm"
                  >
                    Tout voir →
                  </Link>
                </div>
                {!isCloudReady ? (
                  <div className="rounded-3xl border border-white/[0.08] bg-surface/75 px-6 py-10 text-center text-sm text-muted-foreground">
                    Chargement de ton historique…
                  </div>
                ) : history.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-white/[0.08] bg-surface/75 px-6 py-10 text-center">
                    <p className="max-w-md text-sm text-muted-foreground">
                      Aucun animé en cours pour ce profil. Lance un épisode pour retrouver ta
                      reprise ici.
                    </p>
                    <Link
                      to="/catalogue"
                      className="nx-gradient-btn inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-semibold"
                    >
                      Explorer le catalogue
                    </Link>
                  </div>
                ) : (
                  <div className="anime-row no-scrollbar -mx-2 flex snap-x snap-mandatory gap-4 overflow-x-auto px-2 pb-2 pt-1 [&>*]:shrink-0 [&>*]:snap-start">
                    {history.map((item) => {
                      const total = item.totalEpisodes > 0 ? item.totalEpisodes : 12;
                      const pct = total > 0 ? Math.round((item.episode / total) * 100) : 0;
                      return (
                        <div key={item.animeId} className="group relative">
                          <AnimeCard
                            media={mediaFromEntry(item)}
                            resumeSeason={item.season}
                            resumeEpisode={item.episode}
                            progress={{
                              label: `Ép. ${item.episode}`,
                              sub: `Épisode ${item.episode} / ${total}`,
                              pct,
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section>
                <div className="mb-4 flex items-center justify-between gap-4">
                  <h2 className="font-serif text-2xl font-medium tracking-tight text-foreground">
                    Dans Ma Liste
                  </h2>
                  <Link
                    to="/ma-liste"
                    className="text-xs font-semibold text-primary hover:underline sm:text-sm"
                  >
                    Gérer ma liste →
                  </Link>
                </div>
                {watchList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-white/[0.08] bg-surface/75 px-6 py-10 text-center">
                    <p className="max-w-md text-sm text-muted-foreground">
                      Aucune série enregistrée pour ce profil pour le moment.
                    </p>
                    <Link
                      to="/catalogue"
                      className="nx-gradient-btn inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-semibold"
                    >
                      Explorer le catalogue
                    </Link>
                  </div>
                ) : (
                  <div className="anime-grid">
                    {watchList.slice(0, 8).map((entry) => {
                      const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                      const pct = total > 0 ? Math.round((entry.episode / total) * 100) : 0;
                      return (
                        <div key={entry.animeId} className="group relative">
                          <AnimeCard
                            media={mediaFromEntry(entry)}
                            {...(entry.status === "En cours"
                              ? {
                                  progress: {
                                    label: `Ép. ${entry.episode}`,
                                    sub: `Épisode ${entry.episode} / ${total}`,
                                    pct,
                                  },
                                }
                              : {})}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {/* Onglet Passeport Cinéma : Statistiques, Activité 28j, Titres, Top 4 & Export */}
          {activeTab === "passeport" ? (
            <div className="mt-8 space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Répartition des statuts */}
                <section className="rounded-3xl border border-white/[0.09] bg-surface/85 p-6 backdrop-blur-xl">
                  <div className="flex items-center gap-2.5">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    <h2 className="font-serif text-xl font-medium text-foreground">
                      Répartition de ta bibliothèque
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {statusBreakdown.total} œuvres réparties par avancement.
                  </p>

                  {statusBreakdown.total > 0 ? (
                    <>
                      <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        {statusBreakdown.segments.map((seg) =>
                          seg.pct > 0 ? (
                            <div
                              key={seg.status}
                              title={`${seg.status} : ${seg.count} (${seg.pct}%)`}
                              className={cn("h-full transition-all", seg.colorClass)}
                              style={{ width: `${seg.pct}%` }}
                            />
                          ) : null,
                        )}
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        {statusBreakdown.segments.map((seg) => (
                          <div
                            key={seg.status}
                            className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-xs"
                          >
                            <span className="inline-flex items-center gap-2 text-muted-foreground">
                              <span className={cn("h-2.5 w-2.5 rounded-full", seg.colorClass)} />
                              {seg.status}
                            </span>
                            <span className="font-mono font-semibold text-foreground tabular-nums">
                              {seg.count} ({seg.pct}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="mt-6 text-xs text-muted-foreground">
                      Ajoute tes premiers animés dans Ma Liste pour voir ta répartition ici.
                    </p>
                  )}
                </section>

                {/* Calendrier d'activité 28 jours */}
                <section className="rounded-3xl border border-white/[0.09] bg-surface/85 p-6 backdrop-blur-xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Flame className="h-4 w-4 text-primary" />
                      <h2 className="font-serif text-xl font-medium text-foreground">
                        Activité sur 28 jours
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      Record : {extras.bestStreakDays}j
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Épisodes suivis, reprises et parties d'arcade des 4 dernières semaines.
                  </p>
                  <div className="mt-5 grid grid-cols-7 gap-2">
                    {heatmapCells.map((cell) => (
                      <div
                        key={cell.dateKey}
                        title={`${cell.label} — ${cell.count} activité(s)`}
                        className={cn(
                          "flex h-9 flex-col items-center justify-center rounded-xl border font-mono text-[10px] tabular-nums transition-colors",
                          cell.level === 0
                            ? "border-white/[0.06] bg-white/[0.02] text-muted-foreground/50"
                            : cell.level === 1
                              ? "border-primary/25 bg-primary/20 text-foreground"
                              : cell.level === 2
                                ? "border-primary/45 bg-primary/40 text-foreground"
                                : "border-primary bg-primary text-primary-foreground",
                        )}
                      >
                        {cell.label.split("/")[0]}
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Sélecteur de Titre Honorifique */}
              <section className="rounded-3xl border border-white/[0.09] bg-surface/85 p-6 backdrop-blur-xl">
                <div className="flex items-center gap-2.5">
                  <Crown className="h-4 w-4 text-amber-400" />
                  <h2 className="font-serif text-xl font-medium text-foreground">
                    Titres honorifiques
                  </h2>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Choisis le titre affiché sur ton profil parmi ceux que tu as débloqués.
                </p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {honorTitles.map((item) => {
                    const equipped = equippedTitle.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!item.unlocked}
                        onClick={() => equipHonorTitle(item.id)}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                          equipped
                            ? "border-primary/50 bg-primary/16"
                            : item.unlocked
                              ? "border-white/[0.09] bg-white/[0.03] hover:border-white/25"
                              : "border-white/[0.06] bg-white/[0.01]",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.label}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {item.requirement}
                          </p>
                        </div>
                        {equipped ? (
                          <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                            Équipé
                          </span>
                        ) : !item.unlocked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Vitrine Top 5 + Sauvegarde JSON & Raccourcis Studio (PC) */}
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-3xl border border-white/[0.09] bg-surface/85 p-6 backdrop-blur-xl">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-xl font-medium text-foreground">
                      Top 5 favoris épinglés
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("passeport")}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Gérer mon Top 5 →
                    </button>
                  </div>
                  {topFiveShowcase.length === 0 ? (
                    <p className="mt-4 text-xs text-muted-foreground">
                      Ajoute tes coups de cœur en favoris pour garnir ta vitrine.
                    </p>
                  ) : (
                    <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                      {topFiveShowcase.map((entry, idx) => (
                        <Link
                          key={entry.animeId}
                          to="/anime/$id"
                          params={{ id: String(entry.animeId) }}
                          search={{ season: undefined, episode: undefined }}
                          className="group relative overflow-hidden rounded-xl border border-white/[0.1] bg-background"
                        >
                          <img
                            src={entry.coverImage ?? ""}
                            alt={entry.title}
                            referrerPolicy="no-referrer"
                            className="aspect-[2/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                            #{idx + 1}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                <section className="flex flex-col justify-between rounded-3xl border border-white/[0.09] bg-surface/85 p-6 backdrop-blur-xl">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-foreground">
                      Sauvegarde &amp; Profil public
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Exporte ton passeport Nocturia ou partage ton profil pour comparer tes goûts.
                    </p>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownloadProfileBackup}
                      className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
                    >
                      {backupDownloaded ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {backupDownloaded ? "Sauvegarde exportée" : "Exporter sauvegarde JSON"}
                    </button>
                    <Link
                      to="/outils"
                      search={{ tab: "roue" }}
                      className="hidden h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.1] lg:inline-flex"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      Carte Wrapped PNG
                    </Link>
                    <Link
                      to="/outils"
                      search={{ tab: "jukebox" }}
                      className="hidden h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.1] lg:inline-flex"
                    >
                      <Disc3 className="h-3.5 w-3.5 text-primary" />
                      Jukebox OP/ED
                    </Link>
                  </div>
                </section>
              </div>
            </div>
          ) : null}

          {/* Onglet Ma Liste */}
          {activeTab === "ma-liste" ? (
            <section className="mt-8">
              <div className="mb-6 flex items-center justify-between gap-4">
                <h2 className="font-serif text-2xl font-medium tracking-tight text-foreground">
                  Toute Ma Liste
                </h2>
                <Link
                  to="/ma-liste"
                  className="inline-flex h-9 items-center rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:bg-white/[0.09]"
                >
                  Ouvrir l'espace complet →
                </Link>
              </div>
              {watchList.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-white/[0.08] bg-surface/75 px-6 py-10 text-center">
                  <p className="text-sm text-muted-foreground">
                    Aucun animé enregistré pour ce profil.
                  </p>
                  <Link
                    to="/catalogue"
                    className="nx-gradient-btn inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-semibold"
                  >
                    Explorer le catalogue
                  </Link>
                </div>
              ) : (
                <div className="anime-grid">
                  {watchList.map((entry) => {
                    const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                    const pct = total > 0 ? Math.round((entry.episode / total) * 100) : 0;
                    return (
                      <div key={entry.animeId} className="group relative">
                        <AnimeCard
                          media={mediaFromEntry(entry)}
                          {...(entry.status === "En cours"
                            ? {
                                progress: {
                                  label: `Ép. ${entry.episode}`,
                                  sub: `Épisode ${entry.episode} / ${total}`,
                                  pct,
                                },
                              }
                            : {})}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          {/* Onglet Badges & Trophées */}
          {activeTab === "trophees" ? (
            <section className="mt-8 space-y-6">
              <div className="rounded-3xl border border-white/[0.09] bg-surface/85 p-6 backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-primary/20 text-primary">
                      <Trophy className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="font-serif text-2xl font-medium text-foreground">
                        Trophées & Raretés Nocturia
                      </h2>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {unlockedBadgesCount} sur {badges.length} débloqués · Rang{" "}
                        <strong className="text-foreground">
                          {arcadeRank.level}/{arcadeRank.maxLevel} ({arcadeRank.label})
                        </strong>
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/jeux"
                    className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
                  >
                    Jouer aux Mini-Jeux
                  </Link>
                </div>

                {/* Répartition par rareté */}
                <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  {BADGE_RARITY_ORDER.map((rarity) => {
                    const meta = BADGE_RARITY_META[rarity];
                    const ofRarity = badges.filter((b) => b.rarity === rarity);
                    const unlockedOfRarity = ofRarity.filter((b) => b.unlocked).length;
                    const active = badgeFilter === rarity;
                    return (
                      <button
                        key={rarity}
                        type="button"
                        onClick={() => setBadgeFilter(active ? "all" : rarity)}
                        className={cn(
                          "flex flex-col items-start rounded-2xl border p-3 text-left transition-all",
                          meta.borderClass,
                          meta.bgClass,
                          active && "ring-2 ring-primary/60",
                        )}
                      >
                        <span className={cn("text-[11px] font-semibold", meta.textClass)}>
                          {meta.label}
                        </span>
                        <span className="mt-1 font-mono text-base font-bold text-foreground tabular-nums">
                          {unlockedOfRarity} / {ofRarity.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Filtres */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBadgeFilter("all")}
                    className={cn(
                      "whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                      badgeFilter === "all"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-white/[0.1] bg-white/[0.04] text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Tous ({badges.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBadgeFilter("unlocked")}
                    className={cn(
                      "whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                      badgeFilter === "unlocked"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-white/[0.1] bg-white/[0.04] text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Débloqués ({unlockedBadgesCount})
                  </button>
                  {BADGE_RARITY_ORDER.map((rarity) => {
                    const meta = BADGE_RARITY_META[rarity];
                    const active = badgeFilter === rarity;
                    return (
                      <button
                        key={rarity}
                        type="button"
                        onClick={() => setBadgeFilter(rarity)}
                        className={cn(
                          "whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                          active
                            ? cn(meta.borderClass, meta.bgClass, meta.textClass)
                            : "border-white/[0.1] bg-white/[0.04] text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {badges
                  .filter((b) => {
                    if (badgeFilter === "unlocked") return b.unlocked;
                    if (badgeFilter !== "all") return b.rarity === badgeFilter;
                    return true;
                  })
                  .sort((a, b) => {
                    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
                    return BADGE_RARITY_META[b.rarity].order - BADGE_RARITY_META[a.rarity].order;
                  })
                  .map((badge) => {
                    const meta = BADGE_RARITY_META[badge.rarity];
                    const isPinned = featuredBadge?.id === badge.id;
                    const pct = badge.progress
                      ? Math.min(
                          100,
                          Math.round(
                            (badge.progress.current / Math.max(1, badge.progress.target)) * 100,
                          ),
                        )
                      : badge.unlocked
                        ? 100
                        : 0;

                    return (
                      <div
                        key={badge.id}
                        className={cn(
                          "flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-all",
                          badge.unlocked
                            ? cn(meta.borderClass, meta.bgClass, meta.glowClass)
                            : "border-white/[0.08] bg-surface/65 opacity-75",
                        )}
                      >
                        <div className="flex items-start gap-3.5">
                          <span
                            className={cn(
                              "grid h-10 w-10 shrink-0 place-items-center rounded-full",
                              badge.unlocked
                                ? meta.iconBgClass
                                : "bg-white/[0.06] text-muted-foreground",
                            )}
                          >
                            {badge.unlocked ? (
                              <Star className="h-4 w-4 fill-current" />
                            ) : badge.secret ? (
                              <HelpCircle className="h-4 w-4" />
                            ) : (
                              <Lock className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                                  meta.borderClass,
                                  meta.textClass,
                                )}
                              >
                                {badge.secret ? "Secret · " : ""}
                                {meta.label}
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {badge.category === "arcade"
                                  ? "Arcade"
                                  : badge.category === "community"
                                    ? "Communauté"
                                    : badge.category === "mastery"
                                      ? "Maîtrise"
                                      : badge.category === "secret"
                                        ? "Secret"
                                        : "Bibliothèque"}
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm font-semibold text-foreground">
                              {badge.title}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{badge.desc}</p>
                          </div>
                        </div>

                        {badge.unlocked ? (
                          <div className="flex items-center justify-between border-t border-white/[0.08] pt-2.5">
                            <span className={cn("text-[11px] font-semibold", meta.textClass)}>
                              Débloqué
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleFeaturedBadge(badge.id)}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                                isPinned
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-white/[0.12] bg-white/[0.04] text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {isPinned ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Épinglé
                                </>
                              ) : (
                                "Épingler"
                              )}
                            </button>
                          </div>
                        ) : badge.secret ? (
                          <div className="border-t border-white/[0.06] pt-2.5 font-mono text-[10.5px] tracking-wider text-muted-foreground">
                            ??? · Mystère à découvrir
                          </div>
                        ) : badge.progress ? (
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between font-mono text-[10.5px] text-muted-foreground tabular-nums">
                              <span>Progression</span>
                              <span>
                                {badge.progress.current} / {badge.progress.target}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                              <div
                                className="h-full rounded-full bg-primary/70 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
              </div>
            </section>
          ) : null}

          {/* Onglet Personnalisation */}
          {activeTab === "personnalisation" ? (
            <section className="mt-8 space-y-6">
              <div className="rounded-3xl border border-white/[0.09] bg-surface/85 p-6 backdrop-blur-xl sm:p-7">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Identité du profil
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Personnalise le nom et la courte description visibles sur ton profil.
                </p>

                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                      Pseudo
                    </span>
                    <input
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      maxLength={30}
                      placeholder="Ton pseudo…"
                      className="h-12 w-full rounded-2xl border border-white/[0.1] bg-background/70 px-4 text-sm text-foreground outline-hidden transition-colors focus:border-primary"
                    />
                  </label>
                  <label className="block space-y-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                      Bio
                    </span>
                    <textarea
                      value={draft.bio}
                      onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                      maxLength={300}
                      rows={3}
                      placeholder="Tes animés favoris ou une petite phrase…"
                      className="w-full resize-none rounded-2xl border border-white/[0.1] bg-background/70 px-4 py-3 text-sm text-foreground outline-hidden transition-colors focus:border-primary"
                    />
                  </label>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!draft.name.trim()}
                    onClick={() => void handleSaveIdentity()}
                    className="nx-gradient-btn inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold disabled:opacity-40"
                  >
                    {savedToast ? <Check className="h-4 w-4" /> : null}
                    <span>{savedToast ? "Enregistré" : "Enregistrer les modifications"}</span>
                  </button>
                </div>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="flex flex-col items-center rounded-3xl border border-white/[0.09] bg-surface/85 p-6 text-center backdrop-blur-xl">
                  <h3 className="text-base font-semibold text-foreground">Photo de profil</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Personnage AniList, photo Discord ou initiale
                  </p>
                  <div className="my-5">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-28 w-28 rounded-3xl border border-white/[0.12] object-cover shadow-lg"
                      />
                    ) : activeProfile.avatarSource === "discord" ? (
                      <div className="flex h-28 w-28 items-center justify-center rounded-3xl border border-white/[0.12] bg-discord/15 text-discord">
                        <DiscordIcon className="h-12 w-12" />
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "flex h-28 w-28 items-center justify-center rounded-3xl border border-white/[0.12] font-serif text-4xl font-medium text-white",
                          activeProfile.accentGradient,
                        )}
                      >
                        {initials}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAvatarPickerOpen(true)}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground transition-colors hover:border-primary/50 hover:bg-primary/15"
                  >
                    <Camera className="h-4 w-4 text-primary" />
                    <span>Choisir un avatar</span>
                  </button>
                </div>

                <div className="flex flex-col items-center rounded-3xl border border-white/[0.09] bg-surface/85 p-6 text-center backdrop-blur-xl">
                  <h3 className="text-base font-semibold text-foreground">Bannière de profil</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Bannière d'animé AniList, Discord ou dégradé sombre
                  </p>
                  <div className="my-5 h-28 w-full overflow-hidden rounded-2xl border border-white/[0.12] bg-background/60">
                    {bannerUrl ? (
                      <img
                        src={bannerUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-[#16171d] via-primary/25 to-[#16171d]" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setBannerPickerOpen(true)}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground transition-colors hover:border-primary/50 hover:bg-primary/15"
                  >
                    <ImageIcon className="h-4 w-4 text-primary" />
                    <span>Choisir une bannière</span>
                  </button>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {/* Modale Avatar */}
      {avatarPickerOpen ? (
        <ProfileMediaPicker
          open={true}
          onClose={() => setAvatarPickerOpen(false)}
          mode="avatar"
          onSelect={handleAvatarSelect}
          current={{
            avatarSource: activeProfile.avatarSource,
            avatarUrl: activeProfile.avatarUrl,
            avatarCharacterName: activeProfile.avatarCharacterName ?? null,
            accentGradient: activeProfile.accentGradient,
          }}
        />
      ) : null}

      {/* Modale Bannière */}
      {bannerPickerOpen ? (
        <ProfileMediaPicker
          open={true}
          onClose={() => setBannerPickerOpen(false)}
          mode="banner"
          onSelect={handleBannerSelect}
          current={{
            bannerSource: activeProfile.bannerSource,
            bannerUrl: activeProfile.bannerUrl,
            bannerAnimeTitle: activeProfile.bannerAnimeTitle ?? null,
            accentGradient: activeProfile.accentGradient,
          }}
        />
      ) : null}

      {/* Modale Nocturia Wrapped */}
      <NocturiaWrappedModal
        open={wrappedOpen}
        onClose={() => setWrappedOpen(false)}
        profileName={activeProfile.name}
        rankLabel={arcadeRank.label}
        rankLevel={arcadeRank.level}
        streakDays={extras.streakDays}
      />

      {/* Modale Synchro AniList / Import-Export */}
      <ImportExportModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        initialTab="anilist"
      />
    </div>
  );
}
