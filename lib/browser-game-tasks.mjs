/**
 * Foundation for browser-playable paid game tasks.
 *
 * Intentionally not connected to the production discovery feed or UI yet.
 * A listing must pass explicit no-install/no-payment checks before it can
 * become a candidate. Unknown requirements remain review_required.
 */
export const BROWSER_GAME_STREAM = "browser_game_tasks";

export const BROWSER_GAME_REVIEW_STATES = Object.freeze([
  "unknown",
  "review_required",
  "eligible",
  "ineligible",
]);

const truthy = value => value === true;

export function assessBrowserGameTask(task = {}) {
  const reasons = [];
  const evidence = [];

  if (!task || typeof task !== "object" || Array.isArray(task)) {
    return {
      stream: BROWSER_GAME_STREAM,
      state: "review_required",
      eligibleForDisplay: false,
      reasons: ["invalid_task_record"],
      evidence,
    };
  }

  // Hard exclusions: installation, deposits, purchases, subscriptions, or
  // app-only execution are incompatible with the user's requested scope.
  if (truthy(task.installRequired) || truthy(task.appInstallRequired)) {
    reasons.push("installation_required");
  }
  if (truthy(task.gameClientDownloadRequired) || truthy(task.desktopClientRequired)) {
    reasons.push("downloadable_client_required");
  }
  if (truthy(task.depositRequired) || truthy(task.stakeRequired)) {
    reasons.push("deposit_or_stake_required");
  }
  if (truthy(task.purchaseRequired) || truthy(task.subscriptionRequired)) {
    reasons.push("purchase_or_subscription_required");
  }
  if (task.playMode === "app_only" || task.playMode === "desktop_only") {
    reasons.push("not_browser_playable");
  }

  if (reasons.length) {
    return {
      stream: BROWSER_GAME_STREAM,
      state: "ineligible",
      eligibleForDisplay: false,
      reasons,
      evidence,
    };
  }

  const requiredUnknowns = [
    ["browserPlayable", "browser_playability_unverified"],
    ["rewardTermsVerified", "reward_terms_unverified"],
    ["payoutMethodVerified", "payout_method_unverified"],
    ["countryEligibilityVerified", "country_eligibility_unverified"],
    ["identityRequirementsVerified", "identity_requirements_unverified"],
    ["noMandatoryCostVerified", "mandatory_costs_unverified"],
  ];

  for (const [field, reason] of requiredUnknowns) {
    if (!truthy(task[field])) reasons.push(reason);
    else evidence.push(field);
  }

  const state = reasons.length ? "review_required" : "eligible";

  return {
    stream: BROWSER_GAME_STREAM,
    state,
    // Review-required listings may appear in a clearly labelled review queue,
    // but must never be presented as verified or payable opportunities.
    eligibleForDisplay: Boolean(task.sourceUrl && task.title),
    reasons,
    evidence,
  };
}

export function normalizeBrowserGameTask(task = {}) {
  const assessment = assessBrowserGameTask(task);
  return {
    id: typeof task.id === "string" ? task.id : "",
    title: typeof task.title === "string" ? task.title.trim() : "",
    platform: typeof task.platform === "string" ? task.platform.trim() : "",
    sourceUrl: typeof task.sourceUrl === "string" ? task.sourceUrl : "",
    playMode: typeof task.playMode === "string" ? task.playMode : "unknown",
    rewardDescription: typeof task.rewardDescription === "string" ? task.rewardDescription : "",
    payoutMethod: typeof task.payoutMethod === "string" ? task.payoutMethod : "unknown",
    countryEligibility: typeof task.countryEligibility === "string" ? task.countryEligibility : "unknown",
    kyc: typeof task.kyc === "string" ? task.kyc : "unknown",
    installRequired: task.installRequired === true,
    depositRequired: task.depositRequired === true,
    purchaseRequired: task.purchaseRequired === true,
    assessment,
  };
}
