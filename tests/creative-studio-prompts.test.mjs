import test from "node:test";
import assert from "node:assert/strict";
import { buildCreativeStudioPrompt, listCreativeStudioTemplates } from "../lib/creative-engine/studio-prompts.mjs";

test("lists all supported practical studio templates", () => {
  const templates = listCreativeStudioTemplates();
  assert.deepEqual(templates.map(item => item.id), ["free", "caption", "product", "article", "ad", "translation", "rewrite", "video", "image", "seo", "carousel", "newsletter", "landing", "thread", "outreach", "caseStudy", "faq", "videoPrompt", "audioPrompt"]);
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

test("builds SEO, carousel, newsletter and landing-page production briefs", () => {
  const cases = [
    ["seo", /توضیح متا/],
    ["carousel", /اسلایدی/],
    ["newsletter", /خبرنامه/],
    ["landing", /صفحه فرود/]
  ];
  for (const [templateId, expected] of cases) {
    const result = buildCreativeStudioPrompt({
      templateId,
      brief: "معرفی یک سرویس مدیریت پروژه برای تیم‌های کوچک",
      language: "English",
      audience: "small business teams",
      platform: "web"
    });
    assert.equal(result.ok, true, templateId);
    assert.match(result.prompt, expected, templateId);
    assert.match(result.prompt, /معرفی یک سرویس مدیریت پروژه/);
  }
});

test("builds social thread, outreach email, case study and FAQ production briefs", () => {
  const cases = [
    ["thread", /رشته/],
    ["outreach", /ایمیل/],
    ["caseStudy", /مطالعه موردی/],
    ["faq", /پرسش/]
  ];
  for (const [templateId, expected] of cases) {
    const result = buildCreativeStudioPrompt({
      templateId,
      brief: "معرفی خدمات تولید محتوای یک استودیوی کوچک",
      language: "English",
      audience: "small businesses",
      platform: "web"
    });
    assert.equal(result.ok, true, templateId);
    assert.match(result.prompt, expected, templateId);
    assert.match(result.prompt, /معرفی خدمات تولید محتوای/);
  }
});

test("Creative Studio template registry exposes unique stable IDs and non-empty labels", () => {
  const templates = listCreativeStudioTemplates();
  const ids = templates.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes("thread"));
  assert.ok(ids.includes("outreach"));
  assert.ok(ids.includes("caseStudy"));
  assert.ok(ids.includes("faq"));
  for (const item of templates) {
    assert.equal(typeof item.label, "string");
    assert.ok(item.label.trim().length > 0);
  }
});

test("creative templates are capability-specific and expose dedicated media-generation briefs", () => {
  const ids = capability => listCreativeStudioTemplates(capability).map(item => item.id);
  assert.deepEqual(ids("translation"), ["free", "translation"]);
  assert.deepEqual(ids("image"), ["free", "image"]);
  assert.deepEqual(ids("video"), ["free", "videoPrompt"]);
  assert.deepEqual(ids("audio"), ["free", "audioPrompt"]);
  assert.ok(ids("text").includes("thread"));
  assert.ok(!ids("text").includes("videoPrompt"));
  assert.ok(!ids("text").includes("audioPrompt"));
  assert.match(buildCreativeStudioPrompt({
    templateId: "videoPrompt", brief: "یک صحنه طبیعت در باران"
  }).prompt, /حرکت دوربین/);
  assert.match(buildCreativeStudioPrompt({
    templateId: "audioPrompt", brief: "صدای باران و محیط جنگل"
  }).prompt, /صوت اصیل/);
});
