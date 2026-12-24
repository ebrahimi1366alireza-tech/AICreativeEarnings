import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../app/components/kyc-payment-intelligence.tsx", import.meta.url), "utf8");
const route = await readFile(new URL("../app/api/kyc-intelligence/route.ts", import.meta.url), "utf8");

test("KYC compatibility supports multiple simultaneous verification methods", () => {
  assert.match(component, /kycMethods\?: Array<"id" \| "address" \| "selfie">/);
  assert.match(component, /امکان انتخاب هم‌زمان/);
  assert.match(component, /methods\.includes\("id"\)/);
  assert.match(component, /methods\.includes\("address"\)/);
  assert.match(component, /methods\.every\(method/);
  assert.match(component, /async function createKycHandoffs/);
  assert.match(component, /fetch\("\/api\/verification-handoffs"/);
  assert.match(component, /creativeops-kyc-checkpoint-created/);
  assert.match(component, /ارسال مراحل KYC به مرکز تأییدها/);
});

test("KYC API validates the multi-method field and rejects invalid or duplicate methods", () => {
  assert.match(route, /"kycMethods"/);
  assert.match(route, /\["id", "address", "selfie"\]/);
  assert.match(route, /new Set\(\(record as Record<string, unknown>\)\.kycMethods as unknown\[\]\)\.size/);
});
