import { useEffect, type ReactNode } from "react";
import { useSpatialNavigation } from "@/hooks/useSpatialNavigation";
import { useTV } from "@/lib/tv-context";
import { TVSidebar } from "@/components/tv/TVSidebar";
import { TVContextBar, TVTopStatusCluster } from "@/components/tv/TVContextBar";
import { TVQuickMenu } from "@/components/tv/TVQuickMenu";
import { TVSearchOverlay } from "@/components/tv/TVSearchOverlay";
import { TVScreensaver } from "@/components/tv/TVScreensaver";

export function TVShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  useSpatialNavigation();
  const { settings, sidebarExpanded } = useTV();

  // Auto-focus first main focusable when route changes in TV Mode
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const mainFirst = document.querySelector<HTMLElement>(
        '[data-tv-zone="main"] [data-tv-focusable="true"]:not([disabled])',
      );
      if (mainFirst && !document.activeElement?.closest('[data-tv-zone="sidebar"]')) {
        mainFirst.focus({ preventScroll: true });
      }
    }, 90);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <div
      data-tv-shell="true"
      className="relative min-h-screen bg-background text-foreground selection:bg-primary/30"
    >
      <TVSidebar />
      <TVTopStatusCluster />

      {/* Main 10-Foot viewport with Overscan Safe Area & Sidebar offset */}
      <main
        data-tv-zone="main"
        className="min-h-screen pl-[82px] transition-opacity duration-200"
        style={{
          paddingTop: `calc(var(--tv-overscan, 16px) + 3.75rem)`,
          paddingBottom: `calc(var(--tv-overscan, 16px) + 5.5rem)`,
          paddingRight: `calc(var(--tv-overscan, 16px) + 2rem)`,
          paddingLeft: `calc(82px + var(--tv-overscan, 16px) + 1.5rem)`,
          opacity: sidebarExpanded ? 0.52 : 1,
        }}
      >
        {children}
      </main>

      <TVContextBar />
      <TVQuickMenu />
      <TVSearchOverlay />
      <TVScreensaver />

      {/* Night Dimmer Overlay (reduces screen glare in dark rooms without blocking controls) */}
      {settings.nightDimmer > 0 ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[95] bg-black transition-opacity duration-300"
          style={{ opacity: settings.nightDimmer / 100 }}
        />
      ) : null}
    </div>
  );
}
