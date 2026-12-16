"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Image as ImageIcon, Loader2, Palette, Search, User, X } from "lucide-react";
import {
  searchCharacters,
  searchAnimeBanners,
  type CharacterPick,
  type AnimeBannerPick,
} from "@/lib/anilist";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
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
  { value: "anilist", label: "Personnage", icon: ImageIcon },
  { value: "discord", label: "Discord", icon: User },
  { value: "initial", label: "Dégradé", icon: Palette },
] as const;

const BANNER_TABS = [
  { value: "anilist", label: "Animé", icon: ImageIcon },
  { value: "discord", label: "Discord", icon: User },
  { value: "gradient", label: "Dégradé", icon: Palette },
] as const;

const AVATAR_SUGGESTIONS = ["Frieren", "Gojo", "Luffy", "Levi", "Violet", "Killua"];
const BANNER_SUGGESTIONS = [
  "Frieren",
  "Jujutsu Kaisen",
  "Solo Leveling",
  "Demon Slayer",
  "Attack on Titan",
];

const AVATAR_GRADIENTS = [
  "bg-gradient-to-br from-primary via-purple-600 to-indigo-900",
  "bg-gradient-to-br from-rose-500 via-pink-600 to-purple-900",
  "bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-900",
  "bg-gradient-to-br from-emerald-500 via-teal-600 to-slate-900",
  "bg-gradient-to-br from-amber-500 via-orange-600 to-rose-900",
  "bg-gradient-to-br from-fuchsia-500 via-violet-600 to-slate-900",
];

const BANNER_GRADIENTS = [
  "bg-gradient-to-br from-[#14131d] via-primary/35 to-[#0b0b11]",
  "bg-gradient-to-br from-[#16131c] via-rose-500/30 to-[#0b0b11]",
  "bg-gradient-to-br from-[#0e1520] via-sky-500/30 to-[#0b0b11]",
  "bg-gradient-to-br from-[#0f1a16] via-emerald-500/28 to-[#0b0b11]",
  "bg-gradient-to-br from-[#1a1410] via-amber-500/28 to-[#0b0b11]",
  "bg-gradient-to-br from-[#171222] via-fuchsia-500/30 to-[#0b0b11]",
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

  useEffect(() => {
    if (open) {
      setSelected({ ...current });
      setSource(current?.avatarSource ?? current?.bannerSource ?? "anilist");
    }
  }, [open, current]);

  useEffect(() => {
    return () => {
      if (searchRef.current) clearTimeout(searchRef.current);
    };
  }, []);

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
      }, 240);
    },
    [mode],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setQuery(value);
      runSearch(value);
    },
    [runSearch],
  );

  if (!open) return null;

  const tabs = mode === "avatar" ? AVATAR_TABS : BANNER_TABS;
  const suggestions = mode === "avatar" ? AVATAR_SUGGESTIONS : BANNER_SUGGESTIONS;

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
      bannerUrl: a.bannerImage ?? a.coverImage.extraLarge ?? null,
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

  const isSelectedAvatar = (url: string | null) =>
    selected.avatarSource === "anilist" && selected.avatarUrl === url;
  const isSelectedBanner = (url: string | null) =>
    selected.bannerSource === "anilist" && selected.bannerUrl === url;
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "avatar" ? "Choisir un avatar" : "Choisir une bannière"}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-white/[0.1] bg-[#0e0e14] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.9)] sm:rounded-3xl">
        {/* En-tête */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-serif text-xl font-medium text-foreground">
              {mode === "avatar" ? "Choisir un avatar" : "Choisir une bannière"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {mode === "avatar"
                ? "Personnage AniList, photo Discord ou initiale."
                : "Bannière d'animé AniList, Discord ou dégradé."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-muted-foreground transition-colors hover:bg-white/[0.1] hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Onglets arrondis */}
        <div className="border-b border-white/[0.08] px-5 py-3 sm:px-6">
          <div
            role="tablist"
            className="flex gap-1.5 rounded-full border border-white/[0.09] bg-black/30 p-1"
          >
            {tabs.map(({ value, label, icon: Icon }) => {
              const active = source === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSource(value)}
                  className={cn(
                    "flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-full px-3 text-xs font-semibold transition-all",
                    active
                      ? "bg-primary text-primary-foreground shadow-[0_6px_16px_-8px_var(--primary)]"
                      : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Contenu scrollable */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* AniList */}
          <div role="tabpanel" className={source === "anilist" ? "space-y-4" : "hidden"}>
            <label className="flex h-12 items-center gap-2.5 rounded-full border border-white/[0.11] bg-background/70 px-4 focus-within:border-primary">
              {isLoading ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
              ) : (
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <input
                placeholder={
                  mode === "avatar"
                    ? "Rechercher un personnage (ex. Frieren, Gojo)…"
                    : "Rechercher un animé (ex. Demon Slayer, Frieren)…"
                }
                value={query}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full bg-transparent text-sm text-foreground outline-hidden placeholder:text-muted-foreground"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => handleSearchChange("")}
                  aria-label="Effacer"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </label>

            {/* Suggestions rapides */}
            <div className="flex flex-wrap items-center gap-1.5">
              {suggestions.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handleSearchChange(term)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    query.toLowerCase() === term.toLowerCase()
                      ? "border-primary bg-primary/18 text-foreground"
                      : "border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground",
                  )}
                >
                  {term}
                </button>
              ))}
            </div>

            {isLoading && results.length === 0 ? (
              <div className="flex h-52 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.02]">
                <p className="text-sm text-muted-foreground">Recherche sur AniList…</p>
              </div>
            ) : results.length === 0 && query.trim() ? (
              <div className="flex h-52 flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.02] text-center">
                <Search className="mb-2.5 h-8 w-8 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">Aucun résultat pour « {query} ».</p>
              </div>
            ) : results.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.1] bg-white/[0.015] px-4 text-center">
                <p className="text-sm text-muted-foreground">
                  Tape un nom ou clique sur une suggestion ci-dessus.
                </p>
              </div>
            ) : (
              <div
                className={cn(
                  "grid gap-3",
                  mode === "avatar" ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3",
                )}
              >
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
                      type="button"
                      onClick={() =>
                        isCharacter ? selectCharacter(item) : selectBanner(item as AnimeBannerPick)
                      }
                      disabled={noImage}
                      className={cn(
                        "group relative flex flex-col items-center gap-2 rounded-2xl border p-2 text-left transition-all disabled:cursor-not-allowed disabled:opacity-40",
                        active
                          ? "border-primary bg-primary/15 ring-1 ring-primary/50"
                          : "border-white/[0.07] bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]",
                      )}
                    >
                      <div
                        className={cn(
                          "relative w-full overflow-hidden rounded-xl bg-white/5",
                          mode === "avatar" ? "aspect-[3/4]" : "aspect-video",
                        )}
                      >
                        {noImage ? (
                          <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
                            <ImageIcon className="h-5 w-5" />
                          </div>
                        ) : (
                          <img
                            src={url}
                            alt={label}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                        {active ? (
                          <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground shadow">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : null}
                      </div>
                      <p className="w-full truncate px-0.5 text-xs font-medium text-foreground">
                        {label}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Discord */}
          <div role="tabpanel" className={source === "discord" ? "block" : "hidden"}>
            <div className="rounded-3xl border border-white/[0.09] bg-background/50 p-7 text-center">
              {mode === "avatar" && discordAvatarUrl ? (
                <img
                  src={discordAvatarUrl}
                  alt="Avatar Discord"
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    event.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                  }}
                  className="mx-auto mb-4 h-24 w-24 rounded-3xl object-cover ring-2 ring-discord/50 shadow-xl"
                />
              ) : (
                <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-discord/15 text-discord">
                  <DiscordIcon className="h-7 w-7" />
                </div>
              )}
              <h3 className="font-serif text-xl font-medium text-foreground">
                {mode === "avatar" ? "Utiliser ta photo Discord" : "Utiliser ta bannière Discord"}
              </h3>
              <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
                {mode === "avatar"
                  ? "Ton avatar restera synchronisé avec ta photo de profil Discord."
                  : "Ta bannière reprendra l'apparence de ton compte Discord."}
              </p>
              <button
                type="button"
                onClick={selectDiscord}
                disabled={mode === "avatar" && !discordAvatarUrl}
                className={cn(
                  "mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold transition-all disabled:opacity-40",
                  (mode === "avatar" && selected.avatarSource === "discord") ||
                    (mode === "banner" && selected.bannerSource === "discord")
                    ? "bg-primary text-primary-foreground"
                    : "bg-discord text-discord-foreground hover:brightness-110",
                )}
              >
                <DiscordIcon className="h-4 w-4" />
                <span>
                  {mode === "avatar" ? "Sélectionner ma photo Discord" : "Sélectionner Discord"}
                </span>
              </button>
            </div>
          </div>

          {/* Dégradés */}
          <div
            role="tabpanel"
            className={source === (mode === "avatar" ? "initial" : "gradient") ? "block" : "hidden"}
          >
            <p className="mb-4 text-xs text-muted-foreground">
              {mode === "avatar"
                ? "Ton initiale s'affichera en serif sur le dégradé choisi."
                : "Fond dégradé élégant pour l'en-tête de ton profil."}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(mode === "avatar" ? AVATAR_GRADIENTS : BANNER_GRADIENTS).map((gradient, i) => {
                const active = isSelectedGradient(gradient);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => selectGradient(gradient)}
                    className={cn(
                      "relative h-24 overflow-hidden rounded-2xl border p-1 transition-all",
                      active
                        ? "border-primary ring-2 ring-primary/50"
                        : "border-white/[0.1] hover:border-white/30",
                    )}
                  >
                    <div className={cn("h-full w-full rounded-xl", gradient)} />
                    {active ? (
                      <span className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground shadow">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pied d'action */}
        <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.08] px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-sm font-medium text-foreground transition-colors hover:bg-white/[0.09] sm:flex-initial"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!hasSelection()}
            className="nx-gradient-btn h-11 flex-1 rounded-full px-6 text-sm font-semibold disabled:opacity-40 sm:flex-initial"
          >
            Valider ce choix
          </button>
        </div>
      </div>
    </div>
  );
}
