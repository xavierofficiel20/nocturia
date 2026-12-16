import { test } from "vitest";
import assert from "node:assert/strict";
import { DEFAULT_PREFERENCES, normalizePreferences } from "./theme";

test("homeInterface defaults to 'classique' so the original interface stays active by default", () => {
  assert.equal(DEFAULT_PREFERENCES.homeInterface, "classique");
  assert.equal(normalizePreferences(undefined).homeInterface, "classique");
  assert.equal(normalizePreferences({}).homeInterface, "classique");
});

test("homeInterface accepts 'vitrine' and rejects unknown values back to 'classique'", () => {
  assert.equal(normalizePreferences({ homeInterface: "vitrine" }).homeInterface, "vitrine");
  assert.equal(normalizePreferences({ homeInterface: "classique" }).homeInterface, "classique");
  assert.equal(normalizePreferences({ homeInterface: "invalid-mode" }).homeInterface, "classique");
});
