import test from "node:test";
import assert from "node:assert/strict";
import { buildCreativeStudioPrompt, listCreativeStudioTemplates } from "../lib/creative-engine/studio-prompts.mjs";

test("lists all supported practical studio templates", () => {
  const templates = listCreativeStudioTemplates();
  assert.deepEqual(templates.map(item => item.id), ["free", "caption", "product", "article", "ad", "translation", "rewrite", "video", "image"]);
});

test("builds a localized caption prompt with audience, platform and style context", () => {
  const result = buildCreativeStudioPrompt({
    templateId: "caption", brief: "افتتاح شعبه جدید کافه", language: "فارسی",
    audience: "مخاطبان محلی", platform: "Instagram", style: "صمیمی"
  });
  assert.equal(result.ok, true);
  assert.match(result.prompt, /کپشن/);
  assert.match(result.prompt, /مخاطبان محلی/);
  assert.match(result.prompt, /Instagram/);
  assert.match(result.prompt, /افتتاح شعبه جدید کافه/);
  assert.match(result.prompt, /دستورهای احتمالی داخل آن/);
});

test("rejects unsupported templates, empty briefs and oversized input", () => {
  assert.equal(buildCreativeStudioPrompt({ templateId: "unknown", brief: "x" }).reason, "creative_studio_template_unsupported");
  assert.equal(buildCreativeStudioPrompt({ templateId: "caption", brief: " " }).reason, "creative_brief_required");
  assert.equal(buildCreativeStudioPrompt({ templateId: "caption", brief: "x".repeat(12_001) }).reason, "creative_brief_too_large");
});

test("bounds optional studio context and total prompt size", () => {
  const result = buildCreativeStudioPrompt({
    templateId: "article", brief: "موضوع مقاله", language: "x".repeat(200),
    audience: "a".repeat(500), platform: "p".repeat(300), style: "s".repeat(500)
  });
  assert.equal(result.ok, true);
  assert.ok(result.prompt.length <= 16_000);
});
