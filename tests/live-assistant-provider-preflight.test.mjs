import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyProviderPreflight } from "../scripts/live-assistant-provider-preflight.mjs";

test("skips all five assistant calls when provider preflight is rate limited", () => {
  assert.deepEqual(classifyProviderPreflight({ status: 429, ok: false }), {
    action: "skip", reason: "provider_rate_limited", providerStatus: 429
  });
});

test("skips all five assistant calls when provider preflight is unavailable", () => {
  assert.deepEqual(classifyProviderPreflight({ status: 503, ok: false }), {
    action: "skip", reason: "provider_unavailable", providerStatus: 503
  });
});

test("allows assistant reviews only after a successful provider preflight", () => {
  assert.deepEqual(classifyProviderPreflight({ status: 200, ok: true }), {
    action: "run", providerStatus: 200
  });
});

test("fails closed for other provider errors", () => {
  for (const status of [400, 401, 403, 500, 502, 504]) {
    assert.deepEqual(classifyProviderPreflight({ status, ok: false }), {
      action: "fail", reason: "provider_preflight_failed", providerStatus: status
    });
  }
});

test("live provider quality workflow requires an explicit repository opt-in", () => {
  const workflow = readFileSync(".github/workflows/live-assistant-quality.yml", "utf8");
  assert.match(workflow, /if: vars\.LIVE_ASSISTANT_QUALITY_ENABLED == 'true'/);
});
