"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Image as ImageIcon,
  Loader2,
  Palette,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";
import {
  searchCharacters,
  searchAnimeBanners,
  type CharacterPick,
  type AnimeBannerPick,
} from "@/lib/anilist";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "@/lib/discord-avatar";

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
  { value: "discord", label: "Discord", icon: User },
  { value: "anilist", label: "Animé", icon: ImageIcon },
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
  const { user, signInWithDiscord } = useAuth();
  const [source, setSource] = useState<string>(
    mode === "avatar" ? (current?.avatarSource ?? "anilist") : (current?.bannerSource ?? "discord"),
  );
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<(CharacterPick | AnimeBannerPick)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selected, setSelected] = useState<PickerResult>({ ...current });
  const [bannerPreviewStage, setBannerPreviewStage] = useState<0 | 1 | 2>(0);
  const searchRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasOpenRef = useRef(false);

  const discordId = user?.discordId ?? user?.id ?? null;
  const discordAvatarUrl =
    user?.discordAvatarUrl ?? buildDiscordAvatarUrl(discordId, user?.avatar, 256);
  const discordBannerUrl =
    user?.discordBannerUrl ?? buildDiscordBannerUrl(discordId, user?.banner, 1024);
  const effectiveDiscordBannerUrl =
    discordBannerUrl && bannerPreviewStage < 2
      ? bannerPreviewStage === 1 && discordBannerUrl.includes(".webp")
        ? discordBannerUrl.replace(".webp", ".png")
        : discordBannerUrl
      : null;

  useEffect(() => {
    setBannerPreviewStage(0);
  }, [discordBannerUrl, open]);

  // Synchronise uniquement à l'ouverture (évite de réinitialiser le choix quand le parent re-rend)
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSelected({ ...current });
      setSource(
        mode === "avatar"
          ? (current?.avatarSource ?? "anilist")
          : (current?.bannerSource ?? "discord"),
      );
      setQuery("");
      setResults([]);
    }
    wasOpenRef.current = open;
  }, [open, current, mode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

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

  if (!open || typeof document === "undefined") return null;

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

  const buildDiscordChoice = (): PickerResult => {
    if (mode === "avatar") {
      return {
        avatarSource: "discord",
        avatarUrl: discordAvatarUrl ?? null,
        avatarCharacterName: null,
      };
    }
    return {
      bannerSource: "discord",
      bannerUrl: discordBannerUrl ?? null,
      bannerAnimeTitle: null,
    };
  };

  const handleTabClick = (value: string) => {
    setSource(value);
    if (value === "discord" && user) {
      setSelected(buildDiscordChoice());
    }
  };

  const selectDiscordAndApply = () => {
    if (!user) return;
    const choice = buildDiscordChoice();
    setSelected(choice);
    onSelect(choice);
    onClose();
  };

  const confirm = () => {
    if (source === "discord" && user) {
      onSelect(buildDiscordChoice());
    } else {
      onSelect(selected);
    }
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
      if (source === "discord") return Boolean(user);
      return Boolean(selected.accentGradient);
    }
    if (source === "anilist") return Boolean(selected.bannerUrl);
    if (source === "discord") return Boolean(user);
    return Boolean(selected.accentGradient);
  };

  const isDiscordSelected =
    (mode === "avatar" && selected.avatarSource === "discord") ||
    (mode === "banner" && selected.bannerSource === "discord");

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "avatar" ? "Choisir un avatar" : "Choisir une bannière"}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/72 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] border border-white/18 bg-[#111524]/86 shadow-[0_32px_90px_-18px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl sm:rounded-[28px]"
      >
        {/* En-tête */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
            {mode === "avatar" ? "Choisir un avatar" : "Choisir une bannière"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/14 bg-white/[0.06] text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Onglets verre / ivoire */}
        <div className="border-b border-white/[0.08] px-6 py-3.5">
          <div role="tablist" className="flex gap-2">
            {tabs.map(({ value, label, icon: Icon }) => {
              const active = source === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTabClick(value)}
                  className={cn(
                    "flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-3 text-xs transition-all active:scale-[0.98]",
                    active
                      ? "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)]"
                      : "border border-white/14 bg-white/[0.05] font-medium text-white/78 hover:border-white/28 hover:bg-white/[0.11] hover:text-white",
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
        <div className="flex-1 overflow-y-auto p-6">
          {/* AniList */}
          <div role="tabpanel" className={source === "anilist" ? "space-y-4" : "hidden"}>
            <div className="relative">
              {isLoading ? (
                <Loader2 className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 animate-spin text-white/75" />
              ) : (
                <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/55" />
              )}
              <input
                placeholder={
                  mode === "avatar"
                    ? "Rechercher un personnage (ex. Frieren, Gojo)…"
                    : "Rechercher un animé (ex. Demon Slayer, Frieren)…"
                }
                value={query}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="h-12 w-full rounded-full border border-white/16 bg-[#0c0f18]/70 pl-11 pr-10 text-sm text-white outline-hidden placeholder:text-white/45 focus:border-white/38"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => handleSearchChange("")}
                  aria-label="Effacer"
                  className="absolute right-3 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white/75 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {suggestions.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handleSearchChange(term)}
                  className={cn(
                    "h-8 rounded-full border px-3.5 text-xs font-medium transition-colors",
                    query.toLowerCase() === term.toLowerCase()
                      ? "border-[#f5f0e6] bg-[#f5f0e6] font-semibold text-[#111318]"
                      : "border-white/12 bg-white/[0.05] text-white/75 hover:border-white/28 hover:text-white",
                  )}
                >
                  {term}
                </button>
              ))}
            </div>

            {isLoading && results.length === 0 ? (
              <div className="flex h-48 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
                <p className="text-sm text-white/60">Recherche…</p>
              </div>
            ) : results.length === 0 && query.trim() ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-center">
                <p className="text-sm text-white/60">Aucun résultat pour « {query} ».</p>
              </div>
            ) : results.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-white/14 bg-white/[0.02] px-4 text-center">
                <p className="text-sm text-white/58">
                  Tape un nom ou choisis une suggestion ci-dessus.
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
                          ? "border-[#f5f0e6] bg-white/[0.12] ring-1 ring-[#f5f0e6]/50"
                          : "border-white/10 bg-white/[0.03] hover:border-white/28 hover:bg-white/[0.07]",
                      )}
                    >
                      <div
                        className={cn(
                          "relative w-full overflow-hidden rounded-xl bg-white/5",
                          mode === "avatar" ? "aspect-[3/4]" : "aspect-video",
                        )}
                      >
                        {noImage ? (
                          <div className="flex h-full w-full items-center justify-center text-white/35">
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
                          <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#f5f0e6] text-[#111318] shadow">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : null}
                      </div>
                      <p className="w-full truncate px-0.5 text-xs font-medium text-white/90">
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
            <div className="rounded-[24px] border border-white/12 bg-white/[0.04] p-7 text-center">
              {mode === "avatar" ? (
                discordAvatarUrl ? (
                  <img
                    src={discordAvatarUrl}
                    alt="Photo de profil Discord"
                    referrerPolicy="no-referrer"
                    onError={(event) => {
                      event.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                    }}
                    className="mx-auto mb-4 h-24 w-24 rounded-full object-cover ring-2 ring-white/25 shadow-xl"
                  />
                ) : (
                  <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full bg-discord/25 text-white">
                    <DiscordIcon className="h-9 w-9" />
                  </div>
                )
              ) : effectiveDiscordBannerUrl ? (
                <div className="mx-auto mb-5 h-32 w-full max-w-md overflow-hidden rounded-2xl border border-white/15 shadow-lg">
                  <img
                    src={effectiveDiscordBannerUrl}
                    alt="Bannière Discord"
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (bannerPreviewStage === 0 && discordBannerUrl?.includes(".webp")) {
                        setBannerPreviewStage(1);
                      } else {
                        setBannerPreviewStage(2);
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className="mx-auto mb-5 flex h-32 w-full max-w-md items-center justify-center rounded-2xl border border-white/15 bg-gradient-to-br from-[#5865F2]/80 via-[#4752C4]/70 to-[#1e1f3a]"
                  style={
                    user?.discordBannerColor ? { background: user.discordBannerColor } : undefined
                  }
                >
                  <DiscordIcon className="h-9 w-9 text-white/90" />
                </div>
              )}

              <h3 className="font-display text-xl font-bold text-white">
                {mode === "avatar" ? "Photo de profil Discord" : "Bannière Discord"}
              </h3>
              <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-white/65">
                {!user
                  ? "Connecte-toi avec Discord pour utiliser ton visuel Discord."
                  : mode === "avatar"
                    ? "Synchronisée avec ton compte Discord."
                    : discordBannerUrl
                      ? "Ta bannière Discord Nitro actuelle est prête à être appliquée."
                      : "Aucune image de bannière détectée dans ta session. Si tu as une bannière Nitro, resynchronise Discord pour l'importer."}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {!user ? (
                  <button
                    type="button"
                    onClick={signInWithDiscord}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-discord px-6 text-xs font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98]"
                  >
                    <DiscordIcon className="h-4 w-4" />
                    <span>Connexion Discord</span>
                  </button>
                ) : mode === "banner" && !discordBannerUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={signInWithDiscord}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-discord px-5 text-xs font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Synchroniser ma bannière Discord</span>
                    </button>
                    <button
                      type="button"
                      onClick={selectDiscordAndApply}
                      className={cn(
                        "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold transition-all active:scale-[0.98]",
                        isDiscordSelected
                          ? "bg-[#f5f0e6] text-[#111318] hover:bg-white"
                          : "border border-white/18 bg-white/[0.08] text-white/90 hover:bg-white/[0.14]",
                      )}
                    >
                      <DiscordIcon className="h-4 w-4" />
                      <span>Utiliser la couleur Discord</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={selectDiscordAndApply}
                      className={cn(
                        "inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold transition-all active:scale-[0.98]",
                        isDiscordSelected
                          ? "bg-[#f5f0e6] text-[#111318] hover:bg-white"
                          : "bg-discord text-white hover:brightness-110",
                      )}
                    >
                      <DiscordIcon className="h-4 w-4" />
                      <span>
                        {mode === "avatar"
                          ? "Utiliser ma photo Discord"
                          : "Utiliser ma bannière Discord"}
                      </span>
                    </button>
                    {mode === "banner" ? (
                      <button
                        type="button"
                        onClick={signInWithDiscord}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/[0.06] px-4 text-xs font-medium text-white/85 transition-colors hover:border-white/30 hover:bg-white/[0.12] hover:text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Actualiser</span>
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Dégradés */}
          <div
            role="tabpanel"
            className={source === (mode === "avatar" ? "initial" : "gradient") ? "block" : "hidden"}
          >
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
                        ? "border-[#f5f0e6] ring-2 ring-[#f5f0e6]/50"
                        : "border-white/12 hover:border-white/32",
                    )}
                  >
                    <div className={cn("h-full w-full rounded-xl", gradient)} />
                    {active ? (
                      <span className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full bg-[#f5f0e6] text-[#111318] shadow">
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
        <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.08] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-full border border-white/16 bg-white/[0.06] px-5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.12] sm:flex-initial"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!hasSelection()}
            className="h-11 flex-1 rounded-full bg-[#f5f0e6] px-6 text-xs font-semibold text-[#111318] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)] transition-all hover:bg-white disabled:opacity-40 sm:flex-initial"
          >
            Valider
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
