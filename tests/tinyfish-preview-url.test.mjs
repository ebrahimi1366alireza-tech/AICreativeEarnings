import test from "node:test";
import assert from "node:assert/strict";
import { getTinyFishBrowserPreviewUrl } from "../lib/tinyfish-preview-url.mjs";

test("TinyFish live browser previews are never exposed while Browser/Agent is disabled by policy", () => {
  const row = {
    id: "11111111-1111-4111-8111-111111111111",
    owner_id: "22222222-2222-4222-8222-222222222222",
    status: "running",
    payload: {
      taskType: "task_execution",
      contentType: "browser_task",
      browserAutomationApproved: true,
      meteredBrowserUsageApproved: true,
      budgetApproved: true
    },
    checkpoint: {
      resumeData: {
        browserPreviewUrl: "https://tf-abc123.fra0-tinyfish.unikraft.app/stream/0",
        browserPreviewExpiresAt: new Date(Date.now() + 60_000).toISOString()
      }
    }
  };
  assert.equal(getTinyFishBrowserPreviewUrl(row), null);
  assert.equal(getTinyFishBrowserPreviewUrl({ status: "running" }), null);
});
