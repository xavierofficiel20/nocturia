import { useRef, useEffect } from "react";
import { Gift, X } from "lucide-react";
import { Confetti } from "@/components/magicui/confetti";

type ConfettiRef = {
  fire: (options?: { particleCount?: number; spread?: number; origin?: { x?: number; y?: number }; colors?: string[]; scalar?: number }) => void;
};

interface ChristmasGiftModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export function ChristmasGiftModal({ open, setOpen }: ChristmasGiftModalProps) {
  const confettiRef = useRef<ConfettiRef>(null);

  // Déclenche les confettis quand la modal s'ouvre
  useEffect(() => {
    if (!open) return;
    confettiRef.current?.fire({
      particleCount: 120,
      spread: 90,
      origin: { y: 0.6 },
      colors: ["#dc2626", "#fbbf24", "#15803d", "#bae6fd", "#ffffff"],
      scalar: 1.2,
    });
  }, [open]);

  if (!open) return null;

  return (
    <>
      <Confetti ref={confettiRef as any} className="pointer-events-none" />
      <div className="christmas-gift-modal-overlay" onClick={() => setOpen(false)}>
        <div
          className="christmas-gift-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mx-auto mb-4">
            <Gift className="h-12 w-12 text-amber-400" />
          </div>
          <h2 className="text-xl font-extrabold mb-2">Joyeuses fêtes ! 🎄</h2>
          <p className="text-muted-foreground mb-6">
            Merci d'être partie de l'aventure Nocturia. Passez de merveilleuses
            fêtes de fin d'année en compagnie de vos animés préférés.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href="https://discord.gg/B2umQkPBFS"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-amber-500 px-6 py-2.5 text-sm font-bold text-white hover:bg-amber-400 transition-colors"
            >
              Rejoindre le Discord
            </a>
            <button
              onClick={() => setOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/10 px-6 py-2.5 text-sm font-bold text-foreground hover:bg-white/5 transition-colors"
            >
              <X className="h-4 w-4" /> Fermer
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
