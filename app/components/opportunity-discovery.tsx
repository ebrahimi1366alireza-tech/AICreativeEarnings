"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assessOpportunity, parseOpportunityEvidence } from "../../lib/opportunity-triage.mjs";
import { classifyQuickStartEffort, compareQuickStartEffort } from "../../lib/quick-start-priority.mjs";
import { requestRegistrationAction } from "./registration-action-center";

export type DiscoveryLead = {
  id: string;
  title: string;
  platform: string;
  pay: string;
  status: string;
  stream: string;
  country: string;
  payout: string;
  network: string;
  minimum: string;
  fee: string;
  kyc: string;
  phoneVerification?: string;
  proofUrl: string;
  deposit: string;
  escrow: string;
  countryCheck: string;
  paymentAsset: string;
  payoutProvider?: string;
  withdrawalRoute?: string;
  score: number;
  decision: string;
  writingType?: string;
  contentLanguage?: string;
  wordCount?: string;
  deadline?: string;
  seoRequired?: string;
  commercialRights?: string;
  citizenshipAcceptance?: string;
  evidenceByField?: Record<string, string>;
  triageStatus?: "ineligible" | "review_required" | "ready_for_user_approval";
  missingEvidence?: string[];
};

type Props = { onAdd: (lead: DiscoveryLead) => void; enabled?: boolean };
type PreflightResult = { ready: boolean; reason: string };

function checkIdentityPreflight(platformUrl: string): PreflightResult {
  try {
    const target = new URL(platformUrl);
    if (target.protocol !== "https:") return { ready: false, reason: "فقط نشانی رسمی HTTPS قابل بررسی است." };
    const host = target.hostname.toLowerCase().replace(/^www\./, "");
    const raw = localStorage.getItem("creativeops-kyc-intelligence-v1");
    const records = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(records)) return { ready: false, reason: "فهرست پیش‌بررسی قابل خواندن نیست." };
    const record = records.find((item) => {
      try { return new URL(item.url).hostname.toLowerCase().replace(/^www\./, "") === host; }
      catch { return false; }
    });
    if (!record) return { ready: false, reason: "برای این دامنه هنوز پرونده پیش‌بررسی هویت و پرداخت ثبت نشده است." };

    const residence = localStorage.getItem("creativeops-kyc-residence-v2") || "AM";
    const citizenship = localStorage.getItem("creativeops-kyc-citizenship-v1") || "IR";
    const bankCountry = localStorage.getItem("creativeops-kyc-bank-country-v1") || "AM";
    const passport = record.passportAcceptanceByCitizenship?.[citizenship] ?? (citizenship === "IR" ? record.iranianPassport : "unknown");
    const residenceAccess = record.countryAccessByResidence?.[residence] ?? "unknown";
    const payoutCountryAccess = record.paymentCountryAccessByBank?.[bankCountry] ?? "unknown";
    const addressDocument = record.addressDocumentAcceptanceByResidence?.[residence] ?? "unknown";
    const requirementsKnown = ["emailVerification", "phoneVerification", "addressVerification", "birthDateVerification"]
      .every((key) => record[key] === "required" || record[key] === "not_required");
    const methods = record.kycMethods ?? (record.kyc === "id" || record.kyc === "address" || record.kyc === "selfie" ? [record.kyc] : []);
    const identityAccepted = record.kyc !== "unknown" && methods.every((method: string) =>
      method === "id" ? passport === "accepted" :
      method === "address" ? addressDocument === "accepted" : method === "selfie");
    const cryptoPayoutReady = record.payout === "direct-crypto" && Boolean(record.asset?.trim() && record.network?.trim());
    const noMandatoryCost = record.cost === "free";
    const evidencePresent = typeof record.evidenceUrl === "string" && record.evidenceUrl.startsWith("https://");
    const evidence = record.evidenceByDimension || {};
    const dimensionEvidenceComplete = Boolean(evidence.residence?.startsWith("https://") &&
      evidence.payout?.startsWith("https://") && evidence.kyc?.startsWith("https://") &&
      evidence.fees?.startsWith("https://") &&
      (!methods.includes("id") || evidence.citizenship?.startsWith("https://")) &&
      (!methods.includes("address") || evidence.address?.startsWith("https://")));
    const minimumAndFeeKnown = Boolean(record.minimum?.trim() && record.fee?.trim());
    const checks = [residenceAccess === "allowed", payoutCountryAccess === "allowed", identityAccepted,
      requirementsKnown, cryptoPayoutReady, noMandatoryCost, evidencePresent, dimensionEvidenceComplete, minimumAndFeeKnown];
    if (checks.every(Boolean)) return { ready: true, reason: "پیش‌بررسی با شواهد ثبت‌شده کامل است." };
    return { ready: false, reason: "پیش‌بررسی کامل نیست: شواهد مستقل تابعیت، اقامت، KYC، پرداخت و هزینه‌ها و نیز وضعیت ایمیل، تلفن، کشور دریافت یا مسیر برداشت هنوز کامل نیست." };
  } catch {
    return { ready: false, reason: "اطلاعات پیش‌بررسی ناقص یا نامعتبر است." };
  }
}

type SourceRegistry = { total: number; connected: number; catalogOnly: number; restricted: number; sources: { name: string; url: string; status: "connected" | "catalog_only" | "restricted"; note: string }[] };
type LiveOpportunity = { id: string; title: string; company: string; url: string; sourceUrl?: string; location: string; types: string[]; salary: string; description: string; postedAt: string | null; score: number; contractType: boolean; source: string; stream?: string };
type OpportunityQualification = {
  countryCheck?: string;
  citizenshipAcceptance?: string;
  phoneVerification?: string;
  payout?: string;
  paymentAsset?: string;
  payoutProvider?: string;
  withdrawalRoute?: string;
  network?: string;
  minimum?: string;
  fee?: string;
  kyc?: string;
  deposit?: string;
  evidenceText?: string;
};
type DiscoveredOpportunity = LiveOpportunity & {
  sourceType?: "employment" | "freelance" | "request";
  budgetScope?: string;
  paymentNote?: string;
  actionNote?: string;
  qualification?: OpportunityQualification;
};

function qualificationFor(job: DiscoveredOpportunity) {
  const q = job.qualification || {};
  return {
    countryCheck: q.countryCheck || "هنوز بررسی نشده",
    citizenshipAcceptance: q.citizenshipAcceptance || "هنوز بررسی نشده",
    phoneVerification: q.phoneVerification || "نامشخص",
    payout: q.payout || "روش پرداخت و مسیر برداشت هنوز تأیید نشده",
    paymentAsset: q.paymentAsset || "نامشخص",
    payoutProvider: q.payoutProvider || "نامشخص",
    withdrawalRoute: q.withdrawalRoute || "نامشخص",
    network: q.network || "نامشخص",
    minimum: q.minimum || "نامشخص",
    fee: q.fee || "نامشخص",
    kyc: q.kyc || "نامشخص",
    deposit: q.deposit || "هنوز بررسی نشده",
    evidenceText: q.evidenceText || ""
  };
}

const sources = [
  {
    name: "LaborX · کانال رسمی اطلاع‌رسانی فرصت‌ها",
    detail: "کانال اطلاع‌رسانی LaborX که آگهی‌های پروژه‌ای مانند Article Writing و Content Writing را بازنشر می‌کند. بودجه‌های درج‌شده فقط ادعای آگهی‌اند؛ صفحه پروژه، هویت کارفرما، کشور مجاز، روش پرداخت و امانت‌داری را جداگانه بررسی کن.",
    url: "https://t.me/s/laborxWeb3Jobs",
    tag: "آگهی‌های نوشتن و مقاله"
  },
  {
    name: "LaborX · سفارش‌های پروژه‌ای",
    detail: "فهرست پروژه‌های فریلنسری با بودجه اعلامی؛ صفحه هر سفارش، نوع کار، شرایط کارفرما و پرداخت را جداگانه بررسی کن.",
    url: "https://laborx.com/jobs",
    tag: "سفارش و قرارداد"
  },
  {
    name: "LaborX · خدمات آماده و گیگ‌ها",
    detail: "بازار خدمات آماده فریلنسری؛ نمونه‌کارها و پیشنهادهای بصری را برای شناخت نیاز بازار بررسی کن.",
    url: "https://laborx.com/gigs",
    tag: "نوشتن · طراحی · ویدئو"
  },
  {
    name: "Subnano · درخواست‌های باز",
    detail: "درخواست‌های عمومی با بودجه پیشنهادی. بودجه رزرو یا تضمین نشده و پاسخ‌دادن الزاماً به پرداخت منجر نمی‌شود.",
    url: "https://subnano.ai/",
    tag: "درخواست محتوا و تحقیق"
  },
  {
    name: "Superteam Earn · فهرست عمومی bounty و پروژه",
    detail: "فید عمومی read-only از فرصت‌های باز. فقط آگهی‌های مرتبط با خدمات خلاقانه نمایش داده می‌شوند؛ توکن اعلامی از فید خوانده می‌شود، اما شبکه، کشور مجاز، KYC و تضمین پرداخت باید در صفحه هر آگهی بررسی شوند.",
    url: "https://superteam.fun/earn",
    tag: "Bounty · پروژه · محتوای خلاقانه"
  },
  {
    name: "Subnano · فروش محتوای سازنده",
    detail: "مسیر فروش مقاله، فایل و محتوای دیجیتال به‌ازای هر خرید. این مسیر سفارش استخدامی نیست و به داشتن خریدار وابسته است.",
    url: "https://subnano.ai/creators",
    tag: "فروش محتوا"
  }
];


export default function OpportunityDiscovery({ onAdd, enabled = true }: Props) {
  const onAddRef = useRef(onAdd);
  onAddRef.current = onAdd;
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("LaborX");
  const [stream, setStream] = useState("عکس و طراحی");
  const [pay, setPay] = useState("");
  const [country, setCountry] = useState("نامشخص");
  const [countryCheck, setCountryCheck] = useState("هنوز بررسی نشده");
  const [citizenshipAcceptance, setCitizenshipAcceptance] = useState("هنوز بررسی نشده");
  const [evidenceText, setEvidenceText] = useState("");
  const [payout, setPayout] = useState("نامشخص");
  const [paymentAsset, setPaymentAsset] = useState("نامشخص");
  const [payoutProvider, setPayoutProvider] = useState("");
  const [withdrawalRoute, setWithdrawalRoute] = useState("");
  const [customPaymentAsset, setCustomPaymentAsset] = useState("");
  const [network, setNetwork] = useState("");
  const [fee, setFee] = useState("نامشخص");
  const [minimum, setMinimum] = useState("");
  const [kyc, setKyc] = useState("نامشخص");
  const [phoneVerification, setPhoneVerification] = useState("نامشخص");
  const [deposit, setDeposit] = useState("هنوز بررسی نشده");
  const [escrow, setEscrow] = useState("نامشخص");
  const [proofUrl, setProofUrl] = useState("");
  const [writingType, setWritingType] = useState("مقاله وبلاگی و آموزشی");
  const [contentLanguage, setContentLanguage] = useState("انگلیسی");
  const [wordCount, setWordCount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [seoRequired, setSeoRequired] = useState("نامشخص");
  const [commercialRights, setCommercialRights] = useState("باید از کارفرما تأیید شود");
  const [liveJobs, setLiveJobs] = useState<DiscoveredOpportunity[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState("");
  const [liveNotice, setLiveNotice] = useState("");
  const [liveFetchedAt, setLiveFetchedAt] = useState("");
  const [sourceRegistry, setSourceRegistry] = useState<SourceRegistry | null>(null);
  const [proposalTitle, setProposalTitle] = useState("");
  const [proposalBrief, setProposalBrief] = useState("");
  const [proposalBudget, setProposalBudget] = useState("");
  const [proposalDeadline, setProposalDeadline] = useState("");
  const [proposalText, setProposalText] = useState("");

  const effectivePaymentAsset = paymentAsset === "سایر رمزارزها" ? customPaymentAsset.trim() : paymentAsset;
  const evidenceByField = useMemo(() => parseOpportunityEvidence(evidenceText), [evidenceText]);
  const assessment = useMemo(() => assessOpportunity({
    sourceUrl: proofUrl, payout, countryCheck, citizenshipAcceptance, deposit,
    paymentAsset: effectivePaymentAsset, network, minimum, fee, kyc, phoneVerification, evidenceByField, payoutProvider, withdrawalRoute
  }), [proofUrl, payout, countryCheck, citizenshipAcceptance, deposit, effectivePaymentAsset, network, minimum, fee, kyc, phoneVerification, evidenceByField, payoutProvider, withdrawalRoute]);

  const discoverOpportunities = useCallback(async () => {
    if (!enabled) return;
    setLiveLoading(true); setLiveError(""); setLiveNotice("");
    try {
      const response = await fetch("/api/opportunities/discover", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || "دریافت آگهی‌ها ناموفق بود.");
      const discoveredJobs: DiscoveredOpportunity[] = Array.isArray(payload.jobs) ? payload.jobs : [];
      const prioritizedJobs = [...discoveredJobs].sort(compareQuickStartEffort);
      setLiveJobs(prioritizedJobs);

      // Automatically queue a small, bounded batch of paid freelance/request leads
      // for deterministic opportunity triage. Employment listings stay out of
      // this income workflow; opportunity triage deliberately does not send identity or payout data to an external model.
      let queuedReviews = 0;
      const reviewCandidates = prioritizedJobs
        .filter(job => job.sourceType !== "employment")
        .slice(0, 5);
      for (const job of reviewCandidates) {
        const qualification = qualificationFor(job);
        try {
          const reviewResponse = await fetch("/api/assistants/run", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: crypto.randomUUID(),
              title: job.title,
              taskType: "opportunity",
              sourceUrl: job.url,
              ...qualification,
              platform: job.source,
              message: job.description || job.title,
              // Opportunity eligibility data stays inside the deterministic local triage path.
              // No external model receives country, citizenship, KYC or payout facts.
              allowExternalProcessing: false
            })
          });
          if (reviewResponse.ok) {
            const reviewResult = await reviewResponse.json().catch(() => ({}));
            if (reviewResult.ok === true && reviewResult.deduplicated !== true && reviewResult.queueStatus === "queued") queuedReviews += 1;
          }
        } catch {
          // The lead remains in the radar if the durable assistant queue is unavailable.
        }
      }

      // Automatically add every relevant, non-prohibited public listing to the user's radar.
      // Unknown KYC/country/payout details stay clearly marked as unverified, not discarded.
      for (const job of prioritizedJobs) {
        const effort = classifyQuickStartEffort(job);
        const qualification = qualificationFor(job);
        const evidenceByField = parseOpportunityEvidence(qualification.evidenceText);
        const triage = assessOpportunity({ sourceUrl: job.url, ...qualification, evidenceByField });
        onAddRef.current({
          id: job.id || crypto.randomUUID(),
          title: job.title,
          platform: job.source,
          pay: job.salary || "مبلغ نامشخص",
          status: "نیازمند بررسی",
          stream: job.stream || "نامشخص",
          country: `محدوده آگهی: ${job.location}. پذیرش کشور محل اقامت هنوز تأیید نشده است.`,
          payout: qualification.payout,
          network: qualification.network,
          minimum: qualification.minimum,
          fee: qualification.fee,
          kyc: qualification.kyc,
          proofUrl: job.url,
          deposit: qualification.deposit,
          escrow: "نامشخص",
          countryCheck: qualification.countryCheck,
          paymentAsset: qualification.paymentAsset,
          payoutProvider: qualification.payoutProvider,
          withdrawalRoute: qualification.withdrawalRoute,
          score: job.score,
          triageStatus: triage.status,
          missingEvidence: triage.missingEvidence,
          evidenceByField,
          phoneVerification: qualification.phoneVerification,
          citizenshipAcceptance: qualification.citizenshipAcceptance,
          decision: `${effort.label}${effort.limitedSlots ? " · ظرفیت محدود" : ""}؛ ${triage.decision}. این ارزیابی صلاحیت کشور، تابعیت یا KYC را تأیید نمی‌کند`,
          ...(job.stream === "نوشتن و مقاله" ? { writingType: "آگهی نوشتاری دورکاری", contentLanguage: "طبق آگهی اصلی" } : {}),
          wordCount: "در آگهی مشخص نشده",
          deadline: "طبق آگهی اصلی",
          seoRequired: "طبق آگهی اصلی",
          commercialRights: "باید در قرارداد بررسی شود"
        });
      }
      if (payload.sourceRegistry && Array.isArray(payload.sourceRegistry.sources)) setSourceRegistry(payload.sourceRegistry as SourceRegistry);
      setLiveFetchedAt(payload.fetchedAt || new Date().toISOString());
      setLiveNotice(`${discoveredJobs.length} آگهی مرتبط وارد رادار شد؛ ${queuedReviews} فرصت تازه برای ارزیابی در صف پایدار ثبت شد. درخواست‌های تکراری به‌عنوان کار جدید شمرده نمی‌شوند؛ فرصت‌های استخدامی وارد صف ارزیابی پروژه‌ای نمی‌شوند و اطلاعات نامشخص همچنان تأییدنشده می‌مانند.`);
      if (payload.warnings?.length) setLiveError(payload.warnings.join(" "));
    } catch (error) {
      setLiveError(error instanceof Error ? error.message : "خطای نامشخص در دریافت آگهی‌ها.");
    } finally { setLiveLoading(false); }
  }, [enabled]);

  useEffect(() => { if (enabled) void discoverOpportunities(); }, [discoverOpportunities, enabled]);

  function buildProposal() {
    const titleText = proposalTitle.trim() || "your content project";
    const briefText = proposalBrief.trim();
    const budgetText = proposalBudget.trim();
    const deadlineText = proposalDeadline.trim();
    const briefLine = briefText
      ? `Based on your brief, I would first confirm the target audience, search intent, tone, and required sources, then prepare a clear outline before drafting.\n\nProject brief: ${briefText}\n\n`
      : "I would be happy to review the full brief and confirm the scope, audience, tone, and deliverables before starting.\n\n";
    const terms = [
      budgetText ? `Proposed budget: ${budgetText}` : "",
      deadlineText ? `Target deadline: ${deadlineText}` : ""
    ].filter(Boolean).join(" | ");
    setProposalText(
      `Hello,\n\nI’m interested in helping with ${titleText}. My workflow combines structured research, an organized outline, AI-assisted drafting where appropriate, and careful human review for clarity, consistency, and originality. I can prepare the agreed deliverable and make revisions based on your feedback.\n\n${briefLine}Before I begin, I’d confirm the final word count, source requirements, formatting, revision rounds, and usage rights so the scope is clear for both sides.\n\n${terms ? terms + "\n\n" : ""}If the scope matches your needs, I can review the complete instructions and confirm a realistic delivery plan.\n\nBest regards`
    );
  }


  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || !title.trim() || !proofUrl.trim()) return;
    onAdd({
      id: crypto.randomUUID(),
      title: title.trim(),
      platform,
      pay: pay.trim() || "مبلغ نامشخص",
      status: assessment.status === "ineligible" ? "رد شد" : "نیازمند بررسی",
      stream,
      country: country.trim() || "نامشخص",
      payout,
      network: network.trim(),
      minimum: minimum || "نامشخص",
      fee,
      kyc,
      phoneVerification,
      proofUrl: proofUrl.trim(),
      deposit,
      escrow,
      countryCheck,
      paymentAsset: effectivePaymentAsset,
      payoutProvider: payoutProvider.trim() || "نامشخص", withdrawalRoute: withdrawalRoute.trim() || "نامشخص",
      citizenshipAcceptance, evidenceByField, triageStatus: assessment.status, missingEvidence: assessment.missingEvidence,
      score: assessment.score,
      decision: assessment.decision,
      ...(stream === "نوشتن و مقاله" ? { writingType, contentLanguage, wordCount: wordCount.trim() || "نامشخص", deadline: deadline.trim() || "نامشخص", seoRequired, commercialRights } : {})
    });
    setTitle("");
    setPay("");
    setEvidenceText("");
    setCitizenshipAcceptance("هنوز بررسی نشده");
    setPhoneVerification("نامشخص");
    setProofUrl("");
    setNetwork("");
    setPayoutProvider("");
    setWithdrawalRoute("");
    setCustomPaymentAsset("");
    setMinimum("");
    setWordCount("");
    setDeadline("");
  }

  return (
    <section className="panel discovery-panel" id="discovery">
      <div className="panel-head">
        <div><span className="eyebrow">OPPORTUNITY DISCOVERY ENGINE · MVP</span><h2>موتور پیدا کردن و ارزیابی سفارش</h2></div>
        <span className="free-tag">منابع رایگان</span>
      </div>
      <p className="hub-intro">فرصت‌های درآمدی تصویر و طراحی، ویدئو، نویسندگی و مقاله، تولید موسیقی اصیل با AI، داوری موسیقی، نظرسنجی پولی، پاداش تماشای محتوا و وظایف شبکه‌های اجتماعی و کامیونیتی را در مسیرهای جداگانه ثبت و ارزیابی کن. فید زنده ۱۰ منبع عمومی دارد و آگهی‌های استخدامی از سفارش‌های فریلنسری و پروژه‌ای جدا می‌شوند؛ بعضی زیرشاخه‌ها مانند نظرسنجی و داوری موسیقی هنوز فید اختصاصی ندارند. هر فرصت تا تأیید رسمی کشور، تابعیت، KYC، مسیر برداشت، کارمزد و هزینه ورود در وضعیت بررسی می‌ماند. امتیاز موضوعی فقط میزان تطابق کار با مهارت‌ها را نشان می‌دهد و تأیید پرداخت نیست. هیچ روش پرداختی به‌طور خودکار بر دیگری ترجیح داده نمی‌شود.</p>
      <details className="compact-section"><summary>هدف هفتگی و اولویت‌های درآمدی</summary>
      <section className="live-discovery-block" aria-label="weekly income target and work priorities">
        <div className="panel-head discovery-form-head">
          <div><span className="eyebrow">WEEKLY EARNING PLAN</span><h3>هدف اولیه درآمد هفتگی</h3></div>
          <span className="free-tag">هدف برنامه‌ریزی، نه درآمد تضمینی</span>
        </div>
        <div className="lead-grid">
          <article className="saved-opportunity"><div><strong>۵۰ دلار در هفته</strong><p>هدف اولیه برای اعتبارسنجی بازار و گرفتن اولین سفارش‌های پرداخت‌شده؛ معادل تقریبی ۲۰۰ تا ۲۱۷ دلار در ماه.</p></div></article>
          <article className="saved-opportunity"><div><strong>۷۰٪ تمرکز اصلی</strong><p>تولید تصویر محصول، طراحی تبلیغاتی و محتوای بصری شبکه‌های اجتماعی با کمک AI.</p></div></article>
          <article className="saved-opportunity"><div><strong>۳۰٪ تمرکز مکمل</strong><p>ساخت و تدوین ویدئوهای کوتاه و موشن‌گرافیک، فقط با ابزار قابل‌دسترسی و هزینه و مجوز تجاری روشن.</p></div></article>
        </div>
        <p className="hub-footnote">تقسیم هدف آزمایشی: ۲۰ دلار طراحی و تصویر محصول، ۱۵ دلار محتوای بصری شبکه‌های اجتماعی و ۱۵ دلار ویدئوهای کوتاه. این اعداد سهمیه هدف‌اند، نه سفارش موجود یا درآمد ثبت‌شده. فرصت‌ها بر اساس امکان انجام توسط AI، بودجه واقعی، کشور مجاز، روش پرداخت و هزینه ورود رتبه‌بندی می‌شوند.</p>
      </section></details>
      <details className="compact-section"><summary>انواع کارهای قابل انجام با هوش مصنوعی</summary>
      <section className="live-discovery-block" aria-label="AI-assisted remote work">
        <div className="panel-head discovery-form-head">
          <div><span className="eyebrow">AI-ASSISTED REMOTE WORK</span><h3>میز کار دورکاری قابل انجام با هوش مصنوعی</h3></div>
          <span className="free-tag">قابل آماده‌سازی و تحویل</span>
        </div>
        <p className="hub-intro">این‌ها خدماتی هستند که دستیار هوش مصنوعی می‌تواند بخش اصلی‌شان را انجام دهد؛ هر سفارش باید با شرح کار و استاندارد مشتری تطبیق داده شود و قبل از ارسال نهایی بازبینی انسانی شود.</p>
        <div className="lead-grid">
          <article className="saved-opportunity"><div><strong>تصویر محصول و تبلیغات</strong><p>تصویر محصول، بنر و پوستر تبلیغاتی، کاور، thumbnail و اصلاح یا گسترش تصویر با کمک AI.</p><small>خروجی: فایل تصویری آماده انتشار پس از تأیید کیفیت و حقوق تجاری</small></div></article>
          <article className="saved-opportunity"><div><strong>طراحی گرافیکی و هویت بصری</strong><p>قالب پست و استوری، بنر فروش، کاور و مجموعه تصاویر هماهنگ برای کمپین و برند.</p><small>خروجی: PNG/JPG با ابعاد و فرمت توافق‌شده</small></div></article>
          <article className="saved-opportunity"><div><strong>تصویر و طراحی تبلیغاتی با AI</strong><p>ایده‌پردازی، ساخت تصویر محصول و شبکه اجتماعی، پوستر و بنر، اصلاح تصویر و آماده‌سازی خروجی در ابزارهای متصل و مجاز.</p><small>قابلیت اجرا: بسته به ابزار، سهمیه رایگان و حقوق تجاری</small></div></article>
          <article className="saved-opportunity"><div><strong>ویدئو و محتوای کوتاه</strong><p>ویدئوی تبلیغاتی کوتاه، ریلز، کلیپ محصول، تدوین، زیرنویس و موشن‌گرافیک با ابزارهای در دسترس.</p><small>قابلیت اجرا: تولید نهایی به دسترسی ابزار و محدودیت حساب بستگی دارد</small></div></article>
          <article className="saved-opportunity"><div><strong>بسته‌های محتوای بصری</strong><p>ترکیب تصویر، طراحی و ویدئو برای کمپین محصول یا صفحه شبکه اجتماعی، با خروجی‌های هماهنگ و آماده انتشار.</p><small>قابلیت اجرا: حقوق تجاری و هزینه تولید باید بررسی شود</small></div></article>
          <article className="saved-opportunity"><div><strong>ویرایش و آماده‌سازی خروجی</strong><p>حذف پس‌زمینه، اصلاح نور و رنگ، تغییر اندازه و نسبت تصویر و آماده‌سازی فایل برای وب و شبکه‌های اجتماعی.</p><small>خروجی: فایل نهایی مطابق مشخصات فنی مشتری</small></div></article>
          <article className="saved-opportunity"><div><strong>نویسندگی، مقاله و تولید محتوا</strong><p>مقاله وبلاگی و تخصصی، تحقیق، ترجمه، ویرایش، متن تبلیغاتی و محتوای سئو.</p><small>خروجی: متن مستند و بازبینی‌شده مطابق سفارش مشتری</small></div></article>
          <article className="saved-opportunity"><div><strong>تولید آهنگ و موسیقی با هوش مصنوعی</strong><p>ساخت موسیقی و آهنگ، تنظیم ایده و سبک، تولید نسخه‌های آزمایشی و آماده‌سازی خروجی صوتی.</p><small>پیش از فروش یا تحویل، مجوز تجاری ابزار و حقوق نمونه‌ها بررسی می‌شود.</small></div></article>
          <article className="saved-opportunity"><div><strong>رأی‌گیری و داوری موسیقی</strong><p>یافتن فرصت‌های واقعی داوری، امتیازدهی یا رأی‌دادن به آثار موسیقی، با بررسی شرایط شرکت و پاداش.</p><small>رأی‌گیری رایگان یا تمرینی را درآمد محسوب نمی‌کنیم.</small></div></article>
          <article className="saved-opportunity"><div><strong>نظرسنجی‌های پولی</strong><p>بررسی نظرسنجی‌ها و مطالعات کاربری دارای پاداش، با کنترل کشور مجاز، روش برداشت و حداقل پرداخت.</p><small>تا زمان تأیید پرداخت و واجدشرایط‌بودن کشور، درآمد تضمین‌شده نیست.</small></div></article>
        </div>
        <p className="hub-footnote">محدودیت‌ها: ثبت‌نام و احراز هویت، مصاحبه زنده، تماس تلفنی، تصمیم حقوقی، پذیرش قرارداد، ارسال نهایی از حساب کاربر و دریافت پول به تأیید و اقدام تو نیاز دارند. هیچ ابزار پولی یا تولید دارای هزینه بدون تأیید قبلی استفاده نمی‌شود؛ ارسال نهایی فقط پس از بازبینی و تأیید تو انجام می‌شود.</p>
      </section></details>
      <div className="live-discovery-block">
        <div className="panel-head discovery-form-head">
          <div><span className="eyebrow">LIVE PUBLIC LISTINGS</span><h3>جست‌وجوی زنده فرصت‌های درآمدی</h3></div>
          <button type="button" onClick={discoverOpportunities} disabled={!enabled || liveLoading}>{!enabled ? "در حال همگام‌سازی فضای کار..." : liveLoading ? "در حال جست‌وجو..." : "جست‌وجوی فرصت‌های جدید"}</button>
        </div>
        <p className="hub-intro">وضعیت اتصال تمام منابع کاتالوگ جداگانه نمایش داده می‌شود. فیدهای عمومی متصل شامل LaborX، Subnano، Superteam Earn، Dealwork AI و منابع دورکاری Remotive، Himalayas و Remote OK هستند؛ سایر سایت‌ها تا زمان اتصال و تست واقعی، صرفاً در کاتالوگ بررسی باقی می‌مانند. دسته‌بندی‌ها شامل تصویر، ویدئو، نویسندگی، موسیقی، داوری مشروع، نظرسنجی و میکروتسک است. هیچ نتیجه‌ای تا زمان بررسی مستند نوع KYC، پذیرش پاسپورت ایرانی و کشور محل اقامت، مسیر واقعی برداشت متناسب با روش پرداخت، نبود سپرده و کارمزد، واجد شرایط محسوب نمی‌شود.</p>
        {sourceRegistry && <section className="saved-opportunity" aria-label="وضعیت اتصال منابع">
          <div>
            <strong>وضعیت منابع فرصت‌یابی: {sourceRegistry.connected} از {sourceRegistry.total} متصل</strong>
            <p>در کاتالوگ: {sourceRegistry.catalogOnly} · محدودشده برای این پروفایل: {sourceRegistry.restricted}</p>
            <details>
              <summary>نمایش وضعیت هر ۲۵ پلتفرم</summary>
              <ul>
                {sourceRegistry.sources.map(source => <li key={source.name}>
                  <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
                  {" · "}
                  <strong>{source.status === "connected" ? "فید زنده متصل" : source.status === "restricted" ? "محدودیت قطعی" : "فقط کاتالوگ، بدون اتصال زنده"}</strong>
                  {" · "}{source.note}
                </li>)}
              </ul>
            </details>
          </div>
        </section>}
        {liveFetchedAt && <small>آخرین دریافت: {new Date(liveFetchedAt).toLocaleString("fa-IR")}</small>}
        {liveError && <p role="alert" className="discovery-assessment">{liveError}</p>}
        {liveNotice && <p className="discovery-assessment">{liveNotice}</p>}
        {liveJobs.length > 0 && <div className="lead-grid">
          {liveJobs.map(job => <article className="saved-opportunity" key={job.url}>
            <div><strong>{job.title}</strong><p>{job.company} · {job.location}</p><p>{job.description || "توضیحات در صفحه اصلی آگهی"}</p><p className="opportunity-meta">بودجه/حقوق اعلام‌شده: {job.salary} · نوع: {job.sourceType === "freelance" ? "پروژه فریلنسری" : job.sourceType === "request" ? "درخواست عمومی" : "استخدام دورکاری"} · اولویت شروع: {classifyQuickStartEffort(job).label}{classifyQuickStartEffort(job).limitedSlots ? " · ظرفیت محدود" : ""} · امتیاز تطابق موضوعی: {job.score}/100</p><p className="discovery-assessment">وضعیت انطباق: <strong>تأییدنشده، فعلاً واجد شرایط نیست</strong> · وضعیت KYC، کشور مجاز، روش برداشت، کارمزد و سپرده باید از منبع رسمی بررسی شوند.</p>{job.budgetScope && <small>دامنه بودجه: {job.budgetScope}</small>}{job.postedAt && <small>تاریخ انتشار: {new Date(job.postedAt).toLocaleDateString("fa-IR")}</small>}{job.paymentNote && <p>{job.paymentNote}</p>}{job.actionNote && <p>{job.actionNote}</p>}<div className="discovery-actions"><button type="button" onClick={() => {
              const preflight = checkIdentityPreflight(job.url);
              if (!preflight.ready) {
                setLiveNotice(preflight.reason + " ابتدا بخش «هوش احراز هویت و برداشت درآمد» را تکمیل کن.");
                document.getElementById("kyc-intelligence")?.scrollIntoView({ behavior: "smooth", block: "start" });
                return;
              }
              requestRegistrationAction({ title: "شروع ثبت‌نام یا اقدام", platform: job.company, reason: "پیش‌بررسی هویت و پرداخت برای این دامنه تکمیل شده است. صفحه رسمی باز می‌شود؛ OTP، CAPTCHA، احراز هویت چهره، آپلود مدرک و پذیرش شرایط قانونی فقط توسط خودت انجام می‌شود.", url: job.url, kind: "manual" });
            }}>شروع ثبت‌نام / بازکردن صفحه اقدام ↗</button>{job.sourceUrl && job.sourceUrl !== job.url && <a href={job.sourceUrl} target="_blank" rel="noreferrer">منبع اصلی {job.source} ↗</a>}</div></div>
            <span className="free-tag">ذخیره خودکار در رادار فرصت‌ها</span>
          </article>)}
        </div>}
      </div>
      <section className="live-discovery-block" aria-label="proposal drafting assistant">
        <div className="panel-head discovery-form-head">
          <div><span className="eyebrow">PROPOSAL WORKBENCH</span><h3>آماده‌سازی پیشنهاد برای کارفرما</h3></div>
          <span className="free-tag">پیش‌نویس، بدون ارسال خودکار</span>
        </div>
        <p className="hub-intro">شرح سفارش را وارد کن تا یک پیشنهاد اولیه انگلیسی آماده شود. متن را قبل از ارسال بررسی کن و هیچ سابقه، نمونه‌کار یا مهارتی را که واقعاً نداری ادعا نکن.</p>
        <div className="opportunity-form">
          <input value={proposalTitle} onChange={e => setProposalTitle(e.target.value)} placeholder="عنوان دقیق پروژه" aria-label="عنوان پروژه برای پیشنهاد"/>
          <input value={proposalBudget} onChange={e => setProposalBudget(e.target.value)} placeholder="بودجه پیشنهادی (اختیاری)" aria-label="بودجه پیشنهادی"/>
          <input value={proposalDeadline} onChange={e => setProposalDeadline(e.target.value)} placeholder="زمان تحویل پیشنهادی (اختیاری)" aria-label="زمان تحویل"/>
          <textarea value={proposalBrief} onChange={e => setProposalBrief(e.target.value)} rows={4} placeholder="شرح سفارش، نوع خروجی، سبک یا موضوع، شرایط کارفرما و زمان تحویل..." aria-label="شرح سفارش برای پیشنهاد"/>
          <button type="button" onClick={buildProposal} disabled={!proposalTitle.trim() && !proposalBrief.trim()}>ساخت پیش‌نویس پیشنهاد</button>
        </div>
        {proposalText && <div className="writing-order-fields">
          <textarea value={proposalText} onChange={e => setProposalText(e.target.value)} rows={14} aria-label="متن پیشنهاد آماده‌شده"/>
          <button type="button" onClick={() => navigator.clipboard?.writeText(proposalText)}>کپی متن پیشنهاد</button>
        </div>}
      </section>
      <div className="lead-grid">
        {sources.map(source => (
          <article className="saved-opportunity" key={source.name}>
            <div><strong>{source.name}</strong><p>{source.detail}</p><small>{source.tag}</small><p><a href={source.url} target="_blank" rel="noreferrer">باز کردن منبع رسمی ↗</a></p></div>
          </article>
        ))}
      </div>
      <div className="panel-head discovery-form-head">
        <div><span className="eyebrow">LEAD QUALIFICATION</span><h3>ثبت آگهی برای امتیازدهی</h3></div>
        <span className="status">{assessment.decision} · {assessment.score}/100</span>
      </div>
      <form className="opportunity-form" onSubmit={submit}>
        <input value={title} onChange={e => setTitle(e.target.value)} required placeholder="عنوان دقیق سفارش" aria-label="عنوان دقیق سفارش"/>
        <select value={platform} onChange={e => setPlatform(e.target.value)} aria-label="منبع آگهی"><option>LaborX</option><option>Subnano</option><option>سایر منابع رسمی</option></select>
        <select value={stream} onChange={e => setStream(e.target.value)} aria-label="نوع کار"><option>عکس و طراحی</option><option>ویدئو</option><option>نوشتن و مقاله</option><option>تولید آهنگ با هوش مصنوعی</option><option>رأی‌گیری و داوری موسیقی</option><option>نظرسنجی پولی</option><option>تبلیغات، تماشای ویدئو و گوش دادن به موسیقی</option><option>وظایف شبکه‌های اجتماعی و کامیونیتی</option><option>امنیت سایبری و باگ‌بانتی</option><option>دورکاری عمومی</option><option>میکروتسک و ارزیابی وب</option><option>نامشخص</option></select>
        <input value={pay} onChange={e => setPay(e.target.value)} placeholder="بودجه و واحد پرداخت" aria-label="بودجه"/>
        <input value={country} onChange={e => setCountry(e.target.value)} placeholder="کشورهای مجاز یا محدودیت‌ها" aria-label="محدودیت کشور"/>
        <select value={countryCheck} onChange={e => setCountryCheck(e.target.value)} aria-label="بررسی کشور"><option>هنوز بررسی نشده</option><option>مجاز بودن کشور تأیید شده</option><option>کشور مسدود است</option></select>
        <select value={citizenshipAcceptance} onChange={e => setCitizenshipAcceptance(e.target.value)} aria-label="پذیرش تابعیت ایرانی"><option>هنوز بررسی نشده</option><option>تابعیت ایرانی پذیرفته می‌شود</option><option>تابعیت ایرانی پذیرفته نمی‌شود</option></select>
        <select value={payout} onChange={e => setPayout(e.target.value)} aria-label="روش پرداخت و برداشت"><option>نامشخص</option><option>کیف پول مستقیم رمزارز</option><option>رمزارز از طریق قرارداد به کیف پول</option><option>PayPal</option><option>Payoneer</option><option>Wise</option><option>انتقال بانکی</option><option>کارت Visa یا Mastercard</option><option>کیف پول یا کارت هدیه</option><option>سایر روش‌های فیات</option></select>
        {/(paypal|payoneer|wise|بانک|بانکی|visa|mastercard|فیات|کارت|هدیه)/i.test(payout) && <><input value={payoutProvider} onChange={e => setPayoutProvider(e.target.value)} placeholder="نام ارائه‌دهنده یا مؤسسه پرداخت" aria-label="ارائه‌دهنده پرداخت" /><input value={withdrawalRoute} onChange={e => setWithdrawalRoute(e.target.value)} placeholder="مسیر دقیق برداشت و دریافت وجه" aria-label="مسیر برداشت" /></>}
        {/(کیف پول|رمزارز|crypto|wallet)/i.test(payout) && <>
          <select value={paymentAsset} onChange={e => { setPaymentAsset(e.target.value); if (e.target.value !== "سایر رمزارزها") setCustomPaymentAsset(""); }} aria-label="ارز پرداخت"><option>نامشخص</option><option>USDT</option><option>USDC</option><option>XNO</option><option>سایر رمزارزها</option></select>
          {paymentAsset === "سایر رمزارزها" && <input value={customPaymentAsset} onChange={e => setCustomPaymentAsset(e.target.value)} placeholder="نام دقیق رمزارز، مثلاً SOL یا ETH" aria-label="نام دقیق رمزارز" required />}
          <input value={network} onChange={e => setNetwork(e.target.value)} placeholder="شبکه دقیق پرداخت" aria-label="شبکه"/>
        </>}
        <select value={deposit} onChange={e => setDeposit(e.target.value)} aria-label="هزینه ورود، اشتراک و سپرده"><option>هنوز بررسی نشده</option><option>بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری</option><option>هزینه ثبت‌نام یا اشتراک اجباری دارد</option><option>سپرده یا خرید اجباری دارد</option></select>
        <select value={escrow} onChange={e => setEscrow(e.target.value)} aria-label="وضعیت امانت‌داری"><option>نامشخص</option><option>وجه در امانت قفل شده</option><option>بدون امانت‌داری</option></select>
        <select value={fee} onChange={e => setFee(e.target.value)} aria-label="کارمزد پلتفرم و برداشت"><option>نامشخص</option><option>۰ تا ۱۰٪</option><option>بیشتر از ۱۰٪</option></select>
        <input value={minimum} onChange={e => setMinimum(e.target.value)} placeholder="حداقل برداشت" aria-label="حداقل برداشت"/>
        <select value={kyc} onChange={e => setKyc(e.target.value)} aria-label="احراز هویت"><option>نامشخص</option><option>بدون KYC</option><option>فقط سلفی/زنده‌سنجی</option><option>مدرک هویتی/پاسپورت</option><option>مدرک آدرس/مالیات</option><option>نیازمند KYC</option></select>
        <select value={phoneVerification} onChange={e => setPhoneVerification(e.target.value)} aria-label="تأیید شماره تلفن"><option>نامشخص</option><option>شماره تلفن لازم نیست</option><option>شماره تلفن لازم است؛ شماره ارمنستان پذیرفته می‌شود</option><option>شماره تلفن لازم است؛ شماره ارمنستان پذیرفته نمی‌شود</option></select>
        {stream === "نوشتن و مقاله" && (
          <div className="writing-order-fields">
            <div className="writing-fields-heading"><strong>مشخصات اختصاصی سفارش متن و مقاله</strong><small>این اطلاعات برای تخمین زمان، قیمت و آماده‌سازی تحویل ثبت می‌شوند.</small></div>
            <select value={writingType} onChange={e => setWritingType(e.target.value)} aria-label="نوع محتوای نوشتاری">
              <option>مقاله وبلاگی و آموزشی</option><option>مقاله تخصصی و پژوهشی</option><option>محتوای سئو و کلمات کلیدی</option><option>توضیحات محصول و فروشگاهی</option><option>صفحه فرود و متن تبلیغاتی</option><option>بازنویسی و ویرایش</option><option>خلاصه‌سازی و تحقیق</option><option>ترجمه و بومی‌سازی</option>
            </select>
            <select value={contentLanguage} onChange={e => setContentLanguage(e.target.value)} aria-label="زبان محتوا">
              <option>انگلیسی</option><option>فارسی</option><option>ترکی</option><option>عربی</option><option>آلمانی</option><option>سایر زبان‌ها</option>
            </select>
            <input value={wordCount} onChange={e => setWordCount(e.target.value)} placeholder="تعداد کلمات یا حجم محتوا" aria-label="تعداد کلمات"/>
            <input value={deadline} onChange={e => setDeadline(e.target.value)} placeholder="مهلت تحویل و منطقه زمانی" aria-label="مهلت تحویل"/>
            <select value={seoRequired} onChange={e => setSeoRequired(e.target.value)} aria-label="نیاز سئو"><option>نامشخص</option><option>سئو و کلمات کلیدی لازم است</option><option>بدون نیاز سئو</option></select>
            <select value={commercialRights} onChange={e => setCommercialRights(e.target.value)} aria-label="حقوق تجاری محتوا"><option>باید از کارفرما تأیید شود</option><option>حقوق تجاری و مالکیت مشخص است</option><option>استفاده تجاری ممنوع است</option></select>
          </div>
        )}
        <textarea value={evidenceText} onChange={e => setEvidenceText(e.target.value)} rows={5} placeholder={"برای هر مورد یک لینک رسمی وارد کن، هر مورد در یک خط به شکل field=https://... ؛ فیلدها: country, citizenship, kyc, phoneVerification, payout, asset, network, provider, withdrawalRoute, minimum, fee, entryCost"} aria-label="مدارک رسمی هر شرط" />
        <small>برای هر شرط لینک منبع رسمی جداگانه وارد کن. توجه: سیستم فعلاً فقط قالب HTTPS لینک را بررسی می‌کند؛ محتوای صفحه، رسمی‌بودن دامنه و اثبات ادعا را هنوز تأیید نمی‌کند.</small>
        <input value={proofUrl} onChange={e => setProofUrl(e.target.value)} type="url" required placeholder="لینک مستقیم همان سفارش یا منبع رسمی" aria-label="لینک مستقیم سفارش"/>
        <button type="submit" disabled={!enabled}>ثبت در رادار فرصت‌ها</button>
      </form>
      <div className="discovery-assessment" role="status">
        <strong>امتیاز فعلی: {assessment.score}/100 · {assessment.decision}</strong>
        <p>{assessment.reason}</p>
        <small>وضعیت شواهد: لینک‌ها ثبت شده‌اند، اما محتوای آن‌ها هنوز راستی‌آزمایی نشده است. امتیاز ۱۰۰ به معنی اثبات شرایط نیست.</small>
        <small>KYC مدرکی یا زنده‌سنجی به‌تنهایی باعث رد خودکار نمی‌شود؛ پذیرش پاسپورت ایرانی، مدرک آدرس و شرایط کشور باید با منبع رسمی بررسی شوند. رد خودکار فقط برای کشور یا تابعیت مسدود، پرداخت ناسازگار با سیاست پروژه یا هزینه ورود اجباری است. امتیاز کامل هم هرگز به معنی تأیید خودکار نیست.</small>
      </div>
    </section>
  );
}
