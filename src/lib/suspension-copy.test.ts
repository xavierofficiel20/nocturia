import { test } from "vitest";
import assert from "node:assert/strict";
import {
  buildSuspensionPresentation,
  classifySuspensionKind,
  sanitizeModerationReason,
} from "./suspension-copy";

test("classifySuspensionKind distinguishes temporary, network, and permanent restrictions", () => {
  assert.equal(
    classifySuspensionKind({
      expiresAt: "2026-12-20T15:00:00.000Z",
      banKind: "account",
    }),
    "temporary",
  );
  assert.equal(
    classifySuspensionKind({
      expiresAt: "2026-12-20T15:00:00.000Z",
      banKind: "network",
    }),
    "network",
  );
  assert.equal(
    classifySuspensionKind({
      expiresAt: null,
      banKind: "account",
    }),
    "permanent",
  );
});

test("sanitizeModerationReason strips robotic bot prefixes and legacy jokes while keeping moderator copy", () => {
  assert.equal(
    sanitizeModerationReason("[MOD-BOT] : Contournement répété de la modération"),
    "Contournement répété de la modération",
  );
  assert.equal(
    sanitizeModerationReason("BAN_SHIELD: Multi-compte après sanction"),
    "Multi-compte après sanction",
  );
  assert.equal(
    sanitizeModerationReason("Votre compte a été suspendu."),
    "Non-respect des règles de la communauté Nocturia",
  );
  assert.equal(
    sanitizeModerationReason("Comportement inapproprié dans la communauté"),
    "Comportement inapproprié dans la communauté",
  );
});

test("buildSuspensionPresentation returns human French copy and 3 appeal steps for every mode", () => {
  const temp = buildSuspensionPresentation({
    reason: "Spam répété sur la plateforme",
    expiresAt: "2026-12-20T15:00:00.000Z",
    durationLabel: "24 heures",
    banKind: "account",
  });
  assert.equal(temp.kind, "temporary");
  assert.equal(temp.appealSteps.length, 3);
  assert.ok(temp.measureLabel.includes("24 heures"));

  const net = buildSuspensionPresentation({
    reason: "Contournement via autre navigateur",
    expiresAt: null,
    banKind: "network",
  });
  assert.equal(net.kind, "network");
  assert.equal(net.appealSteps.length, 3);
  assert.ok(net.lead.includes("connexion"));

  const perm = buildSuspensionPresentation({
    reason: null,
    expiresAt: null,
    banKind: "account",
  });
  assert.equal(perm.kind, "permanent");
  assert.equal(perm.appealSteps.length, 3);
  assert.ok(perm.title.includes("Nocturia"));
});
