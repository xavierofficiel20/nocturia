"use client";

import { useCallback, useRef, useState } from "react";
import { Search, User, Image as ImageIcon, Palette } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  searchCharacters,
  searchAnimeBanners,
  type CharacterPick,
  type AnimeBannerPick,
} from "@/lib/anilist";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";

export interface PickerResult {
  avatarSource?: "discord" | "anilist" | "initial";
  avatarUrl?: string | null;
  avatarCharacterName?: string | null;
  bannerSource?: "discord" | "anilist" | "gradient";
  bannerUrl?: string | null;
  bannerAnimeTitle?: string | null;
  accentGradient?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  mode: "avatar" | "banner";
  onSelect: (result: PickerResult) => void;
  current?: PickerResult;
}

const AVATAR_TABS = [
  { value: "anilist", label: "Personnage AniList", icon: <ImageIcon className="h-4 w-4" /> },
  { value: "discord", label: "Avatar Discord", icon: <User className="h-4 w-4" /> },
  { value: "initial", label: "Initiale / Dégradé", icon: <Palette className="h-4 w-4" /> },
] as const;

const BANNER_TABS = [
  { value: "anilist", label: "Bannière AniList", icon: <ImageIcon className="h-4 w-4" /> },
  { value: "discord", label: "Bannière Discord", icon: <User className="h-4 w-4" /> },
  { value: "gradient", label: "Dégradé sombre", icon: <Palette className="h-4 w-4" /> },
] as const;

const AVATAR_GRADIENTS = [
  "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
  "bg-gradient-to-br from-chart-5 to-chart-4",
  "bg-gradient-to-br from-destructive to-chart-3",
  "bg-gradient-to-br from-chart-2 to-chart-5",
  "bg-gradient-to-tr from-chart-3 to-primary",
  "bg-gradient-to-br from-chart-4 to-chart-2",
];

const BANNER_GRADIENTS = [
  "bg-gradient-to-br from-[#16171d] via-primary/25 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-4/20 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-3/20 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-5/20 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-destructive/25 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-2/20 to-[#16171d]",
];

export function ProfileMediaPicker({ open, onClose, mode, onSelect, current }: Props) {
  const [source, setSource] = useState<string>(
    current?.avatarSource ?? current?.bannerSource ?? "anilist",
  );
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<(CharacterPick | AnimeBannerPick)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selected, setSelected] = useState<PickerResult>({ ...current });
  const searchRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { user } = useAuth();
  const discordAvatarUrl =
    mode === "avatar"
      ? (buildDiscordAvatarUrl(user?.discordId, user?.avatar, 256) ?? user?.discordAvatarUrl)
      : null;

  const runSearch = useCallback(
    (value: string) => {
      if (searchRef.current) clearTimeout(searchRef.current);
      if (!value.trim()) {
        setResults([]);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      searchRef.current = setTimeout(async () => {
        try {
          const data =
            mode === "avatar" ? await searchCharacters(value) : await searchAnimeBanners(value);
          setResults(data);
        } catch {
          setResults([]);
        } finally {
          setIsLoading(false);
        }
      }, 250);
    },
    [mode],
  );

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setQuery(e.target.value);
      runSearch(e.target.value);
    },
    [runSearch],
  );

  if (!open) return null;

  const tabs = mode === "avatar" ? AVATAR_TABS : BANNER_TABS;

  const selectCharacter = (c: CharacterPick) => {
    setSelected({
      avatarSource: "anilist",
      avatarUrl: c.image.large ?? null,
      avatarCharacterName: c.name.full,
    });
  };

  const selectBanner = (a: AnimeBannerPick) => {
    setSelected({
      bannerSource: "anilist",
      bannerUrl: a.bannerImage ?? null,
      bannerAnimeTitle: a.title.romaji ?? null,
    });
  };

  const selectGradient = (gradient: string) => {
    if (mode === "avatar") {
      setSelected({ avatarSource: "initial", avatarUrl: null, accentGradient: gradient });
    } else {
      setSelected({ bannerSource: "gradient", bannerUrl: null, accentGradient: gradient });
    }
  };

  const selectDiscord = () => {
    if (mode === "avatar") {
      if (!discordAvatarUrl) return;
      setSelected({ avatarSource: "discord", avatarUrl: discordAvatarUrl });
    } else {
      setSelected({ bannerSource: "discord", bannerUrl: null });
    }
  };

  const confirm = () => {
    onSelect(selected);
    onClose();
  };

  const isSelectedAvatar = (url: string | null) => selected.avatarUrl === url;
  const isSelectedBanner = (url: string | null) => selected.bannerUrl === url;
  const isSelectedGradient = (gradient: string) => selected.accentGradient === gradient;

  const hasSelection = (): boolean => {
    if (mode === "avatar") {
      if (source === "anilist") return Boolean(selected.avatarUrl);
      if (source === "discord") return selected.avatarSource === "discord";
      return Boolean(selected.accentGradient);
    }
    if (source === "anilist") return Boolean(selected.bannerUrl);
    if (source === "discord") return selected.bannerSource === "discord";
    return Boolean(selected.accentGradient);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#16171d] p-6 relative">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:text-foreground transition"
          aria-label="Fermer"
        >
          <span className="sr-only">Fermer</span>×
        </button>

        <div className="border-b border-white/10 bg-[#16171d]/50 px-6 py-3 mb-4">
          <div role="tablist" className="flex gap-2 px-1">
            {tabs.map((t) => (
              <button
                key={t.value}
                onClick={() => setSource(t.value)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
                  source === t.value
                    ? "bg-white/10 text-foreground border border-white/20"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/5",
                )}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6">
          {/* AniList */}
          <div role="tabpanel" className={source === "anilist" ? "block" : "hidden"}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <Input
                placeholder={`Rechercher des ${mode === "avatar" ? "personnages" : "animés"}…`}
                value={query}
                onChange={handleSearchChange}
                className="w-full sm:w-96"
              />
              {isLoading ? (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5">
                  <Search className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : null}
            </div>
            {isLoading && results.length === 0 ? (
              <div className="h-64 flex items-center justify-center rounded-xl bg-white/5 border border-white/10">
                <p className="text-muted-foreground">Recherche en cours…</p>
              </div>
            ) : results.length === 0 && query.trim() ? (
              <div className="h-64 flex flex-col items-center justify-center rounded-xl bg-white/5 border border-white/10">
                <Search className="h-10 w-10 mb-3 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">Aucun résultat trouvé</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {results.map((item) => {
                  const isCharacter = "name" in item;
                  const url = isCharacter
                    ? item.image.large
                    : (item.bannerImage ?? item.coverImage.extraLarge);
                  const label = isCharacter
                    ? item.name.full
                    : ((item as AnimeBannerPick).title.romaji ?? "Sans titre");
                  const active = isCharacter
                    ? isSelectedAvatar(url ?? null)
                    : isSelectedBanner(url ?? null);
                  const noImage = !url;
                  return (
                    <button
                      key={item.id}
                      onClick={() =>
                        isCharacter ? selectCharacter(item) : selectBanner(item as AnimeBannerPick)
                      }
                      disabled={noImage}
                      className={cn(
                        "flex flex-col items-center gap-2 rounded-xl border p-2 transition hover:border-ring hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed",
                        active ? "border-ring bg-white/5" : "border-transparent",
                      )}
                    >
                      <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-white/5">
                        {noImage ? (
                          <div className="h-full w-full flex items-center justify-center text-muted-foreground/40">
                            <ImageIcon className="h-5 w-5" />
                          </div>
                        ) : (
                          <img src={url} alt={label} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <p className="truncate text-sm font-medium">{label}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Discord */}
          <div role="tabpanel" className={source === "discord" ? "block" : "hidden"}>
            <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center">
              {mode === "avatar" && discordAvatarUrl ? (
                <img
                  src={discordAvatarUrl}
                  alt="Avatar Discord"
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    event.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                  }}
                  className="mx-auto mb-3 h-20 w-20 rounded-full object-cover ring-2 ring-white/10"
                />
              ) : (
                <div className="inline-flex items-center justify-center h-14 w-14 rounded-full bg-discord/10 mb-3 text-discord">
                  {mode === "avatar" ? (
                    <User className="h-6 w-6" />
                  ) : (
                    <ImageIcon className="h-6 w-6" />
                  )}
                </div>
              )}
              <h3 className="font-semibold">
                {mode === "avatar" ? "Utiliser ta PP Discord" : "Utiliser ta bannière Discord"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {mode === "avatar"
                  ? "Ton avatar se synchronisera automatiquement avec ta photo de profil Discord à la connexion."
                  : "Ta bannière se synchronisera automatiquement avec ta bannière Discord à la connexion."}
              </p>
              <Button onClick={selectDiscord} className="mt-4 w-full">
                {mode === "avatar" ? "Choisir mon avatar Discord" : "Choisir ma bannière Discord"}
              </Button>
            </div>
          </div>

          {/* Gradients */}
          <div
            role="tabpanel"
            className={source === (mode === "avatar" ? "initial" : "gradient") ? "block" : "hidden"}
          >
            <p className="text-sm text-muted-foreground mb-4">
              {mode === "avatar"
                ? "Ton initiale s'affichera sur ce dégradé."
                : "Dégradé utilisé si aucune image n'est choisie."}
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {(mode === "avatar" ? AVATAR_GRADIENTS : BANNER_GRADIENTS).map((gradient, i) => {
                const active = isSelectedGradient(gradient);
                return (
                  <button
                    key={i}
                    onClick={() => selectGradient(gradient)}
                    className={cn(
                      "h-20 rounded-xl border p-1 shadow-sm transition hover:border-ring",
                      active ? "border-ring ring-2" : "border-transparent",
                    )}
                  >
                    <div
                      className={`h-full rounded-lg overflow-hidden border border-white/10 ${gradient}`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 bg-[#16171d]/50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={confirm} disabled={!hasSelection()}>
            Choisir
          </Button>
        </div>
      </div>
    </div>
  );
}
