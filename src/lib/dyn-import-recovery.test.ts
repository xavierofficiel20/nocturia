import test from "node:test";
import assert from "node:assert/strict";
import {
  DYN_IMPORT_MAX_RETRIES,
  DYN_IMPORT_WINDOW_MS,
  buildRootBootScript,
  isDynamicImportErrorMessage,
  nextDynImportRecoveryPlan,
} from "./dyn-import-recovery";

test("isDynamicImportErrorMessage matches browser dynamic module fetch errors", () => {
  assert.equal(
    isDynamicImportErrorMessage(
      "TypeError: Failed to fetch dynamically imported module: https://example.com/src/client.tsx",
    ),
    true,
  );
  assert.equal(isDynamicImportErrorMessage("Importing a module script failed."), true);
  assert.equal(isDynamicImportErrorMessage("Unable to preload CSS for /assets/app.css"), true);
  assert.equal(isDynamicImportErrorMessage("Cannot read properties of undefined"), false);
});

test("nextDynImportRecoveryPlan applies jittered backoff and caps retries per window", () => {
  const t0 = 1_000_000;
  const first = nextDynImportRecoveryPlan(null, t0);
  assert.equal(first.shouldRetry, true);
  assert.equal(first.delayMs, 900);
  assert.deepEqual(first.nextState, { ts: t0, count: 1 });

  const second = nextDynImportRecoveryPlan(first.nextState, t0 + 1_500);
  assert.equal(second.shouldRetry, true);
  assert.equal(second.delayMs, 2200);
  assert.deepEqual(second.nextState, { ts: t0, count: 2 });

  const third = nextDynImportRecoveryPlan(second.nextState, t0 + 4_000);
  assert.equal(third.shouldRetry, false);
  assert.equal(third.nextState.count, DYN_IMPORT_MAX_RETRIES);

  const afterWindow = nextDynImportRecoveryPlan(second.nextState, t0 + DYN_IMPORT_WINDOW_MS + 1);
  assert.equal(afterWindow.shouldRetry, true);
  assert.equal(afterWindow.delayMs, 900);
  assert.equal(afterWindow.nextState.count, 1);
});

test("buildRootBootScript emits valid JS containing recovery hooks", () => {
  const script = buildRootBootScript();
  assert.doesNotThrow(() => new Function(script));
  assert.match(script, /vite:preloadError/);
  assert.match(script, /Failed to fetch dynamically imported module/);
  assert.match(script, /nocturia:dyn_import_reload/);
});
