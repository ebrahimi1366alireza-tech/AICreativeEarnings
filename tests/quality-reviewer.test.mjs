import test from "node:test";
import assert from "node:assert/strict";
import { reviewCreativeDeliverable } from "../lib/quality-reviewer.mjs";

const allChecks = Object.fromEntries([
  "briefMatch", "formatMatch", "languageReviewed", "technicalReviewed",
  "originalityReviewed", "rightsDocumented", "platformRulesChecked"
].map(key => [key, true]));
const complete = {
  brief: "Create a vertical product video for Instagram",
  deliverable: "Final MP4 v3 stored in approved project folder",
  format: "MP4, 1080x1920, 30 seconds",
  rightsStatus: "licensed",
  rightsEvidenceReference: "https://client.example/license/123",
  checks: allChecks
};

test("complete user-attested checklist only reaches human review, never auto-approval", () => {
  const result = reviewCreativeDeliverable(complete);
  assert.equal(result.status, "ready_for_human_review");
  assert.equal(result.score, 100);
  assert.equal(result.checksAreUserAttested, true);
  assert.equal(result.mediaInspectionPerformed, false);
  assert.equal(result.rightsEvidenceVerification, "not_verified");
});

test("unknown rights require correction even when all checklist boxes are checked", () => {
  const result = reviewCreativeDeliverable({ ...complete, rightsStatus: "unknown" });
  assert.equal(result.status, "revision_required");
  assert.equal(result.rightsEvidenceMissing, true);
});

test("prohibited commercial use blocks delivery", () => {
  const result = reviewCreativeDeliverable({ ...complete, rightsStatus: "prohibited" });
  assert.equal(result.status, "blocked");
  assert.equal(result.score, 0);
});

test("unchecked quality criteria are listed for correction", () => {
  const result = reviewCreativeDeliverable({ ...complete, checks: { briefMatch: true } });
  assert.equal(result.status, "revision_required");
  assert.equal(result.unchecked.length, 6);
});

test("missing brief and deliverable details cannot pass review", () => {
  const result = reviewCreativeDeliverable({ brief: "", deliverable: "", rightsStatus: "licensed", checks: allChecks });
  assert.deepEqual(result.missing.sort(), ["brief", "deliverable"]);
  assert.equal(result.status, "revision_required");
});

test("non-evidenced rights labels fall back to unknown", () => {
  const result = reviewCreativeDeliverable({ ...complete, rightsStatus: "trust-me", rightsEvidenceReference: "" });
  assert.equal(result.rightsStatus, "unknown");
  assert.equal(result.status, "revision_required");
});

test("explicitly requested short product copy is not rejected for being under 80 words", () => {
  const result = reviewCreativeDeliverable({
    ...complete,
    brief: "Write one concise English product description for a plain paper notebook. State only that it is a notebook made of paper. Output exactly one sentence.",
    format: "English; exactly one sentence",
    artifactContent: "This is a notebook made of paper."
  });
  assert.equal(result.artifactInspection.wordCount, 7);
  assert.equal(result.artifactInspection.unsupportedProductClaimCount, 0);
  assert.equal(result.artifactInspection.repeatedLineCount, 0);
  assert.equal(result.artifactInspection.repeatedParagraphCount, 0);
  assert.equal(result.artifactInspection.issues.some(item => item.includes("کوتاه")), false);
  assert.equal(result.artifactInspection.status, "screening_passed_human_review_required");
  assert.equal(result.status, "ready_for_human_review");
});

test("ordinary long-form requests still flag drafts under 80 words", () => {
  const result = reviewCreativeDeliverable({
    ...complete,
    brief: "Write a detailed article about a fictional desk lamp.",
    format: "Long-form article",
    artifactContent: "A simple desk lamp for a quiet workspace."
  });
  assert.ok(result.artifactInspection.issues.some(item => item.includes("کوتاه")));
  assert.equal(result.artifactInspection.status, "revision_required");
});

test("text screening flags placeholders and short draft content", () => {
  const result = reviewCreativeDeliverable({ ...complete, artifactContent: "این متن کوتاه است [منبع 1] TODO" });
  assert.equal(result.artifactInspection.performed, true);
  assert.equal(result.artifactInspection.status, "revision_required");
  assert.ok(result.artifactInspection.placeholderCount > 0);
  assert.ok(result.artifactInspection.issues.some(item => item.includes("کوتاه")));
  assert.equal(result.status, "revision_required");
});

test("text screening detects repeated lines without claiming semantic verification", () => {
  const paragraph = "این یک جمله نمونه برای بررسی اولیه کیفیت متن است و فقط ساختار ظاهری را می‌سنجد.";
  const result = reviewCreativeDeliverable({ ...complete, artifactContent: Array(12).fill(paragraph).join("\n") });
  assert.equal(result.artifactInspection.repeatedLineCount, 11);
  assert.equal(result.artifactInspection.citationVerification, "not_verified");
  assert.equal(result.artifactInspection.status, "revision_required");
});

test("clean text screening remains explicitly advisory and does not verify citations", () => {
  const content = Array.from({ length: 100 }, (_, i) => `بخش ${i + 1} درباره مدیریت زمان و برنامه‌ریزی هفتگی توضیح کاربردی ارائه می‌کند.`).join(" ");
  const result = reviewCreativeDeliverable({ ...complete, artifactContent: content });
  assert.equal(result.artifactInspection.status, "screening_passed_human_review_required");
  assert.equal(result.artifactInspection.citationVerification, "not_verified");
});

test("media without attached text is not falsely reported as inspected", () => {
  const result = reviewCreativeDeliverable({ ...complete });
  assert.equal(result.artifactInspection.performed, false);
  assert.equal(result.artifactInspection.status, "not_provided");
});

test("product description flags material claims absent from the brief", () => {
  const result = reviewCreativeDeliverable({
    ...complete,
    brief: "Write a product description for a fictional desk lamp. No material specifications were supplied.",
    artifactContent: Array(12).fill("This ceramic and aluminum desk lamp brings a calm presence to a reading corner.").join("\n")
  });
  assert.ok(result.artifactInspection.unsupportedProductClaims.includes("جنس و متریال"));
  assert.equal(result.artifactInspection.unsupportedProductClaimCount, 1);
  assert.equal(result.artifactInspection.status, "revision_required");
  assert.ok(result.artifactInspection.issues.some(item => item.includes("ادعای محصول")));
});

test("product description flags unsupported certifications, warranty and technical claims", () => {
  const result = reviewCreativeDeliverable({
    ...complete,
    brief: "Create a product description for a fictional desk lamp.",
    artifactContent: Array(12).fill("The lamp is CE certified, waterproof, energy efficient and backed by a lifetime warranty.").join("\n")
  });
  assert.deepEqual(result.artifactInspection.unsupportedProductClaims, [
    "عملکرد و مقاومت", "گواهی و استاندارد", "ضمانت و گارانتی"
  ]);
  assert.equal(result.status, "revision_required");
});

test("supported product attributes explicitly present in the brief are not flagged", () => {
  const result = reviewCreativeDeliverable({
    ...complete,
    brief: "Write a product description for a ceramic desk lamp with a 25 cm height.",
    artifactContent: Array.from({ length: 12 }, (_, i) => `This ceramic desk lamp has a 25 cm height and a simple, balanced silhouette, version ${i + 1}.`).join("\n")
  });
  assert.equal(result.artifactInspection.unsupportedProductClaimCount, 0);
  assert.equal(result.artifactInspection.status, "screening_passed_human_review_required");
});

test("repeated paragraphs are detected even when whitespace and punctuation differ", () => {
  const paragraph = "A practical guide to a calmer desk setup with clear, simple styling.";
  const result = reviewCreativeDeliverable({
    ...complete,
    artifactContent: Array(12).fill(paragraph).join("\n\n") + "\n\n" + paragraph.replace(".", "  ")
  });
  assert.ok(result.artifactInspection.repeatedParagraphCount > 0);
  assert.equal(result.artifactInspection.status, "revision_required");
});

test("product claim screening does not misclassify unrelated non-product copy", () => {
  const result = reviewCreativeDeliverable({
    ...complete,
    brief: "Write a short fictional story about a ceramic moon.",
    artifactContent: Array(12).fill("The ceramic moon floated above the silent city.").join("\n")
  });
  assert.equal(result.artifactInspection.unsupportedProductClaimCount, 0);
});
