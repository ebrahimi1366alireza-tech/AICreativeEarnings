const clean = (value, max = 1200) =>
  typeof value === "string"
    ? value.replace(/[\\u0000-\\u001F\\u007F]/g, " ").replace(/\\s+/g, " ").trim().slice(0, max)
    : "";

export function normalizeListingUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!url.hostname || url.hostname === "localhost" || url.hostname.endsWith(".local")) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

export function isQueueableDiscoveryItem(item) {
  if (!item || typeof item !== "object") return false;
  if (!clean(item.title, 180) || !normalizeListingUrl(item.url)) return false;
  if (!clean(item.source, 120) || !clean(item.stream, 80)) return false;
  // AI Creative Earnings focuses on paid freelance/request work. Employment
  // listings belong in the separate job-intelligence stream.
  return item.sourceType === "freelance" || item.sourceType === "request";
}

export function selectNewDiscoveryItems(items, existingPayloads, limit = 2) {
  const existing = new Set();
  for (const payload of Array.isArray(existingPayloads) ? existingPayloads : []) {
    const url = normalizeListingUrl(payload?.sourceUrl);
    if (url) existing.add(url);
  }
  const selected = [];
  const seen = new Set(existing);
  for (const item of Array.isArray(items) ? items : []) {
    if (!isQueueableDiscoveryItem(item)) continue;
    const url = normalizeListingUrl(item.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    selected.push({ ...item, normalizedUrl: url });
    if (selected.length >= Math.max(1, Math.min(10, Number(limit) || 2))) break;
  }
  return selected;
}

export function buildDiscoveredOpportunityJob(item, id) {
  const sourceUrl = normalizeListingUrl(item?.normalizedUrl || item?.url);
  const title = clean(item?.title, 180);
  if (!sourceUrl || !title || !/^[0-9a-f-]{36}$/i.test(String(id || ""))) {
    throw new Error("Invalid discovered opportunity.");
  }
  const source = clean(item?.source, 120);
  const description = clean(item?.description, 1600);
  const budget = clean(item?.salary, 100);
  const actionNote = clean(item?.actionNote, 500);
  const paymentNote = clean(item?.paymentNote, 400);
  const payload = {
    id,
    taskType: "opportunity",
    title,
    sourceUrl,
    platform: source,
    message: [description, budget ? `بودجه اعلامی: ${budget}` : "", paymentNote, actionNote].filter(Boolean).join("\\n").slice(0, 2400),
    specifications: [
      `دسته فرصت: ${clean(item?.stream, 80)}`,
      `نوع: ${clean(item?.sourceType, 40)}`,
      `کارفرما/ناشر: ${clean(item?.company, 120)}`,
      `موقعیت اعلامی: ${clean(item?.location, 160)}`
    ].join("\\n"),
    countryCheck: "هنوز بررسی نشده",
    citizenshipAcceptance: "هنوز بررسی نشده",
    phoneVerification: "نامشخص",
    payout: "روش پرداخت و مسیر برداشت هنوز تأیید نشده",
    payoutProvider: "نامشخص",
    withdrawalRoute: "نامشخص",
    paymentAsset: "نامشخص",
    network: "نامشخص",
    minimum: "نامشخص",
    fee: "نامشخص",
    deposit: "نامشخص",
    kyc: "نامشخص",
    evidenceText: "",
    // Discovery and deterministic in-app triage do not send data to an external model.
    allowExternalProcessing: false
  };
  return { id, title, payload };
}
