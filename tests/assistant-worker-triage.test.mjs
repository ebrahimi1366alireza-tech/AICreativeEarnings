import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity, parseOpportunityEvidence } from "../supabase/functions/assistant-jobs-worker/opportunity-triage.mjs";

test("assistant worker keeps unknown KYC, country, citizenship, and payout as review-required", () => {
  const result = assessOpportunity({
    countryCheck: "هنوز بررسی نشده",
    citizenshipAcceptance: "نامشخص",
    kyc: "نامشخص",
    payout: "نامشخص",
    deposit: "نامشخص"
  });
  assert.equal(result.status, "review_required");
  assert.equal(result.payoutType, "unknown");
  assert.ok(result.missingEvidence.includes("country"));
  assert.ok(result.missingEvidence.includes("citizenship"));
  assert.ok(result.missingEvidence.includes("kyc"));
  assert.ok(result.missingEvidence.includes("payout"));
});

test("assistant worker rejects explicit foreign local-document KYC requirements", () => {
  const result = assessOpportunity({
    kyc: "Local residence permit and proof of address required",
    payout: "USDC",
    deposit: "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری"
  });
  assert.equal(result.status, "ineligible");
  assert.match(result.reason, /مدرک غیرایرانی/);
});

test("assistant worker does not prefer crypto over fiat payout", () => {
  const fiat = assessOpportunity({
    countryCheck: "مجاز بودن کشور تأیید شده",
    citizenshipAcceptance: "تابعیت ایرانی پذیرفته می‌شود",
    kyc: "بدون KYC",
    payout: "PayPal",
    payoutProvider: "PayPal",
    withdrawalRoute: "حساب PayPal تأییدشده",
    minimum: "10 USD",
    fee: "2%",
    deposit: "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    sourceUrl: "https://market.example/jobs"
  });
  assert.equal(fiat.status, "review_required");
  assert.equal(fiat.payoutType, "fiat");
  assert.notEqual(fiat.status, "ineligible");
});

test("assistant worker parses evidence lines and recognizes BTC and ETH payout labels", () => {
  const evidence = parseOpportunityEvidence("country=https://example.com/country\ncitizenship=https://example.com/passport");
  assert.equal(evidence.country, "https://example.com/country");
  assert.equal(evidence.citizenship, "https://example.com/passport");
  assert.equal(assessOpportunity({ payout: "BTC", deposit: "نامشخص" }).payoutType, "crypto");
  assert.equal(assessOpportunity({ payout: "ETH", deposit: "نامشخص" }).payoutType, "crypto");
});

test("assistant worker keeps proof-of-address-only requirements for human review", () => {
  const result = assessOpportunity({
    kyc: "Utility bill or proof of address required",
    payout: "USDC",
    deposit: "No mandatory deposit or subscription"
  });
  assert.equal(result.status, "review_required");
  assert.equal(result.reason.includes("مدرک اقامت محلی"), false);
});

test("assistant worker rejects clearly mandatory entry fees and subscriptions", () => {
  const deposit = assessOpportunity({
    kyc: "نامشخص",
    payout: "PayPal",
    deposit: "A mandatory registration fee is required before accepting work"
  });
  const subscription = assessOpportunity({
    kyc: "نامشخص",
    payout: "USDC",
    deposit: "اشتراک اجباری برای دسترسی به سفارش‌ها دارد"
  });
  assert.equal(deposit.status, "ineligible");
  assert.equal(subscription.status, "ineligible");
});

test("assistant worker recognizes the discovery payout placeholder as unknown", () => {
  const result = assessOpportunity({
    payout: "روش پرداخت و مسیر برداشت هنوز برای این حساب تأیید نشده",
    deposit: "نامشخص"
  });
  assert.equal(result.status, "review_required");
  assert.equal(result.payoutType, "unknown");
  assert.ok(result.missingEvidence.includes("payout"));
});

test("assistant worker detects a mandatory subscription even when deposit is waived", () => {
 const result=assessOpportunity({kyc:"نامشخص",payout:"USDC",deposit:"بدون سپرده ولی اشتراک اجباری برای دسترسی به کار دارد"});
 assert.equal(result.status,"ineligible");
});
test("assistant worker accepts an explicit no-entry-cost statement for review", () => {
 const result=assessOpportunity({kyc:"نامشخص",payout:"USDC",deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری"});
 assert.equal(result.status,"review_required");
});

test("assistant worker keeps mixed crypto and fiat payout routes neutral", () => {
 const result=assessOpportunity({payout:"USDC or PayPal",paymentAsset:"USDC",network:"Polygon",payoutProvider:"PayPal",withdrawalRoute:"PayPal account",deposit:"نامشخص"});
 assert.equal(result.payoutType,"multiple");
 assert.ok(result.missingEvidence.includes("asset"));
 assert.ok(result.missingEvidence.includes("network"));
 assert.ok(result.missingEvidence.includes("provider"));
 assert.ok(result.missingEvidence.includes("withdrawalRoute"));
});
