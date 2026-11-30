import test from "node:test";
import assert from "node:assert/strict";
import { PAYPAL_PAYOUT_ENABLED, canAcceptOpportunityWithPayout, isPayPalPayout } from "../lib/payout-policy.mjs";

test("PayPal stays disabled until the account owner explicitly enables it", () => {
  assert.equal(PAYPAL_PAYOUT_ENABLED, false);
});

test("PayPal payout is blocked when named as the payout method", () => {
  const result = canAcceptOpportunityWithPayout({ payout: "PayPal" });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /PayPal/);
});

test("PayPal payout is blocked when hidden in provider or withdrawal route", () => {
  assert.equal(canAcceptOpportunityWithPayout({ payout: "نامشخص", payoutProvider: "PayPal" }).allowed, false);
  assert.equal(canAcceptOpportunityWithPayout({ payout: "فیات", withdrawalRoute: "برداشت با پی‌پال" }).allowed, false);
});

test("non-PayPal payout routes remain eligible for normal review", () => {
  assert.equal(canAcceptOpportunityWithPayout({ payout: "USDC direct to personal wallet" }).allowed, true);
  assert.equal(canAcceptOpportunityWithPayout({ payout: "Bank transfer" }).allowed, true);
});

test("PayPal detection is case-insensitive", () => {
  assert.equal(isPayPalPayout("paypal"), true);
  assert.equal(isPayPalPayout("PAYPAL / USDC"), true);
  assert.equal(isPayPalPayout("USDC"), false);
});
