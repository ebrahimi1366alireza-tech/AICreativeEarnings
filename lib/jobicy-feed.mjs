import { inferOpportunityStream } from "./opportunity-streams.mjs";
import { isDisallowedOpportunity, isExplicitlyCountryRestricted } from "./opportunity-filter.mjs";

function cleanText(value, max = 700) {
  if (typeof value !== "string") return "";
  return value.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ").trim().slice(0, max);
}

function safeJobicyUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "jobicy.com" &&
      /^\/jobs\/\d+(?:-[a-z0-9-]+)?\/?$/i.test(url.pathname) ? url.toString() : null;
  } catch { return null; }
}

function salaryText(job) {
  const direct = cleanText(job.jobSalary || job.salary || "", 100);
  if (direct) return direct;
  const min = Number.isFinite(Number(job.salaryMin ?? job.jobSalaryMin)) && (job.salaryMin ?? job.jobSalaryMin) != null ? Number(job.salaryMin ?? job.jobSalaryMin) : null;
  const max = Number.isFinite(Number(job.salaryMax ?? job.jobSalaryMax)) && (job.salaryMax ?? job.jobSalaryMax) != null ? Number(job.salaryMax ?? job.jobSalaryMax) : null;
  if (min == null && max == null) return "حقوق در آگهی مشخص نشده";
  const currency = cleanText(job.jobSalaryCurrency || job.salaryCurrency || "ارز مشخص نشده", 12);
  const period = cleanText(job.jobSalaryPeriod || job.salaryPeriod || "", 24);
  return (min != null ? min.toLocaleString("en-US") : "?") + "-" +
    (max != null ? max.toLocaleString("en-US") : "?") + " " + currency +
    (period ? " / " + period : "");
}

export function normalizeJobicyJobs(payload) {
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
  const results = [];
  for (const job of jobs) {
    const url = safeJobicyUrl(job?.url);
    if (!url || job?.id == null || typeof job?.jobTitle !== "string") continue;
    const title = cleanText(job.jobTitle, 180);
    const description = cleanText(job.jobDescription || job.jobExcerpt || "", 700);
    const industries = Array.isArray(job.jobIndustry) ? job.jobIndustry.filter((x) => typeof x === "string") : [];
    const types = Array.isArray(job.jobType) ? job.jobType.filter((x) => typeof x === "string") : [];
    const searchable = [title, description, ...industries, ...types].join(" ");
    if (isDisallowedOpportunity(searchable)) continue;
    const stream = inferOpportunityStream(title) || inferOpportunityStream(searchable);
    if (!stream) continue;
    const location = cleanText(job.jobGeo || job.jobLocation || "محدوده جغرافیایی در آگهی مشخص نشده", 160);
    if (isExplicitlyCountryRestricted(location) || isExplicitlyCountryRestricted(searchable)) continue;
    const employmentType = cleanText(types.join(", ") || "غیرمشخص", 60);
    const freelance = /freelance|contract|part.?time/i.test(employmentType);
    const postedRaw = job.pubDate || job.date || "";
    const postedAt = typeof postedRaw === "string" && !Number.isNaN(Date.parse(postedRaw))
      ? new Date(postedRaw).toISOString() : null;
    const salary = salaryText(job);
    results.push({
      id: "jobicy-" + job.id,
      title,
      company: cleanText(job.companyName || "کارفرما طبق Jobicy", 100),
      url,
      sourceUrl: "https://jobicy.com/jobs-rss-feed",
      location,
      types: types.slice(0, 8),
      salary,
      description,
      postedAt,
      score: 60 + (salary !== "حقوق در آگهی مشخص نشده" ? 4 : 0) + (freelance ? 4 : 0),
      contractType: freelance,
      source: "Jobicy · فید عمومی مشاغل دورکار",
      stream,
      sourceType: freelance ? "freelance" : "employment",
      budgetScope: "حقوق اعلامی آگهی؛ دوره پرداخت و قرارداد باید جداگانه بررسی شوند",
      paymentNote: "Jobicy فقط آگهی را معرفی می‌کند؛ قرارداد و پرداخت مستقیم کارفرماست و باید پیش از اقدام بررسی شود.",
      actionNote: "Jobicy فید عمومی هفت‌روزه دارد. لینک Jobicy حفظ شده است؛ محدوده اعلامی: " + location +
        ". پذیرش پاسپورت ایرانی، اقامت ارمنستان، KYC و روش پرداخت هنوز تأیید نشده‌اند."
    });
  }
  return results;
}
