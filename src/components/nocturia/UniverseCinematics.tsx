import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import confetti from "canvas-confetti";
import { Sparkles, X } from "lucide-react";
import { CINEMA_EASE } from "./CinemaMotion";
import type { UniverseThemeId } from "@/lib/easter-eggs";

interface UniverseSceneSpec {
  id: UniverseThemeId;
  eyebrow: string;
  title: string;
  subtitle: string;
  badgeTitle: string;
  backdrop: string;
  accentHex: string;
  secondaryHex: string;
  confettiColors: string[];
  confettiShapes?: ("square" | "circle")[];
  titleColor: string;
  subtitleColor: string;
}

const UNIVERSE_SCENES: Record<UniverseThemeId, UniverseSceneSpec> = {
  neotokyo: {
    id: "neotokyo",
    eyebrow: "Liaison Neurale · Palette Cyan & Néon",
    title: "Neo-Tokyo 2088",
    subtitle: "Thème de couleurs cyan électrique & cramoisi appliqué sur Nocturia",
    badgeTitle: "Fantôme de Neo-Tokyo",
    backdrop: "radial-gradient(circle at 50% 42%, #083344 0%, #040710 68%, #02040a 100%)",
    accentHex: "#22d3ee",
    secondaryHex: "#f43f5e",
    confettiColors: ["#22d3ee", "#38bdf8", "#f43f5e", "#e0f2fe"],
    titleColor: "#ecfeff",
    subtitleColor: "rgba(207, 250, 254, 0.85)",
  },
  kaze: {
    id: "kaze",
    eyebrow: "Palette Claire · Brise & Papier Crème",
    title: "Carnet Aquarelle",
    subtitle: "Thème de couleurs clair papier crème & vert forêt appliqué sur Nocturia",
    badgeTitle: "Voyageur du Vent",
    backdrop: "radial-gradient(circle at 50% 35%, #234738 0%, #152b22 55%, #0c1914 100%)",
    accentHex: "#fde68a",
    secondaryHex: "#86efac",
    confettiColors: ["#fde68a", "#86efac", "#38bdf8", "#fffdf7"],
    titleColor: "#fffbeb",
    subtitleColor: "rgba(254, 243, 199, 0.86)",
  },
  torii: {
    id: "torii",
    eyebrow: "Portail Ancien · Or & Vermillon",
    title: "Sanctuaire du Torii",
    subtitle: "Thème de couleurs encre obsidienne, or et vermillon appliqué sur Nocturia",
    badgeTitle: "Gardien du Torii",
    backdrop: "radial-gradient(circle at 50% 45%, #5c1216 0%, #140608 62%, #060304 100%)",
    accentHex: "#eab308",
    secondaryHex: "#ef4444",
    confettiColors: ["#eab308", "#facc15", "#dc2626", "#fef08a"],
    titleColor: "#fffbeb",
    subtitleColor: "rgba(254, 243, 199, 0.86)",
  },
  arcade: {
    id: "arcade",
    eyebrow: "Séquence CRT · 1996",
    title: "Arcade 16-Bit",
    subtitle: "Thème de couleurs indigo, or et magenta rétro appliqué sur Nocturia",
    badgeTitle: "Légende 16-Bit",
    backdrop: "radial-gradient(circle at 50% 50%, #1e1b4b 0%, #0c0b22 68%, #050412 100%)",
    accentHex: "#facc15",
    secondaryHex: "#e879f9",
    confettiColors: ["#facc15", "#e879f9", "#38bdf8", "#4ade80"],
    confettiShapes: ["square"],
    titleColor: "#fef08a",
    subtitleColor: "rgba(224, 231, 255, 0.88)",
  },
  astral: {
    id: "astral",
    eyebrow: "Méta-Secret · 5 Mystères Révélés",
    title: "L'Éveil Astral",
    subtitle: "Thème de couleurs nuit stellaire, lavande et or appliqué sur Nocturia",
    badgeTitle: "Architecte de la Nuit",
    backdrop: "radial-gradient(circle at 50% 45%, #262266 0%, #07071a 62%, #03030c 100%)",
    accentHex: "#fde68a",
    secondaryHex: "#c4b5fd",
    confettiColors: ["#c4b5fd", "#fde68a", "#818cf8", "#f0abfc"],
    titleColor: "#f5f3ff",
    subtitleColor: "rgba(237, 233, 254, 0.88)",
  },
};

const KATAKANA_GLYPHS =
  "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン01";

/**
 * Pure procedural HTML5 Canvas renderer for each of the 5 Easter Egg reveal scenes.
 * Zero raster/AI images: draws real-time vector geometry, physics particles,
 * katakana matrix rain + perspective grid, CRT 3D starfield warp, and constellation graphs.
 */
function UniverseProceduralCanvas({ universe }: { universe: UniverseThemeId }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    const startTime = performance.now();

    // Scene-specific procedural state
    const colSize = 24;
    const neoCols = Math.ceil(width / colSize);
    const neoRows = Math.max(14, Math.floor(height / colSize));
    const neoDrops = Array.from({ length: neoCols }, (_, i) => ({
      y: ((i * 73) % (neoRows + 6)) - 4,
      speed: 0.28 + ((i * 17) % 10) * 0.045,
      crimson: i % 9 === 0,
    }));

    const kazePetals = Array.from({ length: 44 }, (_, i) => ({
      x: ((i * 97) % 100) * 0.01 * width,
      y: ((i * 53) % 100) * 0.01 * height,
      vx: 1.4 + (i % 5) * 0.55,
      vy: -0.25 + (i % 4) * 0.22,
      size: 4 + (i % 5) * 2.2,
      phase: i * 0.65,
      hue: i % 3 === 0 ? "#fde68a" : i % 3 === 1 ? "#86efac" : "#7dd3fc",
    }));

    const toriiEmbers = Array.from({ length: 64 }, (_, i) => ({
      x: ((i * 61) % 100) * 0.01 * width,
      y: height * (0.35 + ((i * 37) % 70) * 0.01),
      vy: 0.7 + (i % 6) * 0.34,
      swayAmp: 0.35 + (i % 4) * 0.25,
      phase: i * 0.9,
      radius: 1.6 + (i % 4) * 1.15,
      gold: i % 3 !== 0,
    }));

    const arcadeStars = Array.from({ length: 120 }, (_, i) => {
      const angle = (i * 137.508 * Math.PI) / 180;
      return {
        x: Math.cos(angle) * (0.08 + ((i * 19) % 100) * 0.009),
        y: Math.sin(angle) * (0.08 + ((i * 29) % 100) * 0.009),
        z: 0.15 + ((i * 41) % 100) * 0.0085,
        color:
          i % 4 === 0 ? "#facc15" : i % 4 === 1 ? "#e879f9" : i % 4 === 2 ? "#38bdf8" : "#f8fafc",
      };
    });

    const astralNodes = Array.from({ length: 58 }, (_, i) => ({
      x: ((i * 79) % 100) * 0.01 * width,
      y: ((i * 43) % 100) * 0.01 * height,
      vx: (((i * 23) % 11) - 5) * 0.09,
      vy: (((i * 31) % 11) - 5) * 0.09,
      r: 1.2 + (i % 4) * 0.65,
      gold: i % 5 === 0,
      phase: i * 0.7,
    }));

    const renderFrame = (now: number) => {
      const t = (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, height);

      if (universe === "neotokyo") {
        // 1) Perspective cyber horizon wireframe moving forward
        const horizonY = height * 0.64;
        ctx.save();
        ctx.strokeStyle = "rgba(34, 211, 238, 0.22)";
        ctx.lineWidth = 1;
        for (let i = -10; i <= 10; i += 1) {
          const topX = width * 0.5 + i * 34;
          const botX = width * 0.5 + i * 165;
          ctx.beginPath();
          ctx.moveTo(topX, horizonY);
          ctx.lineTo(botX, height + 20);
          ctx.stroke();
        }
        const gridSpeed = prefersReduced ? 0 : (t * 0.85) % 1;
        for (let row = 0; row < 10; row += 1) {
          const p = (row + gridSpeed) / 10;
          const y = horizonY + p * p * (height - horizonY + 12);
          ctx.strokeStyle = `rgba(34, 211, 238, ${(0.08 + p * 0.28).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
        // Horizon glow seam
        const seamGrad = ctx.createLinearGradient(0, horizonY - 2, 0, horizonY + 2);
        seamGrad.addColorStop(0, "rgba(244, 63, 94, 0)");
        seamGrad.addColorStop(0.5, "rgba(244, 63, 94, 0.55)");
        seamGrad.addColorStop(1, "rgba(34, 211, 238, 0)");
        ctx.fillStyle = seamGrad;
        ctx.fillRect(0, horizonY - 2, width, 4);
        ctx.restore();

        // 2) Katakana & binary rain streams
        ctx.save();
        ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "center";
        for (let i = 0; i < neoDrops.length; i += 1) {
          const drop = neoDrops[i]!;
          const x = i * colSize + colSize * 0.5;
          const headY = drop.y * colSize;
          for (let trail = 0; trail < 6; trail += 1) {
            const ty = headY - trail * colSize;
            if (ty < -colSize || ty > height + colSize) continue;
            const alpha = (1 - trail / 6) * (trail === 0 ? 0.85 : 0.32);
            const glyphIndex = (Math.floor(t * 9) + i * 7 + trail * 3) % KATAKANA_GLYPHS.length;
            ctx.fillStyle = drop.crimson
              ? `rgba(244, 63, 94, ${alpha.toFixed(2)})`
              : `rgba(34, 211, 238, ${alpha.toFixed(2)})`;
            ctx.fillText(KATAKANA_GLYPHS[glyphIndex] ?? "0", x, ty);
          }
          if (!prefersReduced) {
            drop.y += drop.speed;
            if (headY - 6 * colSize > height) {
              drop.y = -2 - (i % 6);
            }
          }
        }
        ctx.restore();
      } else if (universe === "kaze") {
        // Flowing harmonic wind ribbons + gentle floating botanical petals
        ctx.save();
        for (let r = 0; r < 5; r += 1) {
          const baseY = height * (0.2 + r * 0.16);
          ctx.beginPath();
          for (let x = -40; x <= width + 40; x += 28) {
            const wave =
              Math.sin(x * 0.0045 + t * (1.2 + r * 0.18) + r * 1.4) * (24 + r * 6) +
              Math.cos(x * 0.009 - t * 0.9 + r) * 10;
            if (x === -40) ctx.moveTo(x, baseY + wave);
            else ctx.lineTo(x, baseY + wave);
          }
          ctx.strokeStyle = r % 2 === 0 ? "rgba(253, 230, 138, 0.22)" : "rgba(134, 239, 172, 0.2)";
          ctx.lineWidth = 1.6 + (r % 2) * 0.8;
          ctx.stroke();
        }

        for (const p of kazePetals) {
          if (!prefersReduced) {
            p.x += p.vx;
            p.y += p.vy + Math.sin(t * 2.2 + p.phase) * 0.55;
            if (p.x > width + 30) {
              p.x = -30;
              p.y = (((p.y + height * 0.23) % height) + height) % height;
            }
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(t * 1.1 + p.phase);
          ctx.fillStyle = p.hue;
          ctx.globalAlpha = 0.55;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.48, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (universe === "torii") {
        // Rising golden & vermilion paper-lantern embers
        ctx.save();
        for (const e of toriiEmbers) {
          if (!prefersReduced) {
            e.y -= e.vy;
            e.x += Math.sin(t * 1.8 + e.phase) * e.swayAmp;
            if (e.y < -20) {
              e.y = height + 20;
              e.x = (((e.x + width * 0.17) % width) + width) % width;
            }
          }
          const pulse = 0.55 + Math.sin(t * 4.5 + e.phase) * 0.35;
          const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius * 4.2);
          if (e.gold) {
            grad.addColorStop(0, `rgba(254, 240, 138, ${pulse.toFixed(2)})`);
            grad.addColorStop(0.45, `rgba(234, 179, 8, ${(pulse * 0.45).toFixed(2)})`);
            grad.addColorStop(1, "rgba(234, 179, 8, 0)");
          } else {
            grad.addColorStop(0, `rgba(252, 165, 165, ${pulse.toFixed(2)})`);
            grad.addColorStop(0.45, `rgba(220, 38, 38, ${(pulse * 0.45).toFixed(2)})`);
            grad.addColorStop(1, "rgba(220, 38, 38, 0)");
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.radius * 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (universe === "arcade") {
        // High-speed 16-bit 3D pixel starfield warp
        const cx = width * 0.5;
        const cy = height * 0.5;
        ctx.save();
        for (const s of arcadeStars) {
          if (!prefersReduced) {
            s.z -= 0.018;
            if (s.z <= 0.05) {
              s.z = 1;
            }
          }
          const px = cx + (s.x / s.z) * (width * 0.55);
          const py = cy + (s.y / s.z) * (height * 0.55);
          const prevZ = Math.min(1, s.z + 0.055);
          const ppx = cx + (s.x / prevZ) * (width * 0.55);
          const ppy = cy + (s.y / prevZ) * (height * 0.55);

          if (px < -10 || px > width + 10 || py < -10 || py > height + 10) continue;
          const size = Math.max(2, Math.round((1 - s.z) * 5.5));
          ctx.strokeStyle = s.color;
          ctx.globalAlpha = Math.min(0.92, (1 - s.z) * 0.95);
          ctx.lineWidth = Math.max(1.2, size * 0.45);
          ctx.beginPath();
          ctx.moveTo(ppx, ppy);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.fillStyle = s.color;
          ctx.fillRect(Math.round(px - size / 2), Math.round(py - size / 2), size, size);
        }
        ctx.restore();
      } else if (universe === "astral") {
        // Dynamic constellation network + diagonal golden shooting stars
        const maxDist = Math.min(155, width * 0.14);
        ctx.save();
        for (const n of astralNodes) {
          if (!prefersReduced) {
            n.x += n.vx;
            n.y += n.vy;
            if (n.x < 0) n.x = width;
            if (n.x > width) n.x = 0;
            if (n.y < 0) n.y = height;
            if (n.y > height) n.y = 0;
          }
        }
        for (let i = 0; i < astralNodes.length; i += 1) {
          const a = astralNodes[i]!;
          for (let j = i + 1; j < astralNodes.length; j += 1) {
            const b = astralNodes[j]!;
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist < maxDist) {
              const alpha = (1 - dist / maxDist) * 0.34;
              ctx.strokeStyle = `rgba(196, 181, 253, ${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
        for (const n of astralNodes) {
          const twinkle = 0.55 + Math.sin(t * 3.2 + n.phase) * 0.42;
          ctx.fillStyle = n.gold
            ? `rgba(253, 230, 138, ${twinkle.toFixed(2)})`
            : `rgba(224, 231, 255, ${twinkle.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Periodic shooting star streaks
        if (!prefersReduced) {
          const streakPhase = (t * 0.65) % 1;
          const sx = width * (0.15 + streakPhase * 0.65);
          const sy = height * (0.12 + streakPhase * 0.36);
          const streakAlpha = Math.sin(streakPhase * Math.PI);
          const tailGrad = ctx.createLinearGradient(sx, sy, sx - 120, sy - 66);
          tailGrad.addColorStop(0, `rgba(253, 230, 138, ${(streakAlpha * 0.95).toFixed(2)})`);
          tailGrad.addColorStop(1, "rgba(196, 181, 253, 0)");
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 120, sy - 66);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [universe]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="universe-cinematic-canvas"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

/**
 * Pure vector SVG signature emblem animated with stroke pathLength for each Easter Egg.
 */
function UniverseVectorEmblem({ universe }: { universe: UniverseThemeId }) {
  if (universe === "torii") {
    // Live-drawn SVG Blueprint Torii Gate
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 280 220"
        className="pointer-events-none mx-auto mb-5 h-32 w-40 sm:h-40 sm:w-52"
        fill="none"
      >
        {/* Top curved kasagi lintel */}
        <motion.path
          d="M24 44 Q140 66 256 44"
          stroke="#ef4444"
          strokeWidth="9"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0.3 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.75, ease: CINEMA_EASE }}
        />
        <motion.path
          d="M36 58 Q140 74 244 58"
          stroke="#eab308"
          strokeWidth="3"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, delay: 0.15, ease: CINEMA_EASE }}
        />
        {/* Nuki crossbeam */}
        <motion.path
          d="M52 94 L228 94"
          stroke="#ef4444"
          strokeWidth="6"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: 0.25, ease: CINEMA_EASE }}
        />
        {/* Left & Right Pillars */}
        <motion.path
          d="M84 62 L76 204"
          stroke="#eab308"
          strokeWidth="7"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, delay: 0.3, ease: CINEMA_EASE }}
        />
        <motion.path
          d="M196 62 L204 204"
          stroke="#eab308"
          strokeWidth="7"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, delay: 0.3, ease: CINEMA_EASE }}
        />
        {/* Center plaque (gakuzuka) */}
        <motion.rect
          x="130"
          y="63"
          width="20"
          height="32"
          rx="2"
          stroke="#fef08a"
          strokeWidth="2.5"
          fill="rgba(220,38,38,0.45)"
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.55, ease: CINEMA_EASE }}
        />
      </svg>
    );
  }

  if (universe === "neotokyo") {
    // Precision Mecha Target Reticle SVG
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 220 220"
        className="pointer-events-none mx-auto mb-5 h-28 w-28 sm:h-36 sm:w-36"
        fill="none"
      >
        <motion.circle
          cx="110"
          cy="110"
          r="92"
          stroke="#22d3ee"
          strokeWidth="1.5"
          strokeDasharray="10 8"
          initial={{ rotate: -45, opacity: 0 }}
          animate={{ rotate: 45, opacity: 0.8 }}
          transition={{ duration: 2.8, ease: CINEMA_EASE }}
          style={{ transformOrigin: "110px 110px" }}
        />
        <motion.path
          d="M110 26 A84 84 0 0 1 194 110 M110 194 A84 84 0 0 1 26 110"
          stroke="#f43f5e"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.85, ease: CINEMA_EASE }}
        />
        <motion.polygon
          points="110,56 158,110 110,164 62,110"
          stroke="#22d3ee"
          strokeWidth="2"
          fill="rgba(34,211,238,0.08)"
          initial={{ pathLength: 0, scale: 0.8 }}
          animate={{ pathLength: 1, scale: 1 }}
          transition={{ duration: 0.75, delay: 0.15, ease: CINEMA_EASE }}
          style={{ transformOrigin: "110px 110px" }}
        />
        <motion.circle
          cx="110"
          cy="110"
          r="7"
          fill="#22d3ee"
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.35, 1] }}
          transition={{ duration: 0.45, delay: 0.45, ease: CINEMA_EASE }}
        />
      </svg>
    );
  }

  if (universe === "kaze") {
    // Organic Wind Gust & Horizon Sun Arc SVG
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 260 140"
        className="pointer-events-none mx-auto mb-5 h-24 w-44 sm:h-28 sm:w-56"
        fill="none"
      >
        <motion.path
          d="M24 72 C68 72 86 30 132 30 C160 30 176 48 164 68 C154 84 132 76 136 60"
          stroke="#fde68a"
          strokeWidth="3.2"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.95, ease: CINEMA_EASE }}
        />
        <motion.path
          d="M44 98 C98 98 136 62 192 62 C216 62 232 76 220 92 C210 105 190 98 196 86"
          stroke="#86efac"
          strokeWidth="2.8"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.0, delay: 0.18, ease: CINEMA_EASE }}
        />
        <motion.path
          d="M66 118 Q130 110 184 118"
          stroke="#7dd3fc"
          strokeWidth="2"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.75, delay: 0.32, ease: CINEMA_EASE }}
        />
      </svg>
    );
  }

  if (universe === "arcade") {
    // Crisp 16-Bit Pixel Crown / Cartridge Star Emblem SVG
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="pointer-events-none mx-auto mb-5 h-24 w-24 sm:h-28 sm:w-28"
        shapeRendering="crispEdges"
      >
        <motion.g
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: [0.4, 1.12, 1], opacity: 1 }}
          transition={{ duration: 0.65, delay: 0.25, ease: CINEMA_EASE }}
          style={{ transformOrigin: "60px 60px" }}
        >
          {/* Pixelated 8-point star crest */}
          <rect x="52" y="12" width="16" height="16" fill="#facc15" />
          <rect x="52" y="92" width="16" height="16" fill="#facc15" />
          <rect x="12" y="52" width="16" height="16" fill="#facc15" />
          <rect x="92" y="52" width="16" height="16" fill="#facc15" />
          <rect x="36" y="28" width="48" height="64" fill="#e879f9" />
          <rect x="28" y="36" width="64" height="48" fill="#e879f9" />
          <rect x="44" y="36" width="32" height="48" fill="#facc15" />
          <rect x="36" y="44" width="48" height="32" fill="#facc15" />
          <rect x="52" y="52" width="16" height="16" fill="#fef9c3" />
        </motion.g>
      </svg>
    );
  }

  // Astral: Rotating Celestial Astrolabe & Crescent Moon SVG
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 240"
      className="pointer-events-none mx-auto mb-5 h-32 w-32 sm:h-40 sm:w-40"
      fill="none"
    >
      <motion.circle
        cx="120"
        cy="120"
        r="104"
        stroke="#fde68a"
        strokeOpacity="0.65"
        strokeWidth="1.2"
        strokeDasharray="5 9"
        initial={{ rotate: -24, opacity: 0 }}
        animate={{ rotate: 30, opacity: 1 }}
        transition={{ duration: 2.9, ease: CINEMA_EASE }}
        style={{ transformOrigin: "120px 120px" }}
      />
      <motion.circle
        cx="120"
        cy="120"
        r="82"
        stroke="#c4b5fd"
        strokeOpacity="0.8"
        strokeWidth="1.4"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: CINEMA_EASE }}
      />
      <motion.path
        d="M136 74 A46 46 0 1 0 166 146 A36 36 0 1 1 136 74 Z"
        stroke="#fde68a"
        strokeWidth="2.4"
        fill="rgba(253, 230, 138, 0.14)"
        initial={{ pathLength: 0, scale: 0.85 }}
        animate={{ pathLength: 1, scale: 1 }}
        transition={{ duration: 0.95, delay: 0.2, ease: CINEMA_EASE }}
        style={{ transformOrigin: "120px 120px" }}
      />
      <motion.path
        d="M120 12 L120 30 M120 210 L120 228 M12 120 L30 120 M210 120 L228 120"
        stroke="#c4b5fd"
        strokeWidth="1.5"
        strokeLinecap="round"
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.85 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      />
    </svg>
  );
}

export function UniverseCinematicOverlay({
  universe,
  newlyUnlocked,
  onDismiss,
}: {
  universe: UniverseThemeId;
  newlyUnlocked: boolean;
  onDismiss: () => void;
}) {
  const spec = UNIVERSE_SCENES[universe];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  // Tasteful canvas-confetti burst synced with reveal climax
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const timer = window.setTimeout(() => {
      try {
        void confetti({
          particleCount: universe === "arcade" ? 48 : 38,
          spread: 74,
          startVelocity: 34,
          scalar: universe === "arcade" ? 0.9 : 0.82,
          ticks: 130,
          origin: { x: 0.5, y: 0.52 },
          colors: spec.confettiColors,
          shapes: spec.confettiShapes,
          disableForReducedMotion: true,
        });
      } catch {
        // Ignore confetti errors in headless/restricted environments
      }
    }, 380);

    return () => window.clearTimeout(timer);
  }, [spec.confettiColors, spec.confettiShapes, universe]);

  const isArcade = universe === "arcade";

  return (
    <motion.div
      key={`universe-cinematic-${universe}`}
      data-testid="universe-cinematic-overlay"
      data-universe={universe}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.36, ease: CINEMA_EASE }}
      onClick={onDismiss}
      className="fixed inset-0 z-[108] flex cursor-pointer items-center justify-center overflow-hidden bg-black"
      style={{ background: spec.backdrop }}
      aria-live="polite"
    >
      {/* Authentic CRT Power-On Expand Frame for Arcade 16-Bit */}
      <motion.div
        initial={
          isArcade ? { scaleX: 0.05, scaleY: 0.008, opacity: 0.95 } : { scale: 1, opacity: 1 }
        }
        animate={
          isArcade
            ? { scaleX: [0.05, 1, 1], scaleY: [0.008, 0.015, 1], opacity: 1 }
            : { scale: 1, opacity: 1 }
        }
        transition={
          isArcade ? { duration: 0.62, times: [0, 0.38, 1], ease: CINEMA_EASE } : { duration: 0.3 }
        }
        className="relative flex h-full w-full items-center justify-center overflow-hidden"
      >
        {/* Live 60fps Procedural HTML5 Canvas Scene (ZERO AI photos) */}
        <UniverseProceduralCanvas universe={universe} />

        {/* Subtle Arcade CRT scanlines inside the reveal animation only */}
        {isArcade ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                "repeating-linear-gradient(to bottom, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 4px)",
            }}
          />
        ) : null}

        {/* Subtle Neo-Tokyo HUD corner brackets inside the reveal animation only */}
        {universe === "neotokyo" ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-6 border border-cyan-300/25 sm:inset-14"
          >
            <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-cyan-300" />
            <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-cyan-300" />
            <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-cyan-300" />
            <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-cyan-300" />
          </div>
        ) : null}

        {/* Cinematic letterbox bars */}
        <motion.div
          aria-hidden="true"
          initial={{ scaleY: 1.5 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.6, ease: CINEMA_EASE }}
          className="pointer-events-none absolute inset-x-0 top-0 h-9 origin-top bg-black/80 sm:h-11"
        />
        <motion.div
          aria-hidden="true"
          initial={{ scaleY: 1.5 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.6, ease: CINEMA_EASE }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-9 origin-bottom bg-black/80 sm:h-11"
        />

        {/* Skip button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Passer la cinématique"
          className="absolute right-5 top-12 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3 py-1.5 font-mono text-[11px] text-white/85 backdrop-blur-md transition-colors hover:bg-black/80 hover:text-white sm:right-8 sm:top-14"
        >
          <span>Passer</span>
          <X className="h-3.5 w-3.5" />
        </button>

        {/* Center Procedural Vector Emblem + Title Card */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.62, delay: isArcade ? 0.35 : 0.18, ease: CINEMA_EASE }}
          className="relative z-10 mx-4 max-w-2xl px-6 text-center"
        >
          <UniverseVectorEmblem universe={universe} />

          <p
            className="font-mono text-[11px] tracking-[0.26em] uppercase"
            style={{ color: spec.accentHex }}
          >
            {spec.eyebrow}
          </p>

          <h2
            className="mt-2.5 font-serif text-4xl font-semibold tracking-tight sm:text-6xl"
            style={{
              color: spec.titleColor,
              textShadow:
                universe === "neotokyo"
                  ? "-2px 0 0 rgba(244,63,94,0.65), 2px 0 0 rgba(34,211,238,0.65), 0 12px 36px rgba(0,0,0,0.85)"
                  : `0 0 36px ${spec.accentHex}55, 0 12px 36px rgba(0,0,0,0.85)`,
            }}
          >
            {spec.title}
          </h2>

          <p
            className="mx-auto mt-3 max-w-lg text-sm sm:text-base"
            style={{ color: spec.subtitleColor }}
          >
            {spec.subtitle}
          </p>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.68, ease: CINEMA_EASE }}
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/55 px-4 py-1.5 text-xs font-medium text-amber-200 backdrop-blur-md"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>
              {newlyUnlocked
                ? `Badge Ultra Mythique débloqué · ${spec.badgeTitle}`
                : `Palette Ultra Mythique · ${spec.badgeTitle}`}
            </span>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
