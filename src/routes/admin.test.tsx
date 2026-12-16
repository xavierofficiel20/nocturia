import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext } from "@/lib/auth";
import { AdminDashboardShell } from "@/components/admin/AdminDashboardShell";
import { countAdminFeatures, getDefaultFeatureValues } from "@/lib/admin-features";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, to, ...rest }: { children?: ReactNode; to?: string }) => (
    <a href={to ?? "/"} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

// Recharts ResponsiveContainer needs a fixed size in jsdom
vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 600, height: 240 }}>{children}</div>
    ),
  };
});

describe("AdminDashboardPage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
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
              timeline: [
                { date: "2026-12-13", label: "13 déc.", signups: 5, active: 40, watches: 180 },
              ],
              topWatchedAnime: [
                { animeId: "1", title: "Solo Leveling", views: 412, uniqueProfiles: 118 },
              ],
              topListedAnime: [{ animeId: "1", title: "Solo Leveling", total: 210, favorites: 95 }],
              watchListByStatus: [{ status: "watching", label: "En cours", count: 800 }],
              languageBreakdown: [
                { language: "VOSTFR", count: 320 },
                { language: "VF", count: 140 },
              ],
              themeBreakdown: [{ theme: "violet", count: 290 }],
              roleBreakdown: [
                { role: "founder", label: "Fondateurs", count: 1 },
                { role: "staff", label: "Staff", count: 2 },
                { role: "user", label: "Membres", count: 417 },
              ],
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
                configuredProviders: ["nvidia"],
                primaryProvider: "nvidia",
                activeModel: "meta/llama-3.3-70b-instruct",
                toolCount: 27,
                maxTokensLimit: 4096,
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
        if (url.includes("/api/admin/config")) {
          return new Response(
            JSON.stringify({
              ok: true,
              totalFeatures: countAdminFeatures(),
              values: getDefaultFeatureValues(),
              modifiedCount: 1,
              preset: "production",
              updatedAt: null,
              updatedBy: null,
            }),
          );
        }
        if (url.includes("/api/admin/audit")) {
          return new Response(JSON.stringify({ ok: true, entries: [], total: 0 }));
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
        if (url.includes("/api/admin/moderation")) {
          return new Response(
            JSON.stringify({
              ok: true,
              config: {
                enabled: true,
                autoSuspend: true,
                sensitivity: "balanced",
                whitelistUserIds: [],
              },
              alerts: [],
              evaluations: [],
              activeSuspensions: [],
              aiIncidents: [],
              aiSuspensions: [],
              stats: {
                unreadAlerts: 0,
                activeAlerts: 0,
                activeSuspensions: 0,
                flaggedAccounts: 0,
                aiIncidentsTotal: 0,
                aiDangerousCount: 0,
                aiWarningCount: 0,
                aiAttentionCount: 0,
                activeAiSuspensions: 0,
              },
              lastScanAt: null,
              storage: "memory",
            }),
          );
        }
        if (url.includes("/api/admin/bots")) {
          return new Response(
            JSON.stringify({
              ok: true,
              reports: {},
              totals: { okCount: 7, warningCount: 0, criticalCount: 0, totalFindings: 0 },
              lastFullRunAt: null,
            }),
          );
        }
        if (url.includes("/api/admin/bans")) {
          return new Response(JSON.stringify({ ok: true, records: [] }));
        }
        if (url.includes("/api/admin/agents/state")) {
          return new Response(JSON.stringify({ ok: false }), { status: 404 });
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

  it("renders Ultra-Simplified mode by default, switches to Ultra-Complete NOC mode via the toggle button, and switches back", async () => {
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

    // 1. Mode Ultra-Simplifié affiché par défaut avec accès complet à toutes les fonctions
    expect(screen.getByTestId("admin-simple-view")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText("420").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText("Tout fonctionne parfaitement")).toBeInTheDocument();
    expect(screen.getByText("KiritoTest")).toBeInTheDocument();
    expect(screen.getAllByText(/Solo Leveling/i).length).toBeGreaterThanOrEqual(1);

    // Vérifie l'accès direct aux modules complets depuis le Mode Simplifié
    fireEvent.click(screen.getByTestId("simple-nav-security"));
    expect(screen.getByText(/Protection & 7 bots automatiques/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("simple-nav-features"));
    expect(screen.getByText(/Tous les réglages \(300\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("simple-nav-agents"));
    expect(screen.getByText(/Orchestrateur IA — 22 agents autonomes/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("simple-nav-essential"));

    // 2. Bascule en un clic vers le Mode Détaillé visuel
    fireEvent.click(screen.getByTestId("admin-mode-toggle"));
    await waitFor(() => {
      expect(screen.getByTestId("admin-expert-view")).toBeInTheDocument();
    });
    expect(screen.getByTestId("admin-mission-control")).toBeInTheDocument();
    expect(screen.getByText(/Activité de la plateforme/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Solo Leveling/i).length).toBeGreaterThanOrEqual(1);
    expect(window.localStorage.getItem("nocturia:admin-ui-mode")).toBe("expert");

    // 3. Test du terminal CLI temps réel intégré au mode Ultra-Complet
    fireEvent.click(screen.getByRole("button", { name: /TERMINAL CLI/i }));
    const cliInput = screen.getByPlaceholderText(/Entrez une commande/i);
    fireEvent.change(cliInput, { target: { value: "status" } });
    fireEvent.submit(cliInput.closest("form")!);
    expect(screen.getByText(/MEMBRES=420/i)).toBeInTheDocument();

    // 4. Navigation dans les modules avancés : 300 Fonctions, Audit/Logs, Orchestrateur 22 Agents
    fireEvent.click(screen.getAllByRole("button", { name: /Centre 300 Fonctions/i })[0]!);
    await waitFor(() => {
      expect(screen.getByText(/Centre de contrôle — 300 fonctionnalités/i)).toBeInTheDocument();
    });

    const filterInput = screen.getByPlaceholderText(/Filtrer les 300 fonctionnalités/i);
    fireEvent.change(filterInput, { target: { value: "F002" } });
    expect(screen.getByText("Intervalle de rafraîchissement")).toBeInTheDocument();
    expect(screen.getByText("1 / 300")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Audit & Outils/i })[0]!);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Logs du site/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Logs du site/i }));
    expect(
      screen.getAllByText("Connexion Discord réussie pour KiritoTest").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Source : Supabase")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Orchestrateur IA/i })[0]!);
    await waitFor(() => {
      expect(
        screen.getByText(/Centre de Contrôle & Orchestrateur Multi-Agents \(22 agents\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/0 \/ 40 RPM/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Simulations de Crise — Résolution 100% Autonome/i),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Intrus BDD/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: /Faille Sécurité/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /DDoS \/ 40 RPM/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ultra-détaillé/i })).toBeInTheDocument();

    // 5. Retour en un clic vers l'interface Ultra-Simplifiée
    fireEvent.click(screen.getByTestId("admin-mode-toggle"));
    await waitFor(() => {
      expect(screen.getByTestId("admin-simple-view")).toBeInTheDocument();
    });
    expect(window.localStorage.getItem("nocturia:admin-ui-mode")).toBe("simple");
  }, 20_000);
});
