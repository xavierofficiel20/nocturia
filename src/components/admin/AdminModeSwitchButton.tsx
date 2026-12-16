import { Layers, Sparkles } from "lucide-react";
import type { AdminUiMode } from "./admin-types";

interface AdminModeSwitchButtonProps {
  mode: AdminUiMode;
  onToggle: () => void;
  size?: "default" | "compact";
}

export function AdminModeSwitchButton({
  mode,
  onToggle,
  size = "default",
}: AdminModeSwitchButtonProps) {
  const isSimple = mode === "simple";

  return (
    <button
      id="admin-mode-toggle"
      data-testid="admin-mode-toggle"
      type="button"
      onClick={onToggle}
      aria-label={
        isSimple
          ? "Basculer vers l'interface Ultra-Détaillée (Alt+M)"
          : "Basculer vers l'interface Ultra-Simplifiée (Alt+M)"
      }
      title="Changer de mode d'interface (Alt+M)"
      className="nx-admin-mode-switch cursor-pointer select-none whitespace-nowrap shrink-0"
    >
      <span
        className={`inline-flex items-center gap-1.5 rounded-full transition-colors whitespace-nowrap ${
          size === "compact" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
        } ${
          isSimple
            ? "bg-primary font-semibold text-primary-foreground"
            : "font-medium text-zinc-400 hover:text-zinc-200"
        }`}
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" />
        <span>Simplifié</span>
      </span>

      <span
        className={`inline-flex items-center gap-1.5 rounded-full transition-colors whitespace-nowrap ${
          size === "compact" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
        } ${
          !isSimple
            ? "bg-white font-semibold text-zinc-950"
            : "font-medium text-zinc-400 hover:text-zinc-200"
        }`}
      >
        <Layers className="h-3.5 w-3.5 shrink-0" />
        <span>Détaillé</span>
      </span>
    </button>
  );
}
