import {
  Award,
  Bookmark,
  CalendarCheck,
  CheckCircle2,
  Compass,
  Crown,
  Film,
  Flame,
  FolderHeart,
  Gem,
  Heart,
  Layers,
  Library,
  MessageSquare,
  Moon,
  Play,
  Shield,
  Sparkles,
  Sun,
  Sunrise,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { BadgeCategory, BadgeRarity } from "@/lib/nocturia-extras";
import { cn } from "@/lib/utils";

/** Chaque badge Nocturia possède sa propre icône unique (zéro doublon). */
export const BADGE_ICON_BY_ID: Record<string, LucideIcon> = {
  founder: Crown,
  staff: Shield,
  member: Moon,
  "first-watch": Play,
  "watchlist-starter": Bookmark,
  "night-explorer": Compass,
  "favorite-pick": Heart,
  "critic-note": MessageSquare,
  "weekly-regular": CalendarCheck,
  "marathon-25": Flame,
  "collector-10": Layers,
  "finisher-5": CheckCircle2,
  "custom-curator": FolderHeart,
  "cinephile-100": Film,
  "collector-25": Library,
  "streak-14": Sunrise,
  "rank-10": Zap,
  "legend-300": Award,
  "streak-30": Sun,
  "rank-25": Trophy,
  "rank-50": Sparkles,
};

const CATEGORY_FALLBACK_ICON: Record<BadgeCategory, LucideIcon> = {
  library: Film,
  arcade: Zap,
  community: Compass,
  mastery: Trophy,
  secret: Gem,
};

const RARITY_COLOR_CLASS: Record<BadgeRarity, string> = {
  common: "text-zinc-200",
  rare: "text-sky-300",
  epic: "text-violet-300",
  legendary: "text-amber-300",
  mythic: "text-rose-300",
  ultra_mythic: "text-amber-200",
};

const RARITY_LIGHT_COLOR_CLASS: Record<BadgeRarity, string> = {
  common: "text-zinc-600",
  rare: "text-sky-600",
  epic: "text-violet-600",
  legendary: "text-amber-600",
  mythic: "text-rose-600",
  ultra_mythic: "text-amber-600",
};

export function resolveNocturiaBadgeIcon(id: string, category?: BadgeCategory): LucideIcon {
  if (BADGE_ICON_BY_ID[id]) return BADGE_ICON_BY_ID[id];
  if (category && CATEGORY_FALLBACK_ICON[category]) return CATEGORY_FALLBACK_ICON[category];
  return Sparkles;
}

export function NocturiaBadgeGlyph({
  id,
  category,
  rarity,
  isLightTheme = false,
  className,
}: {
  id: string;
  category?: BadgeCategory | undefined;
  rarity: BadgeRarity;
  isLightTheme?: boolean;
  className?: string | undefined;
}) {
  const Icon = resolveNocturiaBadgeIcon(id, category);
  const colorClass =
    id === "founder"
      ? isLightTheme
        ? "text-amber-600"
        : "text-amber-300"
      : id === "staff"
        ? isLightTheme
          ? "text-violet-600"
          : "text-violet-300"
        : isLightTheme
          ? RARITY_LIGHT_COLOR_CLASS[rarity]
          : RARITY_COLOR_CLASS[rarity];

  return <Icon className={cn("h-4 w-4 shrink-0", colorClass, className)} aria-hidden="true" />;
}
