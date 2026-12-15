import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/assistants/run/route.ts", import.meta.url), "utf8");
const component = readFileSync(new URL("../app/components/creative-media-generation.tsx", import.meta.url), "utf8");
const executor = readFileSync(new URL("../supabase/functions/assistant-jobs-worker/gemini-image-executor.mjs", import.meta.url), "utf8");

test("Production Studio sends the selected aspect ratio in the job payload", () => {
  assert.match(component, /contentType:\s*"image",[\s\S]{0,100}aspectRatio/);
});

test("assistant API preserves only supported aspect ratios", () => {
  assert.match(route, /aspectRatio:\s*10/);
  assert.match(route, /\["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "4:5", "5:4"\]\.includes\(input\.aspectRatio\)/);
});

test("image executor receives supported ratios and falls back safely for unknown values", () => {
  assert.match(executor, /\["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "4:5", "5:4"\]\.includes\(aspectRatio\)/);
  assert.match(executor, /aspectRatio = "1:1"/);
});
