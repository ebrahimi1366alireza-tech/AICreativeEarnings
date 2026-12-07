/**
 * Evidence-first platform eligibility rules.
 * Never infer passport rejection from a country/IP access restriction.
 */

const UNKNOWN = "unknown";

function includesIran(values = []) {
  return values.some((value) => String(value).trim().toLowerCase() === "iran");
}

export function evaluatePlatformEligibility(profile, evidence) {
  const reasons = [];
  const hardStops = [];
  const review = [];
  const factors = {
    nationality: UNKNOWN,
    residence: UNKNOWN,
    ip: UNKNOWN,
    passport: UNKNOWN,
    cryptoPayout: UNKNOWN,
    withdrawal: UNKNOWN,
    realPayoutProof: UNKNOWN,
    upfrontCost: UNKNOWN,
  };

  const passport = evidence?.identity?.passportAcceptance;
  if (passport?.status === "rejected" && (
    passport.scope === "passport" || passport.scope === "nationality"
  ) && (passport.country === "Iran" || includesIran(passport.countries))) {
    factors.passport = "rejected";
    hardStops.push("The platform explicitly rejects Iranian passports or Iranian nationals.");
  } else if (passport?.status === "accepted" && passport.country === "Iran") {
    factors.passport = "accepted";
  } else {
    review.push("Iranian passport acceptance is not explicitly established.");
  }

  const restriction = evidence?.geography?.restriction;
  if (restriction?.countries?.length) {
    const iranListed = includesIran(restriction.countries);
    if (iranListed && restriction.scope === "ip" && profile?.ipCountry === "Iran") {
      factors.ip = "rejected";
      hardStops.push("Iran is explicitly blocked for IP/access.");
    } else if (iranListed && restriction.scope === "residence" && profile?.residenceCountry === "Iran") {
      factors.residence = "rejected";
      hardStops.push("Iran is explicitly blocked by residence.");
    } else if (iranListed && restriction.scope === "nationality" && profile?.nationality === "Iran") {
      factors.nationality = "rejected";
      hardStops.push("Iranian nationals are explicitly blocked.");
    } else if (iranListed && restriction.scope === "passport") {
      factors.passport = "rejected";
      hardStops.push("Iranian passports are explicitly blocked.");
    } else if (iranListed && !["ip", "residence", "passport", "nationality"].includes(restriction.scope)) {
      review.push("Iran appears in a country restriction list, but the restriction scope is unspecified; do not infer a passport ban.");
    }
  }

  if (evidence?.geography?.allowedResidenceCountries?.includes(profile?.residenceCountry)) {
    factors.residence = "accepted";
  } else if (evidence?.geography?.blockedResidenceCountries?.includes(profile?.residenceCountry)) {
    factors.residence = "rejected";
    hardStops.push("The user's residence country is explicitly blocked.");
  } else {
    review.push("Residence-country eligibility is unverified.");
  }

  if (evidence?.geography?.allowedIpCountries?.includes(profile?.ipCountry)) {
    factors.ip = "accepted";
  } else if (evidence?.geography?.blockedIpCountries?.includes(profile?.ipCountry)) {
    factors.ip = "rejected";
    hardStops.push("The user's current IP country is explicitly blocked.");
  } else {
    review.push("IP-country eligibility is unverified.");
  }

  const payout = evidence?.payout;
  if (payout?.crypto === true && payout?.directToExternalWallet === true) {
    factors.cryptoPayout = "accepted";
  } else if (payout?.crypto === false || payout?.directToExternalWallet === false) {
    factors.cryptoPayout = "rejected";
    hardStops.push("No qualifying direct crypto withdrawal to an external wallet is available.");
  } else {
    review.push("Direct crypto withdrawal to a personal wallet is unverified.");
  }

  if (payout?.internalWallet === true) {
    // An internal balance is not proof that withdrawals work.
    if (payout?.minimumWithdrawal != null && payout?.withdrawalFee != null) {
      factors.withdrawal = "documented";
    } else {
      review.push("Internal wallet exists, but minimum withdrawal and/or fees are missing.");
    }
  } else {
    review.push("An internal wallet or withdrawal page has not been verified.");
  }

  const payoutReports = evidence?.payoutProof?.independentReports ?? [];
  const hasVerifiedTx = payoutReports.some((report) =>
    report.kind === "verified_transaction" && report.transactionVerified === true && report.transactionId && report.transactionUrl
  );
  const hasMultipleDetailedReports = payoutReports.filter((report) =>
    report.kind === "firsthand_report" && report.date && report.asset && report.amount
  ).length >= 2;

  if (hasVerifiedTx) {
    factors.realPayoutProof = "onchain_transaction_verified";
  } else if (hasMultipleDetailedReports) {
    factors.realPayoutProof = "community_reports_found";
    review.push("Multiple firsthand payout reports exist, but no transaction has been independently verified on-chain.");
  } else {
    review.push("Real-user payout is not independently corroborated; an internal wallet or platform claim is insufficient.");
  }

  const costs = evidence?.costs;
  if (costs?.mandatoryUpfrontPayment === false &&
      costs?.mandatoryDeposit === false &&
      costs?.mandatorySubscription === false &&
      costs?.mandatoryPurchase === false &&
      costs?.mandatoryStake === false &&
      costs?.mandatoryActivationFee === false &&
      costs?.withdrawalUnlockFee === false) {
    factors.upfrontCost = "no_mandatory_upfront_cost_found";
  } else if (costs && Object.values(costs).some((value) => value === true)) {
    factors.upfrontCost = "rejected";
    hardStops.push("A mandatory deposit, subscription, purchase, or withdrawal-unlock payment is required.");
  } else {
    review.push("Mandatory upfront costs have not been fully ruled out.");
  }

  const status = hardStops.length
    ? "rejected"
    : review.length
      ? "review_required"
      : "eligible_for_human_confirmation";

  return { status, factors, hardStops, review };
}
