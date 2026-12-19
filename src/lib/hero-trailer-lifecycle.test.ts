import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getAutoTrailerMountDelayMs,
  HERO_NO_TRAILER_SLIDE_MS,
  HERO_STILL_INTRO_MS,
  HERO_TRAILER_BOOT_TIMEOUT_MS,
  resolveHeroAdvanceDecision,
  shouldScheduleAutoTrailer,
} from "./hero-trailer-lifecycle";
import { buildStableTrailerEmbedUrl, parseTrailerEvent } from "./trailers";

describe("hero-trailer-lifecycle", () => {
  it("mounts automatic trailer strictly after 5 seconds unless user clicked Bande-annonce", () => {
    assert.equal(HERO_STILL_INTRO_MS, 5_000);
    assert.equal(getAutoTrailerMountDelayMs({ userForced: false }), 5_000);
    assert.equal(getAutoTrailerMountDelayMs({ userForced: true }), 0);
  });

  it("blocks slide advance during the initial 5s still intro and while trailer is playing", () => {
    const base = {
      slideCount: 5,
      hasTrailer: true,
      autoTrailerEnabled: true,
      trailerErrored: false,
      paused: false,
      muted: true,
    };

    assert.deepEqual(
      resolveHeroAdvanceDecision({
        ...base,
        mountTrailer: false,
        trailerState: "idle",
      }),
      { mode: "wait-for-trailer-mount" },
    );

    assert.deepEqual(
      resolveHeroAdvanceDecision({
        ...base,
        mountTrailer: true,
        trailerState: "playing",
      }),
      { mode: "wait-for-trailer-end" },
    );

    assert.deepEqual(
      resolveHeroAdvanceDecision({
        ...base,
        mountTrailer: true,
        trailerState: "buffering",
      }),
      { mode: "wait-for-trailer-end" },
    );
  });

  it("advances immediately once the trailer ends, and falls back if unavailable or errored", () => {
    const base = {
      slideCount: 5,
      hasTrailer: true,
      autoTrailerEnabled: true,
      mountTrailer: true,
      trailerErrored: false,
      paused: false,
      muted: true,
    };

    assert.deepEqual(
      resolveHeroAdvanceDecision({
        ...base,
        trailerState: "ended",
      }),
      { mode: "advance-now" },
    );

    assert.deepEqual(
      resolveHeroAdvanceDecision({
        ...base,
        trailerState: "idle",
      }),
      { mode: "timer", delayMs: HERO_TRAILER_BOOT_TIMEOUT_MS },
    );

    assert.deepEqual(
      resolveHeroAdvanceDecision({
        ...base,
        trailerErrored: true,
        trailerState: "idle",
      }),
      { mode: "timer", delayMs: HERO_NO_TRAILER_SLIDE_MS },
    );
  });

  it("builds non-looping YouTube URLs without controls when loop=false and parses end/error events", () => {
    const url = buildStableTrailerEmbedUrl(
      { id: "oyHqh8ue4zw", site: "youtube" },
      { muted: true, controls: false, loop: false, origin: "http://localhost:3000" },
    );
    assert.ok(url);
    assert.equal(url.includes("https://www.youtube.com/embed/oyHqh8ue4zw"), true);
    assert.equal(url.includes("widgetid=1"), true);
    assert.equal(url.includes("controls=0"), true);
    assert.equal(url.includes("loop=1"), false);
    assert.equal(url.includes("playlist="), false);

    assert.deepEqual(parseTrailerEvent(JSON.stringify({ event: "readyToListen" })), {
      type: "listen-ready",
    });

    assert.deepEqual(
      parseTrailerEvent(
        JSON.stringify({
          event: "initialDelivery",
          info: { playerState: 1, currentTime: 2.5, duration: 90 },
        }),
      ),
      { type: "state", state: "playing", currentTime: 2.5, duration: 90 },
    );
    assert.deepEqual(parseTrailerEvent(JSON.stringify({ event: "onStateChange", info: 0 })), {
      type: "state",
      state: "ended",
    });
    assert.deepEqual(parseTrailerEvent(JSON.stringify({ event: "onError", info: 150 })), {
      type: "error",
      code: 150,
    });
    assert.deepEqual(
      parseTrailerEvent(
        JSON.stringify({
          event: "infoDelivery",
          info: { playerState: -1, videoData: { isPlayable: true, errorCode: "auth" } },
        }),
      ),
      { type: "error", code: 0, reason: "auth" },
    );
  });

  it("respects dataSaver unless user manually starts trailer", () => {
    assert.equal(
      shouldScheduleAutoTrailer({
        hasTrailer: true,
        dataSaver: true,
        backgroundTrailers: true,
        userForced: false,
      }),
      false,
    );
    assert.equal(
      shouldScheduleAutoTrailer({
        hasTrailer: true,
        dataSaver: true,
        backgroundTrailers: false,
        userForced: true,
      }),
      true,
    );
  });
});
