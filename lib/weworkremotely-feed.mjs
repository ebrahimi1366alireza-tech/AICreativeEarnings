import { inferOpportunityStream } from "./opportunity-streams.mjs";
import { isDisallowedOpportunity, isExplicitlyCountryRestricted } from "./opportunity-filter.mjs";

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "\uFFFD";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => {
      const code = Number.parseInt(n, 16);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "\uFFFD";
    });
}

function extractTag(item, tag) {
  const match = item.match(new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">", "i"));
  return match ? decodeXml(match[1]) : "";
}

function cleanText(value, max = 700) {
  return decodeXml(value).replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ").trim().slice(0, max);
}

function safeWeWorkRemotelyUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "weworkremotely.com" &&
      url.pathname.startsWith("/remote-jobs/") && url.pathname.length > "/remote-jobs/".length
      ? url.toString() : null;
  } catch { return null; }
}

export function normalizeWeWorkRemotelyFeed(xml) {
  if (typeof xml !== "string") return [];
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  const results = [];
  for (const item of items) {
    const rawTitle = cleanText(extractTag(item, "title"), 240);
    const taggedCompany = cleanText(extractTag(item, "company"), 100);
    const titleCompany = rawTitle.includes(":") ? rawTitle.slice(0, rawTitle.indexOf(":")).trim() : "";
    const company = taggedCompany || titleCompany || "کارفرما طبق We Work Remotely";
    const title = rawTitle.startsWith(company + ":")
      ? rawTitle.slice(company.length + 1).trim().slice(0, 180)
      : rawTitle.slice(0, 180);
    const url = safeWeWorkRemotelyUrl(extractTag(item, "link") || extractTag(item, "guid"));
    if (!url || !title) continue;
    const rawDescription = extractTag(item, "description");
    const searchableDescription = cleanText(rawDescription, 6000);
    const description = cleanText(rawDescription, 700);
    const category = cleanText(extractTag(item, "category"), 100);
    const jobType = cleanText(extractTag(item, "jobType"), 50);
    const location = cleanText(extractTag(item, "region") || "محدوده جغرافیایی در آگهی مشخص نشده", 140);
    const salary = cleanText(extractTag(item, "salary") || "حقوق در آگهی مشخص نشده", 100);
    const searchable = [title, searchableDescription, category, jobType, location, salary].join(" ");
    if (isDisallowedOpportunity(searchable)) continue;
    if (isExplicitlyCountryRestricted(location) || isExplicitlyCountryRestricted(searchable)) continue;
    const stream = inferOpportunityStream(title) || inferOpportunityStream(searchable);
    if (!stream) continue;
    const postedRaw = cleanText(extractTag(item, "pubDate"), 80);
    const postedAt = postedRaw && !Number.isNaN(Date.parse(postedRaw))
      ? new Date(postedRaw).toISOString() : null;
    const freelance = /freelance|contract/i.test(jobType);
    results.push({
      id: "weworkremotely-" + url.split("/").pop(),
      title,
      company,
      url,
      sourceUrl: "https://weworkremotely.com/remote-jobs.rss",
      location,
      types: [jobType || "نوع همکاری نامشخص", category].filter(Boolean),
      salary,
      description,
      postedAt,
      score: 58 + (salary !== "حقوق در آگهی مشخص نشده" ? 4 : 0) + (freelance ? 4 : 0),
      contractType: freelance,
      source: "We Work Remotely · فید عمومی RSS",
      stream,
      sourceType: freelance ? "freelance" : "employment",
      budgetScope: "حقوق اعلامی آگهی؛ قرارداد و دوره پرداخت باید در صفحه اصلی بررسی شوند",
      paymentNote: "We Work Remotely فقط آگهی را معرفی می‌کند؛ قرارداد و پرداخت مستقیم کارفرماست و باید پیش از اقدام بررسی شود.",
      actionNote: "فید عمومی RSS با لینک مستقیم آگهی و انتساب منبع حفظ شده است. محدوده اعلامی: " + location +
        ". پذیرش پاسپورت ایرانی، اقامت ارمنستان، KYC و روش پرداخت هنوز تأیید نشده‌اند."
    });
  }
  return results;
}
