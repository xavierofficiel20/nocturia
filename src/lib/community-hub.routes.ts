import { getSessionFromRequest } from "./auth.server";
import { buildDiscordAvatarUrl } from "./discord-avatar";
import {
  BADGE_RARITY_META,
  computeEffectiveRankXp,
  computeNocturiaBadges,
  getPlayerRank,
} from "./nocturia-extras";
import { getMemoryPinnedForProfile } from "./pro-features.routes";
import { getOptionalSupabaseServer } from "./supabase.server";
import { resolvePinnedTopFive, type TasteEntry } from "./taste-compatibility";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "cache-control": "no-store",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isDiscordId(value: string): boolean {
  return /^\d{15,24}$/.test(value);
}

function safeImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export interface LeaderboardEntry {
  rankPosition: number;
  profileId: string;
  displayName: string;
  avatarUrl: string | null;
  totalXp: number;
  rankLevel: number;
  rankLabel: string;
  rankColor: string;
  gamesPlayed: number;
  bestStreak: number;
  weeklyScore: number;
  bestScores: Record<string, number>;
  isCurrentUser: boolean;
}

export interface PublicProfileData {
  profileId: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  accentGradient: string;
  joinedAt: string;
  rankLevel: number;
  maxRank: number;
  rankLabel: string;
  rankColor: string;
  totalXp: number;
  gamesPlayed: number;
  bestStreak: number;
  bestScores: Record<string, number>;
  watchListCount: number;
  episodesWatched: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  highestRarityLabel: string | null;
  topShowcase: {
    animeId: number;
    title: string;
    coverImage: string | null;
    status: string;
    isFavorite: boolean;
  }[];
  pinnedTop5: {
    animeId: number;
    title: string;
    coverImage: string | null;
    status: string;
    isFavorite: boolean;
  }[];
  watchListItems: TasteEntry[];
  collections: {
    id: string;
    name: string;
    animeIds: number[];
  }[];
}

export interface CommunityMemberPreview {
  profileId: string;
  displayName: string;
  avatarUrl: string | null;
  accentGradient: string;
  rankLevel: number;
  rankLabel: string;
  watchListCount: number;
  isCurrentUser: boolean;
  watchListItems: TasteEntry[];
}

async function handleGetLeaderboard(request: Request): Promise<Response> {
  const supabase = getOptionalSupabaseServer();
  const session = getSessionFromRequest(request);

  if (!supabase) {
    return jsonResponse({
      ok: true,
      cloudAvailable: false,
      entries: [],
      currentUserEntry: null,
    });
  }

  try {
    const { data: statsRows, error: statsError } = await supabase
      .from("arcade_stats")
      .select("user_id, total_xp, games_played, best_streak, best_scores")
      .order("total_xp", { ascending: false })
      .limit(30);

    if (statsError) {
      return jsonResponse({ ok: false, error: "Erreur lecture classement" }, 500);
    }

    const rows = statsRows ?? [];
    const userIds = rows.map((r) => String(r.user_id));

    if (userIds.length === 0) {
      return jsonResponse({
        ok: true,
        cloudAvailable: true,
        entries: [],
        currentUserEntry: null,
      });
    }

    const weekAgoIso = new Date(Date.now() - 7 * 86400_000).toISOString();

    const [usersRes, profilesRes, weeklyRoundsRes] = await Promise.all([
      supabase.from("users").select("discord_id, username, avatar").in("discord_id", userIds),
      supabase
        .from("profiles")
        .select("id, user_id, name, avatar_source, avatar_url, is_primary")
        .in("user_id", userIds)
        .order("is_primary", { ascending: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("arcade_rounds")
        .select("user_id, score")
        .in("user_id", userIds)
        .gte("played_at", weekAgoIso),
    ]);

    const userMap = new Map<string, { username: string; avatar: string | null }>();
    for (const u of usersRes.data ?? []) {
      userMap.set(String(u.discord_id), {
        username: typeof u.username === "string" ? u.username : "Joueur Nocturia",
        avatar: typeof u.avatar === "string" ? u.avatar : null,
      });
    }

    const profileMap = new Map<
      string,
      { id: string; name: string; avatarSource: string; avatarUrl: string | null }
    >();
    for (const p of profilesRes.data ?? []) {
      const uid = String(p.user_id);
      if (!profileMap.has(uid)) {
        profileMap.set(uid, {
          id: String(p.id),
          name: typeof p.name === "string" ? p.name : "Profil Nocturia",
          avatarSource: typeof p.avatar_source === "string" ? p.avatar_source : "initial",
          avatarUrl: typeof p.avatar_url === "string" ? p.avatar_url : null,
        });
      }
    }

    const weeklyScoreMap = new Map<string, number>();
    for (const wr of weeklyRoundsRes.data ?? []) {
      const uid = String(wr.user_id);
      weeklyScoreMap.set(uid, (weeklyScoreMap.get(uid) ?? 0) + (Number(wr.score) || 0));
    }

    const entries: LeaderboardEntry[] = rows.map((row, idx) => {
      const uid = String(row.user_id);
      const u = userMap.get(uid);
      const prof = profileMap.get(uid);
      const totalXp = Math.max(0, Number(row.total_xp) || 0);
      const rank = getPlayerRank(totalXp);

      const avatarUrl =
        prof?.avatarSource === "anilist" && prof.avatarUrl
          ? safeImageUrl(prof.avatarUrl)
          : buildDiscordAvatarUrl(uid, prof?.avatarUrl ?? u?.avatar, 128);

      const cleanScores: Record<string, number> = {};
      if (
        row.best_scores &&
        typeof row.best_scores === "object" &&
        !Array.isArray(row.best_scores)
      ) {
        for (const [k, v] of Object.entries(row.best_scores as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            cleanScores[k] = Math.max(0, Math.round(v));
          }
        }
      }

      return {
        rankPosition: idx + 1,
        profileId: prof?.id ?? uid,
        displayName: prof?.name || u?.username || "Joueur Nocturia",
        avatarUrl,
        totalXp,
        rankLevel: rank.level,
        rankLabel: rank.label,
        rankColor: rank.tierColor,
        gamesPlayed: Math.max(0, Number(row.games_played) || 0),
        bestStreak: Math.max(0, Number(row.best_streak) || 0),
        weeklyScore: weeklyScoreMap.get(uid) ?? 0,
        bestScores: cleanScores,
        isCurrentUser: Boolean(session && session.discordId === uid),
      };
    });

    const currentUserEntry = entries.find((e) => e.isCurrentUser) ?? null;

    return jsonResponse({
      ok: true,
      cloudAvailable: true,
      entries,
      currentUserEntry,
    });
  } catch (error) {
    console.error("[Community Hub] Leaderboard error:", error);
    return jsonResponse({ ok: false, error: "Impossible de charger le classement." }, 500);
  }
}

async function handleGetPublicProfile(identifier: string): Promise<Response> {
  if (!isUuid(identifier) && !isDiscordId(identifier)) {
    return jsonResponse({ ok: false, error: "Identifiant de profil invalide." }, 400);
  }

  const supabase = getOptionalSupabaseServer();
  if (!supabase) {
    return jsonResponse({ ok: false, cloudAvailable: false, error: "Base non configurée." }, 503);
  }

  try {
    interface PublicProfileDbRow {
      id: string;
      user_id: string;
      name: string | null;
      bio: string | null;
      avatar_source: string | null;
      avatar_url: string | null;
      banner_source: string | null;
      banner_url: string | null;
      accent_gradient: string | null;
      is_primary: boolean | null;
      created_at: string | null;
      pinned_anime_ids?: unknown;
    }

    const fetchProfileRow = async (
      withPinnedColumn: boolean,
    ): Promise<{ data: PublicProfileDbRow | null; error: { message?: string } | null }> => {
      const profileQuery = withPinnedColumn
        ? supabase
            .from("profiles")
            .select(
              "id, user_id, name, bio, avatar_source, avatar_url, banner_source, banner_url, accent_gradient, is_primary, created_at, pinned_anime_ids",
            )
        : supabase
            .from("profiles")
            .select(
              "id, user_id, name, bio, avatar_source, avatar_url, banner_source, banner_url, accent_gradient, is_primary, created_at",
            );
      const res = isUuid(identifier)
        ? await profileQuery.eq("id", identifier).maybeSingle()
        : await profileQuery
            .eq("user_id", identifier)
            .order("is_primary", { ascending: false })
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();
      return {
        data: (res.data as unknown as PublicProfileDbRow | null) ?? null,
        error: res.error,
      };
    };

    let { data: profileRow, error: profileErr } = await fetchProfileRow(true);
    if (profileErr && /pinned_anime_ids/i.test(profileErr.message ?? "")) {
      const retry = await fetchProfileRow(false);
      profileRow = retry.data;
      profileErr = retry.error;
    }

    if (profileErr || !profileRow) {
      return jsonResponse({ ok: false, error: "Profil introuvable." }, 404);
    }

    const userId = String(profileRow.user_id);
    const profileId = String(profileRow.id);

    const [userRes, arcadeRes, watchRes, collectionsRes, extrasRes, secretsRes] = await Promise.all(
      [
        supabase
          .from("users")
          .select("discord_id, username, avatar")
          .eq("discord_id", userId)
          .maybeSingle(),
        supabase
          .from("arcade_stats")
          .select("total_xp, games_played, best_streak, best_scores")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("watch_list")
          .select("anime_id, title, cover_image, status, is_favorite, episode")
          .eq("profile_id", profileId)
          .limit(200),
        supabase
          .from("custom_collections")
          .select("id, name, custom_collection_items(anime_id)")
          .eq("profile_id", profileId)
          .order("created_at", { ascending: false })
          .limit(12),
        supabase
          .from("user_extras")
          .select("best_streak_days, bingo_checked")
          .eq("profile_id", profileId)
          .maybeSingle(),
        supabase
          .from("community_poll_votes")
          .select("poll_id")
          .eq("user_id", userId)
          .like("poll_id", "__secret__%"),
      ],
    );

    const storedXp = Math.max(0, Number(arcadeRes.data?.total_xp) || 0);

    const cleanScores: Record<string, number> = {};
    if (
      arcadeRes.data?.best_scores &&
      typeof arcadeRes.data.best_scores === "object" &&
      !Array.isArray(arcadeRes.data.best_scores)
    ) {
      for (const [k, v] of Object.entries(arcadeRes.data.best_scores as Record<string, unknown>)) {
        if (typeof v === "number" && Number.isFinite(v)) {
          cleanScores[k] = Math.max(0, Math.round(v));
        }
      }
    }

    const watchRows = watchRes.data ?? [];
    const episodesWatched = watchRows.reduce(
      (sum, row) => sum + Math.max(0, Number(row.episode) || 0),
      0,
    );
    const favoritesCount = watchRows.filter(
      (row) => Boolean(row.is_favorite) || row.status === "Favoris",
    ).length;
    const completedCount = watchRows.filter((row) => row.status === "Terminés").length;
    const totalXp = computeEffectiveRankXp(storedXp, episodesWatched);
    const rank = getPlayerRank(totalXp);

    const collections = (collectionsRes.data ?? []).map((col) => {
      const items = Array.isArray(col.custom_collection_items)
        ? (col.custom_collection_items as { anime_id?: unknown }[])
        : [];
      return {
        id: String(col.id),
        name: typeof col.name === "string" ? col.name : "Collection",
        animeIds: items
          .map((it) => Number(it.anime_id))
          .filter((id) => Number.isSafeInteger(id) && id > 0),
      };
    });

    const computedBadges = computeNocturiaBadges({
      watchListCount: watchRows.length,
      episodesWatched,
      notesCount: 0,
      favoritesCount,
      completedCount,
      extras: {
        recentlyViewed: [],
        tagsByAnime: {},
        momentsByAnime: {},
        collections: collections.map((c) => ({ ...c, createdAt: 0 })),
        compareItems: [],
        yearlyGoalEpisodes: 100,
        streakDays: Number(extrasRes.data?.best_streak_days) || 1,
        bestStreakDays: Number(extrasRes.data?.best_streak_days) || 1,
        lastActiveDate: null,
        gameStats: {
          totalXp,
          gamesPlayed: Number(arcadeRes.data?.games_played) || 0,
          bestStreak: Number(arcadeRes.data?.best_streak) || 0,
          bestScores: cleanScores,
          recentRounds: [],
        },
        pollVotes: {},
        bingoChecked: Array.isArray(extrasRes.data?.bingo_checked)
          ? extrasRes.data.bingo_checked
          : [],
        hiddenAnimeIds: [],
        discoveredSecrets: (secretsRes.data ?? [])
          .map((row) =>
            typeof row.poll_id === "string" && row.poll_id.startsWith("__secret__")
              ? row.poll_id.slice("__secret__".length)
              : "",
          )
          .filter(Boolean),
      },
    });

    const unlockedBadges = computedBadges.filter((b) => b.unlocked);
    const highestRarity = unlockedBadges.sort(
      (a, b) => BADGE_RARITY_META[b.rarity].order - BADGE_RARITY_META[a.rarity].order,
    )[0]?.rarity;

    const watchListItems: TasteEntry[] = watchRows
      .map((row) => ({
        animeId: Number(row.anime_id),
        title: typeof row.title === "string" ? row.title : `Animé #${row.anime_id}`,
        coverImage: safeImageUrl(row.cover_image),
        status: typeof row.status === "string" ? row.status : "En cours",
        isFavorite: Boolean(row.is_favorite),
        episode: Math.max(0, Number(row.episode) || 0),
      }))
      .filter((item) => Number.isSafeInteger(item.animeId) && item.animeId > 0);

    const rawPinned = profileRow.pinned_anime_ids;
    const pinnedIdsFromDb = Array.isArray(rawPinned)
      ? rawPinned.map((v) => Number(v)).filter((n) => Number.isSafeInteger(n) && n > 0)
      : [];
    const effectivePinnedIds =
      pinnedIdsFromDb.length > 0 ? pinnedIdsFromDb : getMemoryPinnedForProfile(profileId);

    const pinnedTop5 = resolvePinnedTopFive(effectivePinnedIds, watchListItems, {
      fallbackToFavorites: true,
    }).map(({ animeId, title, coverImage, status, isFavorite }) => ({
      animeId,
      title,
      coverImage,
      status,
      isFavorite,
    }));

    const topShowcase = [...watchListItems]
      .sort(
        (a, b) =>
          Number(b.isFavorite) - Number(a.isFavorite) || (b.episode ?? 0) - (a.episode ?? 0),
      )
      .slice(0, 6)
      .map(({ animeId, title, coverImage, status, isFavorite }) => ({
        animeId,
        title,
        coverImage,
        status,
        isFavorite,
      }));

    const avatarUrl =
      profileRow.avatar_source === "anilist"
        ? safeImageUrl(profileRow.avatar_url)
        : profileRow.avatar_source === "discord"
          ? buildDiscordAvatarUrl(
              userId,
              typeof profileRow.avatar_url === "string"
                ? profileRow.avatar_url
                : typeof userRes.data?.avatar === "string"
                  ? userRes.data.avatar
                  : null,
              256,
            )
          : null;

    const bannerUrl =
      profileRow.banner_source === "anilist" || profileRow.banner_source === "discord"
        ? safeImageUrl(profileRow.banner_url)
        : null;

    const profile: PublicProfileData = {
      profileId,
      displayName:
        typeof profileRow.name === "string" && profileRow.name.trim()
          ? profileRow.name
          : typeof userRes.data?.username === "string"
            ? userRes.data.username
            : "Membre Nocturia",
      bio: typeof profileRow.bio === "string" ? profileRow.bio : "",
      avatarUrl,
      bannerUrl,
      accentGradient:
        typeof profileRow.accent_gradient === "string"
          ? profileRow.accent_gradient
          : "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
      joinedAt:
        typeof profileRow.created_at === "string"
          ? profileRow.created_at
          : new Date().toISOString(),
      rankLevel: rank.level,
      maxRank: rank.maxLevel,
      rankLabel: rank.label,
      rankColor: rank.tierColor,
      totalXp,
      gamesPlayed: Math.max(0, Number(arcadeRes.data?.games_played) || 0),
      bestStreak: Math.max(0, Number(arcadeRes.data?.best_streak) || 0),
      bestScores: cleanScores,
      watchListCount: watchRows.length,
      episodesWatched,
      unlockedBadgesCount: unlockedBadges.length,
      totalBadgesCount: computedBadges.length,
      highestRarityLabel: highestRarity ? BADGE_RARITY_META[highestRarity].label : null,
      topShowcase,
      pinnedTop5,
      watchListItems,
      collections,
    };

    return jsonResponse({ ok: true, profile });
  } catch (error) {
    console.error("[Community Hub] Public profile error:", error);
    return jsonResponse({ ok: false, error: "Erreur lecture profil public." }, 500);
  }
}

async function handleGetMembersDirectory(request: Request): Promise<Response> {
  const supabase = getOptionalSupabaseServer();
  const session = getSessionFromRequest(request);

  if (!supabase) {
    return jsonResponse({ ok: true, cloudAvailable: false, members: [] });
  }

  try {
    const { data: profilesData, error: profilesErr } = await supabase
      .from("profiles")
      .select("id, user_id, name, avatar_source, avatar_url, accent_gradient, is_primary")
      .eq("is_primary", true)
      .order("updated_at", { ascending: false })
      .limit(16);

    if (profilesErr || !profilesData || profilesData.length === 0) {
      return jsonResponse({ ok: true, cloudAvailable: true, members: [] });
    }

    const profileIds = profilesData.map((p) => String(p.id));
    const userIds = Array.from(new Set(profilesData.map((p) => String(p.user_id))));

    const [usersRes, arcadeRes, watchRes] = await Promise.all([
      supabase.from("users").select("discord_id, username, avatar").in("discord_id", userIds),
      supabase.from("arcade_stats").select("user_id, total_xp").in("user_id", userIds),
      supabase
        .from("watch_list")
        .select("profile_id, anime_id, title, cover_image, status, is_favorite, episode")
        .in("profile_id", profileIds)
        .limit(800),
    ]);

    const userMap = new Map<string, { username: string; avatar: string | null }>();
    for (const u of usersRes.data ?? []) {
      userMap.set(String(u.discord_id), {
        username: typeof u.username === "string" ? u.username : "Membre Nocturia",
        avatar: typeof u.avatar === "string" ? u.avatar : null,
      });
    }

    const xpMap = new Map<string, number>();
    for (const a of arcadeRes.data ?? []) {
      xpMap.set(String(a.user_id), Math.max(0, Number(a.total_xp) || 0));
    }

    const watchByProfile = new Map<string, TasteEntry[]>();
    for (const row of watchRes.data ?? []) {
      const pid = String(row.profile_id);
      const animeId = Number(row.anime_id);
      if (!Number.isSafeInteger(animeId) || animeId <= 0) continue;
      const list = watchByProfile.get(pid) ?? [];
      list.push({
        animeId,
        title: typeof row.title === "string" ? row.title : `Animé #${animeId}`,
        coverImage: safeImageUrl(row.cover_image),
        status: typeof row.status === "string" ? row.status : "En cours",
        isFavorite: Boolean(row.is_favorite),
        episode: Math.max(0, Number(row.episode) || 0),
      });
      watchByProfile.set(pid, list);
    }

    const members: CommunityMemberPreview[] = profilesData
      .map((p) => {
        const pid = String(p.id);
        const uid = String(p.user_id);
        const u = userMap.get(uid);
        const rank = getPlayerRank(xpMap.get(uid) ?? 0);
        const list = watchByProfile.get(pid) ?? [];
        const avatarUrl =
          p.avatar_source === "anilist"
            ? safeImageUrl(p.avatar_url)
            : p.avatar_source === "discord"
              ? buildDiscordAvatarUrl(
                  uid,
                  typeof p.avatar_url === "string" ? p.avatar_url : (u?.avatar ?? null),
                  128,
                )
              : null;

        return {
          profileId: pid,
          displayName:
            typeof p.name === "string" && p.name.trim()
              ? p.name
              : (u?.username ?? "Membre Nocturia"),
          avatarUrl,
          accentGradient:
            typeof p.accent_gradient === "string"
              ? p.accent_gradient
              : "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
          rankLevel: rank.level,
          rankLabel: rank.label,
          watchListCount: list.length,
          isCurrentUser: Boolean(session && session.discordId === uid),
          watchListItems: list.slice(0, 120),
        };
      })
      .filter((m) => m.watchListCount > 0 || m.isCurrentUser)
      .slice(0, 10);

    return jsonResponse({ ok: true, cloudAvailable: true, members });
  } catch (error) {
    console.error("[Community Hub] Members directory error:", error);
    return jsonResponse({ ok: true, cloudAvailable: true, members: [] });
  }
}

export async function handleCommunityHubRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);

  if (request.method === "GET" && url.pathname === "/api/hub/leaderboard") {
    return handleGetLeaderboard(request);
  }

  if (request.method === "GET" && url.pathname === "/api/hub/members") {
    return handleGetMembersDirectory(request);
  }

  if (request.method === "GET" && url.pathname.startsWith("/api/hub/profile/")) {
    let id: string;
    try {
      id = decodeURIComponent(url.pathname.slice("/api/hub/profile/".length)).trim();
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Identifiant invalide" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    return handleGetPublicProfile(id);
  }

  return null;
}
