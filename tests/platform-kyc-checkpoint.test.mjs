import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildKycCheckpoint, inferKycAction } from "../lib/kyc-checkpoint.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("KYC requirement text maps to the correct human-only checkpoint", () => {
  assert.equal(inferKycAction("پاسپورت ایرانی"), "passport_upload_or_scan");
  assert.equal(inferKycAction("Selfie and face liveness"), "face_liveness");
  assert.equal(inferKycAction("مدرک آدرس"), "kyc_address_proof");
  assert.equal(inferKycAction("Passport + selfie + liveness"), "kyc_identity_details");
  assert.equal(inferKycAction("نامشخص"), null);
  assert.equal(inferKycAction("بدون KYC"), null);
});

test("KYC handoff cannot be prepared without explicit eligibility review", () => {
  const result = buildKycCheckpoint({
    requirement: "پاسپورت و سلفی زنده",
    providerUrl: "https://platform.example/verify",
    evidenceUrl: "https://platform.example/kyc-policy",
    platform: "Example Platform",
    eligibilityReviewed: false
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /منبع رسمی/);
});

test("KYC handoff requires safe official HTTPS execution and evidence URLs", () => {
  const base = { requirement: "passport", platform: "Example", eligibilityReviewed: true };
  assert.equal(buildKycCheckpoint({ ...base, providerUrl: "http://platform.example/verify", evidenceUrl: "https://platform.example/policy" }).ok, false);
  assert.equal(buildKycCheckpoint({ ...base, providerUrl: "https://platform.example/verify", evidenceUrl: "javascript:alert(1)" }).ok, false);
  assert.equal(buildKycCheckpoint({ ...base, providerUrl: "https://user:pass@platform.example/verify", evidenceUrl: "https://platform.example/policy" }).ok, false);
  assert.equal(buildKycCheckpoint({ ...base, providerUrl: "https://platform.example/verify?session_token=abc", evidenceUrl: "https://platform.example/policy" }).ok, false);
  assert.equal(buildKycCheckpoint({ ...base, providerUrl: "https://platform.example/session/abcdef1234567890", evidenceUrl: "https://platform.example/policy" }).ok, false);
});

test("valid KYC handoff contains no document or biometric payload", () => {
  const result = buildKycCheckpoint({
    requirement: "passport and selfie liveness",
    providerUrl: "https://platform.example/verify",
    evidenceUrl: "https://platform.example/kyc-policy",
    platform: "Example Platform",
    eligibilityReviewed: true
  });
  assert.equal(result.ok, true);
  assert.equal(result.checkpoint.actionType, "kyc_identity_details");
  assert.equal(result.checkpoint.providerUrl, "https://platform.example/verify");
  assert.equal(result.checkpoint.eligibilityEvidenceUrl, "https://platform.example/kyc-policy");
  assert.equal(result.checkpoint.eligibilityReviewed, true);
  assert.doesNotMatch(JSON.stringify(result.checkpoint), /passportImage|selfieImage|biometricTemplate|base64/i);
});

test("server enforces KYC eligibility evidence and the form submits it", () => {
  const api = read("app/api/assistants/run/route.ts");
  const ui = read("app/components/assistant-pipeline.tsx");
  assert.match(api, /value\.eligibilityReviewed !== true/);
  assert.match(api, /typeof input\.kyc !== "string"/);
  assert.match(api, /eligibilityEvidenceUrl/);
  assert.match(api, /protocol !== "https:"/);
  assert.match(api, /unsafeParams/);
  assert.match(api, /منبع رسمی شرایط پذیرش/);
  assert.match(ui, /buildKycCheckpoint/);
  assert.match(ui, /eligibilityReviewed: kycEligibilityReviewed/);
  assert.match(ui, /checkpointEvidenceUrl/);
});

test("KYC task handoff remains paused until the owner acts and never claims provider verification", () => {
  const docs = read("docs/human-verification-handoff.md");
  assert.match(docs, /user_marked_complete/);
  assert.match(docs, /never set `verified`/);
  const ui = read("app/components/human-verification-center.tsx");
  assert.match(ui, /اعلام «انجام دادم»/);
  assert.match(ui, /verified/);
  const handoff = read("app/components/human-verification-center.tsx");
  assert.match(handoff, /evidenceUrlFromDescription/);
  assert.match(handoff, /مشاهده منبع رسمی شرایط پذیرش/);
});
