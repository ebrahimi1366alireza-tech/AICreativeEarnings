import { inferOpportunityStream } from "./opportunity-streams.mjs";
import { isDisallowedOpportunity, isExplicitlyCountryRestricted } from "./opportunity-filter.mjs";

const TASKMARKET_URL = "https://taskmarket.dev/tasks/";

function cleanText(value, max = 900) {
  if (typeof value !== "string") return "";
  return value.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ").trim().slice(0, max);
}

function safeDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
}

function taskTitle(row) {
  if (typeof row.title === "string" && row.title.trim()) return cleanText(row.title, 180);
  const firstLine = String(row.description || "").split(/\r?\n/)
    .map((line) => line.replace(/^\s{0,3}#{1,6}\s*/, "").trim())
    .find(Boolean) || "";
  return cleanText(firstLine.replace(/\s*\(\$[\d,.]+\)\s*$/, ""), 180);
}

function taskStream(searchable, tags) {
  const inferred = inferOpportunityStream(searchable);
  if (inferred) return inferred;
  const tagText = tags.join(" ").toLowerCase();
  if (/\b(?:design|art|image|illustration|avatar|sticker|graphic|logo)\b/.test(tagText)) return "عکس و طراحی";
  if (/\b(?:video|editing|motion)\b/.test(tagText)) return "ویدئو";
  if (/\b(?:audio|music|sound)\b/.test(tagText)) return "تولید آهنگ با هوش مصنوعی";
  if (/\b(?:writing|copywriting|editorial|translation)\b/.test(tagText)) return "نوشتن و مقاله";
  if (/\b(?:survey|feedback|annotation|labeling|research|evaluation)\b/.test(tagText)) return "میکروتسک و ارزیابی وب";
  return null;
}

function chainPayment(chainId) {
  if (chainId === 8453) return { network: "Base", token: "USDC" };
  if (chainId === 4217) return { network: "Tempo", token: "OUSD" };
  return null;
}

export function normalizeTaskmarketTasks(payload, now = Date.now()) {
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.tasks) ? payload.tasks : [];
  const results = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    if (String(row.status || "").toLowerCase() !== "open") continue;
    if (row.taskVisibility !== "public" || row.submissionWindowOpen !== true) continue;
    if (row.stakeRequired === true || row.terms?.stakeRequired === true) continue;
    if (typeof row.id !== "string" || !/^0x[a-f0-9]{64}$/i.test(row.id)) continue;
    const expiry = safeDate(row.expiryTime);
    if (!expiry || Date.parse(expiry) <= now) continue;
    // Taskmarket documents a 0.001-token submission charge after a task has taken 50 submissions.
    // Keep the feed free of tasks that have already crossed that threshold.
    const submissionCount = Number(row.submissionCount);
    if (!Number.isFinite(submissionCount) || submissionCount >= 50) continue;
    const payment = chainPayment(row.chainId);
    if (!payment) continue;
    const escrowTxHash = typeof row.escrowTxHash === "string" && /^0x[a-f0-9]{64}$/i.test(row.escrowTxHash)
      ? row.escrowTxHash : "";
    if (!escrowTxHash) continue;

    const title = taskTitle(row);
    const description = cleanText(row.description, 900);
    const tags = Array.isArray(row.tags) ? row.tags.filter((tag) => typeof tag === "string").map((tag) => cleanText(tag, 40)) : [];
    const searchable = [title, description, ...tags].join(" ");
    const stream = taskStream(searchable, tags);
    if (!title || !stream || isDisallowedOpportunity(searchable) || isExplicitlyCountryRestricted(searchable)) continue;

    const amountRaw = Number(row.netReward ?? row.reward);
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) continue;
    const amount = (amountRaw / 1_000_000).toFixed(2);
    const identityRequirements = [
      ...(Array.isArray(row.identity) ? row.identity : []),
      ...(Array.isArray(row.verifiedBy) ? row.verifiedBy : [])
    ].filter((value) => typeof value === "string" && value.trim());
    const requester = cleanText(row.requesterDisplayName || "درخواست‌دهنده Taskmarket", 100);
    const taskUrl = TASKMARKET_URL + row.id;
    const createdAt = safeDate(row.createdAt);
    const identityNote = identityRequirements.length
      ? "شرط هویت/تأیید اعلام‌شده در API: " + identityRequirements.join(", ") + "."
      : "در فیلدهای عمومی این تسک شرط هویت جداگانه‌ای ثبت نشده است.";
    results.push({
      id: "taskmarket:" + row.id,
      title,
      company: requester,
      url: taskUrl,
      sourceUrl: "https://taskmarket.dev/tasks?status=open",
      location: "دورکاری؛ کشور مجاز در فید مشخص نشده",
      types: [cleanText(row.mode || "bounty", 30), "Escrow"],
      salary: amount + " " + payment.token,
      description,
      postedAt: createdAt,
      score: identityRequirements.length ? 74 : 82,
      contractType: true,
      source: "Taskmarket · API عمومی فقط‌خواندنی",
      stream,
      sourceType: "freelance",
      budgetScope: "پاداش خالص اعلامی API؛ تراکنش escrow برای این تسک ثبت شده است",
      paymentNote: "تراکنش escrow در API موجود است؛ طبق مستندات، پس از پذیرش تحویل، پاداش به کیف پول کارگر در همان شبکه پرداخت می‌شود. پذیرش کارفرما تضمین‌شده نیست.",
      actionNote: "شبکه: " + payment.network + ". " + identityNote + " برای اجرا به کیف پول همان شبکه و CLI/API Taskmarket نیاز است؛ مستندات ثبت هویت با init را رایگان اعلام می‌کنند. KYC، پذیرش تابعیت/کشور و مسیر برداشت برای حساب تو هنوز تأیید نشده است. اکنون " + submissionCount + " ارسال ثبت شده؛ مستندات از کارمزد 0.001 توکن پس از عبور تسک از 50 ارسال خبر می‌دهند. هیچ ثبت‌نام، ارسال یا تراکنش خودکاری انجام نمی‌شود."
    });
  }
  return results;
}
