import test from "node:test";
import assert from "node:assert/strict";
import { getTinyFishBrowserPreviewUrl } from "../lib/tinyfish-preview-url.mjs";

const NOW = 1_800_000_000_000;
const previewUrl = "https://tf-abc123.fra0-tinyfish.unikraft.app/stream/0";

function makeRow() {
  const id = "11111111-1111-4111-8111-111111111111";
  const ownerId = "22222222-2222-4222-8222-222222222222";
  return {
    id,
    owner_id: ownerId,
    checkpoint_key: "checkpoint-key-1234567890",
    status: "running",
    payload: {
      taskType: "task_execution",
      contentType: "browser_task",
      browserAutomationApproved: true,
      meteredBrowserUsageApproved: true,
      budgetApproved: true
    },
    checkpoint: {
      version: 1,
      jobId: id,
      ownerId,
      checkpointKey: "checkpoint-key-1234567890",
      stage: "task_execution_prepare",
      completedStages: [],
      resumeData: {
        browserPreviewUrl: previewUrl,
        browserPreviewExpiresAt: new Date(NOW + 60_000).toISOString()
      }
    }
  };
}

test("returns a current TinyFish preview only for its approved owner-bound running job", () => {
  const row = makeRow();
  assert.equal(getTinyFishBrowserPreviewUrl(row, NOW), previewUrl);
});

test("rejects mismatched job and owner checkpoint bindings", () => {
  const wrongJob = makeRow();
  wrongJob.checkpoint.jobId = "33333333-3333-4333-8333-333333333333";
  assert.equal(getTinyFishBrowserPreviewUrl(wrongJob, NOW), null);

  const wrongOwner = makeRow();
  wrongOwner.checkpoint.ownerId = "44444444-4444-4444-8444-444444444444";
  assert.equal(getTinyFishBrowserPreviewUrl(wrongOwner, NOW), null);
});

test("rejects completed jobs and missing per-job approvals", () => {
  const completed = makeRow();
  completed.status = "review_required";
  assert.equal(getTinyFishBrowserPreviewUrl(completed, NOW), null);

  const noBudgetApproval = makeRow();
  noBudgetApproval.payload.budgetApproved = false;
  assert.equal(getTinyFishBrowserPreviewUrl(noBudgetApproval, NOW), null);
});

test("rejects expired and excessively long-lived preview URLs", () => {
  const expired = makeRow();
  expired.checkpoint.resumeData.browserPreviewExpiresAt = new Date(NOW - 1).toISOString();
  assert.equal(getTinyFishBrowserPreviewUrl(expired, NOW), null);

  const tooLong = makeRow();
  tooLong.checkpoint.resumeData.browserPreviewExpiresAt = new Date(NOW + 121_000).toISOString();
  assert.equal(getTinyFishBrowserPreviewUrl(tooLong, NOW), null);
});

test("rejects untrusted hosts, custom ports, and non-HTTPS preview URLs", () => {
  for (const url of [
    "https://evil.example/stream",
    "https://tf-abc123.fra0-tinyfish.unikraft.app:8443/stream/0",
    "http://tf-abc123.fra0-tinyfish.unikraft.app/stream/0"
  ]) {
    const row = makeRow();
    row.checkpoint.resumeData.browserPreviewUrl = url;
    assert.equal(getTinyFishBrowserPreviewUrl(row, NOW), null);
  }
});

test("rejects malformed checkpoint envelopes", () => {
  const wrongVersion = makeRow();
  wrongVersion.checkpoint.version = 2;
  assert.equal(getTinyFishBrowserPreviewUrl(wrongVersion, NOW), null);

  const missingKey = makeRow();
  missingKey.checkpoint.checkpointKey = "";
  assert.equal(getTinyFishBrowserPreviewUrl(missingKey, NOW), null);
});

test("rejects checkpoints that do not match the database checkpoint key", () => {
  const row = makeRow();
  row.checkpoint_key = "different-checkpoint-key-123456";
  assert.equal(getTinyFishBrowserPreviewUrl(row, NOW), null);
});

test("rejects preview checkpoints when the database checkpoint key is absent", () => {
  const row = makeRow();
  delete row.checkpoint_key;
  assert.equal(getTinyFishBrowserPreviewUrl(row, NOW), null);
});
