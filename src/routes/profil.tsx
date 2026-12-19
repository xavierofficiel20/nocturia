import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Award,
  Bold,
  Camera,
  Check,
  Code,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  Lock,
  LogOut,
  RefreshCw,
  Strikethrough,
  Underline,
} from "lucide-react";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { NocturiaBadgeGlyph } from "@/components/profiles/NocturiaBadgeIcon";
import { NocturiaProfileCard } from "@/components/profiles/NocturiaProfileCard";
import { ProfileMarkdownBio } from "@/components/profiles/ProfileMarkdownBio";
import { ProfileMediaPicker, type PickerResult } from "@/components/profiles/ProfileMediaPicker";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "@/lib/discord-avatar";
import {
  BADGE_RARITY_META,
  computeEffectiveRankXp,
  computeNocturiaBadges,
  EPISODE_XP_REWARD,
  getPlayerRank,
  useNocturiaExtras,
  WEEKLY_STREAK_DAYS,
  WEEKLY_STREAK_XP_REWARD,
} from "@/lib/nocturia-extras";
import { insertMarkdownSnippet, type MarkdownSnippetKind } from "@/lib/profile-markdown";
import { useProfile, type WatchListEntry, type WatchStatus } from "@/lib/profiles";
import { buildNoIndexHead } from "@/lib/seo";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { useThemePreferences } from "@/lib/theme";
import { useTV } from "@/lib/tv-context";
import { TVProfileView } from "@/components/tv/views/TVProfileView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profil")({
  head: () =>
    buildNoIndexHead({
      title: "Mon Profil — Nocturia",
      description: "Ton profil Nocturia : carte membre, badges, liste et personnalisation.",
    }),
  component: ProfilRoute,
});

function ProfilRoute() {
  const { isTVMode } = useTV();
  if (isTVMode) return <TVProfileView />;
  return <ProfilPage />;
}

const LIST_FILTERS: Array<"Tous" | WatchStatus> = [
  "Tous",
  "En cours",
  "À voir",
  "Terminés",
  "Favoris",
];

const MARKDOWN_ACTIONS: Array<{
  kind: MarkdownSnippetKind;
  label: string;
  icon: typeof Bold;
}> = [
  { kind: "bold", label: "Gras (**texte**)", icon: Bold },
  { kind: "italic", label: "Italique (*texte*)", icon: Italic },
  { kind: "underline", label: "Souligné (__texte__)", icon: Underline },
  { kind: "strike", label: "Barré (~~texte~~)", icon: Strikethrough },
  { kind: "code", label: "Code (`code`)", icon: Code },
  { kind: "link", label: "Lien ([texte](url))", icon: Link2 },
  { kind: "list", label: "Liste (- élément)", icon: List },
];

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
  const { activeProfile, updateProfile, watchList, watchHistory } = useProfile();
  const { user, signInWithDiscord, signOut } = useAuth();
  const { preferences } = useThemePreferences();
  const extras = useNocturiaExtras();
  const animeNotes = useAllAnimeNotes();

  const [activeTab, setActiveTab] = useState<"activite" | "liste" | "badges" | "modifier">(
    "activite",
  );
  const [listFilter, setListFilter] = useState<"Tous" | WatchStatus>("Tous");
  const [badgeFilter, setBadgeFilter] = useState<"all" | "unlocked" | "locked">("all");
  const [draft, setDraft] = useState({
    name: activeProfile?.name ?? "",
    bio: activeProfile?.bio ?? "",
  });
  const [savedToast, setSavedToast] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);
  const bioRef = useRef<HTMLTextAreaElement | null>(null);

  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);

  useEffect(() => {
    if (!activeProfile) return;
    setDraft({ name: activeProfile.name, bio: activeProfile.bio ?? "" });
  }, [activeProfile]);

  const activeProfileId = activeProfile?.id ?? null;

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

  const handleApplyMarkdown = useCallback((kind: MarkdownSnippetKind) => {
    const el = bioRef.current;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    setDraft((prev) => {
      const { nextValue, nextCursorStart, nextCursorEnd } = insertMarkdownSnippet(
        prev.bio,
        start,
        end,
        kind,
      );
      const bounded = nextValue.slice(0, 500);
      window.requestAnimationFrame(() => {
        if (!bioRef.current) return;
        bioRef.current.focus();
        bioRef.current.setSelectionRange(
          Math.min(nextCursorStart, bounded.length),
          Math.min(nextCursorEnd, bounded.length),
        );
      });
      return { ...prev, bio: bounded };
    });
  }, []);

  const filteredList = useMemo(() => {
    if (listFilter === "Tous") return watchList;
    if (listFilter === "Favoris") {
      return watchList.filter((e) => e.isFavorite || e.status === "Favoris");
    }
    return watchList.filter((e) => e.status === listFilter);
  }, [listFilter, watchList]);

  const episodesWatched = useMemo(
    () => watchList.reduce((sum, e) => sum + Math.max(0, e.episode), 0),
    [watchList],
  );
  const completedCount = useMemo(
    () => watchList.filter((e) => e.status === "Terminés").length,
    [watchList],
  );
  const watchingCount = useMemo(
    () => watchList.filter((e) => e.status === "En cours").length,
    [watchList],
  );
  const favoritesList = useMemo(
    () => watchList.filter((e) => e.isFavorite || e.status === "Favoris"),
    [watchList],
  );
  const estimatedHours = Math.round((episodesWatched * 24) / 60);

  const notesCount = useMemo(() => Object.keys(animeNotes).length, [animeNotes]);
  const allBadges = useMemo(
    () =>
      computeNocturiaBadges({
        watchListCount: watchList.length,
        episodesWatched,
        notesCount,
        favoritesCount: favoritesList.length,
        completedCount,
        extras,
      }),
    [watchList.length, episodesWatched, notesCount, favoritesList.length, completedCount, extras],
  );
  const unlockedBadges = useMemo(() => allBadges.filter((b) => b.unlocked), [allBadges]);
  const visibleBadges = useMemo(() => {
    const sorted = [...allBadges].sort(
      (a, b) =>
        Number(b.unlocked) - Number(a.unlocked) ||
        BADGE_RARITY_META[b.rarity].order - BADGE_RARITY_META[a.rarity].order,
    );
    if (badgeFilter === "unlocked") return sorted.filter((b) => b.unlocked);
    if (badgeFilter === "locked") return sorted.filter((b) => !b.unlocked);
    return sorted;
  }, [allBadges, badgeFilter]);

  const effectiveXp = useMemo(
    () => computeEffectiveRankXp(extras.gameStats.totalXp, episodesWatched),
    [extras.gameStats.totalXp, episodesWatched],
  );
  const rank = useMemo(() => getPlayerRank(effectiveXp), [effectiveXp]);
  const streakCycleDay = Math.min(
    WEEKLY_STREAK_DAYS,
    extras.streakDays > 0 && extras.streakDays % WEEKLY_STREAK_DAYS === 0
      ? WEEKLY_STREAK_DAYS
      : extras.streakDays % WEEKLY_STREAK_DAYS,
  );

  const spotlightList = useMemo(() => {
    if (favoritesList.length > 0) return favoritesList.slice(0, 8);
    return watchList.slice(0, 8);
  }, [favoritesList, watchList]);

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfile || !draft.name.trim()) return;
    await updateProfile(activeProfile.id, {
      name: draft.name.trim(),
      bio: draft.bio.trim(),
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2200);
  };

  const avatarUrl =
    activeProfile?.avatarSource === "anilist"
      ? activeProfile.avatarUrl
      : activeProfile?.avatarSource === "discord"
        ? (activeProfile.avatarUrl ??
          user?.discordAvatarUrl ??
          buildDiscordAvatarUrl(user?.discordId, user?.avatar, 256) ??
          null)
        : null;
  const bannerUrl =
    activeProfile?.bannerSource === "anilist"
      ? activeProfile.bannerUrl
      : activeProfile?.bannerSource === "discord"
        ? (activeProfile.bannerUrl ??
          user?.discordBannerUrl ??
          buildDiscordBannerUrl(user?.discordId, user?.banner, 1024) ??
          null)
        : null;

  const bannerSourceLabel =
    activeProfile?.bannerSource === "discord"
      ? bannerUrl
        ? "Bannière Discord synchronisée"
        : "Couleur Discord (clique sur Bannière pour synchroniser Nitro)"
      : activeProfile?.bannerSource === "anilist"
        ? activeProfile.bannerAnimeTitle
          ? `Animé : ${activeProfile.bannerAnimeTitle}`
          : "Bannière d'animé"
        : "Dégradé Nocturia";

  return (
    <div
      data-testid="profil-page"
      className="relative isolate min-h-screen overflow-x-clip pb-28"
      style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
    >
      {/* Atmosphère cinéma dynamique */}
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

      {!activeProfile ? (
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
              Mon Profil
            </h1>
            <p
              className={cn(
                "mt-2.5 text-sm",
                isLightTheme ? "text-muted-foreground" : "text-white/68",
              )}
            >
              Sélectionne un profil pour accéder à ton espace.
            </p>
            <Link
              to="/profils"
              className={cn(
                "mt-7 inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-sm font-semibold transition-all active:scale-[0.98]",
                isLightTheme
                  ? "bg-foreground text-background hover:bg-foreground/90"
                  : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
              )}
            >
              Choisir un profil
            </Link>
          </CinemaReveal>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[1440px] px-4 pt-24 sm:px-8 sm:pt-28 lg:px-10">
          {/* Nouvelle organisation spatiale asymétrique : Carte profil Discord-Nocturia à gauche + espace complet à droite */}
          <div className="grid items-start gap-7 lg:grid-cols-[376px_minmax(0,1fr)] xl:grid-cols-[408px_minmax(0,1fr)] xl:gap-9">
            {/* Colonne gauche sticky : Carte profil façon Discord adaptée Nocturia */}
            <div className="lg:sticky lg:top-24">
              <NocturiaProfileCard
                profile={activeProfile}
                avatarUrl={avatarUrl}
                bannerUrl={bannerUrl}
                discordBannerColor={user?.discordBannerColor ?? null}
                discordUsername={user?.discordUsername ?? null}
                role={user?.role}
                canAccessAdmin={Boolean(user?.canAccessAdmin)}
                badges={allBadges}
                stats={{
                  animeCount: watchList.length,
                  episodesWatched,
                  estimatedHours,
                  completedCount,
                }}
                isLightTheme={isLightTheme}
                onEditAvatar={() => setAvatarPickerOpen(true)}
                onEditBanner={() => setBannerPickerOpen(true)}
                onOpenEditor={() => setActiveTab("modifier")}
                onOpenBadges={() => setActiveTab("badges")}
              />
            </div>

            {/* Colonne droite : Espace d'activité, liste, badges et éditeur */}
            <main className="min-w-0">
              {/* Barre d'onglets */}
              <div
                role="tablist"
                aria-label="Sections du profil"
                className="flex items-center gap-2 overflow-x-auto pb-1"
              >
                {(
                  [
                    ["activite", "Activité"],
                    ["liste", `Ma Liste (${watchList.length})`],
                    ["badges", `Badges (${unlockedBadges.length})`],
                    ["modifier", "Modifier"],
                  ] as const
                ).map(([id, label]) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(id)}
                      className={cn(
                        "h-11 shrink-0 rounded-full px-5 text-xs transition-all active:scale-[0.97]",
                        active
                          ? isLightTheme
                            ? "bg-foreground font-semibold text-background"
                            : "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)]"
                          : isLightTheme
                            ? "border border-black/10 bg-black/[0.04] font-medium text-foreground/80 hover:bg-black/[0.08]"
                            : "border border-white/14 bg-white/[0.06] font-medium text-white/80 backdrop-blur-md hover:border-white/30 hover:bg-white/[0.12] hover:text-white",
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Onglet Activité */}
              {activeTab === "activite" ? (
                <div className="mt-6 space-y-8">
                  {/* Bandeau de progression Nocturia (remplit l'espace avec du contenu utile même sur un nouveau compte) */}
                  <section
                    className={cn(
                      "rounded-[24px] border p-5 backdrop-blur-xl sm:p-6",
                      isLightTheme
                        ? "border-black/10 bg-white/78"
                        : "border-white/12 bg-white/[0.045] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p
                          className={cn(
                            "text-[11px] font-semibold uppercase tracking-[0.14em]",
                            isLightTheme ? "text-violet-700" : "text-violet-300/90",
                          )}
                        >
                          Progression Nocturia
                        </p>
                        <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                          <h2
                            className={cn(
                              "font-display text-2xl font-bold tracking-[-0.025em]",
                              isLightTheme ? "text-foreground" : "text-white",
                            )}
                          >
                            Rang {rank.level} · {rank.label}
                          </h2>
                          <span
                            className={cn(
                              "font-mono text-xs tabular-nums",
                              isLightTheme ? "text-muted-foreground" : "text-white/58",
                            )}
                          >
                            {unlockedBadges.length} / {allBadges.length} badges
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={cn(
                            "rounded-full border px-3 py-1.5 font-mono tabular-nums",
                            isLightTheme
                              ? "border-black/10 bg-black/[0.04] text-foreground"
                              : "border-white/12 bg-white/[0.05] text-white/82",
                          )}
                        >
                          {watchingCount} en cours
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-3 py-1.5 font-mono tabular-nums",
                            isLightTheme
                              ? "border-black/10 bg-black/[0.04] text-foreground"
                              : "border-white/12 bg-white/[0.05] text-white/82",
                          )}
                        >
                          {favoritesList.length} favoris
                        </span>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div
                        className={cn(
                          "h-2 w-full overflow-hidden rounded-full",
                          isLightTheme ? "bg-black/[0.08]" : "bg-white/[0.08]",
                        )}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-400 to-violet-300 transition-all duration-500"
                          style={{ width: `${Math.max(4, rank.progressPct)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span
                          className={cn(
                            "font-mono tabular-nums",
                            isLightTheme ? "text-muted-foreground" : "text-white/55",
                          )}
                        >
                          {rank.isMaxRank
                            ? "Rang maximum atteint"
                            : `${rank.xpInLevel} / ${rank.xpForNextLevel} XP`}
                          <span className="mx-1.5 opacity-50">·</span>+{EPISODE_XP_REWARD} XP / ép.
                          <span className="mx-1.5 opacity-50">·</span>
                          Série {streakCycleDay}/{WEEKLY_STREAK_DAYS}j (+
                          {WEEKLY_STREAK_XP_REWARD.toLocaleString("fr-FR")} XP)
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab("badges")}
                          className={cn(
                            "font-medium transition-colors",
                            isLightTheme
                              ? "text-violet-700 hover:text-violet-900"
                              : "text-violet-300 hover:text-white",
                          )}
                        >
                          Voir les badges
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Reprendre la lecture */}
                  {watchHistory.length > 0 ? (
                    <section>
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <h2
                          className={cn(
                            "font-display text-xl font-bold tracking-[-0.02em] sm:text-2xl",
                            isLightTheme ? "text-foreground" : "text-white",
                          )}
                        >
                          Reprendre la lecture
                        </h2>
                        <span
                          className={cn(
                            "font-mono text-xs tabular-nums",
                            isLightTheme ? "text-muted-foreground" : "text-white/55",
                          )}
                        >
                          {watchHistory.length} récent{watchHistory.length > 1 ? "s" : ""}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                        {watchHistory.slice(0, 4).map((item, idx) => {
                          const total = item.totalEpisodes > 0 ? item.totalEpisodes : 0;
                          const pct =
                            total > 0
                              ? Math.min(100, Math.round((item.episode / total) * 100))
                              : 50;
                          return (
                            <AnimeCard
                              key={`${item.animeId}-${item.episode}`}
                              media={mediaFromEntry({
                                animeId: item.animeId,
                                title: item.title,
                                coverImage: item.coverImage,
                                totalEpisodes: item.totalEpisodes,
                              })}
                              staggerIndex={idx}
                              staggerMode="grid"
                              progress={{
                                label: `Ép. ${item.episode}`,
                                sub:
                                  total > 0
                                    ? `${item.episode} / ${total}`
                                    : item.season > 1
                                      ? `S${item.season}`
                                      : item.language,
                                pct,
                              }}
                            />
                          );
                        })}
                      </div>
                    </section>
                  ) : null}

                  {/* Favoris / Dans ta liste */}
                  {spotlightList.length > 0 ? (
                    <section>
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <h2
                          className={cn(
                            "font-display text-xl font-bold tracking-[-0.02em] sm:text-2xl",
                            isLightTheme ? "text-foreground" : "text-white",
                          )}
                        >
                          {favoritesList.length > 0 ? "Animés favoris" : "Dans ta liste"}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab("liste")}
                          className={cn(
                            "text-xs font-medium transition-colors",
                            isLightTheme
                              ? "text-muted-foreground hover:text-foreground"
                              : "text-white/65 hover:text-white",
                          )}
                        >
                          Tout voir ({watchList.length})
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                        {spotlightList.map((entry, idx) => (
                          <AnimeCard
                            key={entry.animeId}
                            media={mediaFromEntry(entry)}
                            staggerIndex={idx}
                            staggerMode="grid"
                          />
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {/* État vide accueillant quand aucun animé n'est encore suivi */}
                  {watchHistory.length === 0 && watchList.length === 0 ? (
                    <CinemaReveal
                      immediate
                      className={cn(
                        "rounded-[24px] border p-8 text-center backdrop-blur-xl sm:p-12",
                        isLightTheme
                          ? "border-black/10 bg-white/75"
                          : "border-white/11 bg-white/[0.045] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
                      )}
                    >
                      <h3
                        className={cn(
                          "font-display text-xl font-bold tracking-[-0.02em]",
                          isLightTheme ? "text-foreground" : "text-white",
                        )}
                      >
                        Ta bibliothèque est prête
                      </h3>
                      <p
                        className={cn(
                          "mx-auto mt-2 max-w-md text-sm",
                          isLightTheme ? "text-muted-foreground" : "text-white/65",
                        )}
                      >
                        Ajoute des animés à ta liste ou lance un épisode pour suivre ta progression
                        et débloquer tes premiers badges Nocturia.
                      </p>
                      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                        <Link
                          to="/catalogue"
                          className={cn(
                            "inline-flex h-11 items-center justify-center rounded-full px-6 text-xs font-semibold transition-all active:scale-[0.97]",
                            isLightTheme
                              ? "bg-foreground text-background hover:bg-foreground/90"
                              : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
                          )}
                        >
                          Parcourir le catalogue
                        </Link>
                        <button
                          type="button"
                          onClick={() => setActiveTab("modifier")}
                          className={cn(
                            "inline-flex h-11 items-center justify-center rounded-full border px-5 text-xs font-medium transition-colors",
                            isLightTheme
                              ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                              : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/30 hover:bg-white/[0.12]",
                          )}
                        >
                          Personnaliser ma bio
                        </button>
                      </div>
                    </CinemaReveal>
                  ) : null}
                </div>
              ) : null}

              {/* Onglet Ma Liste */}
              {activeTab === "liste" ? (
                <div className="mt-6">
                  <div className="mb-6 flex flex-wrap items-center gap-2">
                    {LIST_FILTERS.map((status) => {
                      const active = listFilter === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setListFilter(status)}
                          className={cn(
                            "h-9 rounded-full px-4 text-xs transition-colors",
                            active
                              ? isLightTheme
                                ? "bg-foreground font-semibold text-background"
                                : "bg-white/[0.18] font-semibold text-white"
                              : isLightTheme
                                ? "border border-black/10 bg-black/[0.03] font-medium text-muted-foreground hover:text-foreground"
                                : "border border-white/12 bg-white/[0.04] font-medium text-white/65 hover:text-white",
                          )}
                        >
                          {status}
                        </button>
                      );
                    })}
                  </div>

                  {filteredList.length === 0 ? (
                    <div
                      className={cn(
                        "rounded-[24px] border p-10 text-center backdrop-blur-xl",
                        isLightTheme
                          ? "border-black/10 bg-white/75"
                          : "border-white/11 bg-white/[0.045]",
                      )}
                    >
                      <p
                        className={cn(
                          "text-sm",
                          isLightTheme ? "text-muted-foreground" : "text-white/65",
                        )}
                      >
                        Aucun animé dans cette catégorie.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                      {filteredList.map((entry, idx) => (
                        <AnimeCard
                          key={entry.animeId}
                          media={mediaFromEntry(entry)}
                          staggerIndex={idx}
                          staggerMode="grid"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* Onglet Badges Nocturia */}
              {activeTab === "badges" ? (
                <div className="mt-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          ["all", `Tous (${allBadges.length})`],
                          ["unlocked", `Débloqués (${unlockedBadges.length})`],
                          ["locked", `À débloquer (${allBadges.length - unlockedBadges.length})`],
                        ] as const
                      ).map(([id, label]) => {
                        const active = badgeFilter === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setBadgeFilter(id)}
                            className={cn(
                              "h-9 rounded-full px-4 text-xs transition-colors",
                              active
                                ? isLightTheme
                                  ? "bg-foreground font-semibold text-background"
                                  : "bg-white/[0.18] font-semibold text-white"
                                : isLightTheme
                                  ? "border border-black/10 bg-black/[0.03] font-medium text-muted-foreground hover:text-foreground"
                                  : "border border-white/12 bg-white/[0.04] font-medium text-white/65 hover:text-white",
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 font-mono text-xs tabular-nums",
                        isLightTheme ? "text-muted-foreground" : "text-white/60",
                      )}
                    >
                      <Award className="h-3.5 w-3.5 text-violet-400" />
                      <span>
                        {Math.round((unlockedBadges.length / Math.max(1, allBadges.length)) * 100)}%
                        complété
                      </span>
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {visibleBadges.map((badge) => {
                      const meta = BADGE_RARITY_META[badge.rarity];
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
                        <article
                          key={badge.id}
                          className={cn(
                            "flex items-start gap-3.5 rounded-[20px] border p-4 backdrop-blur-xl transition-colors",
                            badge.unlocked
                              ? isLightTheme
                                ? "border-violet-500/25 bg-white/85"
                                : cn(meta.borderClass, "bg-white/[0.055]", meta.glowClass)
                              : isLightTheme
                                ? "border-black/[0.08] bg-white/55 opacity-75"
                                : "border-white/[0.08] bg-white/[0.025] opacity-72",
                          )}
                        >
                          <div
                            className={cn(
                              "grid h-11 w-11 shrink-0 place-items-center rounded-2xl border",
                              badge.unlocked
                                ? isLightTheme
                                  ? "border-violet-500/25 bg-violet-500/12"
                                  : "border-white/16 bg-black/35"
                                : isLightTheme
                                  ? "border-black/10 bg-black/[0.04] text-muted-foreground"
                                  : "border-white/10 bg-black/25 text-white/40",
                            )}
                          >
                            {badge.unlocked ? (
                              <NocturiaBadgeGlyph
                                id={badge.id}
                                category={badge.category}
                                rarity={badge.rarity}
                                isLightTheme={isLightTheme}
                                className="h-5 w-5"
                              />
                            ) : (
                              <Lock className="h-4 w-4" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3
                                className={cn(
                                  "truncate text-sm font-semibold",
                                  isLightTheme ? "text-foreground" : "text-white",
                                )}
                              >
                                {badge.title}
                              </h3>
                              <span
                                className={cn(
                                  "shrink-0 text-[10.5px] font-semibold uppercase tracking-[0.08em]",
                                  isLightTheme ? "text-violet-700" : meta.textClass,
                                )}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <p
                              className={cn(
                                "mt-1 text-xs leading-relaxed",
                                isLightTheme ? "text-muted-foreground" : "text-white/62",
                              )}
                            >
                              {badge.desc}
                            </p>
                            {badge.progress && !badge.unlocked ? (
                              <div className="mt-2.5 flex items-center gap-2.5">
                                <div
                                  className={cn(
                                    "h-1.5 flex-1 overflow-hidden rounded-full",
                                    isLightTheme ? "bg-black/10" : "bg-white/10",
                                  )}
                                >
                                  <div
                                    className="h-full rounded-full bg-violet-400"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span
                                  className={cn(
                                    "font-mono text-[10.5px] tabular-nums",
                                    isLightTheme ? "text-muted-foreground" : "text-white/55",
                                  )}
                                >
                                  {badge.progress.current}/{badge.progress.target}
                                </span>
                              </div>
                            ) : null}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Onglet Modifier : Pseudo + Bio Markdown + Aperçu temps réel + Visuels Discord/AniList */}
              {activeTab === "modifier" ? (
                <div
                  className={cn(
                    "mt-6 overflow-hidden rounded-[26px] border backdrop-blur-xl divide-y",
                    isLightTheme
                      ? "border-black/10 bg-white/80 divide-black/[0.07]"
                      : "border-white/12 bg-white/[0.045] divide-white/[0.08] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
                  )}
                >
                  <form
                    onSubmit={(e) => void handleSaveIdentity(e)}
                    className="space-y-5 p-6 sm:p-8"
                  >
                    <div>
                      <label
                        htmlFor="profile-name"
                        className={cn(
                          "block text-xs font-medium",
                          isLightTheme ? "text-foreground/80" : "text-white/75",
                        )}
                      >
                        Pseudo affiché
                      </label>
                      <input
                        id="profile-name"
                        value={draft.name}
                        maxLength={30}
                        onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                        className={cn(
                          "mt-2 h-11 w-full rounded-2xl border px-4 text-sm outline-hidden transition-colors",
                          isLightTheme
                            ? "border-black/12 bg-white text-foreground focus:border-foreground/45"
                            : "border-white/14 bg-[#0c0f18]/65 text-white focus:border-white/38",
                        )}
                      />
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="profile-bio"
                          className={cn(
                            "text-xs font-medium",
                            isLightTheme ? "text-foreground/80" : "text-white/75",
                          )}
                        >
                          Description (Markdown pris en charge)
                        </label>
                        <span
                          className={cn(
                            "font-mono text-[11px] tabular-nums",
                            isLightTheme ? "text-muted-foreground" : "text-white/48",
                          )}
                        >
                          {draft.bio.length} / 500
                        </span>
                      </div>

                      {/* Barre d'outils Markdown rapide */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {MARKDOWN_ACTIONS.map(({ kind, label, icon: Icon }) => (
                          <button
                            key={kind}
                            type="button"
                            title={label}
                            aria-label={label}
                            onClick={() => handleApplyMarkdown(kind)}
                            className={cn(
                              "grid h-8 w-8 place-items-center rounded-xl border transition-colors",
                              isLightTheme
                                ? "border-black/10 bg-black/[0.03] text-foreground/80 hover:bg-black/[0.08]"
                                : "border-white/12 bg-white/[0.05] text-white/78 hover:border-white/28 hover:bg-white/[0.12] hover:text-white",
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>

                      <textarea
                        ref={bioRef}
                        id="profile-bio"
                        rows={6}
                        maxLength={500}
                        value={draft.bio}
                        onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                        placeholder={
                          "Founder & Dev of **Nocturia**\n✦ Animé · *Streaming* · [Catalogue](https://nocturia.app)\n- Frieren\n- Solo Leveling"
                        }
                        className={cn(
                          "mt-2 w-full resize-y rounded-2xl border px-4 py-3 font-mono text-[13px] leading-relaxed outline-hidden transition-colors",
                          isLightTheme
                            ? "border-black/12 bg-white text-foreground placeholder:text-muted-foreground focus:border-foreground/45"
                            : "border-white/14 bg-[#0c0f18]/65 text-white placeholder:text-white/38 focus:border-white/38",
                        )}
                      />

                      {/* Aperçu en direct du rendu Markdown */}
                      {draft.bio.trim() ? (
                        <div
                          data-testid="markdown-live-preview"
                          className={cn(
                            "mt-3 rounded-2xl border p-4",
                            isLightTheme
                              ? "border-black/10 bg-black/[0.025]"
                              : "border-white/10 bg-black/25",
                          )}
                        >
                          <p
                            className={cn(
                              "mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em]",
                              isLightTheme ? "text-muted-foreground" : "text-white/48",
                            )}
                          >
                            Aperçu en direct
                          </p>
                          <ProfileMarkdownBio content={draft.bio} isLightTheme={isLightTheme} />
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={!draft.name.trim()}
                        className={cn(
                          "inline-flex h-11 items-center gap-2 rounded-full px-6 text-xs font-semibold transition-all active:scale-[0.97] disabled:opacity-45",
                          isLightTheme
                            ? "bg-foreground text-background hover:bg-foreground/90"
                            : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
                        )}
                      >
                        {savedToast ? <Check className="h-3.5 w-3.5" /> : null}
                        <span>{savedToast ? "Enregistré" : "Enregistrer"}</span>
                      </button>
                    </div>
                  </form>

                  {/* Visuels du profil */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-6 sm:px-8">
                    <div>
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          isLightTheme ? "text-foreground" : "text-white",
                        )}
                      >
                        Visuels du profil
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 text-xs",
                          isLightTheme ? "text-muted-foreground" : "text-white/58",
                        )}
                      >
                        {bannerSourceLabel}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setAvatarPickerOpen(true)}
                        className={cn(
                          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors",
                          isLightTheme
                            ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                            : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12]",
                        )}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Avatar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBannerPickerOpen(true)}
                        className={cn(
                          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors",
                          isLightTheme
                            ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                            : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12]",
                        )}
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Bannière</span>
                      </button>
                    </div>
                  </div>

                  {/* Compte Discord */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-6 sm:px-8">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-full bg-discord/20 text-discord">
                        <DiscordIcon className="h-5 w-5" />
                      </span>
                      <div>
                        <p
                          className={cn(
                            "text-sm font-semibold",
                            isLightTheme ? "text-foreground" : "text-white",
                          )}
                        >
                          {user ? (user.discordUsername ?? "Compte Discord") : "Mode invité"}
                        </p>
                        <p
                          className={cn(
                            "text-xs",
                            isLightTheme ? "text-muted-foreground" : "text-white/58",
                          )}
                        >
                          {user
                            ? "Synchronisé avec Discord (avatar et bannière)"
                            : "Non synchronisé"}
                        </p>
                      </div>
                    </div>
                    {user ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={signInWithDiscord}
                          className={cn(
                            "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors",
                            isLightTheme
                              ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                              : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12]",
                          )}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Resynchroniser</span>
                        </button>
                        <button
                          type="button"
                          onClick={signOut}
                          className={cn(
                            "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors",
                            isLightTheme
                              ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                              : "border-white/16 bg-white/[0.06] text-white/85 hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200",
                          )}
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Déconnexion</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={signInWithDiscord}
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-discord px-5 text-xs font-semibold text-white transition-colors hover:bg-discord/90"
                      >
                        <DiscordIcon className="h-4 w-4" />
                        <span>Connexion Discord</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : null}
            </main>
          </div>
        </div>
      )}

      {activeProfile ? (
        <>
          <ProfileMediaPicker
            open={avatarPickerOpen}
            mode="avatar"
            current={{
              avatarSource: activeProfile.avatarSource,
              avatarUrl: activeProfile.avatarUrl,
              avatarCharacterName: activeProfile.avatarCharacterName,
              accentGradient: activeProfile.accentGradient,
            }}
            onClose={() => setAvatarPickerOpen(false)}
            onSelect={handleAvatarSelect}
          />
          <ProfileMediaPicker
            open={bannerPickerOpen}
            mode="banner"
            current={{
              bannerSource: activeProfile.bannerSource,
              bannerUrl: activeProfile.bannerUrl,
              bannerAnimeTitle: activeProfile.bannerAnimeTitle,
              accentGradient: activeProfile.accentGradient,
            }}
            onClose={() => setBannerPickerOpen(false)}
            onSelect={handleBannerSelect}
          />
        </>
      ) : null}
    </div>
  );
}
