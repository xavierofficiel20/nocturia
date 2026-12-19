import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDiscordRichPresenceActivity,
  DISCORD_ACTIVITY_TYPE_WATCHING,
  DISCORD_PRESENCE_TTL_MS,
  formatEpisodeCode,
  formatPresenceDetails,
  formatPresenceElapsed,
  isPresenceExpired,
  sanitizePresenceHttpUrl,
  sanitizePresenceText,
} from "./discord-presence";
import {
  createDiscordOAuthTokenCookie,
  createSessionCookie,
  decryptDiscordTokenRecord,
  encryptDiscordTokenRecord,
  getDiscordAuthUrl,
  hasDiscordPresenceScope,
} from "./auth.server";
import {
  buildDiscordHeadlessActivityPayload,
  deleteDiscordHeadlessPresence,
  forgetDiscordOAuthToken,
  pushDiscordHeadlessPresence,
} from "./discord-headless.server";
import {
  clearDiscordPresenceForUser,
  handleDiscordPresenceRoutes,
} from "./discord-presence.routes";

test("formatEpisodeCode pads season and episode numbers cleanly", () => {
  assert.equal(formatEpisodeCode(1, 1), "S01E01");
  assert.equal(formatEpisodeCode(2, 14), "S02E14");
  assert.equal(formatEpisodeCode(0, 3), "SP03");
  assert.equal(formatEpisodeCode(-1, 0), "SP01");
});

test("formatPresenceElapsed formats mm:ss and hh:mm:ss", () => {
  assert.equal(formatPresenceElapsed(27), "0:27");
  assert.equal(formatPresenceElapsed(125), "2:05");
  assert.equal(formatPresenceElapsed(3661), "1:01:01");
  assert.equal(formatPresenceElapsed(-5), "0:00");
});

test("sanitizePresenceText strips HTML tags and respects Discord 128-char limit", () => {
  assert.equal(sanitizePresenceText("  <b>Himmel</b>  le\nBrave  "), "Himmel le Brave");
  const longText =
    "Himmel le Brave et ses compagnons ont terrassé le roi des démons. Alors que la foule en liesse les accueille à la capitale, ils choisissent de prendre des chemins différents et se promettent de se revoir.";
  const clipped = sanitizePresenceText(longText);
  assert.ok(clipped.length <= 128);
  assert.ok(clipped.endsWith("..."));
});

test("sanitizePresenceHttpUrl allows only http/https URLs", () => {
  assert.equal(
    sanitizePresenceHttpUrl("https://s4.anilist.co/cover.jpg"),
    "https://s4.anilist.co/cover.jpg",
  );
  assert.equal(sanitizePresenceHttpUrl("javascript:alert(1)"), null);
  assert.equal(sanitizePresenceHttpUrl("data:image/png;base64,abc"), null);
  assert.equal(sanitizePresenceHttpUrl("not a url"), null);
});

test("buildDiscordRichPresenceActivity matches Watching Frieren S01E01 reference structure", () => {
  const nowMs = 1_700_000_027_000;
  const activity = buildDiscordRichPresenceActivity({
    animeId: 154587,
    animeTitle: "Frieren",
    season: 1,
    episode: 1,
    episodeTitle: "La fin de l'aventure",
    synopsis:
      "Himmel le Brave et ses compagnons ont terrassé le roi des démons. Alors que la foule en liesse les accueille à la capitale.",
    showSynopsis: true,
    coverImage:
      "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg",
    playbackState: "playing",
    progressSeconds: 27,
    durationSeconds: 1440,
    pageUrl: "https://nocturia.app/anime/154587",
    nowMs,
  });

  assert.equal(activity.type, DISCORD_ACTIVITY_TYPE_WATCHING);
  assert.equal(activity.name, "Frieren");
  assert.equal(activity.details, "S01E01 · La fin de l'aventure");
  assert.ok(activity.state && activity.state.startsWith("Himmel le Brave"));
  assert.equal(activity.timestamps?.start, 1_700_000_000);
  assert.equal(activity.timestamps?.end, 1_700_001_440);
  assert.equal(activity.assets.small_image, "play");
  assert.equal(activity.buttons?.[0]?.label, "Regarder sur Nocturia");

  const pausedNoSynopsis = buildDiscordRichPresenceActivity({
    animeId: 154587,
    animeTitle: "Frieren",
    season: 1,
    episode: 1,
    episodeTitle: "La fin de l'aventure",
    synopsis: "Hidden synopsis",
    showSynopsis: false,
    playbackState: "paused",
    progressSeconds: 27,
    nowMs,
  });
  assert.equal(pausedNoSynopsis.state, undefined);
  assert.equal(pausedNoSynopsis.timestamps, undefined);
  assert.equal(pausedNoSynopsis.assets.small_image, "pause");
});

test("formatPresenceDetails falls back to episode code when title is missing", () => {
  assert.equal(
    formatPresenceDetails({ season: 2, episode: 5, animeTitle: "Jujutsu Kaisen" }),
    "S02E05",
  );
  assert.equal(
    formatPresenceDetails({ season: 1, episode: 1, isMovie: true, animeTitle: "Suzume" }),
    "Film · Suzume",
  );
});

test("isPresenceExpired expires after TTL", () => {
  const base = 1_700_000_000_000;
  assert.equal(isPresenceExpired(base, base + DISCORD_PRESENCE_TTL_MS - 1), false);
  assert.equal(isPresenceExpired(base, base + DISCORD_PRESENCE_TTL_MS + 1), true);
});

test("Discord OAuth scope includes sdk.social_layer_presence and encrypts tokens with AES-256-GCM", () => {
  const authUrl = getDiscordAuthUrl("state123");
  assert.ok(authUrl.includes("sdk.social_layer_presence"));
  assert.equal(hasDiscordPresenceScope("identify openid sdk.social_layer_presence"), true);
  assert.equal(hasDiscordPresenceScope("identify"), false);

  const encrypted = encryptDiscordTokenRecord({
    discordId: "123456789012345678",
    accessToken: "secret_access_token",
    refreshToken: "secret_refresh_token",
    expiresAt: Date.now() + 3600_000,
    scope: "identify openid sdk.social_layer_presence",
  });
  assert.ok(!encrypted.includes("secret_access_token"));

  const decrypted = decryptDiscordTokenRecord(encrypted, "123456789012345678");
  assert.equal(decrypted?.accessToken, "secret_access_token");
  assert.equal(decrypted?.refreshToken, "secret_refresh_token");

  // Rejects mismatched discordId and tampered ciphertext
  assert.equal(decryptDiscordTokenRecord(encrypted, "999999999999999999"), null);
  assert.equal(decryptDiscordTokenRecord(`${encrypted}tampered`, "123456789012345678"), null);
});

test("buildDiscordHeadlessActivityPayload converts timestamps to ms and attaches application_id", () => {
  const activity = buildDiscordRichPresenceActivity({
    animeId: 154587,
    animeTitle: "Frieren",
    season: 1,
    episode: 1,
    episodeTitle: "La fin de l'aventure",
    synopsis: "Himmel le Brave",
    playbackState: "playing",
    progressSeconds: 27,
    durationSeconds: 1440,
    nowMs: 1_700_000_027_000,
  });

  const payload = buildDiscordHeadlessActivityPayload(activity, {
    applicationId: "111222333444555666",
    resolvedLargeImage: "mp:external/frieren-cover.jpg",
  });

  assert.equal(payload.application_id, "111222333444555666");
  assert.equal(payload.type, 3);
  assert.equal(payload.platform, "desktop");
  assert.equal(payload.timestamps?.start, 1_700_000_000_000);
  assert.equal(payload.timestamps?.end, 1_700_001_440_000);
  assert.equal(payload.assets.large_image, "mp:external/frieren-cover.jpg");
});

test("pushDiscordHeadlessPresence & deleteDiscordHeadlessPresence manage Discord Headless Sessions end-to-end", async () => {
  const discordId = "555666777888999000";
  forgetDiscordOAuthToken(discordId);

  const calls: Array<{ url: string; method: string; body: Record<string, unknown> }> = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    calls.push({ url, method, body });

    if (url.endsWith("/external-assets")) {
      return new Response(JSON.stringify([{ external_asset_path: "external/frieren.jpg" }]), {
        status: 200,
      });
    }
    if (url.endsWith("/users/@me/headless-sessions")) {
      return new Response(JSON.stringify({ token: "headless_tok_1" }), { status: 200 });
    }
    if (url.endsWith("/users/@me/headless-sessions/delete")) {
      return new Response(null, { status: 204 });
    }
    return new Response("not found", { status: 404 });
  };

  const activity = buildDiscordRichPresenceActivity({
    animeId: 154587,
    animeTitle: "Frieren",
    season: 1,
    episode: 1,
    episodeTitle: "La fin de l'aventure",
    coverImage:
      "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg",
    playbackState: "playing",
    progressSeconds: 27,
  });

  const tokenRecord = {
    discordId,
    accessToken: "valid_access_token",
    refreshToken: "valid_refresh_token",
    expiresAt: Date.now() + 3600_000,
    scope: "identify openid sdk.social_layer_presence",
  };

  const first = await pushDiscordHeadlessPresence({
    discordId,
    activity,
    tokenRecord,
    applicationId: "111222333444555666",
    fetchImpl: mockFetch,
  });
  assert.equal(first.synced, true);
  assert.equal(first.headlessToken, "headless_tok_1");

  // Second update reuses the headless session token instead of creating a duplicate
  const second = await pushDiscordHeadlessPresence({
    discordId,
    activity,
    tokenRecord: first.updatedTokenRecord ?? tokenRecord,
    applicationId: "111222333444555666",
    fetchImpl: mockFetch,
  });
  assert.equal(second.synced, true);
  const secondHeadlessCall = calls.filter((c) => c.url.endsWith("/headless-sessions"))[1];
  assert.equal(secondHeadlessCall?.body["token"], "headless_tok_1");

  // Cleanup terminates the headless session on Discord
  await deleteDiscordHeadlessPresence({
    discordId,
    tokenRecord: first.updatedTokenRecord ?? tokenRecord,
    fetchImpl: mockFetch,
  });
  const deleteCall = calls.find((c) => c.url.endsWith("/headless-sessions/delete"));
  assert.equal(deleteCall?.body["token"], "headless_tok_1");

  forgetDiscordOAuthToken(discordId);
});

test("Discord presence HTTP routes enforce auth and push/clear presence server-side", async () => {
  const discordId = "987654321098765432";
  forgetDiscordOAuthToken(discordId);
  await clearDiscordPresenceForUser(discordId);

  // Unauthenticated POST is rejected
  const unauthRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "Nocturia-Client",
      },
      body: JSON.stringify({ animeId: 154587, animeTitle: "Frieren", season: 1, episode: 1 }),
    }),
  );
  assert.equal(unauthRes?.status, 401);

  const sessionCookie = createSessionCookie(
    {
      id: discordId,
      username: "frieren_fan",
      global_name: "Frieren Fan",
      avatar: null,
      verified: true,
      locale: "fr",
      mfa_enabled: false,
    },
    undefined,
    { discordPresenceAuthorized: true },
  );
  const oauthCookie = createDiscordOAuthTokenCookie({
    discordId,
    accessToken: "oauth_access_token",
    refreshToken: "oauth_refresh_token",
    expiresAt: Date.now() + 3600_000,
    scope: "identify openid sdk.social_layer_presence",
  });
  const cookieHeader = `${sessionCookie.split(";")[0]}; ${oauthCookie.split(";")[0]}`;

  const discordRequests: string[] = [];
  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === "string" ? input : input.toString();
    discordRequests.push(url);
    if (url.endsWith("/external-assets")) {
      return new Response(JSON.stringify([{ external_asset_path: "external/frieren.jpg" }]), {
        status: 200,
      });
    }
    if (url.endsWith("/headless-sessions")) {
      return new Response(JSON.stringify({ token: "hs_route_token" }), { status: 200 });
    }
    if (url.endsWith("/headless-sessions/delete")) {
      return new Response(null, { status: 204 });
    }
    return new Response("not found", { status: 404 });
  };

  // Authenticated POST pushes to Discord Headless Sessions and updates cookie
  const postRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "Nocturia-Client",
        Cookie: cookieHeader,
      },
      body: JSON.stringify({
        animeId: 154587,
        animeTitle: "Frieren",
        season: 1,
        episode: 1,
        episodeTitle: "La fin de l'aventure",
        synopsis: "Himmel le Brave et ses compagnons ont terrassé le roi des démons.",
        playbackState: "playing",
        progressSeconds: 27,
      }),
    }),
    { fetchImpl: mockFetch, applicationId: "111222333444555666" },
  );
  assert.equal(postRes?.status, 200);
  const postJson = (await postRes?.json()) as {
    ok: boolean;
    active: boolean;
    presence: { activity: { details: string } };
    discordSync: { synced: boolean; reason: string };
  };
  assert.equal(postJson.ok, true);
  assert.equal(postJson.active, true);
  assert.equal(postJson.presence.activity.details, "S01E01 · La fin de l'aventure");
  assert.equal(postJson.discordSync.synced, true);
  assert.ok(discordRequests.some((u) => u.endsWith("/headless-sessions")));

  // Authenticated DELETE terminates the Discord headless session
  const delRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "DELETE",
      headers: {
        "X-Requested-With": "Nocturia-Client",
        Cookie: cookieHeader,
      },
    }),
    { fetchImpl: mockFetch },
  );
  assert.equal(delRes?.status, 200);
  assert.ok(discordRequests.some((u) => u.endsWith("/headless-sessions/delete")));

  forgetDiscordOAuthToken(discordId);
});
