import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity, parseOpportunityEvidence } from "../lib/opportunity-triage.mjs";
const evidence = Object.fromEntries(["country","citizenship","kyc","phoneVerification","payout","asset","network","minimum","fee","entryCost","provider","withdrawalRoute"].map(field => [field,`https://official.example/${field}`]));
const eligibleForReview = {sourceUrl:"https://market.example/listing/123",countryCheck:"مجاز بودن کشور تأیید شده",citizenshipAcceptance:"تابعیت ایرانی پذیرفته می‌شود",payout:"کیف پول مستقیم رمزارز",deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",paymentAsset:"USDC",network:"Base",minimum:"بدون حداقل برداشت",fee:"۷.۵٪",kyc:"بدون KYC",phoneVerification:"شماره تلفن لازم است؛ شماره ارمنستان پذیرفته می‌شود",evidenceByField:evidence};

test("complete crypto evidence remains subject to human verification", () => {
 const r=assessOpportunity(eligibleForReview); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"crypto"); assert.equal(r.decision,"نیازمند راستی‌آزمایی انسانی لینک‌ها"); assert.equal(r.score,79); assert.ok(r.missingEvidence.includes("content_verification")); assert.equal(r.evidenceVerification,"not_verified");
});
test("fiat payout is accepted as a reviewable route, not rejected by policy", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"PayPal / bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"PayPal",withdrawalRoute:"برداشت به حساب یا کارت پشتیبانی‌شده",evidenceByField:evidence});
 assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"fiat");
});
test("fiat payout with incomplete provider evidence remains review-required", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"Bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Bank transfer",withdrawalRoute:"برداشت به حساب بانکی",evidenceByField:{...evidence,provider:""}});
 assert.equal(r.status,"review_required");
});
test("other declared payout routes remain reviewable instead of being rejected by asset type", () => { const r=assessOpportunity({...eligibleForReview,payout:"کارت هدیه",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Gift card issuer",withdrawalRoute:"redeemable balance",evidenceByField:evidence}); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"fiat"); });
test("unknown payout remains unresolved", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"نامشخص"}); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"unknown"); assert.ok(r.missingEvidence.includes("payout"));
});
test("missing country or citizenship proof remains review-required", () => {
 const r=assessOpportunity({...eligibleForReview,countryCheck:"هنوز بررسی نشده",evidenceByField:{...evidence,country:""}}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("country"));
});
test("a deposit is an automatic rejection", () => { const r=assessOpportunity({...eligibleForReview,deposit:"سپرده یا خرید اجباری دارد"}); assert.equal(r.status,"ineligible"); assert.equal(r.score,0); });
test("passport KYC remains reviewable, not auto-approved", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"مدرک هویتی/پاسپورت"}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("content_verification")); assert.equal(r.evidenceVerification,"not_verified");
});
test("proof of address or tax information alone is not treated as an Iranian passport ban", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"proof of address / utility bill / tax information"});
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
});
test("an explicitly required residence permit is rejected for this user", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"A valid Armenian residence permit is required"});
 assert.equal(r.status,"ineligible");
 assert.match(r.reason,/اجازه اقامت رسمی/);
});
test("an explicitly required local bank statement is rejected when no local bank account exists", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"Local bank statement required"});
 assert.equal(r.status,"ineligible");
 assert.match(r.reason,/حساب یا صورت‌حساب بانکی محلی/);
});
test("an explicit Iranian passport rejection is a hard stop", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"Iranian passports are not accepted"});
 assert.equal(r.status,"ineligible");
 assert.match(r.reason,/پاسپورت یا مدرک هویتی ایرانی/);
});
test("a generic foreign passport request does not imply Iranian passport rejection", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"Foreign passport required"});
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
});
test("unknown KYC requirements remain unresolved", () => { const r=assessOpportunity({...eligibleForReview,kyc:"نامشخص"}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("kyc")); });
test("non-HTTPS evidence cannot satisfy a requirement", () => {
 const r=assessOpportunity({...eligibleForReview,evidenceByField:{...evidence,payout:"http://insecure.example/payout"}}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("payout"));
});
test("evidence parser accepts only known fields and HTTPS URLs", () => {
 const p=parseOpportunityEvidence(["country=https://official.example/country","provider=https://official.example/provider","withdrawalRoute=https://official.example/withdrawal","entryCost=https://official.example/entry-cost","payout=http://insecure.example/payout","unknown=https://official.example/unknown","kyc=https://official.example/kyc"].join("\n"));
 assert.deepEqual(Object.keys(p).sort(),["country","entryCost","kyc","provider","withdrawalRoute"]);
});
test("missing source URL cannot be treated as verified", () => { const r=assessOpportunity({...eligibleForReview,sourceUrl:""}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("source")); });
test("evidence URLs reject embedded credentials and local-only hosts", () => {
 const p=parseOpportunityEvidence(["country=https://user:secret@official.example/country","kyc=https://localhost/kyc","payout=https://127.0.0.1/payout","asset=https://official.example/asset"].join("\n")); assert.deepEqual(Object.keys(p),["asset"]);
});
test("source URL with embedded credentials is not accepted", () => {
 const r=assessOpportunity({...eligibleForReview,sourceUrl:"https://user:secret@market.example/listing/123"}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("source"));
});

test("unknown KYC, citizenship, country, and payout facts stay visible for human review", () => {
 const r=assessOpportunity({
  ...eligibleForReview,
  countryCheck:"هنوز بررسی نشده",
  citizenshipAcceptance:"نامشخص",
  kyc:"نامشخص",
  payout:"نامشخص",
  evidenceByField:{...evidence,country:"",citizenship:"",kyc:"",payout:""}
 });
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
 assert.ok(r.missingEvidence.includes("country"));
 assert.ok(r.missingEvidence.includes("citizenship"));
 assert.ok(r.missingEvidence.includes("kyc"));
 assert.ok(r.missingEvidence.includes("payout"));
});

test("discovery placeholder payout is treated as unknown, never as a rejection", () => { const r=assessOpportunity({...eligibleForReview,payout:"روش پرداخت و مسیر برداشت هنوز برای این حساب تأیید نشده"}); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"unknown"); });

test("Armenian phone acceptance is checked separately from passport and KYC", () => {
 const missing = assessOpportunity({...eligibleForReview,phoneVerification:"نامشخص",evidenceByField:{...evidence,phoneVerification:""}});
 assert.equal(missing.status,"review_required");
 assert.ok(missing.missingEvidence.includes("phoneVerification"));
 const accepted = assessOpportunity({...eligibleForReview});
 assert.equal(accepted.status,"review_required");
 assert.ok(accepted.missingEvidence.includes("content_verification"));
 const rejected = assessOpportunity({...eligibleForReview,phoneVerification:"شماره تلفن لازم است؛ شماره ارمنستان پذیرفته نمی‌شود"});
 assert.equal(rejected.status,"ineligible");
});
