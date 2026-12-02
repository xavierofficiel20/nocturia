const INVITE_CODE = "B2umQkPBFS";
const INVITE_URL = `https://discord.gg/${INVITE_CODE}`;
const DISCORD_STATS_URL = `https://discord.com/api/v10/invites/${INVITE_CODE}?with_counts=true&with_expiration=true`;

interface DiscordStats {
  ok: boolean;
  memberCount: number;
  onlineCount: number;
  boostCount: number;
  serverName: string;
  inviteUrl: string;
}

let statsCache: { expiresAt: number; stats: DiscordStats } | null = null;

function jsonStats(stats: DiscordStats, status = 200): Response {
  return new Response(JSON.stringify(stats), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}

function fallbackStats(): DiscordStats {
  if (statsCache) return statsCache.stats;
  return {
    ok: true,
    memberCount: 0,
    onlineCount: 0,
    boostCount: 0,
    serverName: "Nocturia",
    inviteUrl: INVITE_URL,
  };
}

export async function handleDiscordStats(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/discord/stats") return null;
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "Méthode non autorisée" }), {
      status: 405,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  }

  if (statsCache && statsCache.expiresAt > Date.now()) {
    return jsonStats(statsCache.stats);
  }

  try {
    const response = await fetch(DISCORD_STATS_URL, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "Nocturia/1.0",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error(`[Discord Stats] Discord a répondu ${response.status} ${response.statusText}`);
      const fallback = fallbackStats();
      return jsonStats(fallback, 200);
    }

    const payload = (await response.json()) as {
      approximate_member_count?: unknown;
      approximate_presence_count?: unknown;
      guild?: {
        name?: unknown;
        description?: unknown;
        premium_subscription_count?: unknown;
      } | null;
    };

    const stats: DiscordStats = {
      ok: true,
      memberCount:
        Number(payload.approximate_member_count) > 0 ? Number(payload.approximate_member_count) : 0,
      onlineCount:
        Number(payload.approximate_presence_count) > 0
          ? Number(payload.approximate_presence_count)
          : 0,
      boostCount:
        Number(payload.guild?.premium_subscription_count) > 0
          ? Number(payload.guild?.premium_subscription_count)
          : 0,
      serverName:
        typeof payload.guild?.name === "string" && payload.guild.name.trim()
          ? payload.guild.name
          : "Nocturia",
      inviteUrl: INVITE_URL,
    };

    statsCache = {
      expiresAt: Date.now() + 60_000,
      stats,
    };
    return jsonStats(stats);
  } catch (error) {
    console.error("[Discord Stats] Impossible de joindre l'API Discord:", error);
    return jsonStats(fallbackStats(), 200);
  }
}
