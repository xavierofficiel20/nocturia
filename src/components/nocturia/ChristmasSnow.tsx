import { useCallback, useEffect, useRef, useState } from "react";
import { useThemePreferences } from "@/lib/theme";

type Flake = {
  x: number;
  y: number;
  z: number;
  size: number;
  speed: number;
  drift: number;
  driftSpeed: number;
  opacity: number;
  sway: number;
  swaySpeed: number;
};

export function ChristmasSnow() {
  const { preferences } = useThemePreferences();
  const enabled =
    preferences.winterSnow &&
    !preferences.cinemaMode &&
    !preferences.dataSaver &&
    !preferences.reducedMotion;
  const [reducedMotion, setReducedMotion] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const flakesRef = useRef<Flake[]>([]);
  const mouseRef = useRef({ x: 0, y: 0 });

  const createFlakes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return [];
    const width = canvas.width;
    const height = canvas.height;
    const isMobile = window.innerWidth < 768;
    const count = isMobile ? 35 : reducedMotion ? 15 : 80;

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
      swaySpeed: Math.random() * 0.02 + 0.01,
    }));
  }, [reducedMotion]);

  const animate = useCallback(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const flakes = flakesRef.current;
    const { x: mouseX, y: mouseY } = mouseRef.current;

    ctx.clearRect(0, 0, width, height);

    for (const flake of flakes) {
      flake.y += flake.speed * (1 + flake.z);
      flake.x += Math.sin(flake.sway) * flake.drift * 0.5;
      flake.sway += flake.swaySpeed;

      if (!reducedMotion && window.innerWidth >= 768) {
        const dx = mouseX - flake.x;
        const dy = mouseY - flake.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 150) {
          const force = (150 - dist) / 150;
          flake.x += (dx / dist) * force * 0.5;
          flake.y += (dy / dist) * force * 0.3;
        }
      }

      if (flake.y > height) {
        flake.y = -20;
        flake.x = Math.random() * width;
      }
      if (flake.x < 0) flake.x = width;
      if (flake.x > width) flake.x = 0;

      ctx.globalAlpha = flake.opacity * (0.4 + flake.z * 0.6);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.size * (0.5 + flake.z * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    rafRef.current = requestAnimationFrame(animate);
  }, [enabled, reducedMotion]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const handler = () => setReducedMotion(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = canvas.parentElement?.clientWidth ?? window.innerWidth;
      canvas.height = canvas.parentElement?.clientHeight ?? window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", onMouseMove);

    flakesRef.current = createFlakes();
    if (enabled) {
      rafRef.current = requestAnimationFrame(animate);
    }

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [enabled, createFlakes, animate, reducedMotion]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (enabled && document.visibilityState === "visible") {
        rafRef.current = requestAnimationFrame(animate);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [enabled, animate]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-40 pointer-events-none select-none"
      aria-hidden="true"
    />
  );
}
