import { Link } from "@tanstack/react-router";
import { Mail, Snowflake } from "lucide-react";
import { Logo } from "./Logo";
import { useState, useEffect } from "react";

export function Footer() {
  const [christmas, setChristmas] = useState(false);

  useEffect(() => {
    setChristmas(document.documentElement.dataset["christmas"] === "1");
  }, []);

  return (
    <footer className="relative z-20 mx-auto mt-24 max-w-[1400px] px-5 pb-8 sm:px-10">
      <div className="glass flex flex-col gap-6 rounded-3xl px-5 py-6 text-xs text-muted-foreground sm:px-7 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <Logo />
          <span className="hidden h-5 w-px bg-line sm:block" />
          <span>Données fournies par AniList · © {new Date().getFullYear()} Nocturia</span>
        </div>
        <nav aria-label="Liens juridiques" className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link to="/mentions-legales" className="transition hover:text-foreground">
            Mentions légales
          </Link>
          <Link to="/cgu" className="transition hover:text-foreground">
            Conditions d'utilisation
          </Link>
          <a
            href="mailto:nocturia.contact.professionel@gmail.com"
            className="inline-flex items-center gap-2 transition hover:text-foreground"
          >
            <Mail className="h-3.5 w-3.5" /> Contact
          </a>
        </nav>
        {christmas && (
          <p className="text-xs text-amber-200 border-t border-amber-400/30 pt-4 mt-6">
            <Snowflake className="h-3.5 w-3.5 mr-1" /> Joyeuses fêtes de fin d'année de la part de
            toute l'équipe Nocturia 🎄
          </p>
        )}
      </div>
    </footer>
  );
}
