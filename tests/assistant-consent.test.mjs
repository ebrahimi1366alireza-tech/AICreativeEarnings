import test from "node:test";
import assert from "node:assert/strict";
import { REQUIRED_ASSISTANT_CONSENTS, shouldAllowExternalProcessing } from "../supabase/functions/assistant-jobs-worker/assistant-consent.mjs";

const allGranted = REQUIRED_ASSISTANT_CONSENTS.map((assistant_id) => ({ assistant_id, granted: true }));

test("requires both per-job consent and all five saved assistant permissions", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted), true);
});

test("missing per-job consent is denial even when all five persistent switches are granted", () => {
  assert.equal(shouldAllowExternalProcessing({}, allGranted), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: false }, allGranted), false);
});

test("missing or revoked assistant permission prevents external processing", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, allGranted.slice(1)), false);
  const revoked = allGranted.map((row) => row.assistant_id === "quality_review" ? { ...row, granted: false } : row);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, revoked), false);
});

test("malformed consent rows cannot authorize external processing", () => {
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, null), false);
  assert.equal(shouldAllowExternalProcessing({ allowExternalProcessing: true }, [{ assistant_id: "opportunity_triage", granted: "true" }]), false);
});
