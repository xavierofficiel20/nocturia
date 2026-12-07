import { Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="relative z-20 mx-auto mt-24 max-w-[1400px] px-5 pb-8 sm:px-10">
      <div className="nx-rule mb-8" />
      <div className="flex flex-col gap-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between lg:gap-6">
        <div className="flex items-center gap-4">
          <Logo />
          <span className="hidden h-5 w-px bg-line sm:block" />
          <span className="nx-num">Données AniList · © {new Date().getFullYear()} Nocturia</span>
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
      </div>
    </footer>
  );
}
