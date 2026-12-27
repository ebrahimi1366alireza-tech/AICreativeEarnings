import test from "node:test";
import assert from "node:assert/strict";
import { createTinyFishBrowserClient } from "../supabase/functions/assistant-jobs-worker/tinyfish-browser-adapter.mjs";

const approved = {
  url: "https://example.com/public",
  goal: "Read the public page title and summarize the visible public information.",
  allowExternalProcessing: true,
  browserAutomationApproved: true,
  meteredBrowserUsageApproved: true,
  budgetApproved: true,
  readOnly: true,
  browserProfileUseApproved: true
};

test("TinyFish Browser is disabled even when all environment flags and per-job approvals are true", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient({
    get() { return "true"; }
  }, {
    fetchImpl: async () => { calls += 1; }
  });
  assert.equal(client.status, "disabled_by_policy");
  assert.equal(client.configured, false);
  const result = await client.runReadOnly(approved);
  assert.equal(result.ok, false);
  assert.equal(result.status, "disabled_by_policy");
  assert.equal(result.reason, "tinyfish_browser_disabled_by_user_policy");
  assert.equal(calls, 0);
});

test("TinyFish Browser remains disabled when no API key or feature flags are configured", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient({}, {
    fetchImpl: async () => { calls += 1; }
  });
  const result = await client.runReadOnly(approved);
  assert.equal(client.configured, false);
  assert.equal(result.status, "disabled_by_policy");
  assert.equal(calls, 0);
});

test("Browser consent, paid-use flags and saved profile settings cannot override the policy kill switch", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient({
    get(name) {
      return ({
        TINYFISH_API_KEY: "shared-research-key",
        TINYFISH_ENABLED: "true",
        TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true",
        TINYFISH_BROWSER_PAID_USAGE_APPROVED: "true",
        TINYFISH_PROFILE_REUSE_ENABLED: "true",
        TINYFISH_PROFILE_ID: "prof_testProfile123"
      })[name] || "";
    }
  }, {
    fetchImpl: async () => { calls += 1; }
  });
  for (const input of [
    approved,
    { ...approved, allowExternalProcessing: false },
    { ...approved, browserAutomationApproved: false },
    { ...approved, meteredBrowserUsageApproved: false },
    { ...approved, budgetApproved: false }
  ]) {
    const result = await client.runReadOnly(input);
    assert.equal(result.status, "disabled_by_policy");
  }
  assert.equal(calls, 0);
});
