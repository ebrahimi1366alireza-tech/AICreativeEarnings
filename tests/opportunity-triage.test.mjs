import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity, parseOpportunityEvidence } from "../lib/opportunity-triage.mjs";
import { assessOpportunity as assessWorkerOpportunity, parseOpportunityEvidence as parseWorkerOpportunityEvidence } from "../supabase/functions/assistant-jobs-worker/opportunity-triage.mjs";
const evidence = Object.fromEntries(["country","citizenship","kyc","payout","asset","network","minimum","fee","entryCost","provider","withdrawalRoute"].map(field => [field,`https://official.example/${field}`]));
const eligibleForReview = {sourceUrl:"https://market.example/listing/123",countryCheck:"مجاز بودن کشور تأیید شده",citizenshipAcceptance:"تابعیت ایرانی پذیرفته می‌شود",payout:"کیف پول مستقیم رمزارز",deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",paymentAsset:"USDC",network:"Base",minimum:"بدون حداقل برداشت",fee:"۷.۵٪",kyc:"بدون KYC",evidenceByField:evidence};

test("complete crypto evidence remains subject to human verification", () => {
 const r=assessOpportunity(eligibleForReview); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"crypto"); assert.equal(r.decision,"نیازمند راستی‌آزمایی انسانی لینک‌ها"); assert.equal(r.score,79); assert.ok(r.missingEvidence.includes("content_verification")); assert.equal(r.evidenceVerification,"not_verified");
});
test("documented fiat payout is reviewed instead of automatically rejected", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"PayPal / bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"PayPal",withdrawalRoute:"برداشت به حساب یا کارت پشتیبانی‌شده",evidenceByField:evidence});
 assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"fiat"); assert.ok(r.missingEvidence.includes("content_verification")); assert.ok(!r.missingEvidence.includes("asset")); assert.ok(!r.missingEvidence.includes("network"));
});
test("fiat payout still requires provider evidence", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"Bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Bank transfer",withdrawalRoute:"برداشت به حساب بانکی",evidenceByField:{...evidence,provider:""}});
 assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("provider"));
});
test("gift-card payout uses fiat-style provider and withdrawal evidence", () => { const r=assessOpportunity({...eligibleForReview,payout:"کارت هدیه",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Gift card issuer",withdrawalRoute:"redeemable balance",evidenceByField:evidence}); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"fiat"); assert.ok(!r.missingEvidence.includes("asset")); assert.ok(!r.missingEvidence.includes("network")); });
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
test("address and tax-document KYC remains reviewable", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"مدرک آدرس/مالیات"}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("content_verification"));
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

test("explicit Iranian passport KYC refusal is rejected, while unclear passport acceptance stays review-required", () => {
 const refused = assessOpportunity({...eligibleForReview,kyc:"Iranian passport holders are not accepted"});
 assert.equal(refused.status,"ineligible");
 assert.match(refused.reason,/پاسپورت ایرانی/);
 const refusedPersian = assessOpportunity({...eligibleForReview,kyc:"پاسپورت ایرانی پذیرفته نمی‌شود"});
 assert.equal(refusedPersian.status,"ineligible");
 const unclear = assessOpportunity({...eligibleForReview,kyc:"احراز هویت با پاسپورت؛ پذیرش تابعیت/مدرک هنوز مشخص نیست"});
 assert.equal(unclear.status,"review_required");
 assert.ok(unclear.missingEvidence.includes("content_verification"));
 const accepted = assessOpportunity({...eligibleForReview,kyc:"پاسپورت ایرانی پذیرفته می‌شود"});
 assert.equal(accepted.status,"review_required");
 assert.ok(accepted.missingEvidence.includes("content_verification"));
});


test("deployed worker triage stays in parity with app triage for passport, crypto and evidence parsing", () => {
 const cases = [
  {...eligibleForReview, payout:"BTC direct wallet", kyc:"پاسپورت ایرانی پذیرفته می‌شود"},
  {...eligibleForReview, payout:"USDC direct wallet", kyc:"احراز هویت نامشخص"},
  {...eligibleForReview, payout:"PayPal / bank transfer", paymentAsset:"نامشخص", network:"نامشخص", payoutProvider:"PayPal", withdrawalRoute:"برداشت به حساب", kyc:"Iranian passport holders are not accepted"}
 ];
 for (const input of cases) {
  const app = assessOpportunity(input);
  const worker = assessWorkerOpportunity(input);
  assert.equal(worker.status, app.status);
  assert.equal(worker.payoutType, app.payoutType);
  assert.deepEqual(worker.missingEvidence, app.missingEvidence);
 }
 const raw = ["country=https://official.example/country","kyc=https://official.example/kyc"].join("\n");
 assert.deepEqual(parseWorkerOpportunityEvidence(raw), parseOpportunityEvidence(raw));
});
