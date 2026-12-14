import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync(new URL("../app/components/creative-media-generation.tsx", import.meta.url), "utf8");
const producer = readFileSync(new URL("../app/components/creative-producer.tsx", import.meta.url), "utf8");

test("Production Studio exposes a real image generation form", () => {
  assert.match(producer, /<CreativeMediaGeneration\s*\/>/);
  assert.match(component, /contentType:\s*"image"/);
  assert.match(component, /fetch\("\/api\/assistants\/run"/);
});

test("image generation requires five persistent assistant grants and three independent per-job approvals", () => {
  assert.match(component, /REQUIRED\.every\(id => consents\[id\] === true\)/);
  assert.match(component, /allowExternalProcessing:\s*true/);
  assert.match(component, /mediaGenerationApproved:\s*true/);
  assert.match(component, /budgetApproved:\s*true/);
  assert.match(component, /checked=\{externalConsent\}/);
  assert.match(component, /checked=\{mediaApproved\}/);
  assert.match(component, /checked=\{budgetApproved\}/);
});

test("generated image is fetched from the owner-scoped private order assets endpoint", () => {
  assert.match(component, /execution\?\.generatedMedia/);
  assert.match(component, /production-orders\/\$\{encodeURIComponent\(media\.orderId\)\}\/assets/);
  assert.match(component, /humanVisualReviewRequired|بازبینی بصری انسانی لازم است/);
  assert.match(component, /این فایل به مشتری ارسال نشده است/);
});

test("creative image form never starts opportunity discovery", () => {
  assert.doesNotMatch(component, /opportunities\/discover/);
  assert.doesNotMatch(component, /discover_and_process/);
});
