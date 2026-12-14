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
import { formatRemainingTime, parseTimedSuspension } from "../lib/moderation-bot";
import { ThemeProvider } from "../lib/theme";
import { Navbar } from "../components/nocturia/Navbar";
import { MobileTabBar } from "../components/nocturia/MobileTabBar";
import { Footer } from "../components/nocturia/Footer";
import { InfoBannerOverlay } from "../components/nocturia/InfoBannerOverlay";
import { GlobalAnnouncementBanner } from "../components/nocturia/GlobalAnnouncementBanner";
import { ProfileProvider } from "../lib/profiles";
import { AuthProvider, useAuth } from "../lib/auth";
import { SiteConfigProvider, useSiteConfig } from "../lib/site-config";
import { CinemaIntro } from "../components/nocturia/CinemaMotion";
import { GeminiSiteGlow } from "../components/nocturia/GeminiThemeVisuals";
import { GlobalUtilities } from "../components/nocturia/GlobalUtilities";
import { CloudExtrasSync } from "../components/nocturia/CloudExtrasSync";
import { OfflineIndicator } from "../components/nocturia/PWAControls";
import { TVProvider, useTV } from "../lib/tv-context";
import { TVShell } from "../components/tv/TVShell";
import { ShieldAlert, Tv, X } from "lucide-react";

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
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="font-mono text-xs tracking-[0.3em] text-muted-foreground uppercase">
          Erreur 404
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground">Page introuvable</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Cette page n'existe pas ou a été déplacée.
        </p>
        <div className="mt-7">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="font-mono text-xs tracking-[0.3em] text-muted-foreground uppercase">
          Une erreur est survenue
        </p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground">
          Impossible de charger cette page
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Un problème est survenu de notre côté. Vous pouvez réessayer ou revenir à l'accueil.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Réessayer
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full border border-input bg-transparent px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
          >
            Retour à l'accueil
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Meta par défaut de l'application ; chaque route doit définir son propre head().
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
      },
      { name: "theme-color", content: "#08080a" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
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
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..600&family=IBM+Plex+Mono:wght@400;500;600&family=Manrope:wght@400;500;600;700;800&display=swap",
      },
    ],
    scripts: [
      buildRootJsonLd(),
      {
        children: `(function(){var K="nocturia:dyn_import_reload";function recover(){try{var t=Number(sessionStorage.getItem(K)||"0");if(Date.now()-t<15000)return;sessionStorage.setItem(K,String(Date.now()));}catch(e){}location.reload();}function isDynErr(m){return m.indexOf("Failed to fetch dynamically imported module")!==-1||m.indexOf("Importing a module script failed")!==-1;}window.addEventListener("vite:preloadError",function(e){e.preventDefault();recover();});window.addEventListener("error",function(e){var m=String((e&&e.message)||(e&&e.error&&e.error.message)||"");if(isDynErr(m)){recover();}});window.addEventListener("unhandledrejection",function(e){var m=String((e&&e.reason&&e.reason.message)||e.reason||"");if(isDynErr(m)){e.preventDefault();recover();}});})();`,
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
  const { user, signOut } = useAuth();
  const { siteStatus, siteConfig } = useSiteConfig();
  const {
    isTVMode,
    device,
    settings: tvSettings,
    enableTVMode,
    updateSettings: updateTvSettings,
  } = useTV();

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
      <main className="grid min-h-screen place-items-center bg-background px-5">
        <section className="max-w-lg rounded-3xl border border-red-500/20 bg-[#111216] p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-400" />
          <h1 className="mt-4 text-3xl font-bold">
            {parsedBan.expiresAt ? "Compte temporairement suspendu" : "Compte suspendu"}
          </h1>
          <p className="mt-3 text-muted-foreground">
            {parsedBan.cleanReason || "Votre compte a été suspendu."}
          </p>
          {parsedBan.expiresAt ? (
            <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-200">
              <p className="font-semibold">
                Durée estimée : {parsedBan.durationLabel ?? "Temporaire"} · Temps restant :{" "}
                <span className="font-mono tabular-nums">
                  {formatRemainingTime(parsedBan.expiresAt)}
                </span>
              </p>
              <p className="mt-1 text-amber-200/80">
                Fin automatique prévue le {new Date(parsedBan.expiresAt).toLocaleString("fr-FR")}
              </p>
            </div>
          ) : null}
          {user.bannedAt ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Décision enregistrée le {new Date(user.bannedAt).toLocaleString("fr-FR")}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href={siteConfig.contactDiscordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-discord px-5 py-2.5 text-sm font-bold text-white"
            >
              Contacter sur Discord
            </a>
            <button
              onClick={() => void signOut()}
              className="rounded-full border border-white/10 px-5 py-2.5 text-sm font-bold"
            >
              Se déconnecter
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (siteStatus.isLocked && user?.role !== "founder" && !pathname.startsWith("/connexion")) {
    const reasonLabels: Record<string, string> = {
      maintenance: "Maintenance",
      technical_issue: "Problème technique",
      update: "Mise à jour",
      security: "Sécurité",
      custom: "Information",
    };
    return (
      <main className="grid min-h-screen place-items-center bg-background px-5">
        <section className="max-w-xl rounded-3xl border border-white/10 bg-[#111216] p-8 text-center">
          <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300">
            {reasonLabels[siteStatus.reasonType] ?? "Information"}
          </span>
          <h1 className="mt-5 text-3xl font-bold">{siteStatus.reasonTitle}</h1>
          <p className="mt-3 text-muted-foreground">{siteStatus.reasonMessage}</p>
          {siteConfig.maintenanceScheduled ? (
            <p className="mt-2 font-mono text-xs text-amber-300/80">
              Durée estimée : ~{siteConfig.maintenanceEtaMin} min
            </p>
          ) : null}
          {siteConfig.lockShowDiscord ? (
            <a
              href={siteConfig.contactDiscordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex rounded-full bg-discord px-5 py-2.5 text-sm font-bold text-white"
            >
              Rejoindre le Discord
            </a>
          ) : null}
          {siteConfig.lockShowFounderLogin ? (
            <div className="mt-5">
              <Link to="/connexion" className="text-xs text-muted-foreground hover:text-foreground">
                Accès Fondateur
              </Link>
            </div>
          ) : null}
        </section>
      </main>
    );
  }

  if (isTVMode && !isAdminRoute && !pathname.startsWith("/connexion")) {
    return (
      <>
        <TVShell pathname={pathname}>
          <Outlet />
        </TVShell>
        <CloudExtrasSync />
      </>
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
      {immersive ? null : <GlobalAnnouncementBanner />}
      <main className={immersive ? undefined : "pb-24 lg:pb-0"}>
        <Outlet />
      </main>
      {immersive ? null : <Footer />}
      {immersive || !siteConfig.playerMobileGestureBar ? null : <MobileTabBar />}
      <CloudExtrasSync />
      <Suspense fallback={null}>
        {isAdminRoute || !siteConfig.enableAmbientMusic ? null : (
          <AmbientMusic pathname={pathname} />
        )}
        {isAdminRoute || !siteConfig.aiEnabled || !siteConfig.aiCompanionEnabled ? null : (
          <AiCompanion pathname={pathname} />
        )}
        {immersive ? null : <EasterEggsStage />}
        {immersive ? null : <ChristmasSnow />}
      </Suspense>
      {isAdminRoute || !siteConfig.enableInfoBanner ? null : <InfoBannerOverlay />}
      {immersive ? null : <GlobalUtilities />}
      <OfflineIndicator />
    </>
  );
}
