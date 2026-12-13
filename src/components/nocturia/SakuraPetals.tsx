import { useCallback, useEffect, useRef, useState } from "react";
import { useThemePreferences } from "@/lib/theme";

interface Petal {
  x: number;
  y: number;
  z: number;
  size: number;
  speedY: number;
  speedX: number;
  angle: number;
  spin: number;
  swayPhase: number;
  swaySpeed: number;
  opacity: number;
  hueShift: number;
}

const PETAL_COLORS = ["#f9c6d3", "#f4a7bc", "#fce1e8", "#e88da7", "#ffd8e4"] as const;

export function SakuraPetals() {
  const { preferences } = useThemePreferences();
  const enabled = preferences.sakuraPetals && !preferences.dataSaver && !preferences.reducedMotion;
  const [reducedMotion, setReducedMotion] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const petalsRef = useRef<Petal[]>([]);
  const mouseRef = useRef({ x: -999, y: -999 });
  const isDesktopRef = useRef(false);
  const lastFrameRef = useRef(0);

  const createPetals = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return [];
    const width = canvas.width;
    const height = canvas.height;
    const isMobile = width < 768;
    const count = isMobile ? 22 : reducedMotion ? 10 : 44;

    return Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      z: Math.random(),
      size: Math.random() * 5.5 + 5,
      speedY: Math.random() * 1.15 + 0.65,
      speedX: Math.random() * 0.65 + 0.25,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.045,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: Math.random() * 0.025 + 0.012,
      opacity: Math.random() * 0.45 + 0.42,
      hueShift: i % PETAL_COLORS.length,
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
      const petals = petalsRef.current;
      const { x: mouseX, y: mouseY } = mouseRef.current;
      const reactToMouse = !reducedMotion && isDesktopRef.current;

      ctx.clearRect(0, 0, width, height);

      for (const petal of petals) {
        petal.swayPhase += petal.swaySpeed;
        petal.y += petal.speedY * (0.75 + petal.z * 0.7);
        petal.x += petal.speedX + Math.sin(petal.swayPhase) * 0.9;
        petal.angle += petal.spin;

        if (reactToMouse) {
          const dx = petal.x - mouseX;
          const dy = petal.y - mouseY;
          const distSq = dx * dx + dy * dy;
          if (distSq > 4 && distSq < 25600) {
            const dist = Math.sqrt(distSq);
            const force = (160 - dist) / 160;
            petal.x += (dx / dist) * force * 1.4;
            petal.y += (dy / dist) * force * 0.9;
          }
        }

        if (petal.y > height + 24) {
          petal.y = -20;
          petal.x = Math.random() * width;
        }
        if (petal.x > width + 24) {
          petal.x = -20;
        } else if (petal.x < -24) {
          petal.x = width + 20;
        }

        const scale = 0.6 + petal.z * 0.65;
        const s = petal.size * scale;
        const flip = 0.55 + Math.abs(Math.cos(petal.swayPhase * 1.4)) * 0.45;

        ctx.save();
        ctx.translate(petal.x, petal.y);
        ctx.rotate(petal.angle);
        ctx.scale(1, flip);
        ctx.globalAlpha = petal.opacity * (0.5 + petal.z * 0.5);
        ctx.fillStyle = PETAL_COLORS[petal.hueShift] ?? "#f9c6d3";

        ctx.beginPath();
        ctx.moveTo(0, -s * 0.65);
        ctx.bezierCurveTo(s * 0.85, -s * 0.85, s * 1.05, s * 0.25, 0, s * 0.9);
        ctx.bezierCurveTo(-s * 1.05, s * 0.25, -s * 0.85, -s * 0.85, 0, -s * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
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
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      isDesktopRef.current = canvas.width >= 768;
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });

    petalsRef.current = createPetals();
    if (enabled) {
      rafRef.current = requestAnimationFrame(animate);
    }

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [enabled, createPetals, animate, reducedMotion]);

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
      data-testid="sakura-petals-canvas"
      className="pointer-events-none fixed inset-0 z-[41] select-none"
      aria-hidden="true"
    />
  );
}
