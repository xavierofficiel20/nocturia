import { useEffect, useRef } from "react";
import { useThemePreferences } from "@/lib/theme";
import { isUniverseTheme, type UniverseThemeId } from "@/lib/easter-eggs";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  hue: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

function createParticles(mode: UniverseThemeId, width: number, height: number): Particle[] {
  const count =
    mode === "neotokyo"
      ? 48
      : mode === "kaze"
        ? 30
        : mode === "torii"
          ? 24
          : mode === "arcade"
            ? 56
            : 64;

  const list: Particle[] = [];
  for (let i = 0; i < count; i += 1) {
    if (mode === "neotokyo") {
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: -1.4 - Math.random() * 0.8,
        vy: 7.5 + Math.random() * 6,
        size: 14 + Math.random() * 18,
        alpha: 0.12 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() > 0.82 ? "244, 63, 94" : "34, 211, 238",
      });
    } else if (mode === "kaze") {
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: 0.45 + Math.random() * 0.65,
        vy: -0.15 + Math.random() * 0.38,
        size: 3 + Math.random() * 4.5,
        alpha: 0.35 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() > 0.35 ? "255, 252, 240" : "180, 212, 165",
      });
    } else if (mode === "torii") {
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -(0.3 + Math.random() * 0.55),
        size: 4.5 + Math.random() * 6.5,
        alpha: 0.22 + Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() > 0.25 ? "251, 191, 36" : "249, 115, 22",
      });
    } else if (mode === "arcade") {
      const layer = i % 3;
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: -(0.35 + layer * 0.45),
        vy: 0,
        size: layer === 2 ? 3 : 2,
        alpha: 0.26 + layer * 0.16,
        phase: Math.random() * Math.PI * 2,
        hue: layer === 2 ? "250, 204, 21" : layer === 1 ? "232, 121, 249" : "165, 180, 252",
      });
    } else {
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.08,
        vy: (Math.random() - 0.5) * 0.08,
        size: 1.1 + Math.random() * 2.1,
        alpha: 0.25 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() > 0.35 ? "245, 243, 255" : "253, 230, 138",
      });
    }
  }
  return list;
}

export function UniverseAtmosphere() {
  const { preferences } = useThemePreferences();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeUniverse = isUniverseTheme(preferences.theme) ? preferences.theme : null;

  useEffect(() => {
    if (!activeUniverse) return;
    if (preferences.reducedMotion) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles = createParticles(activeUniverse, width, height);
    const shootingStars: ShootingStar[] = [];
    const cursorSparks: ShootingStar[] = [];

    let lastMouseTs = 0;
    const onMouseMove = (e: MouseEvent) => {
      if (activeUniverse !== "astral") return;
      const now = performance.now();
      if (now - lastMouseTs < 55) return;
      lastMouseTs = now;
      if (cursorSparks.length < 18) {
        cursorSparks.push({
          x: e.clientX,
          y: e.clientY,
          vx: (Math.random() - 0.5) * 0.5,
          vy: 0.3 + Math.random() * 0.4,
          life: 0,
          maxLife: 24,
        });
      }
    };

    window.addEventListener("resize", resize);
    if (activeUniverse === "astral") {
      window.addEventListener("mousemove", onMouseMove, { passive: true });
    }

    let rafId = 0;
    let lastFrame = 0;
    let tick = 0;
    const FRAME_MS = 1000 / 30;

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (document.hidden) return;
      if (now - lastFrame < FRAME_MS) return;
      lastFrame = now;
      tick += 1;

      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.phase += 0.04;
        if (activeUniverse === "neotokyo") {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 30) {
            p.y = -30;
            p.x = Math.random() * width;
          }
          if (p.x < -30) p.x = width + 20;
          ctx.strokeStyle = `rgba(${p.hue}, ${p.alpha})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.4, p.y + p.size);
          ctx.stroke();
        } else if (activeUniverse === "kaze") {
          p.x += p.vx + Math.sin(p.phase) * 0.25;
          p.y += p.vy + Math.cos(p.phase * 0.7) * 0.18;
          if (p.x > width + 20) {
            p.x = -20;
            p.y = Math.random() * height;
          }
          if (p.y > height + 20) p.y = -15;
          if (p.y < -20) p.y = height + 15;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.sin(p.phase) * 0.35);
          ctx.fillStyle = `rgba(${p.hue}, ${p.alpha})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (activeUniverse === "torii") {
          p.x += p.vx + Math.sin(p.phase * 0.6) * 0.22;
          p.y += p.vy;
          if (p.y < -30) {
            p.y = height + 25;
            p.x = Math.random() * width;
          }
          const glow = p.alpha * (0.78 + 0.22 * Math.sin(p.phase * 1.4));
          const rad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.size * 2.2);
          rad.addColorStop(0, `rgba(254, 243, 199, ${glow})`);
          rad.addColorStop(0.45, `rgba(${p.hue}, ${glow * 0.75})`);
          rad.addColorStop(1, "rgba(249, 115, 22, 0)");
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (activeUniverse === "arcade") {
          p.x += p.vx;
          if (p.x < -6) {
            p.x = width + 6;
            p.y = Math.random() * height;
          }
          const twinkle = Math.sin(p.phase) > -0.6 ? p.alpha : p.alpha * 0.3;
          ctx.fillStyle = `rgba(${p.hue}, ${twinkle})`;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        } else {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;
          const twinkle = p.alpha * (0.55 + 0.45 * Math.sin(p.phase));
          ctx.fillStyle = `rgba(${p.hue}, ${twinkle})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (activeUniverse === "astral") {
        if (tick % 85 === 0 && shootingStars.length < 2) {
          shootingStars.push({
            x: width * (0.2 + Math.random() * 0.7),
            y: height * (0.05 + Math.random() * 0.35),
            vx: -7.5 - Math.random() * 3.5,
            vy: 3.4 + Math.random() * 2.2,
            life: 0,
            maxLife: 28,
          });
        }
        for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
          const s = shootingStars[i]!;
          s.x += s.vx;
          s.y += s.vy;
          s.life += 1;
          const fade = 1 - s.life / s.maxLife;
          if (fade <= 0) {
            shootingStars.splice(i, 1);
            continue;
          }
          const grad = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 5, s.y - s.vy * 5);
          grad.addColorStop(0, `rgba(254, 243, 199, ${fade * 0.9})`);
          grad.addColorStop(1, "rgba(196, 181, 253, 0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 5, s.y - s.vy * 5);
          ctx.stroke();
        }

        for (let i = cursorSparks.length - 1; i >= 0; i -= 1) {
          const sp = cursorSparks[i]!;
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.life += 1;
          const fade = 1 - sp.life / sp.maxLife;
          if (fade <= 0) {
            cursorSparks.splice(i, 1);
            continue;
          }
          ctx.fillStyle = `rgba(253, 230, 138, ${fade * 0.75})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.8 * fade + 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      if (activeUniverse === "astral") {
        window.removeEventListener("mousemove", onMouseMove);
      }
    };
  }, [activeUniverse, preferences.reducedMotion]);

  if (!activeUniverse) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="universe-atmosphere-canvas"
      data-universe={activeUniverse}
      className="pointer-events-none fixed inset-0 z-[15]"
    />
  );
}
