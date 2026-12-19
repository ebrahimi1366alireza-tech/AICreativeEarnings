import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REQUIRED_ASSISTANT_CONSENTS, shouldAllowExternalProcessing } from "../supabase/functions/assistant-jobs-worker/assistant-consent.mjs";

const allGranted = REQUIRED_ASSISTANT_CONSENTS.map((assistant_id) => ({ assistant_id, granted: true }));
const approvedFreeTier = { freeTierConfirmed: true, paidUsageApproved: false };
const approvedPaidUsage = { freeTierConfirmed: false, paidUsageApproved: true };

test("requires per-job consent, all five saved permissions, and an approved model-cost policy", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted, approvedFreeTier), true);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted, approvedPaidUsage), true);
});

test("missing or unapproved model-cost policy denies external processing", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted, {}), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted, { freeTierConfirmed: false, paidUsageApproved: false }), false);
});

test("missing per-job consent is denial even when saved permissions and cost are approved", () => {
  assert.equal(shouldAllowExternalProcessing({}, allGranted, approvedFreeTier), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: false }, allGranted, approvedFreeTier), false);
});

test("missing or revoked assistant permission prevents external processing", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted.slice(1), approvedFreeTier), false);
  const revoked = allGranted.map((row) => row.assistant_id === "quality_review" ? { ...row, granted: false } : row);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, revoked, approvedFreeTier), false);
});

test("duplicate or malformed consent rows cannot authorize external processing", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, null, approvedFreeTier), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, [{ assistant_id: "opportunity_triage", granted: "true" }], approvedFreeTier), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, [...allGranted, allGranted[0]], approvedFreeTier), false);
});

test("production worker passes its explicit model-cost policy into the external-processing gate", () => {
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(worker, /AI_MODEL_FREE_TIER_CONFIRMED/);
  assert.match(worker, /AI_MODEL_PAID_USAGE_APPROVED/);
  assert.match(worker, /shouldAllowExternalProcessing\(job\.payload, consentRows, modelCostPolicy\)/);
});
