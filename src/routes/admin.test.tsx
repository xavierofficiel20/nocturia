import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext } from "@/lib/auth";
import { AdminDashboardShell } from "@/components/admin/AdminDashboardShell";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, to, ...rest }: { children?: ReactNode; to?: string }) => (
    <a href={to ?? "/"} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

describe("AdminDashboardPage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/admin/stats")) {
          return new Response(
            JSON.stringify({
              ok: true,
              configured: true,
              counts: {
                users: 420,
                banned: 4,
                active24h: 88,
                active7d: 215,
                new7d: 31,
                new30d: 112,
                staff: 3,
                founders: 1,
                profiles: 610,
                history: 4820,
                list: 1940,
              },
              derived: {
                active24hRatePct: 21,
                banRatePct: 1,
                staffRatioPct: 0.7,
                avgProfilesPerUser: 1.5,
                avgEpisodesPerUser: 11.5,
                avgListPerUser: 4.6,
              },
              server: {
                uptimeSeconds: 7200,
                node: "v22.0.0",
                platform: "linux",
                memoryMb: 180,
                heapUsedMb: 92,
                heapTotalMb: 128,
                externalMb: 14,
              },
            }),
          );
        }
        if (url.includes("/api/admin/analytics")) {
          return new Response(
            JSON.stringify({
              ok: true,
              configured: true,
              days: 30,
              timeline: [],
              topWatchedAnime: [
                { animeId: "1", title: "Solo Leveling", views: 412, uniqueProfiles: 118 },
              ],
              topListedAnime: [{ animeId: "2", title: "Frieren", total: 96, favorites: 41 }],
              watchListByStatus: [],
              languageBreakdown: [{ language: "VOSTFR", count: 80 }],
              themeBreakdown: [{ theme: "velours", count: 60 }],
              roleBreakdown: [],
              accountHealth: {
                total: 420,
                active24h: 88,
                active7d: 215,
                active30d: 340,
                inactive30d: 80,
                banned: 4,
              },
              engagement: {
                avgProfilesPerUser: 1.5,
                avgEpisodesPerUser: 11.5,
                avgListPerUser: 4.6,
                favoriteRatePct: 28.4,
                completionRatePct: 41.2,
                retention7dPct: 51.2,
                retention30dPct: 81.0,
              },
              aiStatus: {
                configuredProviders: [],
                primaryProvider: null,
                activeModel: "",
                toolCount: 0,
                maxTokensLimit: null,
                rateLimitPerMin: 40,
              },
            }),
          );
        }
        if (url.includes("/api/admin/users")) {
          return new Response(
            JSON.stringify({
              ok: true,
              users: [
                {
                  discordId: "999999999999999999",
                  username: "KiritoTest",
                  avatar: null,
                  role: "user",
                  isOwner: false,
                  discordCreatedAt: "2022-01-01T00:00:00.000Z",
                  createdAt: "2026-12-01T00:00:00.000Z",
                  lastLoginAt: "2026-12-13T10:00:00.000Z",
                  isBanned: false,
                  banReason: null,
                  bannedAt: null,
                  profilesCount: 2,
                  historyCount: 45,
                  watchListCount: 18,
                  lastWatched: { title: "Solo Leveling", episode: 12 },
                },
              ],
            }),
          );
        }
        if (url.includes("/api/admin/bans")) {
          return new Response(JSON.stringify({ ok: true, records: [] }));
        }
        if (url.includes("/api/admin/config")) {
          return new Response(
            JSON.stringify({
              ok: true,
              totalFeatures: 300,
              values: { catalog_enable_vf: true },
              modifiedCount: 0,
              preset: "production",
              updatedAt: null,
              updatedBy: null,
            }),
          );
        }
        if (url.includes("/api/admin/logs")) {
          return new Response(
            JSON.stringify({
              ok: true,
              source: "supabase",
              total: 1,
              logs: [
                {
                  id: "log_1",
                  createdAt: "2026-12-13T12:05:00.000Z",
                  category: "auth",
                  level: "success",
                  eventType: "auth:login",
                  userId: "999",
                  username: "KiritoTest",
                  path: "/api/auth/discord/callback",
                  method: "GET",
                  statusCode: 302,
                  details: "Connexion Discord réussie pour KiritoTest",
                  metadata: {},
                },
              ],
            }),
          );
        }
        if (url.includes("/api/admin/audit")) {
          return new Response(
            JSON.stringify({
              ok: true,
              total: 1,
              entries: [
                {
                  id: "aud_1",
                  at: "2026-12-13T12:10:00.000Z",
                  actorId: "1409981197043372164",
                  actorName: "FondateurNocturia",
                  actorRole: "founder",
                  action: "config:update",
                  target: "catalog_enable_vf",
                  details: "1 paramètre mis à jour",
                  severity: "info",
                },
              ],
            }),
          );
        }
        if (url.includes("/api/admin/health")) {
          return new Response(
            JSON.stringify({
              ok: true,
              checkedAt: "2026-12-13T12:00:00.000Z",
              services: [
                {
                  key: "anilist",
                  name: "AniList GraphQL",
                  category: "Catalogue",
                  ok: true,
                  status: 200,
                  latency: 142,
                  stats: {
                    samples: 4,
                    avg: 150,
                    min: 120,
                    p50: 145,
                    p95: 190,
                    max: 190,
                    uptime: 100,
                  },
                  history: [120, 145, 190, 142],
                },
              ],
              database: {
                key: "database",
                name: "Supabase PostgreSQL",
                category: "Base de données",
                ok: true,
                status: 200,
                latency: 48,
                configured: true,
                stats: { samples: 4, avg: 50, min: 40, p50: 48, p95: 62, max: 62, uptime: 100 },
                history: [40, 50, 62, 48],
              },
              server: {
                uptimeSeconds: 7200,
                node: "v22.0.0",
                platform: "linux",
                memoryMb: 180,
                heapUsedMb: 92,
                heapTotalMb: 128,
                externalMb: 14,
              },
            }),
          );
        }
        if (url.includes("/api/admin/site-status") && init?.method === "PUT") {
          const parsed = JSON.parse(String(init.body ?? "{}"));
          return new Response(JSON.stringify({ ok: true, siteStatus: parsed }));
        }
        return new Response(JSON.stringify({ ok: true, isLocked: false }));
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders access denied gate for non-admin users", () => {
    render(
      <AuthContext.Provider
        value={{
          user: null,
          shieldBan: null,
          loading: false,
          isAuthenticated: false,
          signInWithDiscord: vi.fn(),
          signOut: vi.fn(),
          refreshUser: vi.fn(),
        }}
      >
        <AdminDashboardShell />
      </AuthContext.Provider>,
    );
    expect(screen.getByText("Accès réservé")).toBeInTheDocument();
  });

  it("renders simplified admin dashboard with back link and all non-bot/non-AI features", async () => {
    render(
      <AuthContext.Provider
        value={{
          user: {
            id: "1409981197043372164",
            discordAvatarUrl: null,
            discordUsername: "FondateurNocturia",
            role: "founder",
            canAccessAdmin: true,
          },
          shieldBan: null,
          loading: false,
          isAuthenticated: true,
          signInWithDiscord: vi.fn(),
          signOut: vi.fn(),
          refreshUser: vi.fn(),
        }}
      >
        <AdminDashboardShell />
      </AuthContext.Provider>,
    );

    expect(screen.getByTestId("admin-simple-view")).toBeInTheDocument();
    expect(screen.getByTestId("admin-back-link")).toHaveAttribute("href", "/");

    await waitFor(() => {
      expect(screen.getAllByText("420").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText("Tout fonctionne")).toBeInTheDocument();
    expect(screen.getByText("Solo Leveling")).toBeInTheDocument();
    expect(screen.getByText("Frieren")).toBeInTheDocument();
    expect(screen.getByText("AniList GraphQL")).toBeInTheDocument();

    // Ensure no bots / AI orchestrator UI exists
    expect(screen.queryByText(/Orchestrateur/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/7 Bots/i)).not.toBeInTheDocument();

    // Site lock toggle
    fireEvent.click(screen.getByTestId("admin-site-lock-btn"));
    await waitFor(() => {
      expect(screen.getByText("Rouvrir le site")).toBeInTheDocument();
    });

    // Members + Ban Shield tab
    fireEvent.click(screen.getByTestId("admin-tab-members"));
    expect(screen.getByText("KiritoTest")).toBeInTheDocument();
    expect(screen.getByText(/Bouclier IP/i)).toBeInTheDocument();

    // Site & Réglages tab
    fireEvent.click(screen.getByTestId("admin-tab-settings"));
    expect(screen.getByText("Réglages de la plateforme")).toBeInTheDocument();
    expect(screen.getByText("Activer les versions VF")).toBeInTheDocument();

    // Logs & Audit tab
    fireEvent.click(screen.getByTestId("admin-tab-logs"));
    expect(screen.getByText("Connexion Discord réussie pour KiritoTest")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Audit admin/i));
    expect(screen.getByText(/1 paramètre mis à jour/i)).toBeInTheDocument();
  });
});
