import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Suspense, lazy, useEffect, type ReactNode } from "react";

const Analytics = () => null;

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { buildRootJsonLd } from "../lib/seo";
import { parseTimedSuspension } from "../lib/moderation-bot";
import { useContentSuspension } from "../lib/content-suspension";
import { ThemeProvider } from "../lib/theme";
import { Navbar } from "../components/nocturia/Navbar";
import { Footer } from "../components/nocturia/Footer";
import { ProfileProvider } from "../lib/profiles";
import { AuthProvider, useAuth } from "../lib/auth";
import { SiteConfigProvider, useSiteConfig } from "../lib/site-config";
import { CinemaIntro } from "../components/nocturia/CinemaMotion";
import { GeminiSiteGlow } from "../components/nocturia/GeminiThemeVisuals";
import { SiteAuroraBackground } from "../components/nocturia/SiteAuroraBackground";
import { CloudExtrasSync } from "../components/nocturia/CloudExtrasSync";
import { TVProvider, useTV } from "../lib/tv-context";
import { useDeferredMount, useIsDesktopViewport } from "../lib/performance";
import { Tv, X } from "lucide-react";

const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=IBM+Plex+Mono:wght@400;500&family=Manrope:wght@400;500;600;700&display=swap";

const AccountSuspendedScreen = lazy(() =>
  import("../components/nocturia/AccountSuspendedScreen").then((m) => ({
    default: m.AccountSuspendedScreen,
  })),
);
const TVShell = lazy(() =>
  import("../components/tv/TVShell").then((m) => ({ default: m.TVShell })),
);
const NotFound = lazy(() =>
  import("../components/ui/not-found-2").then((m) => ({ default: m.NotFound })),
);
const MobileTabBar = lazy(() =>
  import("../components/nocturia/MobileTabBar").then((m) => ({ default: m.MobileTabBar })),
);
const GlobalAnnouncementBanner = lazy(() =>
  import("../components/nocturia/GlobalAnnouncementBanner").then((m) => ({
    default: m.GlobalAnnouncementBanner,
  })),
);
const InfoBannerOverlay = lazy(() =>
  import("../components/nocturia/InfoBannerOverlay").then((m) => ({
    default: m.InfoBannerOverlay,
  })),
);
const GlobalUtilities = lazy(() =>
  import("../components/nocturia/GlobalUtilities").then((m) => ({
    default: m.GlobalUtilities,
  })),
);
const OfflineIndicator = lazy(() =>
  import("../components/nocturia/PWAControls").then((m) => ({
    default: m.OfflineIndicator,
  })),
);
const ChristmasSnow = lazy(() =>
  import("../components/nocturia/ChristmasSnow").then((m) => ({ default: m.ChristmasSnow })),
);
const EasterEggsStage = lazy(() =>
  import("../components/nocturia/EasterEggsStage").then((m) => ({ default: m.EasterEggsStage })),
);
const AmbientMusic = lazy(() =>
  import("../components/nocturia/AmbientMusic").then((m) => ({ default: m.AmbientMusic })),
);
const AiCompanion = lazy(() =>
  import("../components/nocturia/AiCompanion").then((m) => ({ default: m.AiCompanion })),
);

function NotFoundComponent() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <NotFound />
    </Suspense>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-12">
      <section className="nx-liquid-glass relative w-full max-w-lg rounded-[28px] p-8 text-center sm:p-10">
        <p className="font-mono text-[11px] tracking-[0.22em] text-muted-foreground uppercase">
          Incident temporaire · Nocturia
        </p>
        <h1 className="mt-4 font-serif text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          Impossible d&apos;afficher cette page
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Une erreur inattendue s&apos;est produite pendant le chargement. Recharge la page ou
          reviens à l&apos;accueil pour reprendre ta lecture.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Réessayer
          </button>
          <a
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-6 text-sm font-semibold text-foreground transition-colors hover:bg-white/[0.09]"
          >
            Retour à l&apos;accueil
          </a>
        </div>
      </section>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover",
      },
      { name: "theme-color", content: "#08080a" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "application-name", content: "Nocturia" },
      { name: "apple-mobile-web-app-title", content: "Nocturia" },
      { title: "Nocturia — Streaming d'animés VOSTFR & VF" },
      {
        name: "description",
        content:
          "Nocturia : catalogue complet d'animés en streaming VOSTFR et VF, saison en cours, classements, mini-jeux et liste personnelle.",
      },
      {
        name: "robots",
        content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
      },
      { property: "og:title", content: "Nocturia — Streaming d'animés VOSTFR & VF" },
      {
        property: "og:description",
        content: "Tendances, saisons, catalogue complet et ta liste d'animés sur Nocturia.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Nocturia" },
      { property: "og:locale", content: "fr_FR" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Nocturia — Streaming d'animés VOSTFR & VF" },
      {
        name: "twitter:description",
        content: "Tendances, saisons, catalogue complet et ta liste d'animés sur Nocturia.",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "sitemap", type: "application/xml", title: "Sitemap", href: "/sitemap.xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "preconnect", href: "https://s4.anilist.co", crossOrigin: "anonymous" },
      { rel: "preconnect", href: "https://graphql.anilist.co", crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: "https://s4.anilist.co" },
      { rel: "dns-prefetch", href: "https://heiwastream.fr" },
      { rel: "dns-prefetch", href: "https://www.youtube-nocookie.com" },
      {
        id: "nx-gfonts-sheet",
        rel: "stylesheet",
        media: "print",
        href: GOOGLE_FONTS_HREF,
      },
    ],
    scripts: [
      buildRootJsonLd(),
      {
        children: `(function(){var f=document.getElementById("nx-gfonts-sheet");if(f){var enable=function(){f.media="all";};if(f.sheet){enable();}else{f.addEventListener("load",enable,{once:true});setTimeout(enable,1500);}}var K="nocturia:dyn_import_reload";function recover(){try{var t=Number(sessionStorage.getItem(K)||"0");if(Date.now()-t<15000)return;sessionStorage.setItem(K,String(Date.now()));}catch(e){}location.reload();}function isDynErr(m){return m.indexOf("Failed to fetch dynamically imported module")!==-1||m.indexOf("Importing a module script failed")!==-1;}window.addEventListener("vite:preloadError",function(e){e.preventDefault();recover();});window.addEventListener("error",function(e){var m=String((e&&e.message)||(e&&e.error&&e.error.message)||"");if(isDynErr(m)){recover();}});window.addEventListener("unhandledrejection",function(e){var m=String((e&&e.reason&&e.reason.message)||e.reason||"");if(isDynErr(m)){e.preventDefault();recover();}});})();`,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fr"
      data-theme="violet"
      data-glass-blur="normal"
      data-radius="rounded"
      data-density="normal"
      data-language="VOSTFR"
      data-cinema-mode="false"
      data-aurora="true"
      data-hw-accel="gpu"
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
        <Analytics />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SiteConfigProvider pathname={pathname}>
          <ThemeProvider>
            <ProfileProvider>
              <TVProvider>
                <RootContent pathname={pathname} />
              </TVProvider>
            </ProfileProvider>
          </ThemeProvider>
        </SiteConfigProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function RootContent({ pathname }: { pathname: string }) {
  const isAdminRoute = pathname.startsWith("/admin");
  const immersive =
    pathname.startsWith("/profils") || pathname.startsWith("/connexion") || isAdminRoute;
  const { user, shieldBan, signOut, refreshUser } = useAuth();
  const { activeSuspension } = useContentSuspension();
  const { siteStatus, siteConfig } = useSiteConfig();
  const {
    isTVMode,
    device,
    settings: tvSettings,
    enableTVMode,
    updateSettings: updateTvSettings,
  } = useTV();
  const deferredReady = useDeferredMount(180);
  const isDesktop = useIsDesktopViewport();

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (import.meta.env.DEV) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      if ("caches" in window) {
        void caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys.filter((k) => k.startsWith("nocturia-pwa-")).map((k) => caches.delete(k)),
            ),
          )
          .catch(() => undefined);
      }
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  if (user?.isBanned && user.id !== "1409981197043372164") {
    const parsedBan = parseTimedSuspension(user.banReason);
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <AccountSuspendedScreen
          reason={parsedBan.cleanReason || "Votre compte a été suspendu."}
          expiresAt={parsedBan.expiresAt ?? shieldBan?.expiresAt ?? null}
          durationLabel={parsedBan.durationLabel ?? shieldBan?.durationLabel ?? null}
          bannedAt={user.bannedAt ?? shieldBan?.startedAt ?? null}
          contactDiscordUrl={siteConfig.contactDiscordUrl}
          isAuthenticated
          onSignOut={() => void signOut()}
          onExpired={() => void refreshUser()}
        />
      </Suspense>
    );
  }

  if (shieldBan && user?.id !== "1409981197043372164" && user?.role !== "founder") {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <AccountSuspendedScreen
          reason={shieldBan.reason || "Accès restreint sur cet appareil ou réseau."}
          expiresAt={shieldBan.expiresAt}
          durationLabel={shieldBan.durationLabel}
          bannedAt={shieldBan.startedAt}
          banKind="network"
          contactDiscordUrl={siteConfig.contactDiscordUrl}
          isAuthenticated={Boolean(user)}
          onSignOut={user ? () => void signOut() : undefined}
          onExpired={() => void refreshUser()}
        />
      </Suspense>
    );
  }

  if (activeSuspension && user?.id !== "1409981197043372164" && user?.role !== "founder") {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <AccountSuspendedScreen
          reason={activeSuspension.officialReason}
          expiresAt={activeSuspension.expiresAt}
          durationLabel={activeSuspension.durationLabel}
          bannedAt={activeSuspension.startedAt}
          banKind="account"
          contactDiscordUrl={siteConfig.contactDiscordUrl}
          isAuthenticated={Boolean(user)}
          onSignOut={user ? () => void signOut() : undefined}
          onExpired={() => void refreshUser()}
        />
      </Suspense>
    );
  }

  if (siteStatus.isLocked && user?.role !== "founder" && !pathname.startsWith("/connexion")) {
    const reasonLabels: Record<string, string> = {
      maintenance: "Maintenance programmée",
      technical_issue: "Intervention technique",
      update: "Mise à jour en cours",
      security: "Vérification de sécurité",
      custom: "Information",
    };
    return (
      <main className="relative isolate grid min-h-screen place-items-center overflow-hidden bg-background px-5 py-12">
        <div className="nx-ai-living-frame w-full max-w-xl">
          <div aria-hidden="true" className="nx-ban-living-glow nx-ban-living-glow-amber" />
          <section className="nx-ai-living-inner relative p-8 text-center sm:p-11">
            <p className="font-mono text-[11px] font-medium tracking-[0.2em] text-amber-300/90 uppercase">
              Nocturia · {reasonLabels[siteStatus.reasonType] ?? "Information"}
            </p>
            <h1 className="mt-4 text-balance font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              {siteStatus.reasonTitle}
            </h1>
            <p className="mx-auto mt-3.5 max-w-[44ch] text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              {siteStatus.reasonMessage}
            </p>
            {siteConfig.maintenanceScheduled ? (
              <p className="mt-4 font-mono text-xs text-amber-300/90 tabular-nums">
                Durée estimée : environ {siteConfig.maintenanceEtaMin} minutes
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {siteConfig.lockShowDiscord ? (
                <a
                  href={siteConfig.contactDiscordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center justify-center rounded-full bg-discord px-6 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Suivre les nouvelles sur Discord
                </a>
              ) : null}
              {siteConfig.lockShowFounderLogin ? (
                <Link
                  to="/connexion"
                  className="inline-flex h-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-5 text-sm font-medium text-foreground/85 transition-colors hover:bg-white/[0.08]"
                >
                  Accès équipe
                </Link>
              ) : null}
            </div>
          </section>
        </div>
      </main>
    );
  }

  if (isTVMode && !isAdminRoute && !pathname.startsWith("/connexion")) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <TVShell pathname={pathname}>
          <Outlet />
        </TVShell>
        <CloudExtrasSync />
      </Suspense>
    );
  }

  const showSmartTvBanner =
    device.isSmartTV &&
    device.canUseTvMode &&
    !isTVMode &&
    !tvSettings.autoPromptDismissed &&
    !isAdminRoute;

  return (
    <>
      <CinemaIntro />
      {isAdminRoute ? null : <SiteAuroraBackground />}
      <GeminiSiteGlow />
      <div aria-hidden="true" className="cinema-grain" />
      {showSmartTvBanner ? (
        <div
          role="region"
          aria-label="Proposition Mode TV"
          className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-2xl border border-primary/40 bg-[#0d0d14]/95 p-4 shadow-2xl backdrop-blur-xl"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary">
            <Tv className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              {device.detectedTvPlatform ?? "Smart TV"} détectée
            </p>
            <p className="text-xs text-muted-foreground">
              Passer en interface Mode TV optimisée télécommande ?
            </p>
          </div>
          <button
            type="button"
            onClick={enableTVMode}
            className="shrink-0 rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
          >
            Activer
          </button>
          <button
            type="button"
            onClick={() => updateTvSettings({ autoPromptDismissed: true })}
            aria-label="Ignorer"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}
      {siteStatus.isLocked &&
      user?.role === "founder" &&
      !isAdminRoute &&
      siteConfig.founderBypassNotice ? (
        <div className="fixed left-1/2 top-20 z-40 -translate-x-1/2 rounded-md border border-amber-400/25 bg-amber-400/10 px-4 py-2 text-xs font-semibold text-amber-300 backdrop-blur-md">
          Mode verrouillage actif —{" "}
          <Link to="/admin" className="underline">
            Gérer dans /admin
          </Link>
        </div>
      ) : null}
      {immersive ? null : <Navbar />}
      {immersive || !deferredReady ? null : (
        <Suspense fallback={null}>
          <GlobalAnnouncementBanner />
        </Suspense>
      )}
      <main className={immersive ? "relative z-[1]" : "relative z-[1] pb-24 lg:pb-0"}>
        <Outlet />
      </main>
      {immersive ? null : (
        <div className="relative z-[1]">
          <Footer />
        </div>
      )}
      {immersive || !siteConfig.playerMobileGestureBar || isDesktop === true ? null : (
        <Suspense fallback={null}>
          <MobileTabBar />
        </Suspense>
      )}
      <CloudExtrasSync />
      {deferredReady ? (
        <Suspense fallback={null}>
          {isAdminRoute || !siteConfig.enableAmbientMusic ? null : (
            <AmbientMusic pathname={pathname} />
          )}
          {isAdminRoute || !siteConfig.aiEnabled || !siteConfig.aiCompanionEnabled ? null : (
            <AiCompanion pathname={pathname} />
          )}
          {immersive ? null : <EasterEggsStage />}
          {immersive ? null : <ChristmasSnow />}
          {isAdminRoute || !siteConfig.enableInfoBanner ? null : <InfoBannerOverlay />}
          {immersive ? null : <GlobalUtilities />}
          <OfflineIndicator />
        </Suspense>
      ) : null}
    </>
  );
}
