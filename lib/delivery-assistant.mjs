const ALLOWED_QC = new Set(["approved_for_manual_delivery", "ready_for_human_review", "revision_required", "blocked", "not_reviewed"]);
const ALLOWED_RIGHTS = new Set(["confirmed_owned", "licensed", "client_permission", "unknown", "prohibited"]);

function normalizeAssetList(value) {
  const entries = Array.isArray(value) ? value : [];
  const accepted = [];
  const invalid = [];
  const seen = new Set();
  for (const raw of entries) {
    const name = String(raw ?? "").trim();
    if (!name) continue;
    const unsafe = /[\u0000-\u001f\u007f]/.test(name)
      || /^\/?(?:[a-z]:)?[\\/]/i.test(name)
      || name.split(/[\\/]+/).some(part => part === "..")
      || /^https?:\/\//i.test(name);
    if (unsafe) {
      invalid.push(name.slice(0, 240));
      continue;
    }
    const key = name.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      accepted.push(name);
    }
  }
  return { accepted, invalid };
}

/**
 * Build a supervised delivery pack. It never uploads, sends, or claims to inspect file bytes.
 * @param {{orderId?:string, brief?:string, clientName?:string, recipientReference?:string, deliveryChannel?:string, version?:string, requiredAssets?:string[], includedAssets?:string[], format?:string, qcStatus?:string, rightsStatus?:string, rightsEvidenceReference?:string, outstanding?:string[], deadline?:string, revisionNotes?:string}} input
 */
export function prepareDeliveryPack(input = {}) {
  const missing = [];
  const orderId = String(input.orderId || "").trim();
  const brief = String(input.brief || "").trim();
  const required = normalizeAssetList(input.requiredAssets);
  const included = normalizeAssetList(input.includedAssets);
  const requiredAssets = required.accepted;
  const includedAssets = included.accepted;
  const invalidAssets = [...required.invalid.map(name => ({ name, list: "required" })), ...included.invalid.map(name => ({ name, list: "included" }))];
  if (!orderId) missing.push("orderId");
  if (!brief) missing.push("brief");
  if (!requiredAssets.length) missing.push("requiredAssets");
  if (!includedAssets.length) missing.push("includedAssets");
  const includedSet = new Set(includedAssets.map(value => value.toLocaleLowerCase()));
  const absentAssets = requiredAssets.filter(value => !includedSet.has(value.toLocaleLowerCase()));
  const qcStatus = ALLOWED_QC.has(input.qcStatus) ? input.qcStatus : "not_reviewed";
  const rightsStatus = ALLOWED_RIGHTS.has(input.rightsStatus) ? input.rightsStatus : "unknown";
  const rightsEvidenceReference = String(input.rightsEvidenceReference || "").trim();
  const rightsEvidenceRequired = ["confirmed_owned", "licensed", "client_permission"].includes(rightsStatus);
  if (rightsEvidenceRequired && !rightsEvidenceReference) missing.push("rightsEvidenceReference");
  const recipientReference = String(input.recipientReference || "").trim();
  const deliveryChannel = String(input.deliveryChannel || "").trim();
  const version = String(input.version || "").trim();
  const format = String(input.format || "").trim();
  if (!recipientReference) missing.push("recipientReference");
  if (!deliveryChannel) missing.push("deliveryChannel");
  if (!version) missing.push("version");
  if (!format) missing.push("format");
  const outstanding = (Array.isArray(input.outstanding) ? input.outstanding : []).map(value => String(value).trim()).filter(Boolean);
  const rightsBlocked = rightsStatus === "prohibited" || rightsStatus === "unknown";
  const qcApproved = qcStatus === "approved_for_manual_delivery";
  let status = "ready_for_human_approval";
  if (rightsStatus === "prohibited" || qcStatus === "blocked" || invalidAssets.length) status = "blocked";
  else if (missing.length || absentAssets.length || rightsBlocked || !qcApproved || outstanding.length) status = "revision_required";
  const clientName = String(input.clientName || "").trim();
  const deadline = String(input.deadline || "").trim();
  const revisionNotes = String(input.revisionNotes || "").trim();
  const manifest = includedAssets.map(name => ({ name, version, format, location: "not_provided" }));
  const message = [
    clientName ? `Hello ${clientName},` : "Hello,",
    `The delivery package for order ${orderId || "[order ID]"} is prepared as a draft.`,
    `Brief: ${brief || "[brief not recorded]"}`,
    `Included files: ${includedAssets.length ? includedAssets.join(", ") : "[no files listed]"}.`,
    `Version: ${version || "[not recorded]"}.`,
    `Format: ${format || "[not recorded]"}.`,
    "Please review the package and share any feedback through the agreed channel.",
    "This is a draft only. No files have been uploaded and no message has been sent."
  ].join("\n\n");
  return {
    status,
    decision: status === "blocked" ? "تحویل مسدود است" : status === "revision_required" ? "بسته تحویل نیازمند تکمیل، اصلاح یا تأیید QC است" : "بسته برای تأیید نهایی انسانی آماده است",
    orderId,
    clientName,
    recipientProvided: Boolean(recipientReference),
    recipientReference,
    deliveryChannel,
    deadline,
    version,
    format,
    manifest,
    requiredAssets,
    includedAssets,
    invalidAssets,
    absentAssets,
    missing,
    outstanding,
    qcStatus,
    qcApprovalAttested: qcApproved,
    rightsStatus,
    rightsEvidenceReference,
    rightsEvidenceVerification: rightsEvidenceRequired && rightsEvidenceReference ? "reference_recorded_not_verified" : "not_provided",
    revisionNotes,
    clientMessageDraft: message,
    sendPerformed: false,
    uploadPerformed: false,
    humanApprovalRequired: true,
    limitations: [
      "نام فایل‌ها فقط ورودی متنی کاربر است؛ وجود، سلامت، محتوا، اندازه، هش و محل واقعی فایل‌ها مستقلاً بررسی نشده است.",
      "QC فقط وقتی عبور می‌کند که کاربر صریحاً بازبینی انسانی و مجوز تحویل دستی را ثبت کند؛ وضعیت آماده بازبینی به معنی تأیید نیست.",
      "مرجع حقوق محتوا ثبت می‌شود اما مالکیت یا اعتبار مجوز مستقلاً راستی‌آزمایی نمی‌شود.",
      "هیچ فایل بارگذاری، پیامی ارسال، مشتری‌ای تماس‌گیری یا اقدامی در پلتفرم مقصد انجام نمی‌شود."
    ]
  };
}
