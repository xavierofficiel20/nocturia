import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Bookmark,
  ChevronDown,
  Compass,
  Gamepad2,
  LogIn,
  LogOut,
  Search,
  Settings,
  Shield,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { DiscordIcon } from "./DiscordIcon";
import { Logo } from "./Logo";
import { PWAInstallButton } from "./PWAControls";
import { useProfile } from "@/lib/profiles";

const NotificationCenter = lazy(() =>
  import("./NotificationCenter").then((m) => ({ default: m.NotificationCenter })),
);
const SearchModal = lazy(() => import("./SearchModal").then((m) => ({ default: m.SearchModal })));
import { useAuth } from "@/lib/auth";
import { useThemePreferences } from "@/lib/theme";
import { resolveNavbarLinks } from "@/lib/navbar-preferences";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";
import { advanceLogoClickWindow, dispatchEasterEggTrigger } from "@/lib/easter-eggs";
import { cn } from "@/lib/utils";

const linkCls =
  "flex h-9 items-center whitespace-nowrap shrink-0 rounded-full px-3.5 text-[13.5px] font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground";
const activeCls = "nx-nav-active";

export function Navbar() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { activeProfile } = useProfile();
  const { user, signOut } = useAuth();
  const { preferences } = useThemePreferences();
  const floatingNav = preferences.navbarStyle === "flottante";
  const navLinks = resolveNavbarLinks(preferences.navbarItems);
  const devRef = useRef<HTMLDivElement>(null);
  const logoClicksRef = useRef<number[]>([]);
  const logoChargeTimerRef = useRef<number | null>(null);
  const [logoCharge, setLogoCharge] = useState(0);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  const handleLogoClick = useCallback((e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.shiftKey) {
      e.preventDefault();
      e.currentTarget.blur();
      setLogoCharge(0);
      logoClicksRef.current = [];
      dispatchEasterEggTrigger("torii", "navbar-logo-shift");
      return;
    }

    const res = advanceLogoClickWindow(logoClicksRef.current, Date.now());
    logoClicksRef.current = res.nextTimestamps;

    if (logoChargeTimerRef.current) {
      window.clearTimeout(logoChargeTimerRef.current);
      logoChargeTimerRef.current = null;
    }

    if (res.triggered) {
      e.preventDefault();
      setLogoCharge(0);
      dispatchEasterEggTrigger("eclipse", "navbar-logo");
      return;
    }

    if (res.count >= 2) {
      if (window.location.pathname === "/") {
        e.preventDefault();
      }
      setLogoCharge(res.count);
      logoChargeTimerRef.current = window.setTimeout(() => {
        setLogoCharge(0);
        logoClicksRef.current = [];
      }, 2800);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (logoChargeTimerRef.current) window.clearTimeout(logoChargeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
      if (e.key === "Escape") {
        setDevOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!devOpen) return;
    const onDown = (e: MouseEvent) => {
      if (devRef.current && !devRef.current.contains(e.target as Node)) setDevOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [devOpen]);

  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-colors duration-200",
          floatingNav
            ? "lg:px-6 lg:pt-3"
            : scrolled
              ? "bg-background/85 backdrop-blur-md"
              : "bg-gradient-to-b from-background/75 via-background/25 to-transparent",
          floatingNav &&
            scrolled &&
            "bg-background/85 backdrop-blur-md lg:bg-transparent lg:backdrop-blur-none",
        )}
      >
        <nav
          aria-label="Navigation principale"
          className={cn(
            "mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-6 px-4 pt-[env(safe-area-inset-top)] sm:px-6 lg:px-10 transition-colors duration-200",
            floatingNav &&
              "lg:h-12 lg:w-fit lg:max-w-[1120px] lg:gap-5 lg:rounded-full lg:border lg:border-white/[0.11] lg:bg-surface/88 lg:pl-5 lg:pr-1.5 lg:pt-0 lg:shadow-[0_16px_42px_-16px_rgba(0,0,0,0.85)] lg:backdrop-blur-md",
          )}
        >
          {/* Zone 1 : Marque Nocturia */}
          <Link
            to="/"
            onClick={handleLogoClick}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-xl transition-transform duration-150",
              logoCharge >= 3 && "drop-shadow-[0_0_14px_rgba(220,38,38,0.65)]",
              logoCharge >= 5 && "scale-[1.03] drop-shadow-[0_0_22px_rgba(239,68,68,0.85)]",
            )}
            aria-label="Nocturia, accueil"
          >
            <Logo className={floatingNav ? "lg:gap-2 lg:text-[17.5px]" : ""} />
          </Link>

          {/* Zone 2 : Navigation Desktop personnalisable */}
          <div className="hidden items-center gap-1 lg:flex">
            {navLinks.map((l) =>
              "tab" in l ? (
                <Link
                  key={l.id}
                  to="/outils"
                  search={{ tab: l.tab }}
                  className={cn(linkCls, floatingNav && "lg:h-9 lg:px-3 lg:text-[13px]")}
                  activeProps={{ className: activeCls }}
                >
                  {l.label}
                </Link>
              ) : (
                <Link
                  key={l.id}
                  to={l.to}
                  className={cn(linkCls, floatingNav && "lg:h-9 lg:px-3 lg:text-[13px]")}
                  activeProps={{ className: activeCls }}
                  activeOptions={{ exact: l.exact }}
                >
                  {l.label}
                </Link>
              ),
            )}
          </div>

          {/* Zone 3 : Recherche + Profil (tailles harmonisées et boutons arrondis) */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Rechercher un animé"
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/[0.11] bg-white/[0.04] text-[13px] text-muted-foreground backdrop-blur-md transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95 lg:w-auto lg:px-4",
                floatingNav && "lg:h-9 lg:gap-2 lg:px-3.5 lg:text-[12.5px]",
              )}
            >
              <Search
                className={cn("shrink-0", floatingNav ? "h-4 w-4 lg:h-3.5 lg:w-3.5" : "h-4 w-4")}
              />
              <span className="hidden lg:inline">Rechercher</span>
              <kbd className="hidden whitespace-nowrap font-mono text-[10px] text-muted-foreground/80 lg:inline">
                ⌘K
              </kbd>
            </button>

            <Suspense
              fallback={
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-block h-10 w-10 shrink-0 rounded-full border border-white/[0.11] bg-white/[0.04]",
                    floatingNav && "lg:h-9 lg:w-9",
                  )}
                />
              }
            >
              <NotificationCenter floatingNav={floatingNav} />
            </Suspense>

            <div ref={devRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setDevOpen((o) => !o)}
                aria-label="Menu du profil"
                aria-expanded={devOpen}
                className={cn(
                  "flex h-10 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] p-[3px] pr-2.5 backdrop-blur-md transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.08] active:scale-95",
                  floatingNav && "lg:h-9 lg:gap-1.5 lg:p-[3px] lg:pr-2.5",
                )}
              >
                {activeProfile ? (
                  <>
                    {activeProfile.avatarSource === "anilist" && activeProfile.avatarUrl ? (
                      <img
                        src={activeProfile.avatarUrl}
                        alt={activeProfile.name}
                        className={cn(
                          "h-8 w-8 shrink-0 rounded-full object-cover",
                          floatingNav && "lg:h-7 lg:w-7",
                        )}
                      />
                    ) : activeProfile.avatarSource === "discord" && user?.discordAvatarUrl ? (
                      <img
                        src={
                          buildDiscordAvatarUrl(user.discordId, user.discordAvatarUrl, 128) ??
                          user.discordAvatarUrl
                        }
                        alt={user.discordUsername ?? activeProfile.name}
                        referrerPolicy="no-referrer"
                        onError={(event) => {
                          event.currentTarget.src =
                            "https://cdn.discordapp.com/embed/avatars/0.png";
                        }}
                        className={cn(
                          "h-8 w-8 shrink-0 rounded-full object-cover",
                          floatingNav && "lg:h-7 lg:w-7",
                        )}
                      />
                    ) : activeProfile.avatarSource === "discord" ? (
                      <div
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-discord/25 text-discord",
                          floatingNav && "lg:h-7 lg:w-7",
                        )}
                      >
                        <DiscordIcon
                          className={cn("h-4 w-4", floatingNav && "lg:h-3.5 lg:w-3.5")}
                        />
                      </div>
                    ) : (
                      <div
                        className={cn(
                          `flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold leading-none ${activeProfile.accentGradient}`,
                          floatingNav && "lg:h-7 lg:w-7 lg:text-[11px]",
                        )}
                      >
                        {activeProfile.name.trim().charAt(0).toUpperCase()}
                      </div>
                    )}
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </>
                ) : (
                  <>
                    <div
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-foreground/90",
                        floatingNav && "lg:h-7 lg:w-7",
                      )}
                    >
                      <User className={cn("h-4 w-4", floatingNav && "lg:h-3.5 lg:w-3.5")} />
                    </div>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </>
                )}
              </button>

              {devOpen ? (
                <div className="absolute right-0 top-12 w-60 rounded-2xl border border-white/[0.1] bg-[#111118]/98 p-2 shadow-[0_24px_56px_-16px_rgba(0,0,0,0.85)] backdrop-blur-md animate-in fade-in zoom-in-95 duration-150">
                  <p className="px-3 pb-1.5 pt-1.5 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    Mon espace
                  </p>
                  <Link
                    to="/profil"
                    onClick={() => setDevOpen(false)}
                    className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                  >
                    <User className="h-4 w-4 text-muted-foreground" /> Mon Profil
                  </Link>
                  <Link
                    to="/ma-liste"
                    onClick={() => setDevOpen(false)}
                    className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                  >
                    <Bookmark className="h-4 w-4 text-muted-foreground" /> Ma Liste
                  </Link>
                  <Link
                    to="/parametres"
                    onClick={() => setDevOpen(false)}
                    className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                  >
                    <Settings className="h-4 w-4 text-muted-foreground" /> Paramètres
                  </Link>

                  <div className="my-1.5 h-px bg-white/[0.08]" />
                  <p className="px-3 pb-1 pt-1 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    Plus
                  </p>
                  <Link
                    to="/jeux"
                    onClick={() => setDevOpen(false)}
                    className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                  >
                    <Gamepad2 className="h-4 w-4 text-muted-foreground" /> Mini-Jeux
                  </Link>
                  <Link
                    to="/outils"
                    search={{ tab: undefined }}
                    onClick={() => setDevOpen(false)}
                    className="hidden min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground lg:flex"
                  >
                    <Sparkles className="h-4 w-4 text-muted-foreground" /> Atelier &amp; Outils
                  </Link>
                  <Link
                    to="/ia"
                    onClick={() => setDevOpen(false)}
                    className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                  >
                    <Compass className="h-4 w-4 text-primary" /> Assistant
                  </Link>
                  <PWAInstallButton onClickAfter={() => setDevOpen(false)} />
                  {user?.canAccessAdmin ? (
                    <a
                      href="/admin"
                      onClick={() => setDevOpen(false)}
                      className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-amber-300 transition-colors hover:bg-white/[0.07]"
                    >
                      <Shield className="h-4 w-4 text-amber-400" /> Panel Admin
                    </a>
                  ) : null}
                  <div className="my-1.5 h-px bg-white/[0.08]" />
                  <Link
                    to="/profils"
                    onClick={() => setDevOpen(false)}
                    className="flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                  >
                    <Users className="h-4 w-4 text-muted-foreground" /> Qui regarde ?
                  </Link>
                  {user ? (
                    <button
                      onClick={() => {
                        signOut();
                        setDevOpen(false);
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                    >
                      <LogOut className="h-4 w-4 text-muted-foreground" /> Déconnexion
                    </button>
                  ) : (
                    <Link
                      to="/connexion"
                      onClick={() => setDevOpen(false)}
                      className="flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-foreground/90 transition-colors hover:bg-white/[0.07] hover:text-foreground"
                    >
                      <LogIn className="h-4 w-4 text-muted-foreground" /> Connexion
                    </Link>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </nav>
      </header>

      {searchOpen ? (
        <Suspense fallback={null}>
          <SearchModal open={searchOpen} onClose={closeSearch} />
        </Suspense>
      ) : null}
    </>
  );
}
