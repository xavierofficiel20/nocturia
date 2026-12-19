import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Mail, ShieldAlert } from "lucide-react";
import { GeminiLogoMark } from "./GeminiThemeVisuals";
import { Logo } from "./Logo";
import {
  FOOTER_GEMINI_SECRET_ID,
  unlockGeminiThemeSecret,
  unlockSecretBadge,
} from "@/lib/nocturia-extras";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";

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

      {revealed ? (
        <span className="nx-gemini-reveal inline-flex items-center gap-2.5 pl-3.5 whitespace-nowrap">
          <span
            aria-hidden="true"
            className="h-4 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent"
          />
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center">
              <GeminiLogoMark />
            </span>
            <span
              className="nx-gemini-text-shimmer bg-clip-text font-sans text-[15px] font-semibold tracking-[-0.02em] text-transparent"
              style={{
                backgroundImage: "linear-gradient(90deg, #8AB4F8 0%, #C58AF9 50%, #F28B82 100%)",
                backgroundSize: "200% 100%",
              }}
            >
              Gemini
            </span>
          </span>
        </span>
      ) : null}
    </button>
  );
}

const DISCOVER_LINKS: Array<{
  to: "/" | "/catalogue";
  search?: { sort: string };
  label: string;
}> = [
  { to: "/", label: "Accueil" },
  { to: "/catalogue", label: "Catalogue" },
  { to: "/catalogue", search: { sort: "TRENDING_DESC" }, label: "En saison" },
  { to: "/catalogue", search: { sort: "SCORE_DESC" }, label: "Mieux classés" },
];

const SPACE_LINKS = [
  { to: "/ma-liste" as const, label: "Ma Liste" },
  { to: "/profil" as const, label: "Mon profil" },
  { to: "/parametres" as const, label: "Paramètres" },
];

export function Footer() {
  const year = new Date().getUTCFullYear();
  const { siteConfig } = useSiteConfig();
  const rawStatusNote = siteConfig.footerStatusNote?.trim();
  const footerNote =
    rawStatusNote && rawStatusNote !== "Projet indépendant, gratuit et sans publicité intrusive."
      ? rawStatusNote
      : "Espace communautaire indépendant · Aucune vidéo hébergée";

  return (
    <footer
      data-testid="site-footer"
      className="relative z-20 mt-20 overflow-hidden bg-background pb-24 pt-14 lg:mt-24 lg:pb-12 lg:pt-16"
    >
      <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,0.65fr))] lg:gap-12">
          {/* Identité Nocturia */}
          <div className="col-span-2 max-w-md sm:col-span-3 lg:col-span-1">
            <FooterBrandGeminiLockup />
            <p className="mt-4 text-sm leading-relaxed text-white/80 drop-shadow-[0_1px_8px_rgba(0,0,0,0.5)]">
              Ton espace Nocturia pour découvrir des animés, suivre tes sorties de saison et
              organiser ta liste dans une ambiance pensée pour la nuit.
            </p>
          </div>

          {/* Colonne 1 : Découvrir */}
          <div>
            <h2
              className="text-xs font-semibold tracking-[0.06em] text-white"
              style={{ textShadow: "0 1px 10px rgba(0,0,0,0.55)" }}
            >
              Découvrir
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {DISCOVER_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    {...(item.search ? { search: item.search } : {})}
                    className="inline-block text-white/75 transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Colonne 2 : Espace */}
          <div>
            <h2
              className="text-xs font-semibold tracking-[0.06em] text-white"
              style={{ textShadow: "0 1px 10px rgba(0,0,0,0.55)" }}
            >
              Espace
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {SPACE_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-block text-white/75 transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Colonne 3 : Informations & contact */}
          <div className="col-span-2 sm:col-span-1">
            <h2
              className="text-xs font-semibold tracking-[0.06em] text-white"
              style={{ textShadow: "0 1px 10px rgba(0,0,0,0.55)" }}
            >
              Informations
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/mentions-legales"
                  className="inline-block text-white/75 transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  Mentions légales
                </Link>
              </li>
              <li>
                <Link
                  to="/cgu"
                  className="inline-block text-white/75 transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  Conditions d&apos;utilisation
                </Link>
              </li>
              <li>
                <a
                  href="mailto:nocturia.contact.professionel@gmail.com"
                  className="inline-flex items-center gap-1.5 text-white/75 transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>Nous contacter</span>
                </a>
              </li>
              <li>
                <a
                  href="mailto:nocturia.contact.professionel@gmail.com?subject=Signalement%20DMCA%20Nocturia"
                  className="inline-flex items-center gap-1.5 text-white/75 transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Signaler un contenu</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Barre légale inférieure */}
        <div className="mt-10 flex flex-col gap-2 border-t border-white/[0.08] pr-14 pt-6 text-[11px] text-white/60 sm:mt-12 sm:flex-row sm:items-center sm:justify-between sm:text-xs">
          <p className="font-mono tabular-nums">© {year} Nocturia</p>
          <p>{footerNote}</p>
        </div>
      </div>
    </footer>
  );
}
