import { Link, useRouterState } from "@tanstack/react-router";
import { Bookmark, Compass, Home, User } from "lucide-react";
import { cn } from "@/lib/utils";

const MOBILE_TABS = [
  { to: "/" as const, label: "Accueil", icon: Home, exact: true },
  { to: "/catalogue" as const, label: "Catalogue", icon: Compass, exact: false },
  { to: "/ma-liste" as const, label: "Ma Liste", icon: Bookmark, exact: false },
  { to: "/profil" as const, label: "Profil", icon: User, exact: false },
] as const;

export function MobileTabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-white/[0.08] bg-[#09090d]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid h-[60px] max-w-lg grid-cols-4 items-center px-2">
        {MOBILE_TABS.map(({ to, label, icon: Icon, exact }) => {
          const isActive = exact ? pathname === "/" : pathname.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors duration-150",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-[19px] w-[19px]" />
              <span className="whitespace-nowrap leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
