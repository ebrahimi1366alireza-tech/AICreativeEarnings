const clean = (value, max = 1200) =>
  typeof value === "string"
    ? value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : "";

function safeSourceUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return url.toString();
  } catch {
    return "";
  }
}

function lineValue(value, prefix) {
  if (typeof value !== "string") return "";
  const line = value.split(/\r?\n/).find(part => part.trim().startsWith(prefix));
  return line ? clean(line.trim().slice(prefix.length), 240) : "";
}

export function mapAssistantRunToOpportunity(run) {
  if (!run || run.status !== "review_required" || run.result?.ok !== true) return null;
  const payload = run.payload && typeof run.payload === "object" ? run.payload : {};
  const taskType = payload.taskType || run.result.taskType || run.result.project?.taskType;
  if (taskType !== "opportunity") return null;

  const sourceUrl = safeSourceUrl(payload.sourceUrl);
  const title = clean(run.title || payload.title, 180);
  if (!sourceUrl || !title) return null;

  const triage = Array.isArray(run.result.stages)
    ? run.result.stages.find(stage => stage?.id === "opportunity_triage")?.output || {}
    : {};
  const specifications = typeof payload.specifications === "string" ? payload.specifications.slice(0, 1200) : "";
  const message = typeof payload.message === "string" ? payload.message.slice(0, 2400) : "";
  const budget = lineValue(message, "بودجه اعلامی:");
  const stream = lineValue(specifications, "دسته فرصت:");

  return {
    id: "assistant-" + clean(run.id, 80),
    title,
    platform: clean(payload.platform, 120) || "دستیار کشف فرصت",
    pay: budget || "مبلغ و ارز اعلامی باید در منبع اصلی بررسی شود",
    status: "نیازمند بررسی",
    stream: stream || "دسته‌بندی در حال بررسی",
    country: clean(payload.countryCheck, 300) || "هنوز بررسی نشده",
    payout: clean(payload.payout, 400) || "روش پرداخت هنوز تأیید نشده",
    payoutProvider: clean(payload.payoutProvider, 120) || "نامشخص",
    withdrawalRoute: clean(payload.withdrawalRoute, 300) || "نامشخص",
    network: clean(payload.network, 100) || "نامشخص",
    minimum: clean(payload.minimum, 120) || "نامشخص",
    fee: clean(payload.fee, 120) || "نامشخص",
    kyc: clean(payload.kyc, 240) || "نامشخص",
    proofUrl: sourceUrl,
    deposit: clean(payload.deposit, 200) || "نامشخص",
    countryCheck: clean(payload.countryCheck, 300) || "هنوز بررسی نشده",
    paymentAsset: clean(payload.paymentAsset, 100) || "نامشخص",
    phoneVerification: clean(payload.phoneVerification, 160) || "نامشخص",
    citizenshipAcceptance: clean(payload.citizenshipAcceptance, 300) || "هنوز بررسی نشده",
    triageStatus: "review_required",
    missingEvidence: Array.isArray(triage.missingEvidence)
      ? triage.missingEvidence.filter(value => typeof value === "string").slice(0, 20)
      : [],
    decision: clean(triage.reason || triage.decision, 900) || "نیازمند بررسی مستند",
    score: Number.isFinite(Number(triage.score)) ? Number(triage.score) : 0,
    reviewedAt: clean(run.createdAt, 60) || new Date().toISOString()
  };
}
