import { inferOpportunityStream } from "./opportunity-streams.mjs";
import { isDisallowedOpportunity, isExplicitlyCountryRestricted } from "./opportunity-filter.mjs";

function cleanText(value, max = 900) {
  if (typeof value !== "string") return "";
  return value.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ").trim().slice(0, max);
}

function safeDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value).toISOString() : null;
}

function safeListingUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (["localhost", "127.0.0.1", "::1"].includes(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function formatBudget(row) {
  if (typeof row.rawSalary === "string" && row.rawSalary.trim()) return cleanText(row.rawSalary, 100);
  const currency = cleanText(row.currency || "", 12);
  const min = Number(row.normalizedUsdMin);
  const max = Number(row.normalizedUsdMax);
  if (Number.isFinite(min) && min > 0 && Number.isFinite(max) && max > 0 && max !== min) {
    return `حدود ${Math.round(min)} تا ${Math.round(max)} USD`;
  }
  if (Number.isFinite(min) && min > 0) return `از ${Math.round(min)} USD`;
  if (Number.isFinite(max) && max > 0) return `تا ${Math.round(max)} USD`;
  if (Number.isFinite(Number(row.budget)) && Number(row.budget) > 0) {
    return `${row.budget} ${currency || "واحد اعلامی"}`;
  }
  return "بودجه مشخص نشده";
}

export function normalizeOpenRadarLeads(payload) {
  const rows = Array.isArray(payload) ? payload
    : Array.isArray(payload?.leads) ? payload.leads
      : Array.isArray(payload?.items) ? payload.items : [];
  const results = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || row.type !== "gig" || row.verdict === "skip") continue;
    const title = cleanText(row.title, 180);
    const description = cleanText(row.text || row.description || "", 1000);
    const category = cleanText(row.category || row.direction || "", 100);
    const skills = Array.isArray(row.skills) ? row.skills.filter((x) => typeof x === "string").map((x) => cleanText(x, 50)) : [];
    const searchable = [title, description, category, ...skills].join(" ");
    const stream = inferOpportunityStream(searchable);
    const url = safeListingUrl(row.canonicalUrl) || safeListingUrl(row.url);
    if (!title || !url || !stream || isDisallowedOpportunity(searchable)
      || isExplicitlyCountryRestricted(searchable)) continue;

    const id = typeof row.id === "string" && row.id.trim() ? row.id.trim() : url;
    const score = Number(row.score);
    const author = cleanText(row.author || "درخواست‌دهنده در OpenRadar", 100);
    const location = cleanText(row.city || "", 100) || (row.isRemote === true ? "دورکاری؛ کشور مجاز باید بررسی شود" : "موقعیت در آگهی مشخص نشده");
    const publishedAt = safeDate(row.publishedAt || row.createdAt);
    const budget = formatBudget(row);
    const gateSummary = Array.isArray(row.gates) ? row.gates
      .filter((gate) => typeof gate === "string").map((gate) => cleanText(gate, 100)).slice(0, 4).join("؛ ") : "";

    results.push({
      id: "openradar:" + id,
      title,
      company: author,
      url,
      sourceUrl: "https://openradar.fun/docs",
      location,
      types: ["Freelance", category || "Creative"],
      salary: budget,
      description: description || "شرح کامل سفارش در منبع اصلی موجود است.",
      postedAt: publishedAt,
      score: Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 60,
      contractType: true,
      source: "OpenRadar · فید عمومی سفارش‌ها",
      stream,
      sourceType: "freelance",
      budgetScope: "بودجه اعلامی منبع؛ نوع مبلغ و تضمین پرداخت باید در صفحه اصلی سفارش بررسی شود",
      paymentNote: "OpenRadar فقط آگهی را تجمیع می‌کند و پرداخت را تضمین نمی‌کند. روش پرداخت، کارمزد، حداقل برداشت و وجود وجه امانی باید نزد کارفرمای اصلی بررسی شود.",
      actionNote: "نسخه عمومی فید ممکن است تا ۱۲ ساعت تأخیر داشته باشد و اطلاعات تماس مهمان‌ها را پنهان می‌کند. شرایط کشور، تابعیت، KYC و کیف پول برای این سفارش تأیید نشده است. بررسی و ارسال پیشنهاد فقط دستی انجام شود."
        + (gateSummary ? " کنترل‌های اعلامی منبع: " + gateSummary : "")
    });
  }
  return results;
}
