import test from "node:test";
import assert from "node:assert/strict";
import { auditOpportunityEvidence } from "../supabase/functions/assistant-jobs-worker/opportunity-evidence-audit.mjs";

test("only fetched field-mapped excerpts from the platform's own domain are surfaced", () => {
  const result = auditOpportunityEvidence({
    sourceUrl: "https://www.example.org/jobs/design-task-123",
    sources: [
      { evidenceField: "kyc", url: "https://www.example.org/kyc", fetchStatus: "fetched", content: "Identity verification requires a passport or government-issued ID." },
      { evidenceField: "payout", url: "https://www.example.org/payments", fetchStatus: "fetched", content: "Payments are made in USDC to an external wallet." },
      { evidenceField: "fee", url: "https://attacker.example/fees", fetchStatus: "fetched", content: "No fees are charged." },
      { evidenceField: "minimum", url: "https://www.example.org/minimum", fetchStatus: "search_snippet_only", content: "" }
    ]
  });
  assert.equal(result.sourceType, "individual_listing_or_detail");
  assert.equal(result.independentlyVerified, false);
  assert.equal(result.verificationStatus, "evidence_discovered_not_verified");
  assert.equal(result.fields.find(item => item.field === "kyc").status, "excerpt_found_needs_human_review");
  assert.equal(result.fields.find(item => item.field === "payout").status, "excerpt_found_needs_human_review");
  assert.equal(result.fields.find(item => item.field === "fee").status, "source_not_official");
  assert.equal(result.fields.find(item => item.field === "minimum").status, "snippet_only");
  assert.equal(result.fieldEvidenceFound, 2);
});

test("directory pages are not mistaken for individual paid opportunities", () => {
  const result = auditOpportunityEvidence({ sourceUrl: "https://laborx.com/vacancies", sources: [] });
  assert.equal(result.sourceType, "directory_listing");
  assert.equal(result.requiresSpecificListing, true);
  assert.equal(result.fieldEvidenceFound, 0);
});

test("search snippets and unrelated fetched pages never count as field evidence", () => {
  const result = auditOpportunityEvidence({
    sourceUrl: "https://example.org/listing/123",
    sources: [
      { evidenceField: "citizenship", url: "https://example.org/terms", fetchStatus: "search_snippet_only", content: "All countries are accepted." },
      { evidenceField: "kyc", url: "https://example.org/blog", fetchStatus: "fetched", content: "Welcome to our blog about creative work." }
    ]
  });
  assert.equal(result.fields.find(item => item.field === "citizenship").status, "snippet_only");
  assert.equal(result.fields.find(item => item.field === "kyc").status, "no_policy_source");
  assert.equal(result.independentlyVerified, false);
});

test("subdomains are allowed but lookalike domains are rejected", () => {
  const result = auditOpportunityEvidence({
    sourceUrl: "https://example.org/jobs/123",
    sources: [
      { evidenceField: "phoneVerification", url: "https://help.example.org/help/phone", fetchStatus: "fetched", content: "Phone verification is completed by SMS." },
      { evidenceField: "entryCost", url: "https://example.org.attacker.net/fees", fetchStatus: "fetched", content: "No deposit is required." }
    ]
  });
  assert.equal(result.fields.find(item => item.field === "phoneVerification").status, "excerpt_found_needs_human_review");
  assert.equal(result.fields.find(item => item.field === "entryCost").status, "source_not_official");
});


test("unmapped search results can reveal official field excerpts without becoming verified", () => {
  const result = auditOpportunityEvidence({
    sourceUrl: "https://example.org/jobs/123",
    sources: [
      { url: "https://example.org/help/payments", fetchStatus: "fetched", content: "Withdrawals are processed in USDT over the TRON network." },
      { url: "https://example.org/help/fees", fetchStatus: "fetched", content: "A 2 percent withdrawal fee applies to each payout." }
    ]
  });
  assert.equal(result.fields.find(item => item.field === "payout").status, "excerpt_found_needs_human_review");
  assert.equal(result.fields.find(item => item.field === "network").status, "excerpt_found_needs_human_review");
  assert.equal(result.fields.find(item => item.field === "fee").status, "excerpt_found_needs_human_review");
  assert.equal(result.independentlyVerified, false);
});


test("homepage marketing copy and user-generated job posts are not policy evidence", () => {
  const result = auditOpportunityEvidence({
    sourceUrl: "https://laborx.com/vacancies",
    sources: [
      { url: "https://laborx.com/", fetchStatus: "fetched", content: "Premium account holders will enjoy fee-free use of LaborX. Payments and crypto are important to our industry." },
      { url: "https://laborx.com/jobs/staking-platform-105959", fetchStatus: "fetched", content: "Open a Malaysia account with phone verification and use a crypto payout." }
    ]
  });
  assert.equal(result.fields.find(item => item.field === "fee").status, "no_policy_source");
  assert.equal(result.fields.find(item => item.field === "phoneVerification").status, "no_policy_source");
  assert.equal(result.fields.find(item => item.field === "payout").status, "no_policy_source");
  assert.equal(result.independentlyVerified, false);
});

test("specific official policy pages remain eligible for excerpt discovery", () => {
  const result = auditOpportunityEvidence({
    sourceUrl: "https://example.org/jobs/123",
    sources: [
      { url: "https://example.org/help/payments", fetchStatus: "fetched", content: "Payout methods include bank transfer and USDC withdrawals." },
      { url: "https://example.org/terms/fees", fetchStatus: "fetched", content: "A transaction fee applies to withdrawals." }
    ]
  });
  assert.equal(result.fields.find(item => item.field === "payout").status, "excerpt_found_needs_human_review");
  assert.equal(result.fields.find(item => item.field === "fee").status, "excerpt_found_needs_human_review");
  assert.equal(result.independentlyVerified, false);
});


test("generic blockchain marketplace language is not mistaken for a supported payout network", () => {
  const result = auditOpportunityEvidence({
    sourceUrl: "https://example.org/jobs/123",
    sources: [
      { url: "https://example.org/terms", fetchStatus: "fetched", content: "The service operates through an efficient blockchain-based marketplace." }
    ]
  });
  assert.equal(result.fields.find(item => item.field === "network").status, "no_relevant_excerpt");
  assert.equal(result.independentlyVerified, false);
});
