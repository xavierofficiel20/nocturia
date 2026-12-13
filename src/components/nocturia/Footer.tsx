import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Copy, Mail, RefreshCw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { CINEMA_EASE } from "./CinemaMotion";
import { GeminiLogoMark } from "./GeminiThemeVisuals";
import { Logo } from "./Logo";
import {
  ANIME_QUOTES,
  FOOTER_GEMINI_SECRET_ID,
  hasUnlockedEclipseTheme,
  hasUnlockedGeminiTheme,
  hasUnlockedUniverseTheme,
  unlockGeminiThemeSecret,
  unlockSecretBadge,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import {
  FOOTER_KAZE_TARGET_CLICKS,
  FOOTER_KAZE_WINDOW_MS,
  advanceLogoClickWindow,
  dispatchEasterEggTrigger,
  getNightOwlQuote,
  isNightOwlWindow,
} from "@/lib/easter-eggs";
import { THEMES, UNIVERSE_THEMES_META, useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

function FooterBrandGeminiLockup() {
  const { setTheme, setGeminiGlow } = useThemePreferences();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const revealed = hovered || focused || pinned;

  const handleDiscoverHover = () => {
    unlockSecretBadge(FOOTER_GEMINI_SECRET_ID);
  };

  const handleClickGemini = () => {
    const newlyUnlocked = unlockGeminiThemeSecret();
    if (newlyUnlocked) {
      setTheme("gemini");
      setGeminiGlow(true);
      setPinned(true);
      return;
    }
    setPinned((prev) => !prev);
  };

  return (
    <button
      type="button"
      onMouseEnter={() => {
        setHovered(true);
        handleDiscoverHover();
      }}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => {
        setFocused(true);
        handleDiscoverHover();
      }}
      onBlur={() => setFocused(false)}
      onClick={handleClickGemini}
      aria-expanded={revealed}
      aria-label="Nocturia — Propulsé avec Gemini"
      data-revealed={revealed ? "true" : "false"}
      className="relative inline-flex cursor-pointer items-center rounded-xl py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
    >
      <Logo />

      <AnimatePresence initial={false}>
        {revealed ? (
          <motion.span
            key="gemini-reveal"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.34, ease: CINEMA_EASE }}
            className="inline-flex items-center gap-2.5 pl-3.5 whitespace-nowrap"
          >
            <span
              aria-hidden="true"
              className="h-4 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent"
            />
            <span className="inline-flex items-center gap-1.5">
              <motion.span
                initial={{ opacity: 0, scale: 0.45, rotate: -90 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.6, rotate: 45 }}
                transition={{ duration: 0.42, ease: CINEMA_EASE }}
                className="inline-flex items-center justify-center"
              >
                <GeminiLogoMark />
              </motion.span>
              <motion.span
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                transition={{ duration: 0.32, delay: 0.05, ease: CINEMA_EASE }}
                className="nx-gemini-text-shimmer bg-clip-text font-sans text-[16px] font-semibold tracking-[-0.02em] text-transparent"
                style={{
                  backgroundImage: "linear-gradient(90deg, #8AB4F8 0%, #C58AF9 50%, #F28B82 100%)",
                  backgroundSize: "200% 100%",
                }}
              >
                Gemini
              </motion.span>
            </span>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </button>
  );
}

export function Footer() {
  const year = new Date().getUTCFullYear();
  const { preferences, setTheme } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const extras = useNocturiaExtras();
  const geminiUnlocked = hasUnlockedGeminiTheme(extras);
  const eclipseUnlocked = hasUnlockedEclipseTheme(extras);
  const unlockedUniverses = UNIVERSE_THEMES_META.filter((u) =>
    hasUnlockedUniverseTheme(extras, u.id),
  );
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [nightOwlMode, setNightOwlMode] = useState(false);
  const [hasCycledQuote, setHasCycledQuote] = useState(false);
  const [copied, setCopied] = useState(false);
  const quoteClicksRef = useRef<number[]>([]);

  useEffect(() => {
    const now = new Date();
    setQuoteIndex(now.getDate() % ANIME_QUOTES.length);
    setNightOwlMode(isNightOwlWindow(now));
  }, []);

  const quote =
    nightOwlMode && !hasCycledQuote
      ? getNightOwlQuote()
      : ANIME_QUOTES[quoteIndex % ANIME_QUOTES.length]!;

  const handleQuoteSecretClick = () => {
    const res = advanceLogoClickWindow(
      quoteClicksRef.current,
      Date.now(),
      FOOTER_KAZE_WINDOW_MS,
      FOOTER_KAZE_TARGET_CLICKS,
    );
    quoteClicksRef.current = res.nextTimestamps;
    if (res.triggered) {
      dispatchEasterEggTrigger("kaze", "footer-quote");
    }
  };

  const handleCopyQuote = async () => {
    try {
      await navigator.clipboard.writeText(`« ${quote.text} » — ${quote.author} (${quote.anime})`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <footer className="relative z-20 mt-20 border-t border-white/[0.08] bg-[#070709] pb-28 pt-12 lg:mt-28 lg:pb-14 lg:pt-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* Bandeau Citation discrète */}
        {preferences.showFooterQuotes ? (
          <div className="mb-10 flex flex-col justify-between gap-3 rounded-3xl border border-white/[0.07] bg-white/[0.02] px-5 py-4 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={handleQuoteSecretClick}
              aria-label="Citation animée du jour"
              className="min-w-0 cursor-pointer text-left focus-visible:outline-none"
            >
              <p className="font-serif text-sm italic text-foreground/90 sm:text-base">
                « {quote.text} »
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                — {quote.author}, <span className="text-foreground/70">{quote.anime}</span>
              </p>
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setHasCycledQuote(true);
                  setQuoteIndex((i) => (i + 1) % ANIME_QUOTES.length);
                }}
                aria-label="Citation suivante"
                className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-muted-foreground transition-colors hover:text-foreground"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleCopyQuote()}
                aria-label="Copier la citation"
                className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-muted-foreground transition-colors hover:text-foreground"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        ) : null}

        {/* Desktop Editorial Colophon */}
        <div className="hidden grid-cols-[1.4fr_1fr_1fr] gap-12 lg:grid">
          <div>
            <FooterBrandGeminiLockup />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Salle de projection dédiée à l'animation japonaise — tendances, calendrier de saison,
              mini-jeux et suivi personnel.
            </p>
            <div className="mt-5 flex items-center gap-2" aria-label="Couleur du thème rapide">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={t.label}
                  aria-label={`Thème ${t.label}`}
                  onClick={() => setTheme(t.id)}
                  className={cn(
                    "h-5 w-5 rounded-full transition-transform hover:scale-115",
                    preferences.theme === t.id &&
                      "ring-2 ring-white ring-offset-2 ring-offset-[#070709]",
                  )}
                  style={{ backgroundColor: t.hex }}
                />
              ))}
              {geminiUnlocked ? (
                <button
                  type="button"
                  title="Thème spécial Gemini"
                  aria-label="Thème Gemini"
                  onClick={() => setTheme("gemini")}
                  className={cn(
                    "h-5 w-5 rounded-full transition-transform hover:scale-115",
                    preferences.theme === "gemini" &&
                      "ring-2 ring-white ring-offset-2 ring-offset-[#070709]",
                  )}
                  style={{
                    background: "linear-gradient(135deg, #4285F4 0%, #9B72CB 50%, #D96570 100%)",
                  }}
                />
              ) : null}
              {eclipseUnlocked ? (
                <button
                  type="button"
                  title="Thème secret Lune de Sang"
                  aria-label="Thème Lune de Sang"
                  onClick={() => setTheme("eclipse")}
                  className={cn(
                    "h-5 w-5 rounded-full transition-transform hover:scale-115",
                    preferences.theme === "eclipse" &&
                      "ring-2 ring-red-300 ring-offset-2 ring-offset-[#070709]",
                  )}
                  style={{
                    background: "linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #f97316 100%)",
                  }}
                />
              ) : null}
              {unlockedUniverses.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  title={`Univers Ultra Mythique · ${u.label}`}
                  aria-label={`Thème ${u.label}`}
                  onClick={() => setTheme(u.id)}
                  className={cn(
                    "h-5 w-5 rounded-full transition-transform hover:scale-115",
                    preferences.theme === u.id &&
                      "ring-2 ring-amber-300 ring-offset-2 ring-offset-[#070709]",
                  )}
                  style={{ background: u.swatchGradient }}
                />
              ))}
            </div>
            <p className="mt-6 font-mono text-xs text-muted-foreground/75 tabular-nums">
              Données AniList · © {year} Nocturia · v{siteConfig.changelogVersion}
            </p>
            {siteConfig.footerStatusNote ? (
              <p className="mt-1.5 text-[11px] text-muted-foreground/70">
                {siteConfig.footerStatusNote}
              </p>
            ) : null}
          </div>

          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
              Programme
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-foreground/80">
              <li>
                <Link to="/catalogue" className="transition-colors hover:text-foreground">
                  Catalogue complet
                </Link>
              </li>
              <li>
                <Link to="/saison" className="transition-colors hover:text-foreground">
                  Calendrier & Saison
                </Link>
              </li>
              <li>
                <Link to="/populaires" className="transition-colors hover:text-foreground">
                  Classement populaire
                </Link>
              </li>
              <li>
                <Link to="/jeux" className="transition-colors hover:text-foreground">
                  Arcade Mini-Jeux
                </Link>
              </li>
              <li>
                <Link
                  to="/outils"
                  search={{ tab: undefined }}
                  className="transition-colors hover:text-foreground"
                >
                  Atelier & Outils
                </Link>
              </li>
              <li>
                <Link to="/communaute" className="transition-colors hover:text-foreground">
                  Communauté & Actus
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
              Informations
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-foreground/80">
              <li>
                <Link to="/parametres" className="transition-colors hover:text-foreground">
                  Paramètres & thèmes
                </Link>
              </li>
              <li>
                <Link to="/mentions-legales" className="transition-colors hover:text-foreground">
                  Mentions légales
                </Link>
              </li>
              <li>
                <Link to="/cgu" className="transition-colors hover:text-foreground">
                  Conditions d'utilisation
                </Link>
              </li>
              <li>
                <a
                  href="mailto:nocturia.contact.professionel@gmail.com"
                  className="inline-flex items-center gap-2 transition-colors hover:text-foreground"
                >
                  <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                  Contact
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Mobile Compact Colophon */}
        <div className="flex flex-col items-center gap-4 text-center lg:hidden">
          <FooterBrandGeminiLockup />
          <div className="flex items-center gap-2" aria-label="Couleur du thème rapide">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-label={`Thème ${t.label}`}
                onClick={() => setTheme(t.id)}
                className={cn(
                  "h-5 w-5 rounded-full transition-transform active:scale-95",
                  preferences.theme === t.id &&
                    "ring-2 ring-white ring-offset-2 ring-offset-[#070709]",
                )}
                style={{ backgroundColor: t.hex }}
              />
            ))}
            {geminiUnlocked ? (
              <button
                type="button"
                aria-label="Thème Gemini"
                onClick={() => setTheme("gemini")}
                className={cn(
                  "h-5 w-5 rounded-full transition-transform active:scale-95",
                  preferences.theme === "gemini" &&
                    "ring-2 ring-white ring-offset-2 ring-offset-[#070709]",
                )}
                style={{
                  background: "linear-gradient(135deg, #4285F4 0%, #9B72CB 50%, #D96570 100%)",
                }}
              />
            ) : null}
            {eclipseUnlocked ? (
              <button
                type="button"
                aria-label="Thème Lune de Sang"
                onClick={() => setTheme("eclipse")}
                className={cn(
                  "h-5 w-5 rounded-full transition-transform active:scale-95",
                  preferences.theme === "eclipse" &&
                    "ring-2 ring-red-300 ring-offset-2 ring-offset-[#070709]",
                )}
                style={{
                  background: "linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #f97316 100%)",
                }}
              />
            ) : null}
            {unlockedUniverses.map((u) => (
              <button
                key={u.id}
                type="button"
                aria-label={`Thème ${u.label}`}
                onClick={() => setTheme(u.id)}
                className={cn(
                  "h-5 w-5 rounded-full transition-transform active:scale-95",
                  preferences.theme === u.id &&
                    "ring-2 ring-amber-300 ring-offset-2 ring-offset-[#070709]",
                )}
                style={{ background: u.swatchGradient }}
              />
            ))}
          </div>
          <nav
            aria-label="Liens rapides"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground"
          >
            <Link to="/jeux" className="py-1 transition-colors hover:text-foreground">
              Mini-Jeux
            </Link>
            <Link
              to="/outils"
              search={{ tab: undefined }}
              className="py-1 transition-colors hover:text-foreground"
            >
              Outils
            </Link>
            <Link to="/communaute" className="py-1 transition-colors hover:text-foreground">
              Communauté
            </Link>
            <Link to="/mentions-legales" className="py-1 transition-colors hover:text-foreground">
              Mentions légales
            </Link>
            <Link to="/cgu" className="py-1 transition-colors hover:text-foreground">
              CGU
            </Link>
            <a
              href="mailto:nocturia.contact.professionel@gmail.com"
              className="py-1 transition-colors hover:text-foreground"
            >
              Contact
            </a>
          </nav>
          <p className="font-mono text-[11px] text-muted-foreground/70 tabular-nums">
            Données AniList · © {year} Nocturia
          </p>
        </div>
      </div>
    </footer>
  );
}
