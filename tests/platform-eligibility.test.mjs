import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePlatformEligibility } from "../lib/platform-eligibility.mjs";
import { runAssistantPipeline } from "../lib/assistant-pipeline.mjs";

const profile = { nationality: "Iran", residenceCountry: "Armenia", ipCountry: "Armenia" };

test("does not infer Iranian passport rejection from an unspecified country list", () => {
  const result = evaluatePlatformEligibility(profile, {
    identity: {},
    geography: { restriction: { countries: ["Iran"], scope: "unspecified" }, allowedResidenceCountries: ["Armenia"], allowedIpCountries: ["Armenia"] },
    payout: { crypto: true, directToExternalWallet: true, internalWallet: true, minimumWithdrawal: 10, withdrawalFee: 1 },
    payoutProof: { independentReports: [{ kind: "verified_transaction", transactionId: "abc", transactionUrl: "https://explorer.example/tx/abc" }] },
    costs: { mandatoryUpfrontPayment: false, mandatoryDeposit: false, mandatorySubscription: false, withdrawalUnlockFee: false },
  });
  assert.notEqual(result.factors.passport, "rejected");
  assert.equal(result.status, "review_required");
  assert.ok(result.review.some((item) => item.includes("without a confirmed nationality/passport scope")));
});

test("rejects an explicit Iranian passport ban", () => {
  const result = evaluatePlatformEligibility(profile, {
    identity: { passportAcceptance: { status: "rejected", scope: "passport", country: "Iran" } },
  });
  assert.equal(result.status, "rejected");
  assert.equal(result.factors.passport, "rejected");
});

test("IP country and Armenia residence never affect the eligibility result", () => {
  const first = evaluatePlatformEligibility({ nationality: "Iran", residenceCountry: "Armenia", ipCountry: "Armenia" }, { geography: { blockedIpCountries: ["Armenia"], blockedResidenceCountries: ["Armenia"] } });
  const second = evaluatePlatformEligibility({ nationality: "Iran", residenceCountry: "unknown", ipCountry: "unknown" }, {});
  assert.equal(first.status, "review_required");
  assert.equal(first.status, second.status);
  assert.equal(first.factors.passport, "unknown");
  assert.equal("ip" in first.factors, false);
  assert.equal("residence" in first.factors, false);
});

test("explicit IP and residence restrictions do not reject the Iranian passport profile", () => {
  const result = evaluatePlatformEligibility(
    { nationality: "Iran", residenceCountry: "Armenia", ipCountry: "Armenia" },
    { geography: { restriction: { countries: ["Iran", "Armenia"], scope: "ip" }, blockedResidenceCountries: ["Armenia"] } }
  );
  assert.equal(result.status, "review_required");
  assert.notEqual(result.factors.passport, "rejected");
});
test("sanctions are a separate evidence-backed factor", () => {
  const missing = evaluatePlatformEligibility({ nationality: "Iran" }, {});
  assert.equal(missing.factors.sanctions, "unknown");
  assert.ok(missing.review.some(item => item.includes("sanctions")));
  const blocked = evaluatePlatformEligibility({ nationality: "Iran" }, {
    sanctions: { status: "prohibited", scope: "iranian_nationality", official: true, sourceUrl: "https://official.example/sanctions", checkedAt: "2026-12-13", quote: "Iranian nationals are prohibited" }
  });
  assert.equal(blocked.status, "rejected");
  assert.equal(blocked.factors.sanctions, "prohibited");
});
test("internal wallet alone is not proof of real payouts", () => {
  const result = evaluatePlatformEligibility(profile, {
    payout: { internalWallet: true, crypto: true, directToExternalWallet: true, minimumWithdrawal: 10, withdrawalFee: 1 },
    payoutProof: { independentReports: [] },
  });
  assert.equal(result.factors.realPayoutProof, "unknown");
  assert.ok(result.review.some((item) => item.includes("not independently corroborated")));
});

test("community payout reports are recorded but still require transaction verification", () => {
  const result = evaluatePlatformEligibility(profile, {
    payoutProof: { independentReports: [
      { kind: "firsthand_report", date: "2026-11-01", asset: "USDT", amount: "12", sourceUrl: "https://forum.example/report-1" },
      { kind: "firsthand_report", date: "2026-11-05", asset: "USDT", amount: "20", sourceUrl: "https://forum.example/report-2" },
    ] },
  });
  assert.equal(result.factors.realPayoutProof, "community_reports_found");
  assert.equal(result.status, "review_required");
});

test("platform_review jobs use the dedicated evidence-only route", () => {
  const result = runAssistantPipeline({
    taskType: "platform_review",
    platform: "RollerCoin",
    sourceUrl: "https://rollercoin.com/",
    platformEvidence: {
      geography: { restriction: { countries: ["Iran"], scope: "unspecified" } },
      payout: { internalWallet: true }
    }
  });
  assert.equal(result.taskType, "platform_review");
  assert.equal(result.stages.length, 1);
  assert.equal(result.stages[0].id, "platform_evidence_review");
  assert.equal(result.project.status, "review_required");
  assert.equal(result.stages[0].output.category, "browser_game");
  assert.equal(result.stages[0].output.researchNotPerformedByWorker, true);
});

test("rejects mandatory purchase, stake, or activation fees", () => {
  for (const costs of [
    { mandatoryPurchase: true },
    { mandatoryStake: true },
    { mandatoryActivationFee: true },
    { withdrawalUnlockFee: true }
  ]) {
    const result = evaluatePlatformEligibility(profile, { costs });
    assert.equal(result.status, "rejected");
    assert.equal(result.factors.upfrontCost, "rejected");
  }
});

test("only a transaction explicitly verified on-chain counts as verified payout proof", () => {
  const result = evaluatePlatformEligibility(profile, {
    payoutProof: { independentReports: [{
      kind: "verified_transaction",
      transactionVerified: true,
      transactionId: "abc",
      transactionUrl: "https://explorer.example/tx/abc"
    }] }
  });
  assert.equal(result.factors.realPayoutProof, "onchain_transaction_verified");
});

test("rejects an explicitly disallowed Iranian identity document", () => {
  const result = evaluatePlatformEligibility(profile, {
    identity: {
      identityDocumentAcceptance: {
        status: "rejected",
        scope: "identity_document",
        issuingCountry: "Iran",
        documentType: "national_id"
      }
    }
  });
  assert.equal(result.status, "rejected");
  assert.equal(result.factors.identityDocument, "rejected");
});

test("an internal wallet and a displayed balance do not replace withdrawal-route evidence", () => {
  const result = evaluatePlatformEligibility(profile, {
    payout: {
      internalWallet: true,
      crypto: true,
      directToExternalWallet: true,
      minimumWithdrawal: 5,
      withdrawalFee: 0
    }
  });
  assert.equal(result.factors.withdrawal, "unknown");
  assert.equal(result.factors.cryptoAssetsNetworks, "unknown");
  assert.equal(result.status, "review_required");
});

test("IP, residence, and country-of-use entries are not personal eligibility gates", () => {
  const inIran = evaluatePlatformEligibility(
    { nationality: "Iran", residenceCountry: "Iran", ipCountry: "Iran" },
    { geography: { restriction: { countries: ["Iran"], scope: "country_of_use" } } }
  );
  assert.equal(inIran.status, "review_required");
  assert.notEqual(inIran.factors.passport, "rejected");

  const inArmeniaUnknownIp = evaluatePlatformEligibility(
    { nationality: "Iran", residenceCountry: "Armenia", ipCountry: "unknown" },
    { geography: { restriction: { countries: ["Iran"], scope: "country_of_use" } } }
  );
  assert.equal(inArmeniaUnknownIp.factors.passport, "unknown");
  assert.equal(inArmeniaUnknownIp.status, "review_required");
});
