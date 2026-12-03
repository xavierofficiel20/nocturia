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
import { useEffect, useState, type ReactNode } from "react";
import { Analytics } from "@vercel/analytics/react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { ThemeProvider } from "../lib/theme";
import { Navbar } from "../components/nocturia/Navbar";
import { Footer } from "../components/nocturia/Footer";
import { InfoBannerOverlay } from "../components/nocturia/InfoBannerOverlay";
import { ChristmasSnow } from "../components/nocturia/ChristmasSnow";
import { ChristmasThemeProvider } from "../context/ChristmasThemeContext";
import { ProfileProvider } from "../lib/profiles";
import { AuthProvider, useAuth } from "../lib/auth";
import { ShieldAlert } from "lucide-react";
import { useChristmasTheme } from "../context/ChristmasThemeContext";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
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
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Nocturia — Streaming d'animés" },
      {
        name: "description",
        content:
          "Nocturia, la plateforme de streaming d'animés : tendances, saisons, catalogue et ta liste.",
      },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "Nocturia — Streaming d'animés" },
      {
        property: "og:description",
        content: "Tendances, saisons, catalogue et ta liste d'animés sur Nocturia.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const { mode } = useChristmasTheme();

  return (
    <html
      lang="fr"
      data-theme="violet"
      data-glass-blur="normal"
      data-radius="rounded"
      data-density="normal"
      data-language="VOSTFR"
      data-cinema-mode="false"
      data-christmas={mode}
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
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <ProfileProvider>
            <ChristmasThemeProvider>
              <RootContent />
            </ChristmasThemeProvider>
          </ProfileProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function RootContent() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const immersive = pathname.startsWith("/profils") || pathname.startsWith("/connexion");
  const { user, signOut } = useAuth();
  const [siteStatus, setSiteStatus] = useState({
    isLocked: false,
    reasonType: "maintenance",
    reasonTitle: "Site en maintenance",
    reasonMessage: "Nocturia est temporairement indisponible.",
  });

  useEffect(() => {
    const loadStatus = async () => {
      try {
        const response = await fetch("/api/site/status", {
          cache: "no-store",
          credentials: "include",
        });
        if (!response.ok) return;
        const data = await response.json();
        setSiteStatus({
          isLocked: Boolean(data.isLocked),
          reasonType: typeof data.reasonType === "string" ? data.reasonType : "maintenance",
          reasonTitle:
            typeof data.reasonTitle === "string" ? data.reasonTitle : "Site en maintenance",
          reasonMessage:
            typeof data.reasonMessage === "string"
              ? data.reasonMessage
              : "Nocturia est temporairement indisponible.",
        });
      } catch (error) {
        console.error("[Root] Impossible de charger le statut du site:", error);
      }
    };
    void loadStatus();
  }, []);

  if (user?.isBanned && user.id !== "1409981197043372164") {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-5">
        <section className="max-w-lg rounded-3xl border border-red-500/20 bg-[#111216] p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-400" />
          <h1 className="mt-4 text-3xl font-extrabold">Compte suspendu</h1>
          <p className="mt-3 text-muted-foreground">
            {user.banReason ?? "Votre compte a été suspendu."}
          </p>
          {user.bannedAt ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {new Date(user.bannedAt).toLocaleString("fr-FR")}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href="https://discord.gg/B2umQkPBFS"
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

  if (siteStatus.isLocked && user?.role !== "founder") {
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
          <h1 className="mt-5 text-3xl font-extrabold">{siteStatus.reasonTitle}</h1>
          <p className="mt-3 text-muted-foreground">{siteStatus.reasonMessage}</p>
          <a
            href="https://discord.gg/B2umQkPBFS"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex rounded-full bg-discord px-5 py-2.5 text-sm font-bold text-white"
          >
            Rejoindre le Discord
          </a>
          <div className="mt-5">
            <Link to="/connexion" className="text-xs text-muted-foreground hover:text-foreground">
              Accès Fondateur
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <>
      {siteStatus.isLocked && user?.role === "founder" ? (
        <div className="fixed left-1/2 top-20 z-40 -translate-x-1/2 rounded-full border border-amber-400/20 bg-amber-400/10 px-4 py-2 text-xs font-bold text-amber-300">
          Mode verrouillage actif —{" "}
          <a href="/admin" className="underline">
            Gérer dans /admin
          </a>
        </div>
      ) : null}
      {immersive ? null : <Navbar />}
      <main>
        <Outlet />
      </main>
      {immersive ? null : <Footer />}
      <InfoBannerOverlay />
      {immersive ? null : <ChristmasSnow />}
    </>
  );
}
