import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDiscordRichPresenceActivity,
  DISCORD_ACTIVITY_TYPE_WATCHING,
  DISCORD_FIELD_MAX_LENGTH,
  formatEpisodeCode,
  formatPresenceDetails,
  formatPresenceElapsed,
  isPresenceExpired,
  SAMPLE_DISCORD_PRESENCE_INPUT,
  sanitizePresenceHttpUrl,
  sanitizePresenceText,
} from "./discord-presence";
import {
  buildCompanionBridgeScript,
  clearDiscordPresenceForUser,
  createDiscordPresenceSyncToken,
  handleDiscordPresenceRoutes,
  verifyDiscordPresenceSyncToken,
} from "./discord-presence.routes";
import { createSessionCookie } from "./auth.server";

test("formatEpisodeCode pads season and episode numbers cleanly", () => {
  assert.equal(formatEpisodeCode(1, 1), "S01E01");
  assert.equal(formatEpisodeCode(2, 14), "S02E14");
  assert.equal(formatEpisodeCode(0, 3), "SP03");
});

test("formatPresenceElapsed formats mm:ss and hh:mm:ss", () => {
  assert.equal(formatPresenceElapsed(27), "0:27");
  assert.equal(formatPresenceElapsed(605), "10:05");
  assert.equal(formatPresenceElapsed(3661), "1:01:01");
  assert.equal(formatPresenceElapsed(-10), "0:00");
});

test("sanitizePresenceText strips HTML tags and respects Discord 128-char limit", () => {
  assert.equal(sanitizePresenceText("<i>Hello</i>   world"), "Hello world");
  const long = "word ".repeat(40);
  const clipped = sanitizePresenceText(long, DISCORD_FIELD_MAX_LENGTH);
  assert.ok(clipped.length <= DISCORD_FIELD_MAX_LENGTH);
  assert.ok(clipped.endsWith("..."));
});

test("sanitizePresenceHttpUrl allows only http/https URLs", () => {
  assert.equal(
    sanitizePresenceHttpUrl("https://s4.anilist.co/cover.jpg"),
    "https://s4.anilist.co/cover.jpg",
  );
  assert.equal(sanitizePresenceHttpUrl("javascript:alert(1)"), null);
  assert.equal(sanitizePresenceHttpUrl("data:text/html,boom"), null);
  assert.equal(sanitizePresenceHttpUrl("not a url"), null);
});

test("buildDiscordRichPresenceActivity matches Watching Frieren S01E01 reference structure", () => {
  const nowMs = 1_700_000_000_000;
  const activity = buildDiscordRichPresenceActivity({
    ...SAMPLE_DISCORD_PRESENCE_INPUT,
    nowMs,
  });

  assert.equal(activity.type, DISCORD_ACTIVITY_TYPE_WATCHING);
  assert.equal(activity.name, "Frieren");
  assert.equal(activity.details, "S01E01 · La fin de l'aventure");
  assert.ok(activity.state && activity.state.startsWith("Himmel le Brave"));
  assert.ok((activity.state ?? "").length <= DISCORD_FIELD_MAX_LENGTH);
  assert.equal(activity.assets.small_image, "play");
  assert.equal(activity.timestamps?.start, Math.floor(nowMs / 1000) - 27);

  // Paused activity removes live start timestamp and switches small_image to pause
  const paused = buildDiscordRichPresenceActivity({
    ...SAMPLE_DISCORD_PRESENCE_INPUT,
    playbackState: "paused",
    showSynopsis: false,
    nowMs,
  });
  assert.equal(paused.timestamps, undefined);
  assert.equal(paused.state, undefined);
  assert.equal(paused.assets.small_image, "pause");

  // Movie formatting
  const movie = buildDiscordRichPresenceActivity({
    animeId: 21519,
    animeTitle: "Your Name.",
    season: 1,
    episode: 1,
    isMovie: true,
    playbackState: "playing",
    nowMs,
  });
  assert.equal(movie.details, "Film · Your Name.");
});

test("formatPresenceDetails falls back to episode code when title is missing", () => {
  assert.equal(
    formatPresenceDetails({ season: 3, episode: 7, animeTitle: "Attack on Titan" }),
    "S03E07",
  );
});

test("isPresenceExpired expires after TTL", () => {
  const base = 1_700_000_000_000;
  assert.equal(isPresenceExpired(base, base + 30_000), false);
  assert.equal(isPresenceExpired(base, base + 125_000), true);
});

test("HMAC sync token signs and verifies discordId safely", () => {
  const token = createDiscordPresenceSyncToken("123456789012345678");
  assert.equal(verifyDiscordPresenceSyncToken(token), "123456789012345678");
  assert.equal(verifyDiscordPresenceSyncToken(`${token}tampered`), null);
  assert.equal(verifyDiscordPresenceSyncToken("invalid"), null);
});

test("Discord presence HTTP routes enforce auth, store/read/clear presence, and serve companion script", async () => {
  const discordUser = {
    id: "987654321098765432",
    username: "frieren_fan",
    global_name: "Frieren",
    avatar: null,
    verified: true,
    locale: "fr",
    mfa_enabled: false,
  };
  const setCookie = createSessionCookie(discordUser);
  const cookiePair = setCookie.split(";")[0] ?? "";

  // 1. Unauthenticated POST must fail with 401
  const unauthRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "Nocturia-Client" },
      body: JSON.stringify({ animeId: 154587, animeTitle: "Frieren", season: 1, episode: 1 }),
    }),
  );
  assert.equal(unauthRes?.status, 401);

  // 2. Authenticated POST updates active presence
  const postRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookiePair,
        "X-Requested-With": "Nocturia-Client",
      },
      body: JSON.stringify({
        animeId: 154587,
        animeTitle: "Frieren",
        season: 1,
        episode: 1,
        episodeTitle: "La fin de l'aventure",
        synopsis: "Himmel le Brave et ses compagnons ont terrassé le roi des démons.",
        coverImage: "https://s4.anilist.co/frieren.jpg",
        playbackState: "playing",
        progressSeconds: 27,
      }),
    }),
  );
  assert.equal(postRes?.status, 200);
  const postJson = (await postRes?.json()) as {
    ok: boolean;
    active: boolean;
    presence?: { activity?: { details?: string } };
  };
  assert.equal(postJson.ok, true);
  assert.equal(postJson.active, true);
  assert.equal(postJson.presence?.activity?.details, "S01E01 · La fin de l'aventure");

  // 3. Token endpoint issues sync token and Bearer GET retrieves the same activity
  const tokenRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence/token", {
      method: "POST",
      headers: { Cookie: cookiePair, "X-Requested-With": "Nocturia-Client" },
    }),
  );
  assert.equal(tokenRes?.status, 200);
  const tokenJson = (await tokenRes?.json()) as { ok: boolean; token: string };
  assert.ok(tokenJson.token.startsWith("nrpc_"));

  const getBearerRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenJson.token}` },
    }),
  );
  assert.equal(getBearerRes?.status, 200);
  const getBearerJson = (await getBearerRes?.json()) as {
    ok: boolean;
    active: boolean;
    presence?: { animeTitle?: string };
  };
  assert.equal(getBearerJson.active, true);
  assert.equal(getBearerJson.presence?.animeTitle, "Frieren");

  // 4. DELETE clears active presence
  const delRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "DELETE",
      headers: { Cookie: cookiePair, "X-Requested-With": "Nocturia-Client" },
    }),
  );
  assert.equal(delRes?.status, 200);

  const afterDelRes = await handleDiscordPresenceRoutes(
    new Request("http://localhost:3000/api/discord/presence", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenJson.token}` },
    }),
  );
  const afterDelJson = (await afterDelRes?.json()) as { active: boolean };
  assert.equal(afterDelJson.active, false);

  // 5. Companion script contains Discord IPC handshake & Watching type 3
  const script = buildCompanionBridgeScript({
    origin: "https://nocturia.example",
    clientId: "123456789012345678",
  });
  assert.ok(script.includes("SET_ACTIVITY"));
  assert.ok(script.includes("discord-ipc-"));
  assert.ok(script.includes("type: 3"));

  clearDiscordPresenceForUser(discordUser.id);
});
