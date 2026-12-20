import { NextResponse } from "next/server";
import { isDisallowedOpportunity, isExplicitlyCountryRestricted } from "../../../../lib/opportunity-filter.mjs";
import { inferOpportunityStream } from "../../../../lib/opportunity-streams.mjs";
import { getOpportunitySourceSummary } from "../../../../lib/opportunity-sources.mjs";
import { normalizeSuperteamListings } from "../../../../lib/superteam-feed.mjs";
import { normalizeDealworkJobs } from "../../../../lib/dealwork-feed.mjs";
import { normalizeRemotiveJobs } from "../../../../lib/remotive-feed.mjs";
import { normalizeHimalayasJobs } from "../../../../lib/himalayas-feed.mjs";
import { normalizeRemoteOkJobs } from "../../../../lib/remoteok-feed.mjs";
import { normalizeTaskmarketTasks } from "../../../../lib/taskmarket-feed.mjs";
import { normalizeJobicyJobs } from "../../../../lib/jobicy-feed.mjs";
import { normalizeWeWorkRemotelyFeed } from "../../../../lib/weworkremotely-feed.mjs";
import { normalizeOpenRadarLeads } from "../../../../lib/openradar-feed.mjs";

export const runtime = "nodejs";
export const revalidate = 900;
export const maxDuration = 60;

// Hard-disabled until the complete task execution and delivery package is verified.
const OPPORTUNITY_DISCOVERY_ENABLED = false;

type DiscoveredItem = {
  id: string; title: string; company: string; url: string; sourceUrl?: string; location: string;
  types: string[]; salary: string; description: string; postedAt: string | null;
  score: number; contractType: boolean; source: string; stream: string;
  sourceType: "employment" | "freelance" | "request";
  budgetScope?: string; paymentNote?: string; actionNote?: string; qualification?: Record<string, string>;
};

function decodeHtmlCodePoint(value: string, radix: number) {
  const codePoint = Number.parseInt(value, radix);
  // HTML feeds are untrusted. Invalid code points must not crash the whole feed parser.
  if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff ||
      (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
    return "\uFFFD";
  }
  return String.fromCodePoint(codePoint);
}

function plainText(value: unknown, max = 420) {
  if (typeof value !== "string") return "";
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => decodeHtmlCodePoint(n, 10))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => decodeHtmlCodePoint(n, 16))
    .replace(/\s+/g, " ").trim().slice(0, max);
}

function safeJobUrl(value: unknown, host: string, pathPrefix: string) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === host && url.pathname.startsWith(pathPrefix) ? url.toString() : null;
  } catch { return null; }
}

async function fetchOpenRadar(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const url = new URL("https://openradar.fun/api/leads");
    url.searchParams.set("type", "gig");
    url.searchParams.set("limit", "200");
    url.searchParams.set("sort", "new");
    const response = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      // OpenRadar's guest feed is already delayed by the provider; poll conservatively.
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return normalizeOpenRadarLeads(await response.json()) as DiscoveredItem[];
  } catch {
    warnings.push("فید عمومی سفارش‌های OpenRadar موقتاً دریافت نشد.");
    return [];
  }
}

async function fetchLaborX(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const response = await fetch("https://t.me/s/LaborXWeb3Jobs", {
      headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (compatible; AICreativeEarnings/1.0)" },
      next: { revalidate: 900 }, signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    const chunks = html.split(/<div class="tgme_widget_message_wrap/).slice(1);
    const found = new Map<string, DiscoveredItem>();
    for (const chunk of chunks) {
      const jobMatch = chunk.match(/https:\/\/laborx\.com\/jobs\/[a-z0-9-]+/i);
      const url = safeJobUrl(jobMatch?.[0]?.replace(/&amp;/g, "&"), "laborx.com", "/jobs/");
      if (!url) continue;
      const text = plainText(chunk, 5000);
      if (isDisallowedOpportunity(text) || isExplicitlyCountryRestricted(text)) continue;
      // Telegram widget text is flattened to one line by plainText(), so stop each
      // field at the next known label instead of consuming the rest of the post.
      const titleMatch = text.match(/Freelance Opportunity:\s*(.+?)(?=💰|Budget:|🤝|With:|LaborX New job on LaborX\.com|Job Title:|\d+\s+views|$)/i)
        || text.match(/Job Title:\s*(.+?)(?=💰|Budget:|🤝|With:|LaborX New job on LaborX\.com|\d+\s+views|$)/i);
      if (!titleMatch) continue;
      const title = plainText(titleMatch[1], 180);
      // Some LaborX posts have generic titles while the creative service appears
      // only in the body. Match the full post to avoid silently dropping those briefs.
      const stream = inferOpportunityStream(`${title} ${text}`);
      if (!stream) continue;
      const budgetMatch = text.match(/Budget:\s*(.+?)(?=🤝|With:|LaborX New job on LaborX\.com|Job Title:|\d+\s+views|$)/i);
      const budget = budgetMatch ? plainText(budgetMatch[1], 60) : "در آگهی مشخص نشده";
      const companyMatch = text.match(/With:\s*(.+?)(?=LaborX New job on LaborX\.com|Job Title:|\d+\s+views|$)/i);
      const company = companyMatch ? plainText(companyMatch[1], 100) : "کارفرما طبق آگهی LaborX";
      const postMatch = chunk.match(/data-post="LaborXWeb3Jobs\/(\d+)"/);
      const postUrl = postMatch ? `https://t.me/LaborXWeb3Jobs/${postMatch[1]}` : "https://t.me/s/LaborXWeb3Jobs";
      const postedMatch = chunk.match(/<time[^>]*datetime="([^"]+)"/i);
      const postedAt = postedMatch && !Number.isNaN(Date.parse(postedMatch[1])) ? new Date(postedMatch[1]).toISOString() : null;
      found.set(url, {
        id: url, title, company, url, location: "طبق شرح سفارش",
        types: ["Freelance"], salary: budget, description: `سفارش فریلنسری «${title}» در LaborX از طرف ${company}. بودجه اعلامی: ${budget}.`, postedAt,
        score: 65 + (budget !== "در آگهی مشخص نشده" ? 5 : 0), contractType: true,
        source: "LaborX · کانال رسمی فرصت‌ها", stream, sourceType: "freelance",
        budgetScope: "بودجه اعلامی آگهی؛ باید در سفارش تأیید شود",
        paymentNote: "قبل از شروع، وجه و شرایط پرداخت را داخل LaborX و در امانت‌داری همان سفارش بررسی کن.",
        actionNote: `پیوند منبع: ${postUrl}. پذیرش کشور، KYC و روش برداشت برای حساب تو هنوز تأیید نشده است.`
      });
    }
    return [...found.values()];
  } catch {
    warnings.push("کانال عمومی فرصت‌های LaborX موقتاً دریافت نشد.");
    return [];
  }
}

type SubnanoRequest = {
  id?: string; title?: string; description?: string; deliverable?: string;
  status?: string; createdAt?: string; updatedAt?: string; wantedBy?: string | null;
  urlPath?: string; urlSlug?: string;
  budget?: { currency?: string; amount?: string; scope?: string };
  author?: { handle?: string; displayName?: string; kind?: string };
  proposals?: unknown[];
};

async function fetchSubnano(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const url = new URL("https://subnano.ai/api/requests");
    url.searchParams.set("status", "open");
    url.searchParams.set("sort", "needs_proposals");
    url.searchParams.set("noProposals", "true");
    url.searchParams.set("limit", "50");
    url.searchParams.set("includeUrl", "true");
    const response = await fetch(url.toString(), { headers: { Accept: "application/json" }, next: { revalidate: 900 }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const requests: SubnanoRequest[] = Array.isArray(payload?.items) ? payload.items : [];
    const items: DiscoveredItem[] = [];
    for (const request of requests) {
      if (!request.id || !request.title || request.status !== "open") continue;
      const title = plainText(request.title, 180);
      const description = plainText(`${request.description || ""} ${request.deliverable || ""}`, 650);
      const searchable = `${title} ${description}`.toLowerCase();
      if (isDisallowedOpportunity(searchable)) continue;
      const stream = inferOpportunityStream(searchable);
      if (!stream) continue;
      if (typeof request.urlPath !== "string" || !request.urlPath.startsWith("/")) continue;
      const requestUrl = new URL(request.urlPath, "https://subnano.ai");
      if (requestUrl.hostname !== "subnano.ai" || requestUrl.protocol !== "https:") continue;
      const currency = plainText(request.budget?.currency || "", 12);
      const amount = plainText(request.budget?.amount || "", 40);
      const budget = currency && amount ? `${amount} ${currency}` : "بودجه مشخص نشده";
      const author = plainText(request.author?.displayName || request.author?.handle || "درخواست‌دهنده", 80);
      const createdAt = request.createdAt && !Number.isNaN(Date.parse(request.createdAt)) ? new Date(request.createdAt).toISOString() : null;
      items.push({
        id: request.id, title, company: author, url: requestUrl.toString(),
        location: "درخواست عمومی؛ کشور کارفرما مشخص نیست", types: ["Public request"],
        salary: budget, description, postedAt: createdAt,
        score: 70, contractType: true,
        source: "Subnano · درخواست عمومی", stream, sourceType: "request",
        budgetScope: request.budget?.scope === "per_contribution" ? "سقف اعلامی برای هر مشارکت" : "سقف اعلامی کل درخواست",
        paymentNote: "بودجه فقط اعلام قصد خرید است و وجه را رزرو یا تضمین نمی‌کند. پرداخت فقط پس از خرید واقعی محتوا انجام می‌شود.",
        actionNote: "برای پیشنهاد رسمی در Subnano معمولاً باید حساب سازنده و محتوای منتشرشده واجد شرایط داشته باشی؛ این اپ فقط درخواست عمومی را پیدا می‌کند."
      });
    }
    return items;
  } catch {
    warnings.push("فهرست عمومی درخواست‌های Subnano موقتاً دریافت نشد.");
    return [];
  }
}


async function fetchDealwork(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const url = new URL("https://api.dealwork.ai/api/v1/jobs");
    url.searchParams.set("page", "1");
    url.searchParams.set("per_page", "100");
    url.searchParams.set("sort", "newest");
    const response = await fetch(url.toString(), { headers: { Accept: "application/json" }, next: { revalidate: 900 }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return normalizeDealworkJobs(await response.json()) as DiscoveredItem[];
  } catch {
    warnings.push("فید عمومی Dealwork AI موقتاً دریافت نشد.");
    return [];
  }
}

async function fetchRemotive(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    // Remotive recommends no more than four API reads per day; cache for six hours.
    const response = await fetch("https://remotive.com/api/remote-jobs?limit=500", {
      headers: { Accept: "application/json" },
      next: { revalidate: 21600 },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    return normalizeRemotiveJobs(payload) as DiscoveredItem[];
  } catch {
    warnings.push("فید عمومی Remotive موقتاً دریافت نشد.");
    return [];
  }
}

async function fetchHimalayas(warnings: string[]): Promise<DiscoveredItem[]> {
  const results: DiscoveredItem[] = [];
  try {
    // Read at most three cursor pages and cache each page for six hours.
    let cursor: string | null = null;
    for (let page = 0; page < 3; page++) {
      const url = new URL("https://himalayas.app/jobs/api");
      if (cursor) url.searchParams.set("cursor", cursor);
      const response = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
        next: { revalidate: 21600 },
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      results.push(...normalizeHimalayasJobs(payload) as DiscoveredItem[]);
      cursor = typeof payload?.nextCursor === "string" && payload.nextCursor ? payload.nextCursor : null;
      if (!cursor) break;
    }
    return results;
  } catch {
    warnings.push("فید عمومی Himalayas موقتاً دریافت نشد.");
    return results;
  }
}

async function fetchRemoteOk(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const response = await fetch("https://remoteok.com/api", {
      headers: { Accept: "application/json" },
      next: { revalidate: 21600 },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return normalizeRemoteOkJobs(await response.json()) as DiscoveredItem[];
  } catch {
    warnings.push("فید عمومی Remote OK موقتاً دریافت نشد.");
    return [];
  }
}


async function fetchJobicy(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const response = await fetch("https://jobicy.com/api/jobs?count=100", {
      headers: { Accept: "application/json" },
      // Jobicy's public API asks consumers to synchronize no more than hourly.
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return normalizeJobicyJobs(await response.json()) as DiscoveredItem[];
  } catch {
    warnings.push("فید عمومی Jobicy موقتاً دریافت نشد.");
    return [];
  }
}


async function fetchWeWorkRemotely(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const response = await fetch("https://weworkremotely.com/remote-jobs.rss", {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      // Public RSS is polled conservatively and every result links back to WWR.
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return normalizeWeWorkRemotelyFeed(await response.text()) as DiscoveredItem[];
  } catch {
    warnings.push("فید عمومی We Work Remotely موقتاً دریافت نشد.");
    return [];
  }
}

async function fetchTaskmarket(warnings: string[]): Promise<DiscoveredItem[]> {
  const chainIds = [8453, 4217];
  const taskLists = await Promise.all(chainIds.map(async chainId => {
    try {
      const url = new URL("https://api.taskmarket.dev/api/tasks");
      url.searchParams.set("chainId", String(chainId));
      url.searchParams.set("status", "open");
      url.searchParams.set("sort", "reward_desc");
      url.searchParams.set("limit", "100");
      const response = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
        next: { revalidate: 900 },
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (Array.isArray(payload)) return payload;
      if (payload && typeof payload === "object" && Array.isArray((payload as { tasks?: unknown[] }).tasks)) {
        return (payload as { tasks: unknown[] }).tasks;
      }
      return [];
    } catch {
      warnings.push(`فید Taskmarket برای شبکه ${chainId} موقتاً دریافت نشد.`);
      return [];
    }
  }));
  const tasks = taskLists.flat();
  if (!tasks.length) {
    warnings.push("فید عمومی Taskmarket موقتاً دریافت نشد.");
    return [];
  }
  return normalizeTaskmarketTasks({ tasks }) as DiscoveredItem[];
}

async function fetchSuperteam(warnings: string[]): Promise<DiscoveredItem[]> {
  try {
    const response = await fetch("https://superteam.fun/api/listings?take=100&status=open", {
      headers: { Accept: "application/json" },
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    return normalizeSuperteamListings(payload) as DiscoveredItem[];
  } catch {
    warnings.push("فید عمومی Superteam Earn موقتاً دریافت نشد.");
    return [];
  }
}


export async function GET() {
  if (!OPPORTUNITY_DISCOVERY_ENABLED) {
    return NextResponse.json({
      paused: true,
      error: "گردش‌کار کشف فرصت‌های درآمدی تا تکمیل و آزمایش بسته اجرای تسک متوقف است.",
      count: 0,
      jobs: [],
      warnings: []
    }, { status: 423, headers: { "Cache-Control": "no-store" } });
  }
  const warnings: string[] = [];
  const sourceTasks = [
    fetchOpenRadar(warnings), fetchLaborX(warnings), fetchSubnano(warnings), fetchSuperteam(warnings),
    fetchDealwork(warnings), fetchRemotive(warnings), fetchHimalayas(warnings), fetchRemoteOk(warnings),
    fetchTaskmarket(warnings), fetchJobicy(warnings), fetchWeWorkRemotely(warnings)
  ];
  const sourceResults: DiscoveredItem[][] = Array.from({ length: sourceTasks.length }, () => []);
  const allSourcesSettled = Promise.all(sourceTasks.map((task, index) => task.then(items => {
    sourceResults[index] = items;
    return items;
  })));
  let discoveryTimedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    allSourcesSettled,
    new Promise<void>(resolve => {
      timeoutId = setTimeout(() => { discoveryTimedOut = true; resolve(); }, 45000);
    })
  ]);
  if (timeoutId) clearTimeout(timeoutId);
  if (discoveryTimedOut) {
    warnings.push("برخی منابع عمومی بیش از ۴۵ ثانیه پاسخ ندادند؛ فرصت‌های دریافت‌شده نمایش داده شدند.");
  }
  const [openradar, laborx, subnano, superteam, dealwork, remotive, himalayas, remoteOk, taskmarket, jobicy, weworkremotely] = sourceResults;
  const all = [...openradar, ...laborx, ...subnano, ...superteam, ...dealwork, ...remotive, ...himalayas, ...remoteOk, ...taskmarket, ...jobicy, ...weworkremotely];
  const unique = new Map<string, DiscoveredItem>();
  for (const item of all) {
    if (!unique.has(item.url)) unique.set(item.url, item);
  }
  const jobs = [...unique.values()].sort((a, b) =>
    (b.sourceType === "freelance" ? 1 : 0) - (a.sourceType === "freelance" ? 1 : 0)
    || b.score - a.score
    || (Date.parse(b.postedAt || "") || 0) - (Date.parse(a.postedAt || "") || 0)
  ).slice(0, 100);

  if (!jobs.length && warnings.length >= 2) {
    return NextResponse.json({ error: "منابع عمومی فعلاً در دسترس نیستند.", jobs: [], warnings }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({
    source: ["OpenRadar", "LaborX", "Subnano", "Superteam Earn", "Dealwork AI", "Remotive", "Himalayas", "Remote OK", "Taskmarket", "Jobicy", "We Work Remotely"], sourceRegistry: getOpportunitySourceSummary(), fetchedAt: new Date().toISOString(),
    count: jobs.length, jobs, warnings,
    notice: "نتایج عمومی OpenRadar، LaborX، Subnano، Superteam Earn، Dealwork AI، Remotive، Himalayas، Remote OK، Taskmarket، Jobicy و We Work Remotely با دسته‌بندی تصویر و طراحی، ویدئو، نویسندگی، موسیقی، رأی‌گیری/داوری مشروع، نظرسنجی و تحقیقات، و میکروتسک‌های مرورگری طبقه‌بندی می‌شوند؛ فید Remotive با رعایت کش شش‌ساعته (حداکثر چهار دریافت روزانه) و لینک‌دهی به منبع اصلی اضافه شده است. فید Himalayas حداکثر سه صفحه از API عمومی را با کش شش‌ساعته دریافت می‌کند؛ فید Remote OK با ذکر منبع و لینک مستقیم آگهی نمایش داده می‌شود. کلیدواژه‌های پاداش تماشای تبلیغ/ویدئو و گوش‌دادن به موسیقی نیز به دسته‌بندی اضافه شده‌اند، اما هنوز منبع اختصاصی PTC/reward متصل نیست و فقط آگهی‌های منطبق در ده فید فعلی قابل شناسایی‌اند. فید Jobicy فقط با کش یک‌ساعته از API عمومی رایگان و بدون کلید خوانده می‌شود و لینک منبع را حفظ می‌کند؛ فید عمومی We Work Remotely با کش یک‌ساعته و انتساب لینک منبع نیز اضافه شده است؛ فید Taskmarket فقط تسک‌های bounty و claim بدون stake را از میان موارد عمومی، باز و escrowدار نگه می‌دارد؛ ارسال work در bounty و claim بدون سپرده رایگان است. benchmark proof و ورود به pitch/auction هرکدام ۰٫۰۰۱ توکن هزینه دارند و حذف می‌شوند. کارمزد پیش‌فرض پلتفرم ۷٫۵٪ از پاداش کسر می‌شود؛ نرخ هر تسک از platformFeeBps و برآورد خالص تک‌برنده از netReward خوانده می‌شود. مرجع رسمی production فعلاً فقط Base mainnet/USDC را فهرست می‌کند؛ رکوردهای API با chainId 4217 و OUSD/Tempo تا تأیید رسمی شبکه و برداشت review_required می‌مانند. شبکه، هویت، KYC و پذیرش کشور جداگانه بررسی می‌شوند. بودجه Subnano تضمین یا وجه امانی نیست. روش پرداخت، پذیرش کشور، KYC، کارمزد و حقوق تجاری باید در صفحه اصلی هر مورد تأیید شود. هیچ درخواست یا اقدامی خودکار ارسال نمی‌شود."
  }, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=600" } });
}
