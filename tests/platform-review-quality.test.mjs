import test from "node:test";
import assert from "node:assert/strict";
import { assessPlatformReview } from "../lib/platform-review-quality.mjs";

const evidence = (quote = "Official terms confirm this requirement", sourceType = "official") => ({
  status: "confirmed", sourceType, sourceUrl: "https://official.example/terms",
  checkedAt: "2026-12-07", scope: "signup and withdrawal", quote, confidence: "high"
});
function completeFacts() {
  const values = {
    platformCategory:"browser_game", nationality:"Iran", residenceCountry:"Armenia", ipCountry:"Armenia", sanctionsScreening:"clear",
    passportIssuingCountry:"Iran", passportAcceptance:"accepted", ipAcceptance:"allowed", residenceAcceptance:"allowed", signupRequirements:"email and phone",
    workAccess:"browser game", kycStage:"withdrawal", phoneVerification:"Armenian number accepted",
    internalWallet:"yes", cryptoAssets:"USDT", networks:"TRC20", minimumWithdrawal:"10 USDT",
    platformFee:"0", networkFee:"network fee applies", directExternalWallet:"yes",
    mandatoryDeposit:false, mandatorySubscription:false, withdrawalUnlockFee:false,
    payoutEvidence:{txid:"abc123",explorerUrl:"https://explorer.example/tx/abc123",firsthandReports:[]}
  };
  const facts = Object.fromEntries(Object.entries(values).map(([k,v]) => [k,{value:v,evidence:evidence()}]));
  facts.sanctionsScreening.evidence.scope = "iranian_nationality";
  facts.sanctionsScreening.evidence.quote = "No applicable sanctions restriction for Iranian nationals.";
  return facts;
}
test("a complete evidence pack with independent on-chain payout proof becomes a candidate, not final approval", () => {
  const r=assessPlatformReview({facts:completeFacts()});
  assert.equal(r.status,"eligible_candidate");
  assert.equal(r.eligibleCandidate,true);
});
test("a generic restricted-country list does not reject an Iranian passport", () => {
  const f=completeFacts();
  f.passportAcceptance={value:"accepted",evidence:evidence("Iran is a restricted access country")};
  const r=assessPlatformReview({facts:f});
  assert.notEqual(r.status,"ineligible");
});
test("explicit Iranian passport rejection is a hard stop", () => {
  const f=completeFacts();
  f.passportAcceptance={value:"rejected",evidence:evidence("Iranian passports are not accepted")};
  assert.equal(assessPlatformReview({facts:f}).status,"ineligible");
});
test("KYC at withdrawal is not automatically disqualifying", () => {
  const f=completeFacts();
  f.kycStage={value:"withdrawal",evidence:evidence("Identity verification may be requested at withdrawal")};
  assert.notEqual(assessPlatformReview({facts:f}).status,"ineligible");
});
test("internal wallet without independent payout proof remains review-required", () => {
  const f=completeFacts();
  f.payoutEvidence={value:{txid:"",explorerUrl:"",firsthandReports:[]},evidence:evidence()};
  const r=assessPlatformReview({facts:f});
  assert.equal(r.status,"review_required");
  assert.ok(r.missingEvidence.includes("independent_payout_proof"));
});
test("two detailed firsthand reports can satisfy community payout evidence, but are not on-chain verified", () => {
  const f=completeFacts();
  f.payoutEvidence={value:{firsthandReports:[
    {date:"2026-11-20",asset:"USDT",amount:"12",sourceUrl:"https://forum.example/post/1",description:"User reports successful withdrawal"},
    {date:"2026-11-22",asset:"USDT",amount:"15",sourceUrl:"https://forum.example/post/2",description:"Second user reports successful withdrawal"}
  ]},evidence:evidence("Two independent firsthand withdrawal reports","community_report")};
  assert.equal(assessPlatformReview({facts:f}).status,"eligible_candidate");
});
test("mandatory withdrawal unlock fee rejects the opportunity", () => {
  const f=completeFacts();
  f.withdrawalUnlockFee={value:true,evidence:evidence("Pay a fee to unlock withdrawal")};
  assert.equal(assessPlatformReview({facts:f}).status,"ineligible");
});
test("unknown sanctions screening keeps a platform review-required", () => {
  const f=completeFacts();
  f.sanctionsScreening={value:"unknown",evidence:{...evidence(),status:"unknown"}};
  const r=assessPlatformReview({facts:f});
  assert.equal(r.status,"review_required");
  assert.ok(r.missingEvidence.includes("sanctionsScreening"));
});
test("an official sanctions prohibition scoped to Iranian nationality is a hard stop", () => {
  const f=completeFacts();
  f.sanctionsScreening={value:"prohibited",evidence:evidence("Iranian nationals are prohibited from participation")};
  f.sanctionsScreening.evidence.scope="iranian_nationality";
  assert.equal(assessPlatformReview({facts:f}).status,"ineligible");
});
test("explicit IP and residence blocks do not become eligibility hard stops", () => {
  const f=completeFacts();
  f.ipAcceptance={value:"blocked",evidence:evidence("Armenia IP blocked")};
  f.residenceAcceptance={value:"blocked",evidence:evidence("Armenian residence blocked")};
  assert.notEqual(assessPlatformReview({facts:f}).status,"ineligible");
});
test("IP and residence facts are optional and cannot block an otherwise complete evidence pack", () => {
  const f=completeFacts();
  delete f.ipCountry; delete f.ipAcceptance; delete f.residenceCountry; delete f.residenceAcceptance;
  assert.equal(assessPlatformReview({facts:f}).status,"eligible_candidate");
});
