import { useEffect, useRef } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bookmark,
  CalendarDays,
  Compass,
  Home,
  LogOut,
  Search,
  Settings,
  SlidersHorizontal,
  Trophy,
  User,
  type LucideIcon,
} from "lucide-react";
import { useTV } from "@/lib/tv-context";
import { useProfile } from "@/lib/profiles";
import { LogoMark } from "@/components/nocturia/Logo";
import { cn } from "@/lib/utils";

interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  to?: string;
  action?: "search" | "quick-menu" | "exit";
}

const PRIMARY_ITEMS: SidebarNavItem[] = [
  { id: "tv-nav-home", label: "Accueil", icon: Home, to: "/" },
  { id: "tv-nav-search", label: "Recherche", icon: Search, action: "search" },
  { id: "tv-nav-catalogue", label: "Catalogue", icon: Compass, to: "/catalogue" },
  { id: "tv-nav-saison", label: "Saison", icon: CalendarDays, to: "/saison" },
  { id: "tv-nav-populaires", label: "Classements", icon: Trophy, to: "/populaires" },
  { id: "tv-nav-maliste", label: "Ma Liste", icon: Bookmark, to: "/ma-liste" },
  { id: "tv-nav-profil", label: "Profil", icon: User, to: "/profil" },
];

const UTILITY_ITEMS: SidebarNavItem[] = [
  { id: "tv-nav-quick", label: "Menu rapide", icon: SlidersHorizontal, action: "quick-menu" },
  { id: "tv-nav-settings", label: "Paramètres", icon: Settings, to: "/parametres" },
  { id: "tv-nav-exit", label: "Quitter Mode TV", icon: LogOut, action: "exit" },
];

export function TVSidebar() {
  const {
    sidebarExpanded,
    setSidebarExpanded,
    setSearchOpen,
    setQuickMenuOpen,
    disableTVMode,
    registerSidebarFocusFn,
    settings,
    playSound,
  } = useTV();
  const { activeProfile } = useProfile();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    registerSidebarFocusFn(() => {
      const activeNav =
        PRIMARY_ITEMS.find(
          (item) => item.to && (item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)),
        ) ?? PRIMARY_ITEMS[0]!;
      const el = itemRefs.current.get(activeNav.id);
      el?.focus({ preventScroll: true });
    });
    return () => registerSidebarFocusFn(null);
  }, [pathname, registerSidebarFocusFn]);

  const handleActivate = (item: SidebarNavItem) => {
    playSound("select");
    if (item.action === "search") {
      setSidebarExpanded(false);
      setSearchOpen(true);
      return;
    }
    if (item.action === "quick-menu") {
      setSidebarExpanded(false);
      setQuickMenuOpen(true);
      return;
    }
    if (item.action === "exit") {
      disableTVMode();
      return;
    }
    if (item.to) {
      setSidebarExpanded(false);
      void navigate({ to: item.to as "/" });
    }
  };

  const renderItem = (item: SidebarNavItem, isDanger = false) => {
    const Icon = item.icon;
    const isActive = Boolean(
      item.to && (item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)),
    );
    return (
      <div key={item.id} className="relative flex items-center">
        {isActive ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-2.5 top-3 bottom-3 w-1 rounded-r-full bg-primary shadow-[0_0_12px_var(--primary)]"
          />
        ) : null}
        <button
          ref={(el) => {
            if (el) itemRefs.current.set(item.id, el);
            else itemRefs.current.delete(item.id);
          }}
          type="button"
          data-tv-focusable="true"
          data-tv-id={item.id}
          onClick={() => handleActivate(item)}
          aria-label={item.label}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            "tv-focusable group relative flex h-13 w-full items-center gap-3.5 overflow-hidden rounded-2xl px-2.5 text-left transition-[background-color,color,transform,box-shadow] duration-200",
            isActive
              ? sidebarExpanded
                ? "bg-primary/18 text-foreground"
                : "bg-primary/12 text-foreground"
              : isDanger
                ? "text-muted-foreground hover:bg-destructive/15 hover:text-destructive-foreground"
                : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-[0_4px_16px_-2px_rgba(124,92,255,0.5)]"
                : isDanger
                  ? "bg-white/[0.04] text-rose-300 group-focus:bg-rose-500/25 group-focus:text-white"
                  : "bg-white/[0.04] text-foreground/85 group-focus:bg-primary group-focus:text-primary-foreground",
            )}
          >
            <Icon className="h-5 w-5" />
          </span>
          <span
            className={cn(
              "whitespace-nowrap text-[15px] font-semibold tracking-tight transition-opacity duration-200",
              sidebarExpanded ? "opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            {item.label}
          </span>
        </button>
      </div>
    );
  };

  return (
    <aside
      data-tv-zone="sidebar"
      data-tv-section="tv-sidebar"
      aria-label="Navigation Mode TV"
      onMouseEnter={() => setSidebarExpanded(true)}
      onMouseLeave={() => {
        const inside = document.activeElement?.closest('[data-tv-zone="sidebar"]');
        if (!inside) setSidebarExpanded(false);
      }}
      onFocus={() => setSidebarExpanded(true)}
      onBlur={(e) => {
        const next = e.relatedTarget;
        if (!(next instanceof Node) || !e.currentTarget.contains(next)) {
          setSidebarExpanded(false);
        }
      }}
      className={cn(
        "fixed bottom-0 left-0 top-0 z-50 flex flex-col justify-between border-r border-white/[0.09] py-6 transition-[width,background-color] duration-200 ease-out",
        settings.performanceMode ? "bg-[#0c0c12]" : "bg-[#0a0a10]/94 backdrop-blur-2xl",
        sidebarExpanded ? "w-64 shadow-[28px_0_72px_-12px_rgba(0,0,0,0.88)]" : "w-[82px]",
      )}
      style={{
        paddingTop: `calc(var(--tv-overscan, 16px) + 1rem)`,
        paddingBottom: `calc(var(--tv-overscan, 16px) + 1rem)`,
      }}
    >
      {/* Brand mark */}
      <div className="px-2.5">
        <div className="flex items-center gap-3 overflow-hidden px-2">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/[0.1] bg-surface">
            <LogoMark className="h-6 w-6 text-primary" />
          </div>
          <div
            className={cn(
              "min-w-0 transition-opacity duration-200",
              sidebarExpanded ? "opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            <p className="truncate font-serif text-xl font-semibold tracking-tight text-foreground">
              Nocturia
            </p>
            <p className="truncate font-mono text-[11px] text-primary">
              {activeProfile ? activeProfile.name : "Salon TV"}
            </p>
          </div>
        </div>

        {/* Main Navigation */}
        <nav className="mt-7 space-y-1.5" aria-label="Pages TV">
          {PRIMARY_ITEMS.map((item) => renderItem(item))}
        </nav>
      </div>

      {/* Bottom Utilities */}
      <div className="space-y-1.5 border-t border-white/[0.08] px-2.5 pt-4">
        {UTILITY_ITEMS.map((item) => renderItem(item, item.action === "exit"))}
      </div>
    </aside>
  );
}
