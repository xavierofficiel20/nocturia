import { ArrowLeftRight, Layers, Sparkles } from "lucide-react";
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
          ? "Basculer vers l'interface Ultra-Complète (Alt+M)"
          : "Basculer vers l'interface Ultra-Simplifiée (Alt+M)"
      }
      title="Changer de mode d'interface (Alt+M)"
      className="nx-admin-mode-switch cursor-pointer select-none"
    >
      <span
        className={`inline-flex items-center gap-1.5 rounded-full transition-all ${
          size === "compact" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
        } ${
          isSimple
            ? "bg-primary font-semibold text-primary-foreground shadow-xs"
            : "font-medium text-zinc-400 hover:text-zinc-200"
        }`}
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" />
        <span>Simplifié</span>
      </span>

      <ArrowLeftRight
        aria-hidden="true"
        className="mx-1 hidden h-3 w-3 shrink-0 text-zinc-500 sm:block"
      />

      <span
        className={`inline-flex items-center gap-1.5 rounded-full transition-all ${
          size === "compact" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
        } ${
          !isSimple
            ? "bg-white text-zinc-950 font-semibold shadow-xs"
            : "font-medium text-zinc-400 hover:text-zinc-200"
        }`}
      >
        <Layers className="h-3.5 w-3.5 shrink-0" />
        <span>Ultra-Complet</span>
      </span>
    </button>
  );
}
