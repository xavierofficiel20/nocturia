import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Camera,
  Image as ImageIcon,
  MoreHorizontal,
  Pencil,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { NocturiaBadgeGlyph } from "@/components/profiles/NocturiaBadgeIcon";
import { ProfileMarkdownBio } from "@/components/profiles/ProfileMarkdownBio";
import {
  BADGE_RARITY_META,
  type BadgeCategory,
  type BadgeRarity,
  type NocturiaBadge,
} from "@/lib/nocturia-extras";
import type { NocturiaProfile } from "@/lib/profiles";
import { cn } from "@/lib/utils";

const DEFAULT_GRADIENT = "bg-gradient-to-br from-[#2d1b54] via-[#5b21b6]/70 to-[#120d21]";

interface PillBadgeItem {
  id: string;
  title: string;
  rarity: BadgeRarity;
  category?: BadgeCategory;
}

export interface NocturiaProfileCardProps {
  profile: NocturiaProfile;
  avatarUrl: string | null;
  bannerUrl: string | null;
  discordBannerColor: string | null;
  discordUsername: string | null;
  role?: "founder" | "staff" | "user" | undefined;
  canAccessAdmin?: boolean;
  badges: NocturiaBadge[];
  stats: {
    animeCount: number;
    episodesWatched: number;
    estimatedHours: number;
    completedCount: number;
  };
  isLightTheme?: boolean;
  onEditAvatar: () => void;
  onEditBanner: () => void;
  onOpenEditor: () => void;
  onOpenBadges: () => void;
}

/** Icône papillon Nocturia stylisée pour le tag par défaut "NOC" */
function NocturiaTagEmblem({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M9.6 9.8C8.3 6.2 4.6 4.1 2.7 5.3C1.4 6.1 1.7 8.4 3.4 9.7C2.1 10.6 1.8 12.6 2.9 13.7C4.2 15 7.4 14 9.4 11.4M10.4 9.8C11.7 6.2 15.4 4.1 17.3 5.3C18.6 6.1 18.3 8.4 16.6 9.7C17.9 10.6 18.2 12.6 17.1 13.7C15.8 15 12.6 14 10.6 11.4"
        fill="currentColor"
        fillOpacity="0.88"
      />
      <rect x="9.3" y="6.8" width="1.4" height="6.8" rx="0.7" fill="currentColor" />
    </svg>
  );
}

export function NocturiaProfileCard({
  profile,
  avatarUrl,
  bannerUrl,
  discordBannerColor,
  discordUsername,
  role = "user",
  canAccessAdmin = false,
  badges,
  stats,
  isLightTheme = false,
  onEditAvatar,
  onEditBanner,
  onOpenEditor,
  onOpenBadges,
}: NocturiaProfileCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bannerFallbackStage, setBannerFallbackStage] = useState<0 | 1 | 2>(0);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setBannerFallbackStage(0);
  }, [bannerUrl]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const effectiveBannerUrl = useMemo(() => {
    if (!bannerUrl || bannerFallbackStage >= 2) return null;
    if (bannerFallbackStage === 1 && bannerUrl.includes(".webp")) {
      return bannerUrl.replace(".webp", ".png");
    }
    return bannerUrl;
  }, [bannerFallbackStage, bannerUrl]);

  const isDiscordBannerColor =
    profile.bannerSource === "discord" && !effectiveBannerUrl && Boolean(discordBannerColor);
  const isDiscordBannerFallback =
    profile.bannerSource === "discord" && !effectiveBannerUrl && !discordBannerColor;

  const pillBadges = useMemo(() => {
    const list: PillBadgeItem[] = [];
    if (role === "founder") {
      list.push({ id: "founder", title: "Fondateur Nocturia", rarity: "ultra_mythic" });
    } else if (role === "staff") {
      list.push({ id: "staff", title: "Équipe Nocturia", rarity: "epic" });
    }

    const unlocked = badges
      .filter((b) => b.unlocked)
      .sort((a, b) => BADGE_RARITY_META[b.rarity].order - BADGE_RARITY_META[a.rarity].order);

    for (const badge of unlocked) {
      list.push({
        id: badge.id,
        title: `${badge.title} — ${BADGE_RARITY_META[badge.rarity].label}`,
        rarity: badge.rarity,
        category: badge.category,
      });
    }

    if (list.length === 0) {
      list.push({ id: "member", title: "Membre Nocturia", rarity: "epic" });
    }

    return list;
  }, [badges, role]);

  const visiblePillBadges = pillBadges.slice(0, 6);
  const extraBadgesCount = Math.max(0, pillBadges.length - visiblePillBadges.length);
  const initials = profile.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <aside
      data-testid="nocturia-profile-card"
      className={cn(
        "relative rounded-[28px] border backdrop-blur-2xl",
        isLightTheme
          ? "border-black/10 bg-white/86 shadow-[0_24px_60px_-28px_rgba(30,22,60,0.22)]"
          : "border-violet-200/18 bg-[linear-gradient(165deg,rgba(49,32,84,0.88)_0%,rgba(26,18,46,0.94)_52%,rgba(16,13,30,0.97)_100%)] shadow-[0_32px_80px_-24px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.16)]",
      )}
    >
      {/* Couche d'arrière-plan découpée aux angles arrondis (halo + bannière fondue sans ligne de démarcation) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[28px]"
      >
        {!isLightTheme ? (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_28%,rgba(196,158,255,0.22),transparent_42%),radial-gradient(circle_at_85%_68%,rgba(139,92,246,0.18),transparent_46%)]" />
        ) : null}

        <div
          className="relative h-56 w-full sm:h-64"
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, #000 0%, #000 28%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0.28) 78%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, #000 0%, #000 28%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0.28) 78%, transparent 100%)",
          }}
        >
          {effectiveBannerUrl ? (
            <img
              src={effectiveBannerUrl}
              alt={profile.bannerAnimeTitle ?? ""}
              referrerPolicy="no-referrer"
              onError={() => {
                if (bannerFallbackStage === 0 && bannerUrl?.includes(".webp")) {
                  setBannerFallbackStage(1);
                } else {
                  setBannerFallbackStage(2);
                }
              }}
              className="h-full w-full object-cover"
            />
          ) : isDiscordBannerColor ? (
            <div
              className="h-full w-full"
              style={{ backgroundColor: discordBannerColor ?? "#5865F2" }}
            />
          ) : isDiscordBannerFallback ? (
            <div className="h-full w-full bg-gradient-to-br from-[#6d5ce7] via-[#5865F2] to-[#241b47]" />
          ) : (
            <div
              className={cn("h-full w-full opacity-95", profile.accentGradient || DEFAULT_GRADIENT)}
            />
          )}

          {/* Léger voile supérieur pour la lisibilité du bouton "..." */}
          <div
            className={cn(
              "absolute inset-0",
              isLightTheme
                ? "bg-gradient-to-b from-black/14 via-transparent to-transparent"
                : "bg-gradient-to-b from-black/26 via-black/[0.04] to-transparent",
            )}
          />
        </div>
      </div>

      {/* Bouton menu "..." placé hors de la couche découpée pour ne jamais tronquer le menu */}
      <div ref={menuRef} className="absolute right-3.5 top-3.5 z-30">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Actions du profil"
          aria-expanded={menuOpen}
          className={cn(
            "grid h-9 w-9 place-items-center rounded-full border backdrop-blur-md transition-all active:scale-[0.95]",
            isLightTheme
              ? "border-black/15 bg-white/70 text-foreground hover:bg-white/90"
              : "border-white/18 bg-white/[0.08] text-white/95 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] hover:border-white/34 hover:bg-white/[0.16] hover:text-white",
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {menuOpen ? (
          <div
            role="menu"
            className={cn(
              "absolute right-0 mt-2 w-52 rounded-[22px] border p-1.5 backdrop-blur-md",
              isLightTheme
                ? "border-black/10 bg-white/95 shadow-xl"
                : "border-white/18 bg-white/[0.08] text-white/95 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)]",
            )}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onEditBanner();
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors",
                isLightTheme
                  ? "text-foreground hover:bg-black/[0.06]"
                  : "text-white/88 hover:bg-white/[0.1] hover:text-white",
              )}
            >
              <ImageIcon className="h-3.5 w-3.5 opacity-80" />
              <span>Changer la bannière</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onEditAvatar();
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors",
                isLightTheme
                  ? "text-foreground hover:bg-black/[0.06]"
                  : "text-white/88 hover:bg-white/[0.1] hover:text-white",
              )}
            >
              <Camera className="h-3.5 w-3.5 opacity-80" />
              <span>Changer l&apos;avatar</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenEditor();
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors",
                isLightTheme
                  ? "text-foreground hover:bg-black/[0.06]"
                  : "text-white/88 hover:bg-white/[0.1] hover:text-white",
              )}
            >
              <Pencil className="h-3.5 w-3.5 opacity-80" />
              <span>Modifier le profil</span>
            </button>

            <div
              className={cn("my-1 h-px", isLightTheme ? "bg-black/[0.08]" : "bg-white/[0.08]")}
            />

            <Link
              to="/profils"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors",
                isLightTheme
                  ? "text-foreground hover:bg-black/[0.06]"
                  : "text-white/88 hover:bg-white/[0.1] hover:text-white",
              )}
            >
              <Users className="h-3.5 w-3.5 opacity-80" />
              <span>Changer de profil</span>
            </Link>
            <Link
              to="/parametres"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors",
                isLightTheme
                  ? "text-foreground hover:bg-black/[0.06]"
                  : "text-white/88 hover:bg-white/[0.1] hover:text-white",
              )}
            >
              <Settings className="h-3.5 w-3.5 opacity-80" />
              <span>Paramètres</span>
            </Link>
            {canAccessAdmin ? (
              <Link
                to="/admin"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
                  isLightTheme
                    ? "text-violet-700 hover:bg-violet-500/10"
                    : "text-violet-200 hover:bg-violet-500/20",
                )}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Administration</span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Corps de la carte profil */}
      <div className="relative px-5 pb-6 pt-24 sm:px-6 sm:pt-28">
        {/* Avatar circulaire placé dans la zone fondue de la bannière */}
        <div className="mb-3.5 flex items-end justify-between gap-3">
          <button
            type="button"
            onClick={onEditAvatar}
            aria-label="Changer l'avatar"
            className={cn(
              "group relative isolate h-[92px] w-[92px] shrink-0 overflow-hidden rounded-full transition-transform [transform:translateZ(0)] active:scale-[0.96]",
              isLightTheme
                ? "bg-white ring-[5px] ring-white shadow-[0_14px_30px_-10px_rgba(30,22,60,0.3)]"
                : "bg-[#1a132c] ring-[5px] ring-[#23173d] shadow-[0_16px_38px_-10px_rgba(0,0,0,0.85),0_0_24px_-4px_rgba(167,139,250,0.35)]",
            )}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                }}
                className="h-full w-full rounded-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : profile.avatarSource === "discord" ? (
              <div className="flex h-full w-full items-center justify-center rounded-full bg-discord/30 text-white">
                <DiscordIcon className="h-9 w-9" />
              </div>
            ) : (
              <div
                className={cn(
                  "flex h-full w-full items-center justify-center rounded-full font-display text-3xl font-bold text-white",
                  profile.accentGradient || DEFAULT_GRADIENT,
                )}
              >
                {initials}
              </div>
            )}
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="h-5 w-5 text-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={onEditBanner}
            className={cn(
              "mb-1 inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium backdrop-blur-md transition-colors",
              isLightTheme
                ? "border-black/10 bg-black/[0.04] text-foreground/80 hover:bg-black/[0.08]"
                : "border-white/18 bg-white/[0.08] text-white/95 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] hover:border-white/34 hover:bg-white/[0.16] hover:text-white",
            )}
          >
            <ImageIcon className="h-3 w-3" />
            <span>Bannière</span>
          </button>
        </div>

        {/* Nom principal + identifiant + tag par défaut NOC (sans pronoms) */}
        <div className="min-w-0">
          <h1
            className={cn(
              "truncate font-display text-[26px] font-extrabold leading-[1.12] tracking-[-0.025em]",
              isLightTheme
                ? "text-violet-950"
                : "bg-gradient-to-r from-[#d8b4fe] via-[#c084fc] to-[#e9d5ff] bg-clip-text text-transparent drop-shadow-[0_2px_14px_rgba(168,85,247,0.38)]",
            )}
          >
            {profile.name}
          </h1>

          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "truncate text-[13px] font-medium",
                isLightTheme ? "text-foreground/70" : "text-white/78",
              )}
            >
              {discordUsername ?? "nocturia_membre"}
            </span>

            {/* Tag par défaut Nocturia */}
            <span
              data-testid="nocturia-default-tag"
              title="Tag Nocturia"
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold tracking-[0.04em]",
                isLightTheme
                  ? "border-violet-500/25 bg-violet-500/12 text-violet-800"
                  : "border-violet-300/22 bg-white/[0.1] text-white/92 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]",
              )}
            >
              <NocturiaTagEmblem
                className={cn("h-3.5 w-3.5", isLightTheme ? "text-violet-600" : "text-violet-300")}
              />
              <span>NOC</span>
            </span>
          </div>
        </div>

        {/* Barre compacte de badges Nocturia (adaptée de la carte Discord) */}
        <div className="mt-3.5">
          <button
            type="button"
            onClick={onOpenBadges}
            data-testid="nocturia-badges-bar"
            aria-label="Voir tous les badges Nocturia"
            className={cn(
              "inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 transition-all active:scale-[0.98]",
              isLightTheme
                ? "border-black/10 bg-black/[0.045] hover:border-violet-500/35 hover:bg-violet-500/[0.07]"
                : "border-white/12 bg-black/28 backdrop-blur-md hover:border-violet-300/32 hover:bg-black/40",
            )}
          >
            {visiblePillBadges.map((item) => (
              <span
                key={item.id}
                title={item.title}
                className="inline-flex items-center justify-center transition-transform hover:scale-110"
              >
                <NocturiaBadgeGlyph
                  id={item.id}
                  category={item.category}
                  rarity={item.rarity}
                  isLightTheme={isLightTheme}
                />
              </span>
            ))}
            {extraBadgesCount > 0 ? (
              <span
                className={cn(
                  "pl-0.5 font-mono text-[11.5px] font-semibold tabular-nums",
                  isLightTheme ? "text-foreground/70" : "text-white/82",
                )}
              >
                +{extraBadgesCount}
              </span>
            ) : null}
          </button>
        </div>

        {/* Description rendue en Markdown */}
        <div
          className={cn(
            "mt-4 border-t pt-4",
            isLightTheme ? "border-black/[0.08]" : "border-white/[0.1]",
          )}
        >
          {profile.bio.trim() ? (
            <div data-testid="profile-markdown-bio">
              <ProfileMarkdownBio content={profile.bio} isLightTheme={isLightTheme} />
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenEditor}
              className={cn(
                "w-full rounded-xl border border-dashed px-3.5 py-3 text-left text-xs transition-colors",
                isLightTheme
                  ? "border-black/14 text-muted-foreground hover:border-violet-500/45 hover:text-foreground"
                  : "border-white/14 text-white/50 hover:border-violet-300/35 hover:text-white/80",
              )}
            >
              Ajoute une description en Markdown (**gras**, *italique*, liens, listes…)
            </button>
          )}
        </div>

        {/* Mini résumé chiffré */}
        <div
          className={cn(
            "mt-5 grid grid-cols-4 gap-1.5 rounded-2xl border p-2.5 text-center",
            isLightTheme
              ? "border-black/[0.08] bg-black/[0.025]"
              : "border-white/[0.09] bg-black/22",
          )}
        >
          {[
            { label: "Animés", value: stats.animeCount },
            { label: "Épisodes", value: stats.episodesWatched },
            { label: "Heures", value: `${stats.estimatedHours}h` },
            { label: "Terminés", value: stats.completedCount },
          ].map((stat) => (
            <div key={stat.label} className="py-0.5">
              <p
                className={cn(
                  "font-mono text-sm font-bold tabular-nums",
                  isLightTheme ? "text-foreground" : "text-white",
                )}
              >
                {stat.value}
              </p>
              <p
                className={cn(
                  "mt-0.5 text-[10px] font-medium",
                  isLightTheme ? "text-muted-foreground" : "text-white/55",
                )}
              >
                {stat.label}
              </p>
            </div>
          ))}
        </div>

        {/* Actions rapides en bas de carte */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenEditor}
            className={cn(
              "inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold transition-all active:scale-[0.98]",
              isLightTheme
                ? "bg-foreground text-background hover:bg-foreground/90"
                : "bg-[#f5f0e6] text-[#111318] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
            )}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Modifier le profil</span>
          </button>
          <Link
            to="/profils"
            aria-label="Changer de profil"
            title="Changer de profil"
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-full border transition-colors",
              isLightTheme
                ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                : "border-white/15 bg-white/[0.07] text-white/85 hover:border-white/30 hover:bg-white/[0.14] hover:text-white",
            )}
          >
            <Users className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
