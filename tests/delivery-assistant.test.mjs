import test from "node:test";
import assert from "node:assert/strict";
import { prepareDeliveryPack } from "../lib/delivery-assistant.mjs";
import { prepareDeliveryPack as prepareWorkerDeliveryPack } from "../supabase/functions/assistant-jobs-worker/delivery-assistant.mjs";

const complete = {
  orderId: "ORD-104",
  brief: "Prepare a vertical product video and three thumbnails",
  clientName: "Client",
  recipientReference: "client-portal:project-104",
  deliveryChannel: "Agreed client portal",
  version: "v2",
  requiredAssets: ["final-video.mp4", "thumbnail-1.png", "thumbnail-2.png", "thumbnail-3.png"],
  includedAssets: ["final-video.mp4", "thumbnail-1.png", "thumbnail-2.png", "thumbnail-3.png"],
  format: "MP4 1080x1920; PNG",
  qcStatus: "approved_for_manual_delivery",
  rightsStatus: "licensed",
  rightsEvidenceReference: "asset-rights:ORD-104:license-v1"
};

test("complete pack requires final human approval and never sends or uploads", () => {
  const result = prepareDeliveryPack(complete);
  assert.equal(result.status, "ready_for_human_approval");
  assert.equal(result.humanApprovalRequired, true);
  assert.equal(result.sendPerformed, false);
  assert.equal(result.uploadPerformed, false);
  assert.equal(result.manifest.length, 4);
  assert.equal(result.qcApprovalAttested, true);
});

test("worker and local delivery assistants enforce identical delivery gates", () => {
  assert.deepEqual(prepareWorkerDeliveryPack({ ...complete, rightsEvidenceReference: "" }), prepareDeliveryPack({ ...complete, rightsEvidenceReference: "" }));
  assert.deepEqual(prepareWorkerDeliveryPack(complete), prepareDeliveryPack(complete));
});

test("missing required assets require revision", () => {
  const result = prepareDeliveryPack({ ...complete, includedAssets: ["final-video.mp4"] });
  assert.equal(result.status, "revision_required");
  assert.equal(result.absentAssets.length, 3);
});

test("QC merely ready for human review is not final approval for delivery", () => {
  const result = prepareDeliveryPack({ ...complete, qcStatus: "ready_for_human_review" });
  assert.equal(result.status, "revision_required");
  assert.equal(result.qcApprovalAttested, false);
});

test("missing QC blocks readiness", () => {
  const result = prepareDeliveryPack({ ...complete, qcStatus: "not_reviewed" });
  assert.equal(result.status, "revision_required");
});

test("licensed delivery without rights evidence requires revision", () => {
  const result = prepareDeliveryPack({ ...complete, rightsEvidenceReference: "" });
  assert.equal(result.status, "revision_required");
  assert.ok(result.missing.includes("rightsEvidenceReference"));
  assert.equal(result.rightsEvidenceVerification, "not_provided");
});

test("recorded rights evidence is still not treated as independently verified", () => {
  const result = prepareDeliveryPack(complete);
  assert.equal(result.status, "ready_for_human_approval");
  assert.equal(result.rightsEvidenceVerification, "reference_recorded_not_verified");
});

test("unknown rights require revision even when QC and assets are complete", () => {
  const result = prepareDeliveryPack({ ...complete, rightsStatus: "unknown" });
  assert.equal(result.status, "revision_required");
  assert.equal(result.rightsEvidenceVerification, "not_provided");
});

test("prohibited rights block delivery", () => {
  const result = prepareDeliveryPack({ ...complete, rightsStatus: "prohibited" });
  assert.equal(result.status, "blocked");
});

test("missing order, brief and asset lists cannot pass", () => {
  const result = prepareDeliveryPack({ qcStatus: "approved_for_manual_delivery", rightsStatus: "licensed" });
  assert.equal(result.status, "revision_required");
  for (const key of ["brief", "includedAssets", "orderId", "requiredAssets", "recipientReference", "deliveryChannel", "version", "format", "rightsEvidenceReference"]) assert.ok(result.missing.includes(key));
});

test("client details are not invented and draft remains unsent", () => {
  const result = prepareDeliveryPack({ ...complete, clientName: "" });
  assert.equal(result.recipientProvided, true);
  assert.match(result.clientMessageDraft, /^Hello,/);
  assert.equal(result.sendPerformed, false);
});

test("missing destination reference and channel require revision", () => {
  const result = prepareDeliveryPack({ ...complete, recipientReference: "", deliveryChannel: "" });
  assert.ok(result.missing.includes("recipientReference"));
  assert.ok(result.missing.includes("deliveryChannel"));
  assert.equal(result.status, "revision_required");
});

test("multiline asset input is normalized case-insensitively and duplicates are removed", () => {
  const result = prepareDeliveryPack({ ...complete, requiredAssets: ["Final.mp4", "final.MP4"], includedAssets: ["final.mp4", "FINAL.MP4"] });
  assert.deepEqual(result.requiredAssets, ["Final.mp4"]);
  assert.deepEqual(result.includedAssets, ["final.mp4"]);
  assert.equal(result.absentAssets.length, 0);
});

test("unsafe asset paths and remote URLs are blocked rather than listed as files", () => {
  const result = prepareDeliveryPack({ ...complete, includedAssets: ["final-video.mp4", "../private.txt", "https://example.com/file.zip", "/etc/passwd"] });
  assert.equal(result.status, "blocked");
  assert.equal(result.invalidAssets.length, 3);
  assert.deepEqual(result.includedAssets, ["final-video.mp4"]);
});

test("open corrections keep the pack in revision", () => {
  const result = prepareDeliveryPack({ ...complete, outstanding: ["Confirm final subtitle spelling"] });
  assert.equal(result.status, "revision_required");
});

test("blank input is handled safely", () => {
  const result = prepareDeliveryPack();
  assert.equal(result.status, "revision_required");
  assert.ok(result.missing.includes("orderId"));
});
