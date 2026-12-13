import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark,
  Calendar,
  ChevronRight,
  Compass,
  Film,
  Flame,
  Gamepad2,
  Home,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Settings,
  Shuffle,
  User,
  Wrench,
  X,
} from "lucide-react";
import { CINEMA_EASE } from "./CinemaMotion";
import { pickSurpriseAnime } from "@/lib/surprise";
import { cn } from "@/lib/utils";

const PRIMARY_TABS = [
  { to: "/", label: "Salle", icon: Home, exact: true },
  { to: "/catalogue", label: "Explorer", icon: Compass, exact: false },
  { to: "/saison", label: "Saison", icon: Calendar, exact: false },
  { to: "/ia", label: "Conseil", icon: Film, exact: false },
] as const;

const MORE_PAGES = [
  {
    to: "/outils",
    label: "Atelier",
    desc: "Retrouver une scène, musiques, Tier List et roue",
    icon: Wrench,
  },
  { to: "/populaires", label: "Classement", desc: "Les titres les plus suivis", icon: Flame },
  { to: "/ma-liste", label: "Ma Liste", desc: "En cours, à voir et favoris", icon: Bookmark },
  { to: "/jeux", label: "Jeux", desc: "Quiz, Blind Test et défi du jour", icon: Gamepad2 },
  {
    to: "/communaute",
    label: "Communauté",
    desc: "Discussions, Actus et Discord",
    icon: MessageSquare,
  },
  { to: "/profil", label: "Mon Profil", desc: "Statistiques et avatar", icon: User },
  { to: "/parametres", label: "Paramètres", desc: "Thème, lecture et affichage", icon: Settings },
] as const;

export function MobileTabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [moreOpen, setMoreOpen] = useState(false);
  const [surpriseLoading, setSurpriseLoading] = useState(false);

  const isMoreActive = MORE_PAGES.some((page) => pathname.startsWith(page.to));

  const handleSurprise = async () => {
    if (surpriseLoading) return;
    setSurpriseLoading(true);
    const media = await pickSurpriseAnime(queryClient);
    setSurpriseLoading(false);
    if (media) {
      setMoreOpen(false);
      void navigate({
        to: "/anime/$id",
        params: { id: String(media.id) },
        search: { season: undefined, episode: undefined },
      });
    }
  };

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  return (
    <>
      <AnimatePresence>
        {moreOpen ? (
          <div className="fixed inset-0 z-40 flex flex-col justify-end lg:hidden">
            <motion.button
              type="button"
              aria-label="Fermer le menu"
              onClick={() => setMoreOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.32, ease: CINEMA_EASE }}
              className="relative z-10 rounded-t-3xl border-t border-white/[0.1] bg-[#0e0e14]/98 px-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-24px_60px_rgba(0,0,0,0.85)] backdrop-blur-md"
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
              <div className="mb-3 flex items-center justify-between px-1">
                <div>
                  <p className="font-serif text-lg font-medium text-foreground">
                    Toutes les salles
                  </p>
                  <p className="text-xs text-muted-foreground">Navigation complète Nocturia</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSurprise()}
                    disabled={surpriseLoading}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-primary/35 bg-primary/15 px-3.5 text-xs font-semibold text-foreground transition-colors active:scale-95"
                  >
                    {surpriseLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    ) : (
                      <Shuffle className="h-3.5 w-3.5 text-primary" />
                    )}
                    Surprise
                  </button>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    aria-label="Fermer"
                    className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.1] bg-white/[0.05] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
                {MORE_PAGES.map(({ to, label, desc, icon: Icon }) => {
                  const active = pathname.startsWith(to);
                  return (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5 transition-colors active:bg-white/[0.06]",
                        active ? "bg-primary/14 text-foreground" : "text-foreground/90",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span
                          className={cn(
                            "grid h-9 w-9 shrink-0 place-items-center rounded-full border",
                            active
                              ? "border-primary/40 bg-primary/18 text-primary"
                              : "border-white/[0.08] bg-white/[0.03] text-muted-foreground",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{label}</p>
                          <p className="truncate text-xs text-muted-foreground">{desc}</p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <nav
        aria-label="Navigation mobile"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-white/[0.09] bg-[#09090e]/92 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid h-[64px] max-w-lg grid-cols-5 items-center px-2">
          {PRIMARY_TABS.map(({ to, label, icon: Icon, exact }) => {
            const isActive = exact ? pathname === "/" : pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[10.5px] font-medium tracking-tight transition-colors duration-150 active:scale-95",
                  isActive
                    ? "bg-primary/16 text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "h-[20px] w-[20px] transition-colors duration-150",
                    isActive ? "text-primary" : "",
                  )}
                />
                <span className="whitespace-nowrap leading-none">{label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            aria-label="Plus de pages"
            className={cn(
              "flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[10.5px] font-medium tracking-tight transition-colors duration-150 active:scale-95",
              moreOpen || isMoreActive
                ? "bg-primary/16 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <LayoutGrid
              className={cn(
                "h-[20px] w-[20px] transition-colors duration-150",
                moreOpen || isMoreActive ? "text-primary" : "",
              )}
            />
            <span className="whitespace-nowrap leading-none">Menu</span>
          </button>
        </div>
      </nav>
    </>
  );
}
