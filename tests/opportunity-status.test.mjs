import test from "node:test";
import assert from "node:assert/strict";
import { opportunityStatusLabel } from "../lib/opportunity-status.mjs";

test("explicitly ineligible opportunities are marked rejected", () => {
  assert.equal(opportunityStatusLabel("ineligible"), "رد شد");
});

test("unclear evidence remains in review instead of being rejected", () => {
  assert.equal(opportunityStatusLabel("review_required"), "نیازمند بررسی");
});

test("eligible opportunities require a final user approval", () => {
  assert.equal(opportunityStatusLabel("ready_for_user_approval"), "آماده بررسی نهایی");
});

test("unknown statuses do not overwrite an existing radar status", () => {
  assert.equal(opportunityStatusLabel(undefined), null);
  assert.equal(opportunityStatusLabel("queued"), null);
});
