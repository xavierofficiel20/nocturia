import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Sparkles, X } from "lucide-react";
import { CINEMA_EASE } from "./CinemaMotion";
import type { UniverseThemeId } from "@/lib/easter-eggs";

import neotokyoArt from "@/assets/images/neotokyo_skyline_1797197806497.jpg";
import kazeArt from "@/assets/images/kaze_watercolor_1797197802512.jpg";
import toriiArt from "@/assets/images/torii_sanctuary_1797197806451.jpg";
import arcadeArt from "@/assets/images/arcade_cartridge_1797197806073.jpg";
import astralArt from "@/assets/images/astral_constellation_1797197806703.jpg";

interface UniverseSceneSpec {
  id: UniverseThemeId;
  eyebrow: string;
  title: string;
  subtitle: string;
  badgeTitle: string;
  artwork: string;
  alt: string;
  fallbackGradient: string;
  accentHex: string;
  scrimClass: string;
  titleClass: string;
}

const UNIVERSE_SCENES: Record<UniverseThemeId, UniverseSceneSpec> = {
  neotokyo: {
    id: "neotokyo",
    eyebrow: "Liaison Neurale · Secteur 09",
    title: "Neo-Tokyo 2088",
    subtitle: "Interface cockpit Mecha & pluie néon activées sur Nocturia",
    badgeTitle: "Fantôme de Neo-Tokyo",
    artwork: neotokyoArt,
    alt: "Panorama nocturne de Neo-Tokyo 2088 sous la pluie néon",
    fallbackGradient: "radial-gradient(circle at 50% 45%, #083344 0%, #040710 78%)",
    accentHex: "#22d3ee",
    scrimClass: "from-[#040710]/90 via-[#040710]/45 to-[#040710]/85",
    titleClass: "font-mono tracking-tight text-cyan-50",
  },
  kaze: {
    id: "kaze",
    eyebrow: "Édition Papier & Brise d'Été",
    title: "Carnet Aquarelle",
    subtitle: "Thème clair lumineux & souffle d'été activés sur tout le site",
    badgeTitle: "Voyageur du Vent",
    artwork: kazeArt,
    alt: "Ciel d'été peint à l'aquarelle au-dessus d'une prairie lumineuse",
    fallbackGradient: "linear-gradient(180deg, #38bdf8 0%, #fef3c7 60%, #86efac 100%)",
    accentHex: "#fde68a",
    scrimClass: "from-[#14201a]/78 via-[#14201a]/38 to-[#14201a]/72",
    titleClass: "font-serif italic text-amber-50",
  },
  torii: {
    id: "torii",
    eyebrow: "Portail Ancien · Or & Vermillon",
    title: "Sanctuaire du Torii",
    subtitle: "Encre obsidienne, feuille d'or et lanternes flottantes déployées",
    badgeTitle: "Gardien du Torii",
    artwork: toriiArt,
    alt: "Portail Torii vermillon et or entouré de lanternes flottantes au crépuscule",
    fallbackGradient: "radial-gradient(circle at 50% 45%, #450a0a 0%, #090507 80%)",
    accentHex: "#eab308",
    scrimClass: "from-[#090507]/88 via-[#090507]/40 to-[#090507]/85",
    titleClass: "font-serif text-amber-50",
  },
  arcade: {
    id: "arcade",
    eyebrow: "Cartouche Nocturia · 1996",
    title: "Arcade 16-Bit",
    subtitle: "PRESS START — Interface pixel rétro & ciel étoilé activés",
    badgeTitle: "Légende 16-Bit",
    artwork: arcadeArt,
    alt: "Paysage nocturne 16-bit en pixel art avec croissant de lune doré",
    fallbackGradient: "linear-gradient(180deg, #1e1b4b 0%, #312e81 55%, #0c0b22 100%)",
    accentHex: "#facc15",
    scrimClass: "from-[#0c0b22]/90 via-[#0c0b22]/45 to-[#0c0b22]/88",
    titleClass: "font-mono uppercase tracking-[0.06em] text-yellow-200",
  },
  astral: {
    id: "astral",
    eyebrow: "Méta-Secret · 5 Mystères Révélés",
    title: "L'Éveil Astral",
    subtitle: "L'observatoire céleste de Nocturia s'ouvre devant toi",
    badgeTitle: "Architecte de la Nuit",
    artwork: astralArt,
    alt: "Constellation astrale nocturne autour d'un croissant de lune doré",
    fallbackGradient: "radial-gradient(circle at 50% 45%, #312e81 0%, #050512 80%)",
    accentHex: "#fde68a",
    scrimClass: "from-[#050512]/88 via-[#050512]/38 to-[#050512]/86",
    titleClass: "font-serif text-violet-50",
  },
};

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
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <motion.div
      key={`universe-cinematic-${universe}`}
      data-testid="universe-cinematic-overlay"
      data-universe={universe}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.42, ease: CINEMA_EASE }}
      onClick={onDismiss}
      className="fixed inset-0 z-[108] flex cursor-pointer items-center justify-center overflow-hidden bg-black"
      style={{ background: spec.fallbackGradient }}
      aria-live="polite"
    >
      {/* Bespoke generated HD artwork with smooth anime opening Ken Burns motion */}
      {!imgFailed ? (
        <motion.img
          src={spec.artwork}
          alt={spec.alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          initial={{ scale: 1.14, opacity: 0.35 }}
          animate={{ scale: 1.02, opacity: 1 }}
          transition={{ duration: 3.0, ease: CINEMA_EASE }}
          className="absolute inset-0 h-full w-full object-cover"
          style={universe === "arcade" ? { imageRendering: "pixelated" } : undefined}
        />
      ) : null}

      {/* Measured contrast scrim so typography is always razor-sharp */}
      <div aria-hidden="true" className={`absolute inset-0 bg-gradient-to-b ${spec.scrimClass}`} />

      {/* Cinematic letterbox bars for authentic anime opening framing */}
      <motion.div
        aria-hidden="true"
        initial={{ scaleY: 1.6 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.7, ease: CINEMA_EASE }}
        className="pointer-events-none absolute inset-x-0 top-0 h-10 origin-top bg-black/85 sm:h-12"
      />
      <motion.div
        aria-hidden="true"
        initial={{ scaleY: 1.6 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.7, ease: CINEMA_EASE }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10 origin-bottom bg-black/85 sm:h-12"
      />

      {/* Subtle theme-specific geometric accent frame */}
      {universe === "neotokyo" ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 border border-cyan-300/30 sm:inset-14"
        >
          <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-cyan-300" />
          <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-cyan-300" />
          <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-cyan-300" />
          <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-cyan-300" />
        </div>
      ) : null}

      {universe === "astral" ? (
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 360 360"
          initial={{ opacity: 0, scale: 0.8, rotate: -18 }}
          animate={{ opacity: 0.45, scale: 1.05, rotate: 12 }}
          transition={{ duration: 3.0, ease: CINEMA_EASE }}
          className="pointer-events-none absolute h-[340px] w-[340px] sm:h-[420px] sm:w-[420px]"
          fill="none"
        >
          <circle
            cx="180"
            cy="180"
            r="164"
            stroke="#fde68a"
            strokeOpacity="0.6"
            strokeWidth="1"
            strokeDasharray="4 8"
          />
          <circle cx="180" cy="180" r="132" stroke="#c4b5fd" strokeOpacity="0.7" strokeWidth="1" />
        </motion.svg>
      ) : null}

      {/* Skip button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        aria-label="Passer la cinématique"
        className="absolute right-5 top-14 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3 py-1.5 font-mono text-[11px] text-white/85 backdrop-blur-md transition-colors hover:bg-black/80 hover:text-white sm:right-8 sm:top-16"
      >
        <span>Passer</span>
        <X className="h-3.5 w-3.5" />
      </button>

      {/* Center Editorial Opening Title Card */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, delay: 0.25, ease: CINEMA_EASE }}
        className="relative z-10 mx-4 max-w-2xl px-6 text-center"
      >
        <p
          className="font-mono text-[11px] tracking-[0.28em] uppercase"
          style={{ color: spec.accentHex }}
        >
          {spec.eyebrow}
        </p>

        <h2
          className={`mt-3 text-4xl font-semibold sm:text-6xl ${spec.titleClass}`}
          style={{ textShadow: "0 12px 42px rgba(0,0,0,0.85)" }}
        >
          {spec.title}
        </h2>

        <p className="mx-auto mt-3.5 max-w-lg text-sm text-white/90 sm:text-base">
          {spec.subtitle}
        </p>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.72, ease: CINEMA_EASE }}
          className="mt-6 inline-flex items-center gap-2 rounded-full border border-amber-300/55 bg-black/65 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-[0_12px_32px_-10px_rgba(250,204,21,0.55)] backdrop-blur-md"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <span>
            {newlyUnlocked
              ? `Badge Ultra Mythique débloqué · ${spec.badgeTitle}`
              : `Univers Ultra Mythique · ${spec.badgeTitle}`}
          </span>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
