const clean = (value, max = 1200) =>
  typeof value === "string"
    ? value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : "";

function parseExactCompensation(value) {
  const text = clean(value, 100);
  const match = text.match(/^\s*(?:([A-Za-z]{3,10})\s*)?([0-9]+(?:\.[0-9]{1,8})?)\s*(?:([A-Za-z]{3,10}))?\s*$/);
  if (!match) return { currency: "", expectedAmount: "" };
  const prefix = String(match[1] || "").toUpperCase();
  const suffix = String(match[3] || "").toUpperCase();
  if (prefix && suffix && prefix !== suffix) return { currency: "", expectedAmount: "" };
  const currency = prefix || suffix;
  const amount = match[2];
  if (!currency || Number(amount) <= 0) return { currency: "", expectedAmount: "" };
  return { currency, expectedAmount: amount };
}


const ALLOWED_CREATIVE_STREAMS = [
  /عکس و طراحی/,
  /ارزیابی عکس و رسانه/,
  /بازی و تست بازی مرورگری/,
  /میکروتسک و ارزیابی وب/,
  /نوشتن و مقاله/,
  /نظرسنجی و تحقیقات بازار/,
  /وظایف شبکه‌های اجتماعی و کامیونیتی/,
  /^ویدئو$/,
  /^تولید آهنگ با هوش مصنوعی$/,
  /^رأی.?گیری و داوری موسیقی$/,
  /^تبلیغات، تماشای ویدئو و گوش دادن به موسیقی$/,
  /photo|image|graphic design|visual design|illustration|video|motion|music|microtask|website testing|usability testing|data annotation|data labeling|content evaluation|ai evaluation/i
];

const EXCLUDED_DISCOVERY_TEXT = [
  /scam[- ]victim/i,
  /\bOUSD\b|\bTempo\b/i,
  /lead generation/i,
  /physical (?:progress|tracking|installation|fabrication|manufactur)/i,
  /structural engineering|load calculations|foundation design|construction drawings|steel.{0,30}(?:beam|foundation)|(?:beam|foundation).{0,30}steel/i,
  /art installation/i,
  /faucet|allowlist|airdrop quest/i,
  /\bpublic posting\b|\bpost publicly\b|\bpublish publicly\b/i,
  /publish.{0,40}(?:post|tweet|video|campaign|findings|public|account|medium|dev\.to|x\.com|twitter|instagram|tiktok)/i,
  /توکن.{0,40}(?:تبلیغ|انتشار|پست)|(?:تبلیغ|انتشار|پست).{0,40}توکن/,
  /promot(?:e|ed|ing|ion|ional).{0,30}(?:token|coin|project)/i,
  /buy.{0,20}(?:token|coin)|token.{0,20}promotion/i,
  /fake review|fake engagement|artificial engagement/i
];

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
  // AI Creative Earnings focuses on paid creative freelance/request work.
  // Employment belongs in the separate chef/job-intelligence stream.
  if (!["freelance", "request", "task", "survey", "microtask", "evaluation"].includes(item.sourceType)) return false;
  if (!ALLOWED_CREATIVE_STREAMS.some(pattern => pattern.test(clean(item.stream, 80)))) return false;
  const searchable = [
    item.title, item.description, item.actionNote, item.paymentNote,
    item.salary, item.message, item.specifications
  ].map(value => clean(value, 1800)).join(" ");
  if (EXCLUDED_DISCOVERY_TEXT.some(pattern => pattern.test(searchable))) return false;
  return true;
}

const WORKSPACE_BACKLOG_STREAMS = new Set([
  "میکروتسک و ارزیابی وب",
  "عکس و طراحی",
  "ارزیابی عکس و رسانه",
  "بازی و تست بازی مرورگری",
  "نوشتن و مقاله",
  "نظرسنجی و تحقیقات بازار",
  "وظایف شبکه‌های اجتماعی و کامیونیتی",
  "رأی‌گیری و داوری موسیقی",
  "تبلیغات، تماشای ویدئو و گوش دادن به موسیقی",
  "ویدئو",
  "تولید آهنگ با هوش مصنوعی"
]);

// Saved workspace backlog supports individual Taskmarket requests and a narrow
// allowlist of reviewed viral.app UGC briefs. Generic job-board landing pages,
// unreviewed sources, and blocked records never enter the assistant queue.
export function selectWorkspaceBacklogItems(opportunities) {
  const selected = [];
  const seen = new Set();
  for (const record of Array.isArray(opportunities) ? opportunities : []) {
    const platform = clean(record?.platform, 160);
    const stream = clean(record?.stream, 80);
    const url = normalizeListingUrl(record?.proofUrl);
    if (!url) continue;
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }

    const isTaskmarket = platform.startsWith("Taskmarket") &&
      WORKSPACE_BACKLOG_STREAMS.has(stream) &&
      parsed.hostname === "taskmarket.dev" &&
      parsed.pathname.startsWith("/tasks/");
    const costText = [
      record?.deposit,
      record?.mandatoryDeposit,
      record?.mandatorySubscription,
      record?.withdrawalUnlockFee
    ].map(value => clean(value, 120)).join(" ").toLowerCase();
    const positiveCostText = costText
      .replace(/\bno\s+(?:mandatory\s+)?deposit(?:\s+required)?\b/g, "")
      .replace(/\bno\s+(?:paid\s+)?(?:subscription|unlock|upfront fee)\b/g, "");
    const mandatoryCost = record?.mandatoryDeposit === true ||
      record?.mandatorySubscription === true ||
      record?.withdrawalUnlockFee === true ||
      /\b(?:deposit|subscription|paid unlock|upfront fee)\s*(?:required|mandatory)\b|\b(?:required|mandatory)\s+(?:deposit|subscription)\b/i.test(positiveCostText);
    const isReviewedViralAppBrief = platform.startsWith("viral.app") &&
      parsed.hostname === "viral.app" &&
      /^\/creators\/ugc-jobs\/job\/[a-z0-9-]+$/i.test(parsed.pathname) &&
      record?.triageStatus === "review_required" &&
      record?.payoutType === "crypto" &&
      /USDC/i.test(clean(record?.paymentAsset, 80)) &&
      /ویدئو|video/i.test(stream) &&
      !mandatoryCost;

    if ((!isTaskmarket && !isReviewedViralAppBrief) || seen.has(url)) continue;
    const title = clean(record?.title, 180);
    if (!title) continue;
    const description = [
      clean(record?.description, 900),
      clean(record?.requirements, 500),
      clean(record?.triageReason, 500),
      clean(record?.decision, 300),
      clean(record?.platformRequirements, 220),
      clean(record?.deviceCompatibility, 320),
      clean(record?.paymentCondition, 260),
      isReviewedViralAppBrief ? "Brief is advertised as worldwide; country, identity and payout eligibility remain unverified." : ""
    ].filter(Boolean).join(" ");
    const paymentNote = [
      "پرداخت: " + clean(record?.payout || record?.pay, 180),
      "پرداخت‌یار: " + clean(record?.payoutProvider, 80),
      "دارایی: " + clean(record?.paymentAsset, 80),
      "شبکه: " + clean(record?.network, 60),
      "مسیر برداشت: " + clean(record?.withdrawalRoute, 140),
      "حداقل برداشت: " + clean(record?.minimum, 60),
      "کارمزد: " + clean(record?.fee, 80),
      "ودیعه: " + clean(record?.deposit, 80),
      "KYC: " + clean(record?.kyc, 100)
    ].join("؛ ");
    const item = {
      title,
      url,
      source: isTaskmarket ? "Taskmarket" : "viral.app",
      stream: isReviewedViralAppBrief ? "ویدئو" : stream,
      sourceType: isTaskmarket ? "request" : "freelance",
      description,
      salary: clean(record?.pay, 180),
      paymentNote,
      actionNote: clean(Array.isArray(record?.missingEvidence) ? record.missingEvidence.join(", ") : record?.evidenceVerification, 400)
    };
    if (!isQueueableDiscoveryItem(item)) continue;
    seen.add(url);
    selected.push(item);
  }
  // Prioritize the two deliberately curated UGC briefs over the older generic backlog.
  return selected.sort((a, b) => Number(b.source === "viral.app") - Number(a.source === "viral.app"));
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
  const compensation = parseExactCompensation(item?.salary);
  const payload = {
    id,
    taskType: "opportunity",
    discoverySource: "scheduled",
    title,
    sourceUrl,
    platform: source,
    currency: compensation.currency,
    expectedAmount: compensation.expectedAmount,
    message: [description, budget ? ("بودجه اعلامی: " + budget) : "", paymentNote, actionNote].filter(Boolean).join("\n").slice(0, 2400),
    specifications: [
      "دسته فرصت: " + clean(item?.stream, 80),
      "نوع: " + clean(item?.sourceType, 40),
      "کارفرما/ناشر: " + clean(item?.company, 120),
      "موقعیت اعلامی: " + clean(item?.location, 160)
    ].join("\n"),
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
    taskCategory: clean(item?.stream, 80),
    executionPolicy: item?.stream === "وظایف شبکه‌های اجتماعی و کامیونیتی" ? "human_action_only" : "analysis_only_until_owner_approval",
    // Automatic discovery is not per-job permission to send task details to an external model.
    // Deterministic assistant stages still run; model reviews require explicit consent on this job.
    allowExternalProcessing: false
  };
  return { id, title, payload };
}
