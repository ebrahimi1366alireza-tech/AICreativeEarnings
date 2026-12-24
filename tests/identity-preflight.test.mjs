import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../app/components/kyc-payment-intelligence.tsx", import.meta.url), "utf8");
const discovery = readFileSync(new URL("../app/components/opportunity-discovery.tsx", import.meta.url), "utf8");

test("identity preflight keeps citizenship, residence, and payout country separate", () => {
  assert.match(source, /passportAcceptanceByCitizenship/);
  assert.match(source, /countryAccessByResidence/);
  assert.match(source, /item\.countryAccessByResidence\?\.\[residence\] \?\? "unknown"/);
  assert.doesNotMatch(source, /countryAccessByResidence\?\.\[residence\] \?\? item\.countryAccess/);
  assert.match(source, /paymentCountryAccessByBank/);
  assert.match(source, /paymentCountryAccess === "blocked"/);
  assert.match(source, /paymentCountryAccess === "allowed"/);
  assert.match(source, /addressDocumentAcceptanceByResidence/);
  assert.match(source, /methods.includes\("address"\) && addressDocumentAcceptance === "accepted"/);
});

test("identity preflight tracks email, phone, address, and date-of-birth requirements", () => {
  for (const field of ["emailVerification", "phoneVerification", "addressVerification", "birthDateVerification"]) {
    assert.match(source, new RegExp(field));
  }
  assert.match(source, /requirementsKnown/);
  assert.match(source, /requirementsKnown && item\.cost === "free"/);
});

test("unknown identity requirements never count as ready and invalid saved values are rejected", () => {
  assert.match(source, /value === "required" \|\| value === "not_required"/);
  assert.match(source, /oneOf\(item\[key\], \["required", "not_required", "unknown"\]\)/);
  assert.match(source, /readiness\(r,residence,citizenship,bankCountry\)/);
});

test("identity checks require evidence and never accept unknown passport status for ID KYC", () => {
  assert.match(source, /methods.includes\("id"\) && passportAcceptance === "accepted"/);
  assert.match(source, /item\.evidenceUrl\.startsWith\("https:\/\/"\)/);
  assert.match(source, /dimensionEvidenceComplete/);
  assert.match(source, /evidence\.residence/);
  assert.match(source, /evidence\.payout/);
  assert.match(source, /evidence\.kyc/);
  assert.match(source, /evidence\.fees/);
});

test("registration launch is blocked until the matching platform preflight is complete", () => {
  assert.match(discovery, /function checkIdentityPreflight/);
  assert.match(discovery, /payoutCountryAccess === "allowed"/);
  assert.match(discovery, /const methods = record\.kycMethods/);
  assert.match(discovery, /methods\.every\(\(method: string\)/);
  assert.match(discovery, /methods\.includes\("id"\)/);
  assert.match(discovery, /methods\.includes\("address"\)/);
  assert.match(discovery, /dimensionEvidenceComplete/);
  assert.match(discovery, /evidenceByDimension/);
  assert.match(discovery, /record\.countryAccessByResidence\?\.\[residence\] \?\? "unknown"/);
  assert.doesNotMatch(discovery, /countryAccessByResidence\?\.\[residence\] \?\? record\.countryAccess/);
  assert.match(discovery, /if \(!preflight\.ready\)/);
  assert.match(discovery, /scrollIntoView/);
  assert.match(discovery, /requestRegistrationAction/);
});

test("KYC and opportunity files map to their focused evidence regression suites", () => {
  const mapping = JSON.parse(readFileSync(new URL("../test-map.json", import.meta.url), "utf8"));
  const cases = [
    ["app/components/kyc-payment-intelligence.tsx", "tests/kyc-intelligence-security.test.mjs"],
    ["app/api/kyc-intelligence/route.ts", "tests/kyc-intelligence-security.test.mjs"],
    ["app/components/opportunity-discovery.tsx", "tests/identity-preflight.test.mjs"],
    ["tests/identity-preflight.test.mjs", "tests/identity-preflight.test.mjs"]
  ];
  for (const [path, expected] of cases) {
    const rule = mapping.rules.find(item => new RegExp(item.pattern).test(path));
    assert.ok(rule, `No test mapping for ${path}`);
    assert.ok(rule.tests.includes(expected), `Missing focused test for ${path}`);
  }
});
