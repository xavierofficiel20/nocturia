import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, Check, Image as ImageIcon, LogOut, Settings, Shield, Users } from "lucide-react";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { ProfileMediaPicker, type PickerResult } from "@/components/profiles/ProfileMediaPicker";
import { useProfile, type WatchListEntry, type WatchStatus } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "@/lib/discord-avatar";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { buildNoIndexHead } from "@/lib/seo";
import { useTV } from "@/lib/tv-context";
import { TVProfileView } from "@/components/tv/views/TVProfileView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profil")({
  head: () =>
    buildNoIndexHead({
      title: "Mon Profil — Nocturia",
      description: "Ton profil Nocturia : reprise de lecture, liste et personnalisation.",
    }),
  component: ProfilRoute,
});

function ProfilRoute() {
  const { isTVMode } = useTV();
  if (isTVMode) return <TVProfileView />;
  return <ProfilPage />;
}

const DEFAULT_GRADIENT = "bg-gradient-to-br from-primary via-purple-700 to-indigo-950";
const LIST_FILTERS: Array<"Tous" | WatchStatus> = [
  "Tous",
  "En cours",
  "À voir",
  "Terminés",
  "Favoris",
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

  const [activeTab, setActiveTab] = useState<"apercu" | "liste" | "modifier">("apercu");
  const [listFilter, setListFilter] = useState<"Tous" | WatchStatus>("Tous");
  const [draft, setDraft] = useState({
    name: activeProfile?.name ?? "",
    bio: activeProfile?.bio ?? "",
  });
  const [savedToast, setSavedToast] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);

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

  const filteredList = useMemo(() => {
    if (listFilter === "Tous") return watchList;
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
  const estimatedHours = Math.round((episodesWatched * 24) / 60);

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
  const isDiscordBannerColor =
    activeProfile?.bannerSource === "discord" && !bannerUrl && Boolean(user?.discordBannerColor);
  const isDiscordBannerFallback =
    activeProfile?.bannerSource === "discord" && !bannerUrl && !user?.discordBannerColor;
  const initials = activeProfile?.name.trim().charAt(0).toUpperCase() || "?";
  const preferredLanguage = preferences.defaultLanguage ?? "VOSTFR";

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
          {/* Carte d'identité cinéma : bannière + avatar + actions essentielles */}
          <section
            className={cn(
              "overflow-hidden rounded-[28px] border backdrop-blur-xl",
              isLightTheme
                ? "border-black/10 bg-white/78"
                : "border-white/12 bg-white/[0.045] shadow-[0_28px_70px_-30px_rgba(0,0,0,0.78)]",
            )}
          >
            <div className="relative h-44 w-full overflow-hidden sm:h-56 lg:h-64">
              {bannerUrl ? (
                <img
                  src={bannerUrl}
                  alt={activeProfile.bannerAnimeTitle ?? "Bannière du profil"}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : isDiscordBannerColor ? (
                <div
                  className="h-full w-full"
                  style={{ backgroundColor: user?.discordBannerColor ?? "#5865F2" }}
                />
              ) : isDiscordBannerFallback ? (
                <div className="h-full w-full bg-gradient-to-br from-[#5865F2] via-[#4752C4] to-[#23272A]" />
              ) : (
                <div
                  className={cn(
                    "h-full w-full opacity-90",
                    activeProfile.accentGradient || DEFAULT_GRADIENT,
                  )}
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

              <button
                type="button"
                onClick={() => setBannerPickerOpen(true)}
                className="absolute right-4 top-4 inline-flex h-9 items-center gap-2 rounded-full border border-white/22 bg-black/45 px-4 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:border-white/40 hover:bg-black/65"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Bannière</span>
              </button>
            </div>

            <div className="relative px-6 pb-7 pt-0 sm:px-8 sm:pb-8">
              <div className="-mt-14 flex flex-col gap-5 sm:-mt-16 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-5">
                  <button
                    type="button"
                    onClick={() => setAvatarPickerOpen(true)}
                    aria-label="Changer l'avatar"
                    className="group relative isolate h-24 w-24 shrink-0 overflow-hidden rounded-[22px] border-2 border-white/25 bg-[#111524] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] transition-transform [transform:translateZ(0)] active:scale-[0.97] sm:h-28 sm:w-28"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={activeProfile.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                        }}
                        className="h-full w-full rounded-[20px] object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : activeProfile.avatarSource === "discord" ? (
                      <div className="flex h-full w-full items-center justify-center rounded-[20px] bg-discord/25 text-white">
                        <DiscordIcon className="h-10 w-10" />
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "flex h-full w-full items-center justify-center rounded-[20px] font-display text-4xl font-bold text-white",
                          activeProfile.accentGradient || DEFAULT_GRADIENT,
                        )}
                      >
                        {initials}
                      </div>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center rounded-[20px] bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                      <Camera className="h-5 w-5 text-white" />
                    </span>
                  </button>

                  <div className="min-w-0 pb-0.5">
                    <h1
                      className={cn(
                        "truncate font-display text-3xl font-bold leading-tight tracking-[-0.03em] sm:text-4xl",
                        isLightTheme ? "text-foreground" : "text-white",
                      )}
                    >
                      {activeProfile.name}
                    </h1>
                    {activeProfile.bio ? (
                      <p
                        className={cn(
                          "mt-1.5 max-w-xl text-sm leading-relaxed",
                          isLightTheme ? "text-muted-foreground" : "text-white/70",
                        )}
                      >
                        {activeProfile.bio}
                      </p>
                    ) : null}
                    <p
                      className={cn(
                        "mt-2.5 font-mono text-xs tabular-nums",
                        isLightTheme ? "text-muted-foreground" : "text-white/58",
                      )}
                    >
                      {watchList.length} {watchList.length > 1 ? "animés" : "animé"} ·{" "}
                      {episodesWatched} ép. · ~{estimatedHours}h · {completedCount} terminés ·{" "}
                      {preferredLanguage}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/profils"
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium backdrop-blur-md transition-all active:scale-[0.97]",
                      isLightTheme
                        ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                        : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12] hover:text-white",
                    )}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Changer de profil</span>
                  </Link>
                  <Link
                    to="/parametres"
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium backdrop-blur-md transition-all active:scale-[0.97]",
                      isLightTheme
                        ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                        : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12] hover:text-white",
                    )}
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Paramètres</span>
                  </Link>
                  {user?.canAccessAdmin ? (
                    <Link
                      to="/admin"
                      className={cn(
                        "inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold transition-all active:scale-[0.97]",
                        isLightTheme
                          ? "bg-foreground text-background hover:bg-foreground/90"
                          : "bg-[#f5f0e6] text-[#111318] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
                      )}
                    >
                      <Shield className="h-3.5 w-3.5" />
                      <span>Administration</span>
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </section>

          {/* Navigation 3 onglets */}
          <div
            role="tablist"
            aria-label="Sections du profil"
            className="mt-8 flex items-center gap-2 overflow-x-auto pb-1"
          >
            {(
              [
                ["apercu", "Aperçu"],
                ["liste", `Ma Liste (${watchList.length})`],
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

          {/* Onglet Aperçu */}
          {activeTab === "apercu" ? (
            <div className="mt-8 space-y-12">
              {watchHistory.length > 0 ? (
                <section>
                  <h2
                    className={cn(
                      "mb-5 font-display text-2xl font-bold tracking-[-0.025em]",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    Reprendre la lecture
                  </h2>
                  <div className="anime-grid">
                    {watchHistory.slice(0, 6).map((item, idx) => {
                      const total = item.totalEpisodes > 0 ? item.totalEpisodes : 0;
                      const pct =
                        total > 0 ? Math.min(100, Math.round((item.episode / total) * 100)) : 50;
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

              {watchList.length > 0 ? (
                <section>
                  <div className="mb-5 flex items-center justify-between gap-4">
                    <h2
                      className={cn(
                        "font-display text-2xl font-bold tracking-[-0.025em]",
                        isLightTheme ? "text-foreground" : "text-white",
                      )}
                    >
                      Dans ta liste
                    </h2>
                    <Link
                      to="/ma-liste"
                      className={cn(
                        "text-xs font-medium transition-colors",
                        isLightTheme
                          ? "text-muted-foreground hover:text-foreground"
                          : "text-white/65 hover:text-white",
                      )}
                    >
                      Tout voir
                    </Link>
                  </div>
                  <div className="anime-grid">
                    {watchList.slice(0, 12).map((entry, idx) => (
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

              {watchHistory.length === 0 && watchList.length === 0 ? (
                <CinemaReveal
                  immediate
                  className={cn(
                    "rounded-[26px] border p-10 text-center backdrop-blur-xl sm:p-14",
                    isLightTheme
                      ? "border-black/10 bg-white/75"
                      : "border-white/11 bg-white/[0.045] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
                  )}
                >
                  <p
                    className={cn(
                      "text-sm",
                      isLightTheme ? "text-muted-foreground" : "text-white/68",
                    )}
                  >
                    Aucun animé suivi pour le moment.
                  </p>
                  <Link
                    to="/catalogue"
                    className={cn(
                      "mt-6 inline-flex h-11 items-center justify-center rounded-full px-6 text-xs font-semibold transition-all active:scale-[0.97]",
                      isLightTheme
                        ? "bg-foreground text-background hover:bg-foreground/90"
                        : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
                    )}
                  >
                    Parcourir le catalogue
                  </Link>
                </CinemaReveal>
              ) : null}
            </div>
          ) : null}

          {/* Onglet Ma Liste */}
          {activeTab === "liste" ? (
            <div className="mt-8">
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
                    "rounded-[26px] border p-10 text-center backdrop-blur-xl",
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
                <div className="anime-grid">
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

          {/* Onglet Modifier */}
          {activeTab === "modifier" ? (
            <div
              className={cn(
                "mt-8 max-w-3xl overflow-hidden rounded-[26px] border backdrop-blur-xl divide-y",
                isLightTheme
                  ? "border-black/10 bg-white/78 divide-black/[0.07]"
                  : "border-white/11 bg-white/[0.045] divide-white/[0.08] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
              )}
            >
              <form onSubmit={(e) => void handleSaveIdentity(e)} className="space-y-5 p-6 sm:p-8">
                <div>
                  <label
                    htmlFor="profile-name"
                    className={cn(
                      "block text-xs font-medium",
                      isLightTheme ? "text-foreground/80" : "text-white/75",
                    )}
                  >
                    Pseudo
                  </label>
                  <input
                    id="profile-name"
                    value={draft.name}
                    maxLength={32}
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
                  <label
                    htmlFor="profile-bio"
                    className={cn(
                      "block text-xs font-medium",
                      isLightTheme ? "text-foreground/80" : "text-white/75",
                    )}
                  >
                    Bio
                  </label>
                  <textarea
                    id="profile-bio"
                    rows={3}
                    maxLength={140}
                    value={draft.bio}
                    onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                    placeholder="Quelques mots sur tes goûts d'animés…"
                    className={cn(
                      "mt-2 w-full resize-none rounded-2xl border px-4 py-3 text-sm outline-hidden transition-colors",
                      isLightTheme
                        ? "border-black/12 bg-white text-foreground placeholder:text-muted-foreground focus:border-foreground/45"
                        : "border-white/14 bg-[#0c0f18]/65 text-white placeholder:text-white/40 focus:border-white/38",
                    )}
                  />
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
                    Avatar et bannière d&apos;animé.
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
                      {user ? "Synchronisé avec Discord" : "Non synchronisé"}
                    </p>
                  </div>
                </div>
                {user ? (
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
