import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync(new URL("../app/components/creative-media-generation.tsx", import.meta.url), "utf8");
const producer = readFileSync(new URL("../app/components/creative-producer.tsx", import.meta.url), "utf8");

test("Production Studio shows the safe disabled state for external image generation", () => {
  assert.match(producer, /<CreativeMediaGeneration\s*\/>/);
  assert.match(component, /سرویس خارجی غیرفعال است/);
  assert.match(component, /هیچ درخواست خارجی ارسال نمی‌کند/);
  assert.match(component, /هیچ پرداختی انجام نمی‌دهد/);
});

test("disabled image generation exposes no external processing, budget or job approval controls", () => {
  assert.doesNotMatch(component, /allowExternalProcessing|mediaGenerationApproved|budgetApproved|externalConsent|mediaApproved/);
  assert.doesNotMatch(component, /fetch\(|\/api\/assistants\/run|contentType:\s*"image"/);
});

test("creative media component never starts opportunity discovery or provider execution", () => {
  assert.doesNotMatch(component, /opportunities\/discover|discover_and_process|generatedMedia|production-orders/);
});

test("disabled media component cannot retry asset lookups or submit network requests", () => {
  assert.doesNotMatch(component, /assetLookupAttempts|waitingForAsset|setTimeout|fetch\(/);
});
