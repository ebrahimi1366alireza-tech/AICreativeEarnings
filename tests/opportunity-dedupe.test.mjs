import test from "node:test";
import assert from "node:assert/strict";
import { addOpportunityWithoutTaskmarketDuplicate, dedupeTaskmarketOpportunities } from "../lib/opportunity-dedupe.mjs";

const task = (id, proofUrl, status = "نیازمند بررسی") => ({
  id, title: "Model the Shard Drone in Blender",
  platform: "Taskmarket · API عمومی فقط‌خواندنی", proofUrl, status
});
const URL = "https://taskmarket.dev/tasks/0x" + "a".repeat(64);

test("deduplicates the same Taskmarket task by its canonical task URL", () => {
  const result = dedupeTaskmarketOpportunities([task("first", URL), task("second", URL + "#details")]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "first");
});

test("preserves distinct Taskmarket tasks even when their titles match", () => {
  const result = dedupeTaskmarketOpportunities([task("one", URL), task("two", "https://taskmarket.dev/tasks/0x" + "b".repeat(64))]);
  assert.equal(result.length, 2);
});

test("adding an existing Taskmarket task keeps the original record and its status", () => {
  const original = task("original", URL, "در حال بررسی");
  const result = addOpportunityWithoutTaskmarketDuplicate([original], task("new-id", URL));
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "original");
  assert.equal(result[0].status, "در حال بررسی");
});

test("deduplication leaves non-Taskmarket records untouched", () => {
  const a = { id: "a", platform: "Custom", proofUrl: "https://example.com/task" };
  const b = { id: "b", platform: "Custom", proofUrl: "https://example.com/task" };
  assert.deepEqual(dedupeTaskmarketOpportunities([a, b]), [a, b]);
});

test("invalid or non-Taskmarket URLs are not treated as duplicate keys", () => {
  const a = task("a", "https://example.com/tasks/1");
  const b = task("b", "https://example.com/tasks/1");
  assert.equal(dedupeTaskmarketOpportunities([a, b]).length, 2);
});
