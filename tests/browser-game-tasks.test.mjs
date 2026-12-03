import test from "node:test";
import assert from "node:assert/strict";
import { assessBrowserGameTask, normalizeBrowserGameTask, BROWSER_GAME_STREAM } from "../lib/browser-game-tasks.mjs";

test("browser game tasks stay review-required when evidence is missing", () => {
  const result = assessBrowserGameTask({ title: "Browser puzzle", sourceUrl: "https://example.com/task" });
  assert.equal(result.stream, BROWSER_GAME_STREAM);
  assert.equal(result.state, "review_required");
  assert.equal(result.eligibleForDisplay, true);
  assert.ok(result.reasons.includes("browser_playability_unverified"));
  assert.ok(result.reasons.includes("payout_method_unverified"));
});

test("required installation is a hard exclusion", () => {
  const result = assessBrowserGameTask({ installRequired: true, title: "Game", sourceUrl: "https://example.com" });
  assert.equal(result.state, "ineligible");
  assert.ok(result.reasons.includes("installation_required"));
});

test("deposit, stake, purchase, and subscription are hard exclusions", () => {
  for (const field of ["depositRequired", "stakeRequired", "purchaseRequired", "subscriptionRequired"]) {
    assert.equal(assessBrowserGameTask({ [field]: true }).state, "ineligible", field);
  }
});

test("desktop or app-only play is excluded", () => {
  assert.equal(assessBrowserGameTask({ playMode: "desktop_only" }).state, "ineligible");
  assert.equal(assessBrowserGameTask({ playMode: "app_only" }).state, "ineligible");
});

test("all documented checks are required before eligible state", () => {
  const task = {
    browserPlayable: true,
    rewardTermsVerified: true,
    payoutMethodVerified: true,
    countryEligibilityVerified: true,
    identityRequirementsVerified: true,
    noMandatoryCostVerified: true,
  };
  assert.equal(assessBrowserGameTask(task).state, "eligible");
});

test("normalization preserves unknown KYC and conservative assessment", () => {
  const item = normalizeBrowserGameTask({ title: "  Web game  ", kyc: "unknown" });
  assert.equal(item.title, "Web game");
  assert.equal(item.kyc, "unknown");
  assert.equal(item.assessment.state, "review_required");
});
