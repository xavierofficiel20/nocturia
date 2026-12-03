import { useEffect, useRef } from "react";
import { Gift, X } from "lucide-react";

interface ChristmasGiftModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export function ChristmasGiftModal({ open, setOpen }: ChristmasGiftModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);

  // Déclenche les confettis quand la modal s'ouvre
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);
    const particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      size: number;
    }> = [];

    const colors = ["#dc2626", "#fbbf24", "#15803d", "#bae6fd", "#ffffff"];

    for (let i = 0; i < 80; i++) {
      particles.push({
        x: width / 2,
        y: height / 2,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 0.5) * 12 - 2,
        color: colors[Math.floor(Math.random() * colors.length)] as string,
        size: Math.random() * 6 + 2,
      });
    }

    let alpha = 1;
    const fadeInterval = setInterval(() => {
      alpha -= 0.02;
      if (alpha <= 0) clearInterval(fadeInterval);
    }, 50);

    const animate = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = Math.max(0, alpha);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.2; // gravité
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }

      if (alpha > 0) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafRef.current = requestAnimationFrame(animate);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      clearInterval(fadeInterval);
      ctx.clearRect(0, 0, width, height);
    };
  }, [open]);

  if (!open) return null;

  return (
    <>
      <canvas ref={canvasRef} className="christmas-confetti-canvas" />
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
