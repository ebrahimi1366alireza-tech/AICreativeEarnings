import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");
const route = await readFile(new URL("../app/api/assistants/run/route.ts", import.meta.url), "utf8");

test("Creative Producer can be selected as a standalone task mode in the studio", () => {
  assert.match(ui, /assistantMode: "full_pipeline"/);
  assert.match(ui, /value="creative_producer">فقط دستیار دوم · Creative Producer/);
  assert.match(ui, /body: JSON\.stringify\(\{ \.\.\.form,/);
});

test("assistant run API preserves and validates only supported assistant modes", () => {
  assert.match(route, /assistantMode: 40/);
  assert.match(route, /\["full_pipeline", "creative_producer"\]\.includes\(String\(input\.assistantMode\)\)/);
  assert.match(route, /حالت اجرای دستیار معتبر نیست/);
});
