import {
  Award,
  Bookmark,
  Compass,
  Crown,
  Film,
  Flame,
  Gamepad2,
  Gem,
  Medal,
  Moon,
  Music,
  Shield,
  Sparkles,
  Star,
  Tag,
  Trophy,
  Tv,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { BadgeCategory, BadgeRarity } from "@/lib/nocturia-extras";
import { cn } from "@/lib/utils";

const BADGE_ICON_BY_ID: Record<string, LucideIcon> = {
  founder: Crown,
  staff: Shield,
  member: Moon,
  "first-step": Tv,
  gamer: Gamepad2,
  critic: Star,
  tagger: Tag,
  community: Sparkles,
  "night-owl": Moon,
  collector: Bookmark,
  "binge-watcher": Flame,
  curator: Film,
  bingo: Compass,
  "streak-3": Zap,
  "rank-10": Gamepad2,
  veteran: Film,
  "quiz-master": Trophy,
  "rank-25": Award,
  "streak-master": Flame,
  melomane: Music,
  "curator-pro": Bookmark,
  "rank-50": Trophy,
  "grand-marathon": Medal,
  polyvalent: Gamepad2,
  "streak-14": Zap,
  "rank-100": Crown,
  pantheon: Gem,
};

const CATEGORY_FALLBACK_ICON: Record<BadgeCategory, LucideIcon> = {
  library: Film,
  arcade: Gamepad2,
  community: Sparkles,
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
