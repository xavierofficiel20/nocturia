import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Languages, MoreHorizontal, Play, User as UserIcon } from "lucide-react";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { Row } from "@/components/nocturia/Row";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { ProfileMediaPicker } from "@/components/profiles/ProfileMediaPicker";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { PickerResult } from "@/components/profiles/ProfileMediaPicker";
import type { WatchListEntry } from "@/lib/profiles";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";

export const Route = createFileRoute("/profil")({
  head: () => ({
    meta: [
      { title: "Mon Profil — Nocturia" },
      {
        name: "description",
        content: "Ton profil Nocturia : liste, progression et personnalisation.",
      },
      { property: "og:title", content: "Mon Profil — Nocturia" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: ProfilPage,
});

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
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"aperçu" | "ma-liste" | "personnalisation">("aperçu");

  useEffect(() => {
    if (!activeProfile) navigate({ to: "/profils" });
  }, [activeProfile, navigate]);

  const handleAvatarSelect = useCallback(
    (result: PickerResult) => {
      if (!activeProfile) return;
      const patch: Parameters<typeof updateProfile>[1] = {};
      if (result.avatarSource !== undefined) patch.avatarSource = result.avatarSource;
      if (result.avatarUrl !== undefined) patch.avatarUrl = result.avatarUrl;
      if (result.avatarCharacterName !== undefined)
        patch.avatarCharacterName = result.avatarCharacterName ?? null;
      if (result.accentGradient !== undefined) patch.accentGradient = result.accentGradient;
      updateProfile(activeProfile.id, patch);
      setAvatarPickerOpen(false);
    },
    [activeProfile?.id, updateProfile],
  );

  const handleBannerSelect = useCallback(
    (result: PickerResult) => {
      if (!activeProfile) return;
      const patch: Parameters<typeof updateProfile>[1] = {};
      if (result.bannerSource !== undefined) patch.bannerSource = result.bannerSource;
      if (result.bannerUrl !== undefined) patch.bannerUrl = result.bannerUrl;
      if (result.bannerAnimeTitle !== undefined)
        patch.bannerAnimeTitle = result.bannerAnimeTitle ?? null;
      if (result.accentGradient !== undefined) patch.accentGradient = result.accentGradient;
      updateProfile(activeProfile.id, patch);
      setBannerPickerOpen(false);
    },
    [activeProfile?.id, updateProfile],
  );

  if (!activeProfile) return null;

  const history = watchHistory;
  const episodesWatched = watchList.reduce((sum, e) => sum + e.episode, 0);
  const watchingCount = watchList.filter((e) => e.status === "En cours").length;
  const languageCounts = watchList.reduce<Record<string, number>>((acc, e) => {
    acc[e.language] = (acc[e.language] || 0) + 1;
    return acc;
  }, {});
  const preferredLanguage = preferences.defaultLanguage ?? "—";

  const avatarUrl =
    activeProfile.avatarSource === "anilist"
      ? activeProfile.avatarUrl
      : activeProfile.avatarSource === "discord"
        ? buildDiscordAvatarUrl(user?.discordId, activeProfile.avatarUrl ?? user?.avatar, 256)
        : null;
  const bannerUrl = activeProfile.bannerSource === "anilist" ? activeProfile.bannerUrl : null;
  const initials = activeProfile.name.trim().charAt(0).toUpperCase() || "?";

  const TABS: { id: "aperçu" | "ma-liste" | "personnalisation"; label: string }[] = [
    { id: "aperçu", label: "Aperçu" },
    { id: "ma-liste", label: "Ma Liste" },
    { id: "personnalisation", label: "Personnalisation" },
  ];

  return (
    <div className="relative isolate flex flex-col">
      {/* Fond immersif */}
      <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden">
        {bannerUrl ? (
          <img
            src={bannerUrl}
            alt=""
            fetchPriority="high"
            className="h-full w-full scale-110 object-cover opacity-60 blur-xl"
          />
        ) : null}
        <div className="absolute inset-0 bg-background/80" />
        <div className="absolute left-1/2 top-1/6 h-[30rem] w-[48rem] -translate-x-1/2 rounded-full bg-primary/20 blur-[140px]" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background via-transparent" />
      </div>

      {/* Conteneur principal */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-28 pb-16 overflow-x-hidden">
        {/* En-tête immersif */}
        <div className="relative h-64 w-full rounded-3xl border border-white/10 shadow-2xl">
          <div className="absolute inset-0 overflow-hidden rounded-3xl">
            {bannerUrl ? (
              <img src={bannerUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-[#16171d] via-primary/20 to-[#16171d]" />
            )}
            <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background via-transparent to-transparent" />
          </div>
        </div>

        <div className="relative z-20 -mt-14 px-6 flex flex-wrap items-end gap-5 sm:justify-between">
          <div className="relative shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={activeProfile.name}
                referrerPolicy="no-referrer"
                onError={(event) => {
                  event.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                }}
                className="h-28 w-28 rounded-2xl object-cover bg-background ring-4 ring-background shadow-xl"
              />
            ) : activeProfile.avatarSource === "discord" ? (
              <div className="h-28 w-28 rounded-2xl flex items-center justify-center bg-background ring-4 ring-background shadow-xl">
                <div className="h-full w-full rounded-2xl flex items-center justify-center bg-discord/20 text-discord">
                  <DiscordIcon className="h-12 w-12" />
                </div>
              </div>
            ) : (
              <div
                className={`h-28 w-28 rounded-2xl flex items-center justify-center bg-background ring-4 ring-background shadow-xl`}
              >
                <div
                  className={`h-full w-full rounded-2xl flex items-center justify-center text-xs font-extrabold text-foreground ${activeProfile.accentGradient}`}
                >
                  {initials}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-end sm:items-start gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {activeProfile.name}
            </h1>
            <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-primary text-[11px] font-bold">
                Profil Principal
              </span>
              <span className="h-3.5 w-px bg-white/10" />
              <span>Membre Nocturia</span>
            </div>
            {activeProfile.bio ? (
              <p className="mt-1 max-w-sm text-muted-foreground sm:text-left">
                {activeProfile.bio}
              </p>
            ) : null}
          </div>

          <div className="sm:ml-auto flex flex-wrap items-center gap-2.5">
            <Button onClick={() => setAvatarPickerOpen(true)}>Modifier l'avatar</Button>
            <Button onClick={() => setBannerPickerOpen(true)}>Modifier la bannière</Button>
          </div>
        </div>

        {/* Bandeau de statistiques */}
        <div className="mt-10 grid gap-4 sm:grid-cols-4">
          {[
            {
              label: "Animés dans Ma Liste",
              value: watchList.length,
              icon: <UserIcon className="h-5 w-5" />,
            },
            {
              label: "Épisodes regardés",
              value: episodesWatched,
              icon: <Play className="h-5 w-5" />,
            },
            {
              label: "En cours de visionnage",
              value: watchingCount,
              icon: <MoreHorizontal className="h-5 w-5" />,
            },
            {
              label: "Langue préférée",
              value: preferredLanguage,
              icon: <Languages className="h-5 w-5 text-discord" />,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-white/10 bg-white/[0.02] p-5"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-primary/10 p-2 text-primary">{stat.icon}</div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {stat.label}
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums">{stat.value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Onglets */}
        <div className="mt-10">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-1 inline-flex">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  "whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition",
                  activeTab === t.id
                    ? "bg-white/10 text-foreground border border-white/20"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/5",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Aperçu */}
          {activeTab === "aperçu" && (
            <>
              <section className="mt-10">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <h2 className="text-xl font-extrabold tracking-tight">Reprendre la lecture</h2>
                  <Link to="/ma-liste" className="text-sm font-medium text-primary hover:underline">
                    Tout voir →
                  </Link>
                </div>
                {!isCloudReady ? (
                  <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-white/10 bg-white/[0.02] px-6 py-8 text-center">
                    <p className="text-sm text-muted-foreground">Chargement de votre historique…</p>
                  </div>
                ) : history.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-white/10 bg-white/[0.02] px-6 py-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      Aucun animé en cours pour ce profil. Commence à regarder pour reprendre ici.
                    </p>
                    <a
                      href="/catalogue"
                      className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                    >
                      Découvrir le catalogue
                    </a>
                  </div>
                ) : (
                  <div className="anime-row no-scrollbar -mx-2 flex snap-x snap-mandatory gap-4 overflow-x-auto px-2 pb-2 pt-1 [&>*]:shrink-0 [&>*]:snap-start">
                    {history.map((item) => {
                      const total = item.totalEpisodes > 0 ? item.totalEpisodes : 12;
                      const pct = total > 0 ? Math.round((item.episode / total) * 100) : 0;
                      return (
                        <div key={item.animeId} className="relative group">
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

              <section className="mt-10">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <h2 className="text-xl font-extrabold tracking-tight">Aperçu de Ma Liste</h2>
                  <Link to="/ma-liste" className="text-sm font-medium text-primary hover:underline">
                    Tout voir →
                  </Link>
                </div>
                {watchList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-white/10 bg-white/[0.02] px-6 py-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      Aucune série enregistrée pour ce profil pour le moment.
                    </p>
                    <a
                      href="/catalogue"
                      className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                    >
                      Découvrir le catalogue
                    </a>
                  </div>
                ) : (
                  <div className="anime-grid">
                    {watchList.slice(0, 8).map((entry) => {
                      const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                      const pct = total > 0 ? Math.round((entry.episode / total) * 100) : 0;
                      return (
                        <div key={entry.animeId} className="relative group">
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
            </>
          )}

          {/* Ma Liste */}
          {activeTab === "ma-liste" && (
            <section className="mt-10">
              <div className="mb-6 flex items-center justify-between gap-4">
                <h2 className="text-xl font-extrabold tracking-tight">Ma Liste</h2>
                <Link to="/ma-liste" className="text-sm font-medium text-primary hover:underline">
                  Gérer la liste complète →
                </Link>
              </div>
              {watchList.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-white/10 bg-white/[0.02] px-6 py-8 text-center">
                  <p className="text-sm text-muted-foreground">
                    Aucun animé enregistré pour ce profil.
                  </p>
                  <a
                    href="/catalogue"
                    className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                  >
                    Découvrir le catalogue
                  </a>
                </div>
              ) : (
                <div className="anime-grid">
                  {watchList.map((entry) => {
                    const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                    const pct = total > 0 ? Math.round((entry.episode / total) * 100) : 0;
                    return (
                      <div key={entry.animeId} className="relative group">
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
          )}

          {/* Personnalisation */}
          {activeTab === "personnalisation" && (
            <section className="mt-10 space-y-8">
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
                <h2 className="text-xl font-extrabold tracking-tight mb-6">Identité du profil</h2>
                <div className="grid gap-4 sm:grid-cols-2 items-end">
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Pseudo
                    </label>
                    <Input
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      maxLength={30}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Bio
                    </label>
                    <Textarea
                      value={draft.bio}
                      onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                      maxLength={300}
                      rows={3}
                      className="w-full"
                    />
                  </div>
                </div>
                <Button
                  onClick={() =>
                    updateProfile(activeProfile.id, { name: draft.name, bio: draft.bio })
                  }
                  className="mt-4"
                >
                  Enregistrer les modifications
                </Button>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 flex flex-col items-center">
                  <h3 className="font-semibold mb-4">Photo de profil</h3>
                  <div className="mb-4 relative">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt=""
                        className="h-32 w-32 rounded-2xl object-cover border border-white/10"
                      />
                    ) : activeProfile.avatarSource === "discord" ? (
                      <div className="h-32 w-32 rounded-2xl flex items-center justify-center bg-discord/10 border border-white/10 text-discord">
                        <DiscordIcon className="h-14 w-14" />
                      </div>
                    ) : (
                      <div
                        className={`h-32 w-32 rounded-2xl flex items-center justify-center border border-white/10 ${activeProfile.accentGradient} text-xs font-extrabold`}
                      >
                        {initials}
                      </div>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setAvatarPickerOpen(true)}
                    className="w-full whitespace-normal text-center px-3 py-2 text-xs sm:text-sm"
                  >
                    Choisir un avatar
                  </Button>
                  <p className="mt-2 text-xs text-muted-foreground text-center">
                    AniList · Discord · Initiale
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 flex flex-col items-center">
                  <h3 className="font-semibold mb-4">Bannière de profil</h3>
                  <div className="mb-4 w-full h-32 rounded-xl overflow-hidden border border-white/10 bg-white/5">
                    {bannerUrl ? (
                      <img src={bannerUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-[#16171d] via-primary/20 to-[#16171d]" />
                    )}
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setBannerPickerOpen(true)}
                    className="w-full whitespace-normal text-center px-3 py-2 text-xs sm:text-sm"
                  >
                    Choisir une bannière
                  </Button>
                  <p className="mt-2 text-xs text-muted-foreground text-center">
                    AniList · Discord · Dégradé
                  </p>
                </div>
              </div>
            </section>
          )}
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
    </div>
  );
}
