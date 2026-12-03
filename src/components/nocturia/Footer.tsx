import { Link } from "@tanstack/react-router";
import { Mail, Snowflake, Gift } from "lucide-react";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import { ChristmasGiftModal } from "./ChristmasGiftModal";

export function Footer() {
  const [christmasMode, setChristmasMode] = useState("off");
  const [giftOpen, setGiftOpen] = useState(false);

  useEffect(() => {
    setChristmasMode(document.documentElement.dataset["christmas"] || "off");
  }, []);

  const isChristmas = christmasMode !== "off";

  return (
    <>
      <footer className="relative z-20 mx-auto mt-24 max-w-[1400px] px-5 pb-8 sm:px-10">
        <div
          className={cn(
            "glass flex flex-col gap-6 rounded-3xl px-5 py-6 text-xs text-muted-foreground sm:px-7 lg:flex-row lg:items-center lg:justify-between",
            "christmas-frost-border",
          )}
        >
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
          {isChristmas && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setGiftOpen(true)}
                aria-label="Cadeau surprise de Noël"
                className="christmas-gift glass grid h-8 w-8 place-items-center rounded-full transition hover:bg-amber-500/10 hover:text-amber-200 text-amber-300"
              >
                <Gift className="h-4 w-4" />
              </button>
              <p className="text-xs text-amber-200 border-t border-amber-400/30 pt-4 mt-2">
                <Snowflake className="h-3.5 w-3.5 mr-1" /> Joyeuses fêtes de fin d'année de la part
                de toute l'équipe Nocturia 🎄
              </p>
            </div>
          )}
        </div>
      </footer>
      {isChristmas && <ChristmasGiftModal open={giftOpen} setOpen={setGiftOpen} />}
    </>
  );
}
