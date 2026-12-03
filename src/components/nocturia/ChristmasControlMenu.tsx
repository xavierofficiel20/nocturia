import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  ChevronDown,
  Snowflake,
  TreePine,
  Sparkles,
  X,
} from "lucide-react";
import { useChristmasTheme } from "@/context/ChristmasThemeContext";

type ModeOption = {
  id: ChristmasMode;
  label: string;
  description: string;
  icon: React.ElementType;
};

type ChristmasMode = "full" | "subtle" | "off";

const MODE_OPTIONS: ModeOption[] = [
  {
    id: "full",
    label: "Noël complet",
    description: "Flocons, guirlande, animations et effets festifs",
    icon: Sparkles,
  },
  {
    id: "subtle",
    label: "Mode discret",
    description: "Couleurs festives sans animations de mouvement",
    icon: TreePine,
  },
  {
    id: "off",
    label: "Désactiver",
    description: "Revenir au thème sombre classique",
    icon: X,
  },
];

export function ChristmasControlMenu() {
  const { mode, setMode, isFull, isSubtle, isOff } = useChristmasTheme();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Fermer le menu Noël" : "Ouvrir le menu Noël"}
        aria-expanded={open}
        className="glass grid h-9 w-9 place-items-center rounded-full transition hover:bg-amber-500/10 hover:text-amber-200 text-amber-300"
      >
        <Snowflake className="h-5 w-5" />
      </button>

      {open && (
        <div
          className="absolute right-0 top-12 w-64 rounded-2xl border border-white/10 bg-[#16171d]/90 p-2 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl animate-in fade-in zoom-in-95 z-[55]"
        >
          <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Édition Noël
          </p>
          {MODE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isActive =
              (option.id === "full" && isFull) ||
              (option.id === "subtle" && isSubtle) ||
              (option.id === "off" && isOff);
            return (
              <button
                key={option.id}
                onClick={() => {
                  setMode(option.id);
                  setOpen(false);
                }}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
                  isActive
                    ? "bg-amber-500/10 text-amber-200 border border-amber-500/20"
                    : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="font-medium">{option.label}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {option.description}
                </span>
                {isActive && (
                  <ChevronDown className="h-4 w-4 text-amber-400" />
                )}
              </button>
            );
          })}
          <div className="my-1 h-px bg-white/10" />
          <button
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground hover:bg-white/5 hover:text-foreground"
          >
            <X className="h-4 w-4" /> Fermer
          </button>
        </div>
      )}
    </div>
  );
}

