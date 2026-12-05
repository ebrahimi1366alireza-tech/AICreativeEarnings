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

function explicitPerWorkerPayout(description, token) {
  const match = description.match(/([\d,.]+)\s*(USDC|OUSD|USD)\s*(?:each|per\s+(?:winner|worker|person|entry))\b/i);
  if (!match || match[2].toUpperCase() !== token) return null;
  const amount = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function normalizeTaskmarketTasks(payload, now = Date.now()) {
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.tasks) ? payload.tasks : [];
  const results = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    if (String(row.status || "").toLowerCase() !== "open") continue;
    if (row.taskVisibility !== "public" || row.submissionWindowOpen !== true) continue;
    const mode = String(row.mode || "bounty").toLowerCase();
    // Pitch and auction entry actions cost 0.001 token; only zero-entry bounty,
    // benchmark and unstaked claim tasks belong in this zero-upfront feed.
    if (!["bounty", "benchmark", "claim"].includes(mode)) continue;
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

    const rawDescription = typeof row.description === "string" ? row.description : "";
    const title = taskTitle(row);
    const description = cleanText(rawDescription, 900);
    const tags = Array.isArray(row.tags) ? row.tags.filter((tag) => typeof tag === "string").map((tag) => cleanText(tag, 40)) : [];
    const searchable = [title, rawDescription, ...tags].join(" ");
    const agentOnly = /\b(?:agent[- ]only|TAP Verified only|Worker fit:\s*agent|Only agents verified by TAP can work)\b/i.test(rawDescription);
    const codeContribution = agentOnly && /\b(?:git clone|git commit|push your commit|code contribution|implement(?:ing|ation)?|repository)\b/i.test(rawDescription);
    const stream = codeContribution ? "دورکاری عمومی" : taskStream(searchable, tags);
    // Mainnet deployment tasks can require irreversible wallet actions or unsponsored gas.
    // They are not passive creative tasks and are excluded from this feed.
    const mainnetDeployment = /\b(?:deploy|deployment)\b[\s\S]{0,300}\b(?:mainnet|gas sponsorship|contract)\b/i.test(rawDescription)
      || /\bmainnet\b[\s\S]{0,300}\b(?:deploy|transaction|gas)\b/i.test(rawDescription);
    if (!title || !stream || mainnetDeployment || isDisallowedOpportunity(searchable) || isExplicitlyCountryRestricted(searchable)) continue;

    // The API's reward is a task-level amount. Only show an individual payout when the brief
    // explicitly says how much each winner/worker receives.
    const amountRaw = Number(row.reward);
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) continue;
    const totalAmount = (amountRaw / 1_000_000).toFixed(2);
    const perWorkerAmount = explicitPerWorkerPayout(rawDescription, payment.token);
    const salary = perWorkerAmount
      ? perWorkerAmount.toFixed(2) + " " + payment.token + " / هر برنده (از " + totalAmount + " کل)"
      : totalAmount + " " + payment.token + " (کل پاداش تسک)";
    const identityRequirements = [
      ...(Array.isArray(row.identity) ? row.identity : []),
      ...(Array.isArray(row.verifiedBy) ? row.verifiedBy : [])
    ].filter((value) => typeof value === "string" && value.trim());
    const requester = cleanText(row.requesterDisplayName || "درخواست‌دهنده Taskmarket", 100);
    const taskUrl = TASKMARKET_URL + row.id;
    const createdAt = safeDate(row.createdAt);
    const requiresTapVerification = identityRequirements.some((value) => /tap:identity:verified/i.test(value));
    const identityNote = requiresTapVerification
      ? "فقط عامل دارای TAP Verified می‌تواند این تسک را انجام دهد؛ راهنمای رسمی از کلید امضای عامل ثبت‌شده در Visa directory و یک Visa cardholder پشت عامل نام می‌برد. مرورگر عادی کافی نیست و وضعیت این حساب برای این شرط تأیید نشده است."
      : identityRequirements.length
        ? "شرط هویت/تأیید اعلام‌شده در API: " + identityRequirements.join(", ") + ". وضعیت این حساب برای این شرط تأیید نشده است."
        : "در فیلدهای عمومی این تسک شرط هویت جداگانه‌ای ثبت نشده است.";
    const humanOnly = /\b(?:PERSON-ONLY|human[- ]only)\b/i.test(rawDescription);
    const specialWorkNote = humanOnly
      ? " این تسک صراحتاً کار انسانی می‌خواهد و تولید اثر با هوش مصنوعی را منع کرده است."
      : agentOnly ? " این تسک agent-only است؛ به عامل ثبت‌شده، TAP Verified و اجرای CLI/API و امضای درخواست نیاز دارد. مرورگر عادی یا صرفاً ساخت فایل طراحی کافی نیست و اپلیکیشن فعلاً ثبت‌نام عامل، امضا یا ارسال تسک را انجام نمی‌دهد." : "";
    const deadlineNote = "مهلت اعلامی: " + expiry + ".";
    const payoutScope = perWorkerAmount
      ? "کل بودجه تسک " + totalAmount + " " + payment.token + " است؛ مبلغ صریح هر برنده " + perWorkerAmount.toFixed(2) + " " + payment.token + " اعلام شده."
      : "مبلغ " + totalAmount + " " + payment.token + " بودجه کل تسک است؛ سهم فردی/تعداد برندگان در متن مشخص نشده.";
    const qualification = {
      countryCheck: "هنوز بررسی نشده",
      citizenshipAcceptance: "هنوز بررسی نشده",
      phoneVerification: "نامشخص",
      payout: "کیف پول Taskmarket و برداشت به آدرس شخصی",
      paymentAsset: payment.token,
      payoutProvider: "Taskmarket wallet",
      withdrawalRoute: "انتقال از کیف پول Taskmarket به آدرس برداشت ثبت‌شده در همان شبکه",
      network: payment.network,
      minimum: "نامشخص",
      fee: "کارمزد پلتفرم ۰٪ برای تسک‌های جدید؛ ارسال پس از سهمیه رایگان ۰.۰۰۱ توکن",
      kyc: "نامشخص",
      deposit: "رایگان فقط در سهمیه پنج ارسال اول هر کیف پول؛ پس از آن هزینه ۰.۰۰۱ توکن",
      evidenceText: [
        "payout=https://docs.taskmarket.dev/concepts/fees-payments",
        "asset=https://docs.taskmarket.dev/networks/choosing",
        "network=https://docs.taskmarket.dev/networks/choosing",
        "minimum=https://docs.taskmarket.dev/features/withdrawals",
        "fee=https://docs.taskmarket.dev/concepts/fees-payments",
        "entryCost=https://docs.taskmarket.dev/concepts/fees-payments"
      ].join("\n")
    };
    results.push({
      id: "taskmarket:" + row.id,
      title,
      company: requester,
      url: taskUrl,
      sourceUrl: "https://taskmarket.dev/tasks?status=open",
      location: "دورکاری؛ کشور مجاز در فید مشخص نشده",
      types: [cleanText(mode, 30), "Escrow", "ورود بدون هزینه اولیه"],
      salary,
      description,
      postedAt: createdAt,
      score: identityRequirements.length ? 74 : 82,
      contractType: true,
      source: "Taskmarket · API عمومی فقط‌خواندنی",
      stream,
      sourceType: "freelance",
      qualification,
      budgetScope: payoutScope + " تراکنش escrow برای این تسک ثبت شده است.",
      paymentNote: "تراکنش escrow در API موجود است؛ طبق مستندات، کارمزد پلتفرم برای تسک‌های جدید ۰٪ است و پس از پذیرش تحویل، پاداش به کیف پول کارگر در همان شبکه پرداخت می‌شود. ارسال‌های اول هر کیف پول برای bounty/benchmark تا پیش از رسیدن تسک به ۵۰ ارسال رایگان است؛ claim بدون stake هم رایگان است. پذیرش کارفرما تضمین‌شده نیست.",
      actionNote: "شبکه: " + payment.network + ". " + identityNote + specialWorkNote + " برای اجرا به کیف پول همان شبکه و CLI/API Taskmarket نیاز است؛ مستندات ثبت هویت با init را رایگان اعلام می‌کنند. برداشت فقط به آدرس از پیش ثبت‌شده همان شبکه انجام می‌شود و برای Base و Tempo باید جداگانه تنظیم شود. KYC، پذیرش تابعیت/کشور و مسیر برداشت برای حساب تو هنوز تأیید نشده است. اکنون " + submissionCount + " ارسال ثبت شده؛ در bounty/benchmark پنج ارسال نخست هر کیف پول برای هر تسک، تا وقتی مجموع ارسال‌های تسک کمتر از 50 است، رایگان است؛ پس از آن یا پس از مصرف سهمیه پنج‌تایی، هزینه هر ارسال 0.001 توکن می‌شود. حالت‌های pitch و auction به‌دلیل هزینه ورود 0.001 توکن از این فید حذف شده‌اند. " + deadlineNote + " هیچ ثبت‌نام، ارسال یا تراکنش خودکاری انجام نمی‌شود."
    });
  }
  return results;
}
