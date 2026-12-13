import { useCallback, useEffect, useRef, useState } from "react";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";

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
  const { siteConfig } = useSiteConfig();
  const adminSnow = siteConfig.enableChristmasSnow || siteConfig.eventMode === "winter";
  const enabled =
    (preferences.winterSnow || adminSnow) &&
    !preferences.cinemaMode &&
    !preferences.dataSaver &&
    !preferences.reducedMotion;
  const [reducedMotion, setReducedMotion] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const flakesRef = useRef<Flake[]>([]);
  const mouseRef = useRef({ x: -999, y: -999 });
  const isDesktopRef = useRef(false);
  const lastFrameRef = useRef(0);

  const createFlakes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return [];
    const width = canvas.width;
    const height = canvas.height;
    const isMobile = width < 768;
    const count = isMobile ? 28 : reducedMotion ? 12 : 55;

    return Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      z: Math.random(),
      size: Math.random() * 2.6 + 1,
      speed: Math.random() * 1.1 + 0.5,
      drift: Math.random() * 2 - 1,
      driftSpeed: Math.random() * 0.02 + 0.01,
      opacity: Math.random() * 0.55 + 0.2,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: Math.random() * 0.02 + 0.01,
    }));
  }, [reducedMotion]);

  const animate = useCallback(
    (now: number) => {
      if (!enabled) return;
      rafRef.current = requestAnimationFrame(animate);
      if (now - lastFrameRef.current < 32) return;
      lastFrameRef.current = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;

      const width = canvas.width;
      const height = canvas.height;
      const flakes = flakesRef.current;
      const { x: mouseX, y: mouseY } = mouseRef.current;
      const reactToMouse = !reducedMotion && isDesktopRef.current;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#ffffff";

      for (const flake of flakes) {
        flake.y += flake.speed * (1 + flake.z);
        flake.x += Math.sin(flake.sway) * flake.drift * 0.5;
        flake.sway += flake.swaySpeed;

        if (reactToMouse) {
          const dx = mouseX - flake.x;
          const dy = mouseY - flake.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > 1 && distSq < 22500) {
            const dist = Math.sqrt(distSq);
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
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.size * (0.5 + flake.z * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [enabled, reducedMotion],
  );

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
      isDesktopRef.current = canvas.width >= 768;
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });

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
