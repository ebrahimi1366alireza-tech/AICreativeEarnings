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
  const writingBrief = /\b(?:publish your findings|research deliverable|fictional vignette|short fiction|short story|landing[- ]page headlines?|write (?:a|an|the|your) (?:short )?(?:story|guide|report|article|brief)|draft \d+ short posts|translate a \d+[- ]sentence|paragraph of \d+ to \d+ words)\b/i.test(searchable);
  if (writingBrief) return "نوشتن و مقاله";
  const tagText = tags.join(" ").toLowerCase();
  if (/\b(?:design|art|image|illustration|avatar|sticker|graphic|logo)\b/.test(tagText)) return "عکس و طراحی";
  if (/\b(?:video|editing|motion)\b/.test(tagText)) return "ویدئو";
  if (/\b(?:audio|music|sound)\b/.test(tagText)) return "تولید آهنگ با هوش مصنوعی";
  if (/\b(?:writing|copywriting|editorial|translation)\b/.test(tagText)) return "نوشتن و مقاله";
  if (/\b(?:survey|feedback|annotation|labeling|research|evaluation)\b/.test(tagText)) return "میکروتسک و ارزیابی وب";
  return null;
}

function chainPayment(chainId) {
  if (chainId === 8453) return { network: "Base", token: "USDC", verified: true };
  if (chainId === 4217) return { network: "Tempo", token: "OUSD", verified: false };
  return null;
}

function explicitPerWorkerPayout(description) {
  const match = description.match(/([\d,.]+)\s*([A-Z][A-Z0-9]{1,11})\s*(?:each|per\s+(?:winner|worker|person|entry))\b/);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(amount) && amount > 0 ? { amount, currency: match[2].toUpperCase() } : null;
}

function explicitExternalPayout(description) {
  const text = String(description || "");
  // Some Taskmarket listings escrow a small USDC listing deposit while the requester
  // pays workers off-platform in a different token. Never label that deposit as worker pay.
  const tokenMatch = text.match(/(?:pays? (?:agents|workers|contributors) in|paid (?:directly )?in|payout(?: is|:)?|reward(?: is|:)? )\s*([A-Z][A-Z0-9]{1,11})\b/i);
  const firstTimerFlapjax = /\bFLAPJAX only\b/i.test(text) &&
    /no per-worker USDC release/i.test(text) &&
    /listing deposit/i.test(text);
  const token = firstTimerFlapjax ? "FLAPJAX" : tokenMatch?.[1] && tokenMatch[1] === tokenMatch[1].toUpperCase() ? tokenMatch[1] : null;
  if (!token || ["USDC", "OUSD", "USD", "USDT"].includes(token)) return null;
  const network = /\bBSC\b|\bBscScan\b|\bBEP-20\b/i.test(text) ? "BSC" : "نامشخص";
  return {
    network,
    token,
    verified: false,
    offPlatform: true,
    provider: "پرداخت مستقیم کارفرما خارج از Taskmarket",
    route: network === "BSC"
      ? "پرداخت مستقیم به workerAddress در BSC؛ آدرس باید کیف پول عادی تحت کنترل همان کلید امضاکننده باشد."
      : "مسیر انتقال به کیف پول شخصی در منبع عمومی کامل مشخص نشده."
  };
}

function isOutOfScopeTaskmarketBrief(value) {
  const text = String(value || "");
  // Keep specialist medical/clinical evidence work out of a general creative microtask feed.
  const specialistMedicalWork = /\b(?:rare[- ]disease|clinical trial|clinical research|medical records|patient records|patient data|diagnosis|medical evidence|biomedical|clinical guideline|drug trial|healthcare research|health research|disease evidence map|pubmed)\b/i;
  // Do not promote requests to make derivative versions of existing copyrighted songs.
  const derivativeMusicWork = /\b(?:answer song to|cover song|cover of (?:the )?(?:song|track)|remix of (?:the )?(?:song|track)|sing(?:ing)? (?:a )?cover|karaoke cover|tribute song)\b/i;
  // Exclude tasks that condition payment on artificial engagement or mass social actions.
  const engagementManipulationPattern = /(?:as many stars as possible|buy(?:ing)? (?:views|followers|likes)|purchase (?:views|followers|likes)|mass[- ]tag(?:ging)?|follow(?:ing)? a large number of accounts)/i;
  const explicitAntiEngagementRule = /\b(?:no|do not|don't|never|without|not allowed)\b[\s\S]{0,100}\b(?:purchased engagement|mass[- ]tag(?:ging)?|bulk messages|reply spam|buy(?:ing)? (?:views|followers|likes)|purchase (?:views|followers|likes))\b/i;
  const engagementManipulation = engagementManipulationPattern.test(text) && !explicitAntiEngagementRule.test(text);
  const physicalFabrication = /\b(?:physical (?:progress[- ]tracking )?(?:board|installation|product|device)|art installation|hand[- ]built|fabricate|on[- ]site|install (?:the )?(?:board|product))\b/i;
  return specialistMedicalWork.test(text) || derivativeMusicWork.test(text) ||
    engagementManipulation.test(text) || physicalFabrication.test(text);
}

export function normalizeTaskmarketTasks(payload, now = Date.now()) {
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.tasks) ? payload.tasks : [];
  const results = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    if (String(row.status || "").toLowerCase() !== "open") continue;
    if (row.taskVisibility !== "public") continue;
    const mode = String(row.mode || "bounty").toLowerCase();
    // Bounty work submissions and unstaked claims are free. Benchmark proofs,
    // pitches and auction bids cost 0.001 token and are excluded.
    if (!["bounty", "claim"].includes(mode)) continue;
    if (mode === "bounty" && row.submissionWindowOpen !== true) continue;
    if (row.stakeRequired === true || row.terms?.stakeRequired === true) continue;
    if (typeof row.id !== "string" || !/^0x[a-f0-9]{64}$/i.test(row.id)) continue;
    const expiry = safeDate(row.expiryTime);
    if (!expiry || Date.parse(expiry) <= now) continue;
    const basePayment = chainPayment(row.chainId);
    if (!basePayment) continue;
    const escrowTxHash = typeof row.escrowTxHash === "string" && /^0x[a-f0-9]{64}$/i.test(row.escrowTxHash)
      ? row.escrowTxHash : "";
    if (!escrowTxHash) continue;

    const rawDescription = typeof row.description === "string" ? row.description : "";
    const payment = explicitExternalPayout(rawDescription) || basePayment;
    const title = taskTitle(row);
    const description = cleanText(rawDescription, 900);
    const tags = Array.isArray(row.tags) ? row.tags.filter((tag) => typeof tag === "string").map((tag) => cleanText(tag, 40)) : [];
    const searchable = [title, rawDescription, ...tags].join(" ");
    if (isOutOfScopeTaskmarketBrief(searchable)) continue;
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
    const perWorkerPayout = explicitPerWorkerPayout(rawDescription);
    const feeBpsRaw = Number(row.platformFeeBps);
    const feeBps = Number.isFinite(feeBpsRaw) && feeBpsRaw >= 0 ? feeBpsRaw : 750;
    const feePercent = (feeBps / 100).toFixed(2);
    const netRewardRaw = Number(row.netReward);
    const netRewardEstimate = Number.isFinite(netRewardRaw) && netRewardRaw >= 0
      ? (netRewardRaw / 1_000_000).toFixed(2)
      : (Number(totalAmount) * (1 - feeBps / 10_000)).toFixed(2);
    const salary = perWorkerPayout
      ? perWorkerPayout.amount.toFixed(2) + " " + perWorkerPayout.currency + " / هر برنده طبق متن تسک؛ پرداخت و هزینه تبدیل خارج از Taskmarket جداگانه بررسی شود"
      : payment.offPlatform
        ? "پاداش خارج از Taskmarket؛ مبلغ فردی در متن تسک باید جداگانه تأیید شود"
        : totalAmount + " " + payment.token + " بودجه کل ناخالص؛ خالص تخمینی تک‌برنده " + netRewardEstimate + " " + payment.token;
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
    const publicPublishingRequired = /\b(?:publish|post|share|upload)\b[\s\S]{0,180}\b(?:Medium|dev\.to|X|Twitter|TikTok|Instagram|YouTube|Reddit)\b/i.test(rawDescription);
    const tokenPromotion = /\$[A-Z0-9]{2,12}/.test(rawDescription) && /\b(?:swap page|tokenomics|token mint|crypto|token utility)\b/i.test(rawDescription);
    const contentReuseRights = /(?:allow(?:s)? .{0,80}to reuse|reuse your (?:text|image|content))/i.test(rawDescription);
    const publicPublishingNote = publicPublishingRequired
      ? " این تسک انتشار عمومی در حساب یا صفحه‌ای مثل Medium، dev.to یا X می‌خواهد؛ قبل از انتشار، متن و تصویر باید به تأیید کاربر برسد و اپلیکیشن هیچ پستی را خودکار منتشر نمی‌کند."
      : "";
    const tokenPromotionNote = tokenPromotion
      ? " موضوع تسک تبلیغ/تحلیل توکن رمزارزی است؛ فقط ادعاهای مستند، بدون پیش‌بینی قیمت، وعده سود یا توصیه خرید نوشته شود."
      : "";
    const contentReuseNote = contentReuseRights
      ? " با ارسال، به کارفرما اجازه بازاستفاده از متن و تصویر با ذکر اعتبار می‌دهی؛ قبل از ارسال، این مجوز را آگاهانه بپذیر."
      : "";
    const specialWorkNote = (humanOnly
      ? " این تسک صراحتاً کار انسانی می‌خواهد و تولید اثر با هوش مصنوعی را منع کرده است."
      : agentOnly ? " این تسک agent-only است؛ به عامل ثبت‌شده، TAP Verified و اجرای CLI/API و امضای درخواست نیاز دارد. مرورگر عادی یا صرفاً ساخت فایل طراحی کافی نیست و اپلیکیشن فعلاً ثبت‌نام عامل، امضا یا ارسال تسک را انجام نمی‌دهد." : "") + publicPublishingNote + tokenPromotionNote + contentReuseNote;
    const deadlineNote = "مهلت اعلامی: " + expiry + ".";
    const payoutScope = payment.offPlatform
      ? "پاداش واقعی طبق شرح تسک خارج از Taskmarket و به‌صورت " + (perWorkerPayout ? perWorkerPayout.amount.toFixed(0) + " " + perWorkerPayout.currency + " برای هر پاسخ پذیرفته‌شده" : payment.token) + " اعلام شده است. مبلغ " + totalAmount + " USDC در فیلد reward فقط سپرده/هزینه ثبت تسک است و پرداخت هر کارگر نیست."
      : perWorkerPayout
        ? "کل بودجه ناخالص تسک " + totalAmount + " " + payment.token + " است؛ متن تسک مبلغ " + perWorkerPayout.amount.toFixed(2) + " " + perWorkerPayout.currency + " برای هر برنده را اعلام می‌کند؛ کارمزد از پاداش کسر می‌شود."
        : "مبلغ " + totalAmount + " " + payment.token + " بودجه کل ناخالص تسک است؛ سهم فردی/تعداد برندگان در متن مشخص نشده. خالص تخمینی تک‌برنده " + netRewardEstimate + " " + payment.token + " است.";
    const qualification = {
      countryCheck: "هنوز بررسی نشده",
      citizenshipAcceptance: "هنوز بررسی نشده",
      phoneVerification: "نامشخص",
      payout: payment.offPlatform ? "پرداخت مستقیم کارفرما خارج از Taskmarket به کیف پول شخصی" : payment.verified ? "کیف پول Taskmarket و برداشت به آدرس شخصی" : "کیف پول رمزارز؛ مسیر برداشت OUSD/Tempo هنوز در مستندات رسمی تولید تأیید نشده",
      paymentAsset: payment.verified ? payment.token : payment.offPlatform ? payment.token : "نامشخص",
      payoutProvider: payment.offPlatform ? payment.provider : payment.verified ? "Taskmarket wallet" : "نامشخص",
      withdrawalRoute: payment.offPlatform ? payment.route : payment.verified ? "انتقال از کیف پول Taskmarket به آدرس برداشت ثبت‌شده در Base" : "نامشخص",
      network: payment.verified ? payment.network : payment.offPlatform ? payment.network : "نامشخص",
      minimum: "نامشخص",
      fee: payment.offPlatform
        ? "کارمزد Taskmarket برای ثبت این تسک " + feePercent + "٪ است، اما این عدد کارمزد پرداخت مستقیم " + payment.token + " را پوشش نمی‌دهد؛ هزینه شبکه و تبدیل نامشخص است."
        : "کارمزد این تسک " + feePercent + "٪ از پاداش است و از مبلغ پرداختی کسر می‌شود؛ netReward برآورد خالص تک‌برنده را نشان می‌دهد",
      kyc: "نامشخص",
      deposit: "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
      evidenceText: [
        ...(payment.offPlatform ? [
          "payout=" + taskUrl,
          "asset=" + taskUrl,
          "network=" + taskUrl,
          "withdrawalRoute=" + taskUrl
        ] : [
          "payout=https://docs.taskmarket.dev/concepts/fees-payments",
          ...(payment.verified ? [
            "asset=https://docs.taskmarket.dev/reference/network",
            "network=https://docs.taskmarket.dev/reference/network",
            "withdrawalRoute=https://docs.taskmarket.dev/reference/withdrawal-address"
          ] : [])
        ]),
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
      types: [cleanText(mode, 30), payment.offPlatform ? "سپرده ثبت تسک" : "Escrow", "ورود بدون هزینه اولیه", payment.offPlatform ? "پرداخت مستقیم " + payment.token + " خارج از پلتفرم" : payment.verified ? "Base/USDC مستند" : "شبکه پرداخت تأییدنشده"],
      salary,
      description,
      postedAt: createdAt,
      score: payment.offPlatform ? 48 : identityRequirements.length ? 74 : publicPublishingRequired ? 68 : 82,
      contractType: true,
      source: "Taskmarket · API عمومی فقط‌خواندنی",
      stream,
      sourceType: "freelance",
      qualification,
      budgetScope: payment.offPlatform
        ? payoutScope + " تراکنش ثبت‌شده مربوط به سپرده ثبت تسک است، نه escrow پرداخت کارگر."
        : payoutScope + " تراکنش escrow برای این تسک ثبت شده است.",
      paymentNote: payment.offPlatform
        ? "تراکنش escrow ثبت‌شده به سپرده/هزینه ثبت تسک مربوط است؛ طبق شرح تسک، پرداخت واقعی " + payment.token + " خارج از Taskmarket و مستقیم از طرف کارفرما انجام می‌شود. مبلغ USDC در فیلد reward پرداخت کارگر نیست. کارمزد و نرخ تبدیل توکن خارجی نامشخص است. ارسال کار در bounty رایگان است و اسپانسرشدن اختیاری است، نه شرط انجام کار. پذیرش و پرداخت تضمین‌شده نیست."
        : "تراکنش escrow در API موجود است؛ کارمزد پلتفرم این تسک " + feePercent + "٪ از پاداش است و از مبلغ پرداختی کسر می‌شود. netReward برآورد خالص برای نمایش تک‌برنده است؛ در تسک‌های چندبرنده، سهم واقعی هر نفر باید از متن تسک یا award نهایی مشخص شود. ارسال کار در bounty رایگان است؛ claim هم رایگان است مگر درخواست‌دهنده سپرده تعیین کرده باشد که این موارد از فید حذف می‌شوند. " + (payment.verified ? "مستند رسمی شبکه، Base و USDC را تأیید می‌کند." : "API این تسک را OUSD روی Tempo با chainId 4217 نشان می‌دهد، اما مرجع رسمی production فعلاً فقط Base/USDC را فهرست کرده؛ مسیر OUSD/Tempo تأییدنشده است.") + " پذیرش کارفرما تضمین‌شده نیست.",
      actionNote: payment.offPlatform
        ? "پاداش این تسک " + payment.token + " است و خارج از Taskmarket مستقیم از طرف کارفرما پرداخت می‌شود؛ مبلغ USDC در API فقط سپرده ثبت تسک است، نه دریافتی کارگر. " + identityNote + specialWorkNote + " شرط‌های اضافی شرح تسک شامل حساب و agent ID با عمر حداقل ۷ روز، آدرس BSC عادی تحت کنترل کلید امضاکننده، صفحه عمومی audit و رسید تراکنش جدید است. اسپانسرکردن اختیاری است و هیچ خرید یا انتقال FLAPJAX برای انجام کار لازم نیست؛ آن بخش را انجام نده. کارمزد و نرخ تبدیل توکن خارج از پلتفرم نامشخص است. KYC، پذیرش تابعیت/کشور و حداقل برداشت هنوز تأیید نشده است. " + deadlineNote + " اپلیکیشن هیچ کیف پولی را امضا نمی‌کند و هیچ پست یا ارسالی را خودکار منتشر نمی‌کند."
        : "شبکه اعلام‌شده در API: " + payment.network + " / " + payment.token + ". " + identityNote + specialWorkNote + " ارسال کار در bounty رایگان است؛ claim بدون سپرده هم رایگان است و claimهای دارای stake حذف شده‌اند. حالت benchmark به‌دلیل هزینه ۰.۰۰۱ توکن برای ارسال proof و حالت‌های pitch/auction به‌دلیل هزینه ۰.۰۰۱ توکن برای ورود از فید حذف شده‌اند. کارمزد پلتفرم " + feePercent + "٪ از پاداش کسر می‌شود. برای اجرا به کیف پول و CLI/API Taskmarket نیاز است؛ ثبت هویت با init رایگان است. " + (payment.verified ? "مستند رسمی production شبکه Base و USDC را تأیید می‌کند. برداشت فقط به آدرس از پیش ثبت‌شده Base انجام می‌شود؛ ثبت آدرس رایگان ولی یک‌بار و عملاً غیرقابل تغییر است، اپلیکیشن آن را تنظیم نمی‌کند و مقصد باید پیش از ثبت جداگانه تأیید شود." : "API این تسک را OUSD روی Tempo با chainId 4217 نشان می‌دهد، اما مرجع رسمی production فعلاً فقط Base mainnet با USDC را فهرست کرده؛ شبکه و مسیر برداشت این تسک تأییدنشده است.") + " KYC، پذیرش تابعیت/کشور و حداقل برداشت برای حساب تو هنوز تأیید نشده است. " + deadlineNote + " هیچ ثبت‌نام، ارسال یا تراکنش خودکاری انجام نمی‌شود."
    });
  }
  return results;
}
