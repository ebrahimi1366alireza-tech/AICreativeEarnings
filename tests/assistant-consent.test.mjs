import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REQUIRED_ASSISTANT_CONSENTS, isModelCostApproved, shouldAllowExternalProcessing } from "../supabase/functions/assistant-jobs-worker/assistant-consent.mjs";
import { resolveAssistantUsagePolicy } from "../supabase/functions/assistant-jobs-worker/assistant-usage-policy.mjs";

const allGranted = REQUIRED_ASSISTANT_CONSENTS.map((assistant_id) => ({ assistant_id, granted: true }));

test("requires both per-job consent and all five saved assistant permissions", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted, { freeTierConfirmed: true, paidUsageApproved: false }), true);
});

test("missing per-job consent is denial even when all five persistent switches are granted", () => {
  assert.equal(shouldAllowExternalProcessing({}, allGranted, { freeTierConfirmed: true, paidUsageApproved: false }), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: false }, allGranted, { freeTierConfirmed: true, paidUsageApproved: false }), false);
});

test("missing or revoked assistant permission prevents external processing", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted.slice(1), { freeTierConfirmed: true, paidUsageApproved: false }), false);
  const revoked = allGranted.map((row) => row.assistant_id === "quality_review" ? { ...row, granted: false } : row);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, revoked, { freeTierConfirmed: true, paidUsageApproved: false }), false);
});

test("malformed consent rows cannot authorize external processing", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, null, { freeTierConfirmed: true, paidUsageApproved: false }), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, [{ assistant_id: "opportunity_triage", granted: "true" }], { freeTierConfirmed: true, paidUsageApproved: false }), false);
});

test("model usage authorization is required independently of per-job and assistant consent", () => {
  assert.equal(isModelCostApproved({ freeTierConfirmed: false, paidUsageApproved: false }), false);
  assert.equal(isModelCostApproved({ freeTierConfirmed: true, paidUsageApproved: false }), true);
  assert.equal(isModelCostApproved({ freeTierConfirmed: false, paidUsageApproved: true }), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted, { freeTierConfirmed: false, paidUsageApproved: false }), false);
});

test("duplicate assistant-consent rows fail closed instead of letting the last row win", () => {
  const duplicated = [...allGranted, { assistant_id: "quality_review", granted: true }];
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, duplicated, { freeTierConfirmed: true, paidUsageApproved: false }), false);
});

test("worker always supplies the current text-model cost authorization policy", () => {
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(worker, /shouldAllowExternalProcessing\(job\.payload, consentRows, assistantUsagePolicy\.textModel\)/);
});


test("paid approval flags never authorize text, image, or Ergo model usage", () => {
  const policy = resolveAssistantUsagePolicy(new Map([
    ["AI_MODEL_PAID_USAGE_APPROVED", "true"],
    ["AI_IMAGE_PAID_USAGE_APPROVED", "true"],
    ["ERGO_MODEL_PAID_USAGE_APPROVED", "true"]
  ]));
  assert.equal(policy.textModel.authorized, false);
  assert.equal(policy.imageModel.authorized, false);
  assert.equal(policy.ergoModel.authorized, false);
});

test("free-tier confirmation independently authorizes each configured model class", () => {
  const policy = resolveAssistantUsagePolicy(new Map([
    ["AI_MODEL_FREE_TIER_CONFIRMED", "true"]
  ]));
  assert.equal(policy.textModel.authorized, true);
  assert.equal(policy.imageModel.authorized, false);
  assert.equal(policy.ergoModel.authorized, false);
});
