import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Bookmark,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  Shield,
  Snowflake,
  User,
  Users,
  X,
} from "lucide-react";
import { DiscordIcon } from "./DiscordIcon";
import { Logo } from "./Logo";
import { SearchModal } from "./SearchModal";
import { useProfile } from "@/lib/profiles";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";

const CHRISTMAS_STORAGE_KEY = "nocturia_christmas_fx";

const LINKS = [
  { to: "/", label: "Accueil" },
  { to: "/catalogue", label: "Catalogue" },
  { to: "/saison", label: "Saison" },
  { to: "/populaires", label: "Populaires" },
  { to: "/jeux", label: "Jeux" },
  { to: "/communaute", label: "Communauté" },
  { to: "/parametres", label: "Paramètres" },
] as const;

const linkCls =
  "whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition hover:bg-white/5 hover:text-foreground";
const activeCls = "bg-white/10 text-foreground ring-1 ring-white/15";

export function Navbar() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [christmasEnabled, setChristmasEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem(CHRISTMAS_STORAGE_KEY) !== "0";
  });
  const { activeProfile } = useProfile();
  const { user, signOut } = useAuth();
  const devRef = useRef<HTMLDivElement>(null);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  const toggleChristmas = useCallback(() => {
    setChristmasEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(CHRISTMAS_STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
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
      {christmasEnabled && (
        <div className="fixed inset-x-0 top-0 z-40 flex justify-center px-3 pointer-events-none">
          <div className="flex gap-0.5 py-1">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
              <div
                key={i}
                className="h-1.5 w-1.5 rounded-full animate-pulse"
                style={{
                  backgroundColor:
                    i % 4 === 0
                      ? "#dc2626"
                      : i % 4 === 1
                        ? "#f59e0b"
                        : i % 4 === 2
                          ? "#15803d"
                          : "#bae6fd",
                  animationDelay: `${i * 0.1}s`,
                }}
              />
            ))}
          </div>
        </div>
      )}
      <div className="fixed inset-x-0 top-4 z-50 flex justify-center px-3">
        <nav className="flex max-w-full items-center gap-1 rounded-full border border-white/10 bg-[#16171d]/75 py-1.5 pl-4 pr-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          <Link to="/" className="mr-2 shrink-0" aria-label="Nocturia, accueil">
            <Logo />
            {christmasEnabled && (
              <svg
                className="absolute -top-1 -right-1 h-4 w-4 text-red-500 drop-shadow-[0_0_4px_rgba(220,38,38,0.6)]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2L15 6H9L12 2Z" />
                <path d="M12 2L12 6M15 6H9" />
                <circle cx="12" cy="6" r="1" fill="currentColor" />
              </svg>
            )}
          </Link>

          <div className="hidden items-center gap-0.5 lg:flex">
            {LINKS.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={linkCls}
                activeProps={{ className: activeCls }}
                activeOptions={{ exact: l.to === "/" }}
              >
                {l.label}
              </Link>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="ml-1 flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/5 py-1.5 pl-3 pr-1.5 text-[13px] text-muted-foreground transition hover:border-white/20 hover:bg-white/10 hover:text-foreground"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Rechercher</span>
            <kbd className="hidden whitespace-nowrap rounded-full bg-white/10 px-2 py-0.5 font-sans text-[10px] font-semibold text-foreground/80 sm:inline">
              Ctrl K
            </kbd>
          </button>

          {christmasEnabled && (
            <button
              type="button"
              onClick={toggleChristmas}
              aria-label="Désactiver les effets de Noël"
              className="ml-1 glass grid h-8 w-8 place-items-center rounded-full transition hover:bg-amber-500/10 hover:text-amber-200 text-amber-300"
            >
              <Snowflake className="h-4 w-4" />
            </button>
          )}
          <div ref={devRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setDevOpen((o) => !o)}
              aria-label="Menu du profil"
              aria-expanded={devOpen}
              className="flex items-center gap-1 rounded-full p-1 transition hover:bg-white/10"
            >
              {activeProfile ? (
                <>
                  {activeProfile.avatarSource === "anilist" && activeProfile.avatarUrl ? (
                    <img
                      src={activeProfile.avatarUrl}
                      alt={activeProfile.name}
                      className="h-7 w-7 rounded-full object-cover border border-white/20"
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
                        event.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                      }}
                      className="h-7 w-7 rounded-full object-cover border border-white/20"
                    />
                  ) : activeProfile.avatarSource === "discord" ? (
                    <div className="grid h-7 w-7 place-items-center rounded-full bg-discord/20 border border-white/20 text-discord">
                      <DiscordIcon className="h-3.5 w-3.5" />
                    </div>
                  ) : (
                    <div
                      className={`grid h-7 w-7 place-items-center rounded-full border border-white/20 text-xs font-bold ${activeProfile.accentGradient}`}
                    >
                      {activeProfile.name.trim().charAt(0).toUpperCase()}
                    </div>
                  )}
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </>
              ) : (
                <>
                  <div className="grid h-7 w-7 place-items-center rounded-full bg-white/10 border border-white/20 text-xs font-bold text-muted-foreground">
                    <User className="h-3.5 w-3.5" />
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </>
              )}
            </button>

            {devOpen ? (
              <div className="absolute right-0 top-12 w-52 rounded-2xl border border-white/10 bg-[#16171d]/85 p-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl animate-in fade-in zoom-in-95">
                <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Mon espace
                </p>
                <Link
                  to="/profil"
                  onClick={() => setDevOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                >
                  <User className="h-4 w-4 text-primary" /> Mon Profil
                </Link>
                <Link
                  to="/ma-liste"
                  onClick={() => setDevOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                >
                  <Bookmark className="h-4 w-4 text-primary" /> Ma Liste
                </Link>
                <Link
                  to="/parametres"
                  onClick={() => setDevOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                >
                  <Settings className="h-4 w-4 text-primary" /> Paramètres
                </Link>
                {user?.canAccessAdmin ? (
                  <a
                    href="/admin"
                    onClick={() => setDevOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                  >
                    <Shield className="h-4 w-4 text-amber-400" /> Panel Admin
                  </a>
                ) : null}
                <div className="my-1 h-px bg-white/10" />
                <Link
                  to="/profils"
                  onClick={() => setDevOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                >
                  <Users className="h-4 w-4 text-primary" /> Qui regarde ?
                </Link>
                {user ? (
                  <button
                    onClick={() => {
                      signOut();
                      setDevOpen(false);
                    }}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                  >
                    <LogOut className="h-4 w-4 text-primary" /> Déconnexion
                  </button>
                ) : (
                  <Link
                    to="/connexion"
                    onClick={() => setDevOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                  >
                    <LogIn className="h-4 w-4 text-primary" /> Connexion
                  </Link>
                )}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Menu"
            aria-expanded={menuOpen}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/10 lg:hidden"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </nav>
      </div>

      {menuOpen ? (
        <div className="fixed inset-x-3 top-20 z-50 grid gap-1 rounded-3xl border border-white/10 bg-[#16171d]/85 p-2 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl animate-in fade-in slide-in-from-top-2 lg:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              onClick={() => setMenuOpen(false)}
              className="rounded-2xl px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-white/10"
              activeProps={{ className: "bg-white/10 text-foreground" }}
              activeOptions={{ exact: l.to === "/" }}
            >
              {l.label}
            </Link>
          ))}
        </div>
      ) : null}

      <SearchModal open={searchOpen} onClose={closeSearch} />
    </>
  );
}
