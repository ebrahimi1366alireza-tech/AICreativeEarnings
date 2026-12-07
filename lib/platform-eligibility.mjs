/**
 * Evidence-first platform eligibility rules.
 * Never infer passport rejection from a country/IP access restriction.
 */

const UNKNOWN = "unknown";

function includesIran(values = []) {
  return values.some((value) => String(value).trim().toLowerCase() === "iran");
}

export function evaluatePlatformEligibility(profile, evidence) {
  const hardStops = [];
  const review = [];
  const factors = {
    nationality: UNKNOWN,
    residence: UNKNOWN,
    ip: UNKNOWN,
    serviceCountry: UNKNOWN,
    passport: UNKNOWN,
    identityDocument: UNKNOWN,
    cryptoPayout: UNKNOWN,
    cryptoAssetsNetworks: UNKNOWN,
    withdrawal: UNKNOWN,
    realPayoutProof: UNKNOWN,
    upfrontCost: UNKNOWN,
  };

  const passport = evidence?.identity?.passportAcceptance;
  const identityDocument = evidence?.identity?.identityDocumentAcceptance;
  const explicitlyRejectedIranianDocument = [passport, identityDocument].some((item) =>
    item?.status === "rejected" &&
    ["passport", "identity_document", "nationality"].includes(item.scope) &&
    (item.country === "Iran" || item.issuingCountry === "Iran" || includesIran(item.countries))
  );
  if (explicitlyRejectedIranianDocument) {
    factors.identityDocument = "rejected";
    if (passport?.status === "rejected") factors.passport = "rejected";
    hardStops.push("The platform explicitly rejects the user's Iranian passport or identity document.");
  } else if (passport?.status === "accepted" && passport.country === "Iran") {
    factors.passport = "accepted";
    factors.identityDocument = "accepted";
  } else {
    review.push("Acceptance of an Iranian passport/identity document is not explicitly established.");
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
    } else if (iranListed && ["country_of_use", "gamers_from", "service_country"].includes(restriction.scope)) {
      if (profile?.ipCountry === "Iran" || profile?.residenceCountry === "Iran") {
        factors.serviceCountry = "rejected";
        hardStops.push("The current country of use or residence is explicitly blocked.");
      } else if (profile?.ipCountry === "unknown" || !profile?.ipCountry) {
        review.push("The platform restricts users from listed countries; current IP country must be confirmed separately from nationality.");
      } else {
        factors.serviceCountry = "accepted";
      }
    } else if (iranListed && restriction.scope === "nationality" && profile?.nationality === "Iran") {
      factors.nationality = "rejected";
      hardStops.push("Iranian nationals are explicitly blocked.");
    } else if (iranListed && restriction.scope === "passport") {
      factors.passport = "rejected";
      hardStops.push("Iranian passports are explicitly blocked.");
    } else if (iranListed && !["ip", "residence", "passport", "nationality", "country_of_use", "gamers_from", "service_country"].includes(restriction.scope)) {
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

  if (payout?.crypto === true) {
    if (Array.isArray(payout.assets) && payout.assets.length > 0 &&
        Array.isArray(payout.networks) && payout.networks.length > 0) {
      factors.cryptoAssetsNetworks = "documented";
    } else {
      review.push("Supported crypto assets and networks are not both documented.");
    }
  }

  if (payout?.internalWallet === true) {
    // An internal balance is not proof that withdrawals work.
    const routeThresholds = Array.isArray(payout.minimumWithdrawalByRoute) && payout.minimumWithdrawalByRoute.length > 0;
    const feesDocumented = payout.platformFee != null && payout.networkFee != null;
    const withdrawalPage = typeof payout.withdrawPageUrl === "string" && /^https:\/\//i.test(payout.withdrawPageUrl);
    if (routeThresholds && feesDocumented && withdrawalPage) {
      factors.withdrawal = "documented";
    } else {
      review.push("Internal wallet exists, but the official Withdraw page, per-asset/network minimum, platform fee, or network fee is missing.");
    }
  } else {
    review.push("An internal wallet or withdrawal page has not been verified.");
  }

  const payoutReports = evidence?.payoutProof?.independentReports ?? [];
  const hasVerifiedTx = payoutReports.some((report) =>
    report.kind === "verified_transaction" && report.transactionVerified === true && report.transactionId && report.transactionUrl
  );
  const hasMultipleDetailedReports = payoutReports.filter((report) =>
    report.kind === "firsthand_report" && report.date && report.asset && report.amount && report.sourceUrl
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
