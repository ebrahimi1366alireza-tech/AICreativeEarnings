import test from "node:test";
import assert from "node:assert/strict";
import { transformCreativeDraft } from "../lib/creative-engine/index.mjs";

test("separates transformation instructions and source text with real blank lines", async () => {
  let userPrompt = "";
  const result = await transformCreativeDraft("revise", "متن اصلی برای ویرایش", {
    language: "Persian",
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 2000 },
    fetchImpl: async (_url, init) => {
      userPrompt = JSON.parse(init.body).messages[1].content;
      return new Response(JSON.stringify({ message: { content: "متن ویرایش‌شده" } }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
  });

  assert.equal(result.ok, true);
  assert.match(userPrompt, /\n\nمتن اصلی برای ویرایش$/);
  assert.doesNotMatch(userPrompt, /\\n\\n/);
});
