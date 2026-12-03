import { useEffect, useRef, useState, useCallback } from "react";
import { Snowflake } from "lucide-react";

const STORAGE_KEY = "nocturia_christmas_fx";

type Flake = {
  x: number;
  y: number;
  z: number; // profondeur (0 = arrière, 1 = premier plan)
  size: number;
  speed: number;
  drift: number;
  driftSpeed: number;
  opacity: number;
  sway: number;
};

export function ChristmasSnow() {
  const [enabled, setEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved !== "0";
  });
  const [reducedMotion, setReducedMotion] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const flakesRef = useRef<Flake[]>([]);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const handler = () => setReducedMotion(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const createFlakes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return [];
    const width = canvas.width;
    const height = canvas.height;
    const isMobile = window.innerWidth < 768;
    const count = isMobile ? 25 : reducedMotion ? 15 : 60;

    return Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      z: Math.random(),
      size: Math.random() * 3 + 1,
      speed: Math.random() * 1 + 0.5,
      drift: Math.random() * 2 - 1,
      driftSpeed: Math.random() * 0.02 + 0.01,
      opacity: Math.random() * 0.6 + 0.2,
      sway: Math.random() * Math.PI * 2,
    }));
  }, [reducedMotion]);

  const animate = useCallback(() => {
    if (!enabled || reducedMotion) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const flakes = flakesRef.current;

    ctx.clearRect(0, 0, width, height);

    for (const flake of flakes) {
      flake.y += flake.speed * (1 + flake.z);
      flake.x += Math.sin(flake.sway) * flake.drift;
      flake.sway += flake.driftSpeed;

      if (flake.y > height) {
        flake.y = -10;
        flake.x = Math.random() * width;
      }

      ctx.globalAlpha = flake.opacity * (0.4 + flake.z * 0.6);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.size * (0.5 + flake.z * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }

    rafRef.current = requestAnimationFrame(animate);
  }, [enabled, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = canvas.parentElement?.clientWidth ?? window.innerWidth;
      canvas.height = canvas.parentElement?.clientHeight ?? window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    flakesRef.current = createFlakes();
    if (enabled && !reducedMotion) {
      rafRef.current = requestAnimationFrame(animate);
    }

    return () => {
      window.removeEventListener("resize", resize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [enabled, reducedMotion, createFlakes, animate]);

  if (!enabled) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        className="fixed inset-0 z-40 pointer-events-none select-none"
        aria-hidden="true"
      />
      <button
        onClick={toggle}
        aria-label={enabled ? "Désactiver les effets de Noël" : "Activer les effets de Noël"}
        className="absolute top-4 right-4 z-50 glass p-1.5 rounded-full hover:bg-amber-500/10 transition-colors text-amber-300 hover:text-amber-200"
      >
        <Snowflake className="h-5 w-5" />
      </button>
    </>
  );
}
