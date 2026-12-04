import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity, parseOpportunityEvidence } from "../lib/opportunity-triage.mjs";
const evidence = Object.fromEntries(["country","citizenship","kyc","payout","asset","network","minimum","fee","entryCost","provider","withdrawalRoute"].map(field => [field,`https://official.example/${field}`]));
const eligibleForReview = {sourceUrl:"https://market.example/listing/123",countryCheck:"مجاز بودن کشور تأیید شده",citizenshipAcceptance:"تابعیت ایرانی پذیرفته می‌شود",payout:"کیف پول مستقیم رمزارز",deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",paymentAsset:"USDC",network:"Base",minimum:"بدون حداقل برداشت",fee:"۷.۵٪",kyc:"بدون KYC",evidenceByField:evidence};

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
test("additional local address or tax documents are rejected", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"کارت اقامت/مدرک مالیاتی"}); assert.equal(r.status,"ineligible"); assert.match(r.reason,/مدرک غیرایرانی/);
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

test("proof-of-address-only wording remains review-required", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"Utility bill or proof of address required"});
 assert.equal(r.status,"review_required");
 assert.ok(r.missingEvidence.includes("content_verification"));
});
test("mandatory English and Persian entry costs are rejected", () => {
 const english=assessOpportunity({...eligibleForReview,deposit:"A mandatory registration fee is required before accepting work"});
 const persian=assessOpportunity({...eligibleForReview,deposit:"اشتراک اجباری برای دسترسی به سفارش‌ها دارد"});
 assert.equal(english.status,"ineligible");
 assert.equal(persian.status,"ineligible");
});

test("a free-entry statement does not hide a separate mandatory subscription", () => {
 const result=assessOpportunity({...eligibleForReview,deposit:"بدون سپرده ولی اشتراک اجباری برای دسترسی به کار دارد"});
 assert.equal(result.status,"ineligible");
});
test("a clear no-entry-cost statement remains reviewable", () => {
 const result=assessOpportunity({...eligibleForReview,deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری"});
 assert.equal(result.status,"review_required");
});

test("mixed crypto and fiat payout requires evidence for both routes", () => {
 const result=assessOpportunity({...eligibleForReview,payout:"USDC or PayPal",paymentAsset:"USDC",network:"Polygon",payoutProvider:"PayPal",withdrawalRoute:"PayPal account",evidenceByField:{}});
 assert.equal(result.payoutType,"multiple");
 assert.ok(result.missingEvidence.includes("asset"));
 assert.ok(result.missingEvidence.includes("network"));
 assert.ok(result.missingEvidence.includes("provider"));
 assert.ok(result.missingEvidence.includes("withdrawalRoute"));
});
