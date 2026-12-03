import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity, parseOpportunityEvidence } from "../lib/opportunity-triage.mjs";

const evidence = Object.fromEntries(["country","citizenship","kyc","payout","asset","network","minimum","fee","entryCost","provider","withdrawalRoute"].map(field => [field, `https://official.example/${field}`]));
const complete = {
  sourceUrl:"https://market.example/listing/123",
  countryCheck:"مجاز بودن کشور تأیید شده",
  citizenshipAcceptance:"تابعیت ایرانی پذیرفته می‌شود",
  payout:"کیف پول مستقیم رمزارز",
  deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
  paymentAsset:"USDC",
  network:"Base",
  minimum:"بدون حداقل برداشت",
  fee:"۷.۵٪",
  kyc:"پاسپورت ایرانی و احراز زنده پذیرفته می‌شود",
  evidenceByField:evidence
};

test("complete evidence remains review-required until the user confirms source-content verification", () => {
  const result = assessOpportunity(complete);
  assert.equal(result.status,"review_required");
  assert.equal(result.payoutType,"crypto");
  assert.equal(result.missingEvidence[0],"content_verification");
  assert.equal(result.evidenceVerification,"not_verified");
});

test("explicit human verification moves a fully documented opportunity to the separate order-approval gate", () => {
  const result = assessOpportunity({...complete,humanVerifiedEligibility:true});
  assert.equal(result.status,"ready_for_user_approval");
  assert.deepEqual(result.missingEvidence,[]);
  assert.equal(result.evidenceVerification,"user_confirmed");
});

test("human verification cannot compensate for missing country or citizenship evidence", () => {
  const result = assessOpportunity({...complete,countryCheck:"هنوز بررسی نشده",evidenceByField:{...evidence,country:""},humanVerifiedEligibility:true});
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("country"));
});

test("documented fiat payout is reviewed without requiring crypto asset or network", () => {
  const result = assessOpportunity({...complete,payout:"PayPal / bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"PayPal",withdrawalRoute:"برداشت به حساب پشتیبانی‌شده"});
  assert.equal(result.status,"review_required");
  assert.equal(result.payoutType,"fiat");
  assert.ok(!result.missingEvidence.includes("asset"));
  assert.ok(!result.missingEvidence.includes("network"));
  assert.ok(result.missingEvidence.includes("content_verification"));
});

test("fiat payout still requires provider and withdrawal-route evidence", () => {
  const result = assessOpportunity({...complete,payout:"Bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Bank transfer",withdrawalRoute:"برداشت به حساب بانکی",evidenceByField:{...evidence,provider:""}});
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("provider"));
});

test("gift-card payout uses provider and withdrawal evidence rather than crypto fields", () => {
  const result = assessOpportunity({...complete,payout:"کارت هدیه",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Gift card issuer",withdrawalRoute:"redeemable balance"});
  assert.equal(result.status,"review_required");
  assert.equal(result.payoutType,"fiat");
  assert.ok(!result.missingEvidence.includes("asset"));
  assert.ok(!result.missingEvidence.includes("network"));
});

test("unknown payout remains unresolved", () => {
  const result = assessOpportunity({...complete,payout:"نامشخص"});
  assert.equal(result.status,"review_required");
  assert.equal(result.payoutType,"unknown");
  assert.ok(result.missingEvidence.includes("payout"));
});

test("mandatory deposit or purchase is an automatic rejection", () => {
  const result = assessOpportunity({...complete,deposit:"سپرده یا خرید اجباری دارد"});
  assert.equal(result.status,"ineligible");
  assert.equal(result.score,0);
});

test("explicit English rejection of Iranian passports is an automatic rejection", () => {
  const result = assessOpportunity({...complete,kyc:"We do not accept Iranian passports"});
  assert.equal(result.status,"ineligible");
  assert.match(result.reason,/پاسپورت ایرانی/);
});

test("explicit Persian rejection of Iranian passports is an automatic rejection", () => {
  const result = assessOpportunity({...complete,citizenshipAcceptance:"پاسپورت ایرانی پذیرفته نمی‌شود"});
  assert.equal(result.status,"ineligible");
});

test("passport KYC without explicit rejection remains reviewable, not auto-approved", () => {
  const result = assessOpportunity({...complete,kyc:"مدرک هویتی/پاسپورت"});
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("content_verification"));
});

test("unknown KYC requirements remain unresolved", () => {
  const result = assessOpportunity({...complete,kyc:"نامشخص"});
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("kyc"));
});

test("non-HTTPS evidence cannot satisfy a requirement", () => {
  const result = assessOpportunity({...complete,evidenceByField:{...evidence,payout:"http://insecure.example/payout"}});
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("payout"));
});

test("evidence parser accepts only known fields and HTTPS URLs", () => {
  const parsed=parseOpportunityEvidence([
    "country=https://official.example/country",
    "provider=https://official.example/provider",
    "withdrawalRoute=https://official.example/withdrawal",
    "entryCost=https://official.example/entry-cost",
    "payout=http://insecure.example/payout",
    "unknown=https://official.example/unknown",
    "kyc=https://official.example/kyc"
  ].join("\n"));
  assert.deepEqual(Object.keys(parsed).sort(),["country","entryCost","kyc","provider","withdrawalRoute"]);
});

test("missing source URL cannot be treated as verified", () => {
  const result=assessOpportunity({...complete,sourceUrl:"",humanVerifiedEligibility:true});
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("source"));
});

test("evidence URLs reject embedded credentials and local-only hosts", () => {
  const parsed=parseOpportunityEvidence([
    "country=https://user:secret@official.example/country",
    "kyc=https://localhost/kyc",
    "payout=https://127.0.0.1/payout",
    "asset=https://official.example/asset"
  ].join("\n"));
  assert.deepEqual(Object.keys(parsed),["asset"]);
});

test("source URL with embedded credentials is not accepted", () => {
  const result=assessOpportunity({...complete,sourceUrl:"https://user:secret@market.example/listing/123"});
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("source"));
});

test("does not reject Iranian passports when the rejection applies to a different nationality", () => {
  const result = assessOpportunity({
    ...complete,
    kyc: "We do not accept Russian passports, but Iranian passports are accepted"
  });
  assert.equal(result.status,"review_required");
});
