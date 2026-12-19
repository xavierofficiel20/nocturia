import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  Bookmark,
  ChevronDown,
  LogIn,
  LogOut,
  Search,
  Settings,
  Shield,
  User,
  Users,
} from "lucide-react";
import { Logo } from "./Logo";
import { SearchModal } from "./SearchModal";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { CORE_PRIMARY_NAV } from "@/lib/nocturia-simplified";
import { cn } from "@/lib/utils";

const SPRING_PILL = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 } as const;
const SPRING_SOFT = { type: "spring", stiffness: 320, damping: 28 } as const;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const [dockSpot, setDockSpot] = useState<{ x: number; y: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user, signOut } = useAuth();
  const { activeProfile } = useProfile();
  const { preferences } = useThemePreferences();

  const isAdminUser = user?.role === "founder" || user?.role === "staff";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inField =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target as HTMLElement | null)?.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "/" && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    setProfileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  const avatarSrc =
    activeProfile?.avatarSource === "anilist"
      ? activeProfile.avatarUrl
      : activeProfile?.avatarSource === "discord"
        ? (activeProfile.avatarUrl ??
          user?.discordAvatarUrl ??
          buildDiscordAvatarUrl(user?.discordId, user?.avatar, 128) ??
          null)
        : (activeProfile?.avatarUrl ??
          user?.discordAvatarUrl ??
          buildDiscordAvatarUrl(user?.discordId, user?.avatar, 128) ??
          null);
  const displayName = activeProfile?.name || user?.username || null;

  const glassPillBase =
    "pointer-events-auto border border-white/18 bg-white/[0.08] text-white/95 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-300";
  const glassPillInteractive = "hover:border-white/34 hover:bg-white/[0.16] hover:text-white";

  return (
    <MotionConfig reducedMotion={preferences.reducedMotion ? "always" : "user"}>
      <header
        data-testid="site-navbar-header"
        data-scrolled={scrolled ? "true" : "false"}
        className="pointer-events-none fixed inset-x-0 top-0 z-40 h-18 bg-transparent"
      >
        <nav
          aria-label="Navigation principale"
          className="pointer-events-none mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-8 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:px-10"
        >
          {/* Espaceur gauche desktop pour centrer parfaitement la hotbar */}
          <div className="hidden lg:block" aria-hidden="true" />

          {/* Hotbar dynamique centrée : Logo Nocturia (Syne) + Onglets à pastille glissante + reflet dynamique */}
          <motion.div
            data-testid="navbar-center-dock"
            data-scrolled={scrolled ? "true" : "false"}
            initial={false}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            transition={SPRING_SOFT}
            onMouseMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setDockSpot({
                x: event.clientX - rect.left,
                y: event.clientY - rect.top,
              });
            }}
            onMouseLeave={() => {
              setDockSpot(null);
              setHoveredTab(null);
            }}
            className={cn(
              "relative inline-flex h-11 min-w-0 items-center gap-1 overflow-hidden rounded-full pl-3.5 pr-1.5 lg:justify-self-center",
              glassPillBase,
            )}
          >
            {/* Reflet spéculaire dynamique qui suit le curseur sur le verre dépoli */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full transition-opacity duration-300"
              style={{
                opacity: dockSpot ? 1 : 0,
                background: dockSpot
                  ? `radial-gradient(150px circle at ${dockSpot.x}px ${dockSpot.y}px, rgba(255,255,255,0.18), transparent 72%)`
                  : undefined,
              }}
            />

            <motion.div
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_PILL}
              className="relative z-10 flex shrink-0 items-center"
            >
              <Link
                to="/"
                aria-label="Nocturia, accueil"
                className="group flex shrink-0 items-center pr-1 outline-none focus:outline-none focus-visible:ring-1 focus-visible:ring-white/35 rounded-full"
              >
                <Logo size="md" className="text-[20px] leading-none text-white" />
              </Link>
            </motion.div>

            <span
              aria-hidden="true"
              className="relative z-10 mx-1.5 hidden h-4 w-px shrink-0 bg-white/20 md:block"
            />

            <div className="relative z-10 hidden items-center gap-1 md:flex">
              {CORE_PRIMARY_NAV.map((item) => {
                const active = item.exact
                  ? pathname === item.to
                  : pathname === item.to || pathname.startsWith(`${item.to}/`);
                const isHovered = hoveredTab === item.id;
                return (
                  <motion.div
                    key={item.id}
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING_PILL}
                    onMouseEnter={() => setHoveredTab(item.id)}
                    className="relative"
                  >
                    {isHovered && !active ? (
                      <motion.span
                        layoutId="navbar-hover-pill"
                        aria-hidden="true"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-white/[0.11]"
                      />
                    ) : null}
                    {active ? (
                      <motion.span
                        layoutId="navbar-active-pill"
                        aria-hidden="true"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full border border-white/22 bg-white/[0.16]"
                      />
                    ) : null}
                    <Link
                      to={item.to}
                      {...(item.exact ? { activeOptions: { exact: true } } : {})}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative z-10 inline-flex h-8.5 items-center rounded-full px-3.5 text-[13.5px] font-medium whitespace-nowrap outline-none transition-colors duration-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40",
                        active ? "text-white" : "text-white/78 hover:text-white",
                      )}
                    >
                      {item.label}
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>

          {/* Droite : Recherche dynamique + Profil animé (hors de la hotbar, même verre dépoli) */}
          <motion.div
            initial={false}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            transition={SPRING_SOFT}
            className="pointer-events-auto flex shrink-0 items-center justify-self-end gap-2.5"
          >
            <motion.button
              type="button"
              data-testid="navbar-search-trigger"
              onClick={() => setSearchOpen(true)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_PILL}
              aria-label="Rechercher un animé"
              className={cn(
                "group flex h-11 w-11 items-center justify-center gap-2 rounded-full text-sm outline-none transition-[width,background-color,border-color,box-shadow] duration-300 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 sm:w-44 sm:justify-start sm:pl-4 sm:pr-2.5 md:w-44 lg:w-44 xl:w-60 xl:hover:w-64",
                glassPillBase,
                glassPillInteractive,
              )}
            >
              <Search className="h-4 w-4 shrink-0 text-white/78 transition-transform duration-200 group-hover:scale-110 group-hover:text-white" />
              <span className="hidden truncate text-[13px] text-white/82 group-hover:text-white sm:inline xl:hidden">
                Rechercher…
              </span>
              <span className="hidden truncate text-[13px] text-white/82 group-hover:text-white xl:inline">
                Rechercher un animé…
              </span>
              <kbd className="ml-auto hidden h-6 min-w-6 items-center justify-center rounded-full border border-white/18 bg-white/[0.08] px-1.5 font-mono text-[10.5px] text-white/75 transition-transform duration-200 group-hover:scale-105 sm:inline-flex">
                /
              </kbd>
            </motion.button>

            <div ref={profileMenuRef} className="relative">
              <motion.button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                whileHover={{ scale: 1.025 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_PILL}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Menu du profil"
                className={cn(
                  "flex h-11 items-center gap-2 rounded-full pl-1.5 pr-3 text-xs font-medium outline-none focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40",
                  glassPillBase,
                  profileMenuOpen
                    ? "border-white/36 bg-white/[0.18] text-white"
                    : glassPillInteractive,
                )}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={displayName ?? "Profil"}
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-white/22"
                  />
                ) : (
                  <span className="grid h-8 w-8 place-items-center rounded-full border border-white/14 bg-white/[0.08] text-white/90">
                    <User className="h-4 w-4" />
                  </span>
                )}
                {displayName ? (
                  <span className="hidden max-w-[96px] truncate xl:inline">{displayName}</span>
                ) : null}
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-white/70 transition-transform duration-200",
                    profileMenuOpen && "rotate-180 text-white",
                  )}
                />
              </motion.button>

              <AnimatePresence>
                {profileMenuOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={SPRING_PILL}
                    className="absolute right-0 top-[calc(100%+10px)] z-50 w-58 origin-top-right rounded-[22px] border border-white/20 bg-[#121624]/60 p-1.5 text-white shadow-[0_24px_60px_-14px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl"
                  >
                    <header className="border-b border-white/[0.1] px-3 py-2">
                      <p className="text-[11px] font-medium text-white/55">Mon espace</p>
                      {displayName ? (
                        <p className="mt-0.5 truncate text-xs font-semibold text-white">
                          {displayName}
                        </p>
                      ) : null}
                    </header>

                    <div className="mt-1 space-y-0.5">
                      <Link
                        to="/profil"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-white/86 transition-all hover:translate-x-0.5 hover:bg-white/[0.12] hover:text-white"
                      >
                        <User className="h-4 w-4 text-white/60" />
                        Mon Profil
                      </Link>
                      <Link
                        to="/ma-liste"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-white/86 transition-all hover:translate-x-0.5 hover:bg-white/[0.12] hover:text-white"
                      >
                        <Bookmark className="h-4 w-4 text-white/60" />
                        Ma Liste
                      </Link>
                      <Link
                        to="/parametres"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-white/86 transition-all hover:translate-x-0.5 hover:bg-white/[0.12] hover:text-white"
                      >
                        <Settings className="h-4 w-4 text-white/60" />
                        Paramètres
                      </Link>
                      {user ? (
                        <Link
                          to="/profils"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-white/86 transition-all hover:translate-x-0.5 hover:bg-white/[0.12] hover:text-white"
                        >
                          <Users className="h-4 w-4 text-white/60" />
                          Changer de profil
                        </Link>
                      ) : null}
                      {isAdminUser ? (
                        <Link
                          to="/admin"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#f5f0e6] transition-all hover:translate-x-0.5 hover:bg-white/[0.14] hover:text-white"
                        >
                          <Shield className="h-4 w-4 text-[#f5f0e6]/85" />
                          Administration
                        </Link>
                      ) : null}
                    </div>

                    <div className="mt-1 border-t border-white/[0.1] pt-1">
                      {user ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            void signOut();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-rose-300 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
                        >
                          <LogOut className="h-4 w-4" />
                          Se déconnecter
                        </button>
                      ) : (
                        <Link
                          to="/connexion"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-[#f5f0e6] transition-colors hover:bg-white/[0.12]"
                        >
                          <LogIn className="h-4 w-4" />
                          Connexion
                        </Link>
                      )}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </motion.div>
        </nav>
      </header>

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </MotionConfig>
  );
}
