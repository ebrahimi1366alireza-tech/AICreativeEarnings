import test from "node:test";
import assert from "node:assert/strict";
import { access } from "node:fs/promises";

test("Vercel Sandbox browser wake fallback is removed", async () => {
  await assert.rejects(
    access(new URL("../.github/workflows/wake-cloud-browser.yml", import.meta.url)),
    { code: "ENOENT" }
  );
  await assert.rejects(
    access(new URL("../scripts/wake-cloud-browser.mjs", import.meta.url)),
    { code: "ENOENT" }
  );
});
