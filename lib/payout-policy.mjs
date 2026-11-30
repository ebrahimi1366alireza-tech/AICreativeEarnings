/**
 * User-controlled payout availability.
 * PayPal remains locked until the account owner explicitly confirms readiness.
 */
export const PAYPAL_PAYOUT_ENABLED = false;

export function isPayPalPayout(...values) {
  return values.some(value => /paypal|پی.?پال/i.test(String(value ?? "")));
}

export function canAcceptOpportunityWithPayout(details = {}) {
  if (!PAYPAL_PAYOUT_ENABLED && isPayPalPayout(
    details.payout,
    details.payoutProvider,
    details.withdrawalRoute
  )) {
    return {
      allowed: false,
      reason: "این فرصت به PayPal برای دریافت وجه وابسته است و طبق دستور مالک حساب فعلاً قفل است."
    };
  }
  return { allowed: true, reason: "" };
}
