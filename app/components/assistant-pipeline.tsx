"use client";

import { useEffect, useRef, useState } from "react";
import ManualDeliveryLedger from "./manual-delivery-ledger";
import { extractSupportedTextAsset } from "../../supabase/functions/assistant-jobs-worker/text-asset-extractor.mjs";
import { buildKycCheckpoint } from "../../lib/kyc-checkpoint.mjs";
type PipelineResult = { ok: boolean; taskType?: string; intakeValidation?: { status: string; missingBeforeAudit: string[]; deliveryPrerequisites: string[]; rightsEvidenceReferenceRecorded: boolean; rightsEvidenceVerification: string; externalVerificationPerformed: boolean }; execution?: { generatedMedia?: { kind?: string; assetId?: string; orderId?: string; fileName?: string; mimeType?: string; sha256?: string; humanVisualReviewRequired?: boolean; externallyDelivered?: boolean } | null }; project?: { title: string }; automationPolicy?: { decision: string; autoApproved: boolean; internalTasksAllowed: boolean; internalTasks: string[]; riskLabels: string[]; externalActionsAllowed: boolean; humanApprovalRequiredFor: string[]; explanation: string }; modelExecution?: { status: string; providerConfigured: boolean; externalCalls: number; privacy?: string }; webResearch?: {
    status: string;
    sources?: Array<{ title?: string; url?: string; fetchStatus?: string; location?: string | null; evidenceField?: string }>;
    context?: string;
    independentVerificationPerformed?: boolean;
    evidenceAudit?: {
      sourceType?: string;
      requiresSpecificListing?: boolean;
      verificationStatus?: string;
      independentlyVerified?: boolean;
      fieldEvidenceFound?: number;
      fieldEvidenceMissing?: string[];
      fields?: Array<{ field: string; status: string; sourceUrl?: string | null; quote?: string | null }>;
    };
  }; stages?: Array<{ id: string; assistant: string; status: string; output: unknown; handoff: string; modelReview?: { status: string; output?: string | null; error?: string | null; verified?: boolean } | null }>; limitations?: string[] };
function safePublicSourceUrl(value: unknown): string | null {
  try {
    const url = new URL(String(value || ""));
    const sensitiveQuery = [...url.searchParams.keys()].some((key) => /^(?:access[_-]?token|api[_-]?key|auth(?:orization)?|password|passwd|secret|session(?:[_-]?id)?|signature|sig|refresh[_-]?token|token|key|credential|jwt|bearer|sid|code)$/i.test(key));
    if (url.protocol !== "https:" || url.username || url.password || sensitiveQuery) return null;
    return url.toString();
  } catch { return null; }
}

function PublicResearchEvidence({ research }: { research?: PipelineResult["webResearch"] }) {
  if (!research) return null;
  const sources = Array.isArray(research.sources) ? research.sources.slice(0, 5) : [];
  const statusLabel = research.status === "completed" ? "منابع عمومی دریافت شد" :
    research.status === "partial_results" ? "بخشی از منابع دریافت شد" :
    research.status === "partial_no_results" || research.status === "no_results" ? "منبع قابل‌استفاده پیدا نشد" :
    research.status === "synthetic_test_skipped" ? "تست مصنوعی؛ سهمیه مصرف نشد" :
    research.status === "not_configured" ? "اتصال تحقیق پیکربندی نشده" :
    research.status === "wallet_payment_required" ? "سهمیه رایگان در دسترس نیست" :
    research.status === "not_run" ? "هنوز اجرا نشده" : "تحقیق در دسترس نبود";
  const evidenceFieldLabels: Record<string, string> = {
    listing: "آگهی اصلی", citizenship: "تابعیت و کشور", kyc: "احراز هویت",
    phoneVerification: "تأیید تلفن", payout: "مسیر پرداخت", minimum: "حداقل برداشت",
    fee: "کارمزد", entryCost: "هزینه ورود", asset: "دارایی پرداخت",
    network: "شبکه", provider: "پرداخت‌یار", withdrawalRoute: "مسیر برداشت"
  };
  const evidenceAudit = research.evidenceAudit;
  const sourceTypeLabel = evidenceAudit?.sourceType === "directory_listing" ? "صفحه فهرست یا دسته‌بندی" :
    evidenceAudit?.sourceType === "individual_listing_or_detail" ? "صفحه آگهی یا جزئیات تکی" :
    evidenceAudit?.sourceType === "invalid" ? "نشانی نامعتبر" : "نامشخص";
  const evidenceStatusLabels: Record<string, string> = {
    excerpt_found_needs_human_review: "عبارت مرتبط پیدا شد؛ فقط سرنخ و نیازمند بازبینی انسانی",
    no_policy_source: "صفحه رسمی شرایط یا سیاست مرتبط پیدا نشد",
    source_not_official: "منبع خارج از دامنه رسمی رد شد",
    snippet_only: "فقط خلاصه جست‌وجو موجود است؛ متن صفحه دریافت نشده",
    fetch_failed: "دریافت صفحه ناموفق بود",
    no_relevant_excerpt: "عبارت مرتبط در صفحه رسمی پیدا نشد",
    not_provided: "مدرک مرتبط ارائه یا پیدا نشد"
  };
  return <section className="saved-opportunity" aria-label="شواهد تحقیق وب عمومی" style={{ marginTop: 12 }}>
    <strong>تحقیق وب عمومی · {statusLabel}</strong>
    <p className="opportunity-meta">{sources.length} منبع ثبت‌شده · راستی‌آزمایی مستقل: {research.independentVerificationPerformed === true ? "انجام شد" : "انجام نشده"}</p>
    {sources.length > 0 && <details>
      <summary>مشاهده منابع عمومی ({sources.length})</summary>
      <ul>{sources.map((source, index) => {
        const href = safePublicSourceUrl(source.url);
        const title = source.title || href || "منبع عمومی";
        return <li key={index}>
          {href ? <a href={href} target="_blank" rel="noreferrer">{title}</a> : <span>{title}</span>}
          <small className="opportunity-meta"> · {source.fetchStatus === "fetched" ? "متن صفحه دریافت شد" : source.fetchStatus === "fetch_failed" ? "دریافت صفحه ناموفق" : "خلاصه جست‌وجو"}{source.evidenceField ? " · مدرک مرتبط با " + (evidenceFieldLabels[source.evidenceField] || source.evidenceField) : ""}{source.location ? " · " + source.location : ""}</small>
        </li>;
      })}</ul>
    </details>}
    {evidenceAudit && <section aria-label="نتیجه ارزیابی شواهد رسمی" style={{ marginTop: 12, padding: 12, border: "1px solid var(--line, #777)", borderRadius: 10 }}>
      <strong>ارزیابی شواهد رسمی · {sourceTypeLabel}</strong>
      <p className="opportunity-meta">سرنخ‌های متنی: {Number.isFinite(evidenceAudit.fieldEvidenceFound) ? evidenceAudit.fieldEvidenceFound : 0} · وضعیت: تأیید مستقل انجام نشده · تصمیم نهایی: نیازمند بازبینی انسانی</p>
      {evidenceAudit.requiresSpecificListing && <p role="note" className="opportunity-meta">این نشانی صفحه فهرست یا دسته‌بندی است، نه آگهی تکی. برای ارزیابی نهایی باید پیوند خودِ آگهی وارد شود.</p>}
      {Array.isArray(evidenceAudit.fields) && <ul>{evidenceAudit.fields.map(field => {
        const href = safePublicSourceUrl(field.sourceUrl);
        return <li key={field.field} style={{ marginBottom: 8 }}>
          <strong>{evidenceFieldLabels[field.field] || field.field}</strong>
          <span> · {evidenceStatusLabels[field.status] || "وضعیت نامشخص"}</span>
          {href && <> · <a href={href} target="_blank" rel="noreferrer">منبع</a></>}
          {field.quote && <blockquote style={{ margin: "6px 0", paddingInlineStart: 10, borderInlineStart: "2px solid var(--line, #777)" }}>{field.quote}</blockquote>}
        </li>;
      })}</ul>}
      <p className="opportunity-meta">هیچ عبارت استخراج‌شده‌ای به‌تنهایی پذیرش کشور، KYC، روش پرداخت، حداقل برداشت یا نبود کارمزد را تأیید نمی‌کند.</p>
    </section>}
    {typeof research.context === "string" && research.context.trim().length > 0 && <details>
      <summary>متن استخراج‌شده برای بررسی انسانی</summary>
      <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 320, overflow: "auto", fontFamily: "inherit", lineHeight: 1.7 }}>{research.context}</pre>
    </details>}
    <p className="opportunity-meta">این محتوای عمومی فقط سرنخ بررسی انسانی است؛ رسمی‌بودن منبع، پذیرش کشور/تابعیت، KYC، هزینه و پرداخت به‌صورت خودکار تأیید نمی‌شود.</p>
  </section>;
}

const initial = { title: "", taskType: "task_execution", assistantMode: "full_pipeline", draftForReview: "", draftForDelivery: "", qualityReview: "", draftForAudit: "", paymentEvidence: "", customerAcceptanceEvidence: "", sourceUrl: "", countryCheck: "", citizenshipAcceptance: "", payout: "", payoutProvider: "", withdrawalRoute: "", deposit: "", paymentAsset: "", network: "", minimum: "", fee: "", kyc: "", evidenceText: "", contentType: "text", repoContext: "", targetLanguage: "", researchLocation: "", researchLanguage: "", surveyQuestions: "", respondentFacts: "", surveyAiAllowed: false, platform: "", product: "", audience: "", message: "", specifications: "", existingAssets: "", orderId: "", assetIdsText: "", rights: "unknown", rightsEvidenceReference: "", budget: "0", currency: "", expectedAmount: "", humanVerifiedEligibility: false, userAcceptedOrder: false, checkpointActionType: "", checkpointTitle: "", checkpointDescription: "", checkpointProviderUrl: "", checkpointEvidenceUrl: "", checkpointPlatform: "" };
const labels: Record<string, string> = { opportunity_triage: "بررسی فرصت", creative_production: "برنامه تولید", quality_review: "کنترل کیفیت", delivery_preparation: "آماده‌سازی تحویل", earnings_audit: "حسابرسی درآمد" };
const assistantTasks = [
  { id: "opportunity_triage", title: "۱. دریافت و دسته‌بندی تسک / بررسی فرصت", description: "دریافت بریف و کنترل ورودی‌ها؛ در مسیر فرصت، ارزیابی شرایط پلتفرم و ریسک‌ها." },
  { id: "creative_production", title: "۲. برنامه‌ریزی تولید محتوا", description: "تبدیل سفارش به مراحل تولید و تعیین فایل‌ها و مشخصات لازم." },
  { id: "quality_review", title: "۳. کنترل کیفیت و حقوق محتوا", description: "بررسی معیارهای پذیرش، کیفیت خروجی و مدارک مالکیت یا مجوز." },
  { id: "delivery_preparation", title: "۴. آماده‌سازی بسته تحویل", description: "فهرست‌کردن فایل‌های نهایی، قالب‌ها و موارد ناقص پیش از تحویل." },
  { id: "earnings_audit", title: "۵. حسابرسی درآمد و پرداخت", description: "ثبت مبلغ و ارز مورد انتظار، کارمزدها و شواهد دریافت وجه." }
];

function prioritizeConsentRuns(runs: any[]) {
  return [...runs].sort((a, b) => Number(b.canEnableModelConsent === true) - Number(a.canEnableModelConsent === true));
}

function PrivateMediaReview({ orderId, assetId, fileName, kind }: { orderId: string; assetId: string; fileName?: string; kind: string }) {
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setMediaUrl(null);
    setError("");
    fetch("/api/production-orders/" + encodeURIComponent(orderId) + "/assets", {
      cache: "no-store", signal: controller.signal
    })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data?.ok !== true || !Array.isArray(data.assets)) throw new Error("فایل خصوصی برای بازبینی در دسترس نیست.");
        const asset = data.assets.find((item: any) =>
          item.id === assetId &&
          ["image/png", "image/jpeg", "image/webp"].includes(item.mime_type) &&
          typeof item.signedUrl === "string"
        );
        if (!asset) throw new Error("فایل این تسک در سفارش پیدا نشد.");
        setMediaUrl(asset.signedUrl);
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "پیش‌نمایش فایل بارگذاری نشد.");
      });
    return () => controller.abort();
  }, [orderId, assetId]);
  return <div style={{ marginTop: 10 }}>
    <strong>{kind === "design" ? "پیش‌نمایش طراحی خصوصی" : "پیش‌نمایش تصویر خصوصی"}</strong>
    {mediaUrl && <>
      <img src={mediaUrl} alt={fileName || "Private task output"} style={{ display: "block", width: "100%", maxWidth: 640, maxHeight: 420, objectFit: "contain", borderRadius: 10, background: "#171326", marginTop: 8 }} />
      <a href={mediaUrl} target="_blank" rel="noreferrer">باز کردن فایل خصوصی</a>
    </>}
    {error && <p className="opportunity-meta" role="status">{error}</p>}
    <p className="opportunity-meta">پیش از تأیید، تصویر را از نظر کیفیت، تطابق با بریف و حقوق استفاده بررسی کن. تأیید فقط مجوز تحویل دستی است.</p>
  </div>;
}

function VerifiedTextPreview({ runId, onVerifiedChange }: { runId: string; onVerifiedChange: (artifactSha256: string | null) => void }) {
  const [content, setContent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadVerifiedPreview() {
    if (busy) return;
    setBusy(true);
    setError("");
    onVerifiedChange(null);
    try {
      const response = await fetch(`/api/assistants/jobs/${encodeURIComponent(runId)}/deliverable?preview=1`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok !== true || typeof data?.content !== "string" || typeof data?.artifactSha256 !== "string") {
        throw new Error(data?.error || "پیش‌نمایش فایل خصوصی تأیید نشد.");
      }
      setContent(data.content);
      onVerifiedChange(data.artifactSha256);
    } catch (reason) {
      onVerifiedChange(null);
      setError(reason instanceof Error ? reason.message : "پیش‌نمایش فایل خصوصی بارگذاری نشد.");
    } finally {
      setBusy(false);
    }
  }

  return <div style={{ marginTop: 10, padding: 12, border: "1px solid var(--line, #777)", borderRadius: 10 }}>
    <button type="button" onClick={loadVerifiedPreview} disabled={busy}>
      {busy ? "در حال بررسی فایل خصوصی..." : content === null ? "نمایش پیش‌نویس تأییدشده از فضای خصوصی" : "بازخوانی نسخه تأییدشده"}
    </button>
    {content !== null && <details open style={{ marginTop: 10 }}>
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>متن کامل خروجی برای بازبینی</summary>
      <pre aria-label="متن کامل خروجی تأییدشده" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 420, overflow: "auto", marginTop: 10, fontFamily: "inherit", lineHeight: 1.8 }}>{content}</pre>
    </details>}
    {error && <p className="opportunity-meta" role="status">{error}</p>}
    <p className="opportunity-meta">متن فقط پس از تطبیق فایل خصوصی با SHA-256 نمایش داده می‌شود. تأیید انسانی و تحویل دستی همچنان جداگانه هستند.</p>
  </div>;
}
export default function AssistantPipeline() {
  const [form, setForm] = useState(initial);
  const [sourceAttachmentText, setSourceAttachmentText] = useState("");
  const [availableAssets, setAvailableAssets] = useState<Array<{id:string;file_name:string;mime_type:string;file_size_bytes:number}>>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("creativeops-assistant-form-draft-v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          const restored = { ...initial, ...parsed };
          if (["opportunity", "client_opportunity", "platform_review"].includes(restored.taskType)) { restored.taskType = "task_execution"; restored.contentType = "text"; }
          setForm(restored);
        }
      }
    } catch { /* ignore an invalid saved draft */ }
    setDraftLoaded(true);
  }, []);
  useEffect(() => {
    if (!draftLoaded) return;
    try { localStorage.setItem("creativeops-assistant-form-draft-v1", JSON.stringify({ ...form, orderId: "", assetIdsText: "" })); }
    catch { /* browser storage may be unavailable or full */ }
  }, [form, draftLoaded]);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [runHistory, setRunHistory] = useState<any[]>([]);
  const [historyRefreshing, setHistoryRefreshing] = useState(false);
  const [consentBusyRun, setConsentBusyRun] = useState<string | null>(null);
  const [reviewBusyRun, setReviewBusyRun] = useState<string | null>(null);
  const [verifiedTextPreviews, setVerifiedTextPreviews] = useState<Record<string, string>>({});
  const consentLock = useRef(false);
  const submitLock = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [aiConsent, setAiConsent] = useState(false);
  const [freeWebResearchConsent, setFreeWebResearchConsent] = useState(false);
  const [kycEligibilityReviewed, setKycEligibilityReviewed] = useState(false);
  const [kycCheckpointNotice, setKycCheckpointNotice] = useState("");
  const [mediaGenerationApproved, setMediaGenerationApproved] = useState(false);
  const [mediaBudgetApproved, setMediaBudgetApproved] = useState(false);
  const [browserAutomationApproved, setBrowserAutomationApproved] = useState(false);
  const [meteredBrowserUsageApproved, setMeteredBrowserUsageApproved] = useState(false);
  const [browserBudgetApproved, setBrowserBudgetApproved] = useState(false);
  const [browserProfileUseApproved, setBrowserProfileUseApproved] = useState(false);
  const [aiAdvice, setAiAdvice] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<"checking" | "ready" | "disabled" | "login_required" | "error">("checking");
  const [opportunityTriageTestEnabled, setOpportunityTriageTestEnabled] = useState(false);
  const [assistantConsents, setAssistantConsents] = useState<Record<string, boolean>>({});
  const [consentLoading, setConsentLoading] = useState(true);
  const [consentSaving, setConsentSaving] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/assistants/consents", { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "خواندن رضایت‌ها انجام نشد.");
        if (!active) return;
        const next: Record<string, boolean> = {};
        for (const row of Array.isArray(data.consents) ? data.consents : []) {
          if (typeof row.assistant_id === "string") next[row.assistant_id] = row.granted === true;
        }
        setAssistantConsents(next);
      })
      .catch(error => { if (active) setNotice(error instanceof Error ? error.message : "وضعیت رضایت‌ها قابل دریافت نیست."); })
      .finally(() => { if (active) setConsentLoading(false); });
    return () => { active = false; };
  }, []);
  async function updateAssistantConsent(assistantId: string, granted: boolean) {
    if (consentSaving) return;
    setConsentSaving(assistantId);
    try {
      const response = await fetch("/api/assistants/consents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assistantId, granted })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) throw new Error(data.error || "ذخیره رضایت انجام نشد.");
      setAssistantConsents(current => ({ ...current, [assistantId]: granted }));
      setNotice(granted ? "رضایت همین دستیار در حساب ابری ذخیره شد." : "رضایت همین دستیار لغو و در حساب ابری ثبت شد.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ذخیره رضایت انجام نشد.");
    } finally {
      setConsentSaving(null);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/assistants/status", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) setAiStatus("login_required");
        else if (!response.ok) setAiStatus("error");
        else { setAiStatus(data.enabled === true ? "ready" : "disabled"); setOpportunityTriageTestEnabled(data.opportunityTriageTestMode === true); }
      })
      .catch(() => { if (!controller.signal.aborted) setAiStatus("error"); });
    return () => controller.abort();
  }, []);
  async function refreshHistoryNow() {
    setHistoryRefreshing(true);
    try {
      const response = await fetch("/api/assistants/run", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data.runs)) throw new Error(data.error || "خواندن وضعیت تازه از صف ابری انجام نشد.");
      const nextRuns = prioritizeConsentRuns(data.runs).slice(0, 50);
      setRunHistory(nextRuns);
      const completed = data.runs.find((item: any) => item.status === "review_required" && item.result?.ok === true);
      if (completed) setResult(completed.result as PipelineResult);
      setNotice("وضعیت از صف ابری تازه‌خوانی شد.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تازه‌خوانی وضعیت صف انجام نشد.");
    } finally {
      setHistoryRefreshing(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      try {
        const response = await fetch("/api/assistants/run", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (!active || !Array.isArray(data.runs)) return;
        setRunHistory(prioritizeConsentRuns(data.runs).slice(0, 50));
        const safeRuns = data.runs.map((run: any) => { const safeRun = { ...run }; delete safeRun.browserPreviewUrl; return safeRun; });
        try { localStorage.setItem("creativeops-assistant-runs-v1", JSON.stringify(safeRuns.slice(0, 50))); } catch { /* storage is optional */ }
        const completed = data.runs.find((item:any) => item.status === "review_required" && item.result?.ok === true);
        if (completed) {
          setResult(completed.result as PipelineResult);
          try { localStorage.setItem("creativeops-last-assistant-pipeline-v1", JSON.stringify(completed.result)); } catch { /* storage is optional */ }
        }
      } catch { /* retain the last server-confirmed history and retry */ }
    }
    void loadHistory();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadHistory();
    };
    const timer = window.setInterval(loadHistory, 5000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, []);

  const eligibilityFields = new Set<keyof typeof initial>(["taskType","title","sourceUrl","countryCheck","citizenshipAcceptance","payout","payoutProvider","withdrawalRoute","deposit","paymentAsset","network","minimum","fee","kyc","evidenceText","platform"]);
  const orderFields = new Set<keyof typeof initial>(["product","audience","message","specifications","existingAssets","rights","rightsEvidenceReference","budget","currency","expectedAmount"]);
  const update = (key: keyof typeof initial, value: string | boolean) => {
    setForm((current) => ({ ...current, [key]: value,
      ...(eligibilityFields.has(key) ? { humanVerifiedEligibility: false, userAcceptedOrder: false } : {}),
      ...(!eligibilityFields.has(key) && orderFields.has(key) ? { userAcceptedOrder: false } : {})
    }));
    if (["kyc","checkpointProviderUrl","checkpointEvidenceUrl","platform","checkpointPlatform"].includes(String(key))) setKycEligibilityReviewed(false);
    setAiConsent(false); setFreeWebResearchConsent(false); setMediaGenerationApproved(false); setMediaBudgetApproved(false); setBrowserAutomationApproved(false); setMeteredBrowserUsageApproved(false); setBrowserBudgetApproved(false);
  };
  async function importTaskTextAttachment(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setAiConsent(false);
    setMediaGenerationApproved(false);
    setMediaBudgetApproved(false);
    if (file.size < 1 || file.size > 1024 * 1024) {
      setSourceAttachmentText("");
      setAiConsent(false);
      setNotice("حجم فایل متنی باید حداکثر ۱ مگابایت باشد.");
      event.target.value = "";
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extracted = extractSupportedTextAsset({ fileName: file.name, mimeType: file.type || "application/octet-stream", bytes });
      if (!extracted.ok || typeof extracted.text !== "string" || extracted.text.length > 7000) {
        setSourceAttachmentText("");
        setAiConsent(false);
        setNotice(extracted.ok ? "متن فایل بیش از حد مجاز ۷۰۰۰ نویسه است." : "فایل قابل پردازش نیست: " + extracted.reason);
        event.target.value = "";
        return;
      }
      setSourceAttachmentText(extracted.text);
      setAiConsent(false);
      setNotice("متن فایل با بررسی UTF-8 و نوع فایل وارد شد. برای ارسال به مدل خارجی رضایت جداگانه لازم است.");
    } catch {
      setNotice("خواندن فایل متنی انجام نشد.");
    }
    event.target.value = "";
  }
  function downloadTaskDraft() {
    const draft = result?.stages?.find(stage => stage.id === "creative_production")?.output as { content?: unknown } | undefined;
    if (typeof draft?.content !== "string") return;
    const blob = new Blob([draft.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const safeName = (result?.project?.title || "task-draft").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "task-draft";
    anchor.href = url;
    anchor.download = safeName + ".md";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setNotice("پیش‌نویس متنی با فرمت Markdown ذخیره شد؛ هنوز فایل DOCX/PDF یا تحویل نهایی نیست.");
  }

  async function reviewDeliverable(runId: string, decision: "approved_for_manual_delivery" | "revision_requested") {
    if (reviewBusyRun) return;
    setReviewBusyRun(runId);
    setNotice("در حال ثبت تصمیم بازبینی خروجی...");
    try {
      const response = await fetch(`/api/assistants/jobs/${encodeURIComponent(runId)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok !== true) throw new Error(data?.error || "ثبت بازبینی انجام نشد.");
      setNotice(data.message || "تصمیم بازبینی ثبت شد.");
      const historyResponse = await fetch("/api/assistants/run", { cache: "no-store" });
      if (historyResponse.ok) {
        const historyData = await historyResponse.json();
        if (Array.isArray(historyData.runs)) setRunHistory(prioritizeConsentRuns(historyData.runs).slice(0, 50));
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ثبت بازبینی انجام نشد.");
    } finally {
      setReviewBusyRun(null);
    }
  }

  async function requestAiAdvice() {
    if (!aiConsent) {
      setNotice("برای ارسال بریف به سرویس خارجی، ابتدا رضایت صریح را فعال کن.");
      return;
    }
    setAiBusy(true);
    setAiAdvice("");
    try {
      const response = await fetch("/api/assistants/advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowExternalProcessing: true,
          brief: {
            title: form.title,
            contentType: form.contentType,
            platform: form.platform,
            product: form.product,
            audience: form.audience,
            message: form.message,
            specifications: form.specifications
          }
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "دریافت پیشنهاد هوش مصنوعی انجام نشد.");
      setAiAdvice(String(data.advice || ""));
      setNotice("پیشنهاد هوش مصنوعی دریافت شد؛ این خروجی فقط مشورتی است و تأیید نهایی نیست.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ارتباط با دستیار برقرار نشد.");
    } finally {
      setAiBusy(false);
    }
  }

  async function authorizeVisibleConsentRuns() {
    if (consentLock.current) return;
    const runIds = runHistory.filter(item => item.canEnableModelConsent === true && item.payload?.taskType === "task_execution" && item.result?.taskType === "task_execution").slice(0, 50).map(item => item.id);
    if (runIds.length === 0) return;
    consentLock.current = true;
    setConsentBusyRun("batch");
    setNotice(`در حال ثبت رضایت برای ${runIds.length} کار انتخاب‌شده...`);
    try {
      const response = await fetch("/api/assistants/run", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runIds, confirmExternalProcessingBatch: true })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok !== true) throw new Error(data?.error || "ثبت رضایت دسته‌ای انجام نشد.");
      setNotice(`رضایت برای ${data.authorized} کار ثبت شد؛ ${data.skipped || 0} مورد به‌دلیل تغییر وضعیت یا عدم احراز شرایط رد شد. پردازش ممکن است از اعتبار API مصرف کند.`);
      const historyResponse = await fetch("/api/assistants/run", { cache: "no-store" });
      if (historyResponse.ok) {
        const historyData = await historyResponse.json();
        if (Array.isArray(historyData.runs)) setRunHistory(prioritizeConsentRuns(historyData.runs).slice(0, 50));
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ثبت رضایت دسته‌ای انجام نشد.");
    } finally {
      consentLock.current = false;
      setConsentBusyRun(null);
    }
  }

  async function authorizeExistingRun(runId: string) {
    if (consentLock.current) return;
    consentLock.current = true;
    setConsentBusyRun(runId);
    setNotice("در حال ثبت رضایت فقط برای همین کار...");
    try {
      const response = await fetch("/api/assistants/run", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId, confirmExternalProcessing: true })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok !== true) throw new Error(data?.error || "ثبت رضایت انجام نشد.");
      setNotice("رضایت فقط برای همین کار ثبت شد؛ هیچ کار دیگری انتخاب یا تأیید نشد.");
      const historyResponse = await fetch("/api/assistants/run", { cache: "no-store" });
      if (historyResponse.ok) {
        const historyData = await historyResponse.json();
        if (Array.isArray(historyData.runs)) setRunHistory(prioritizeConsentRuns(historyData.runs).slice(0, 50));
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ثبت رضایت برای کار موجود انجام نشد.");
    } finally {
      consentLock.current = false;
      setConsentBusyRun(null);
    }
  }

  async function loadOrderAssets() {
    const orderId = form.orderId.trim();
    if (!orderId) { setNotice("ابتدا شناسه سفارش تولید را وارد کن."); return; }
    setAssetsLoading(true);
    try {
      const response = await fetch(`/api/production-orders/${encodeURIComponent(orderId)}/assets?metadataOnly=true`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok !== true || !Array.isArray(data.assets)) throw new Error(data?.error || "خواندن فایل‌های سفارش انجام نشد.");
      setAvailableAssets(data.assets.map((asset:any) => ({
        id: String(asset.id || ""),
        file_name: String(asset.file_name || "file"),
        mime_type: String(asset.mime_type || ""),
        file_size_bytes: Number(asset.file_size_bytes || 0)
      })).filter((asset:any) => asset.id));
      setNotice(data.assets.length ? "فایل‌های متعلق به این سفارش بارگذاری شدند." : "برای این سفارش فایلی ثبت نشده است.");
    } catch (error) {
      setAvailableAssets([]);
      setNotice(error instanceof Error ? error.message : "خواندن فایل‌ها انجام نشد.");
    } finally { setAssetsLoading(false); }
  }

  function toggleOrderAsset(assetId: string, checked: boolean) {
    const selected = new Set(form.assetIdsText.split(/[\s,;]+/).filter(Boolean));
    if (checked) {
      if (selected.size >= 10) { setNotice("حداکثر ۱۰ فایل را می‌توان پیوست کرد."); return; }
      selected.add(assetId);
    } else selected.delete(assetId);
    update("assetIdsText", [...selected].join(","));
  }

  function prepareKycCheckpoint() {
    const result = buildKycCheckpoint({ requirement: form.kyc, providerUrl: form.checkpointProviderUrl, evidenceUrl: form.checkpointEvidenceUrl, platform: form.checkpointPlatform || form.platform, eligibilityReviewed: kycEligibilityReviewed });
    if (!result.ok || !result.checkpoint) { setKycCheckpointNotice(result.error || "شرایط KYC قابل تبدیل به مرحله انسانی نیست."); return; }
    setForm(current => ({ ...current, checkpointActionType: result.checkpoint.actionType, checkpointTitle: result.checkpoint.title, checkpointDescription: result.checkpoint.description, checkpointProviderUrl: result.checkpoint.providerUrl, checkpointPlatform: result.checkpoint.platform }));
    setKycCheckpointNotice("مرحله KYC آماده شد؛ با ثبت تسک، دستیار قبل از ادامه منتظر اقدام تو می‌ماند.");
  }
  async function run(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.taskType === "task_execution" && form.contentType === "research") {
      const researchCountries = form.researchLocation.split(/[,;\s]+/).filter(Boolean);
      const researchLanguage = form.researchLanguage.trim();
      if (researchCountries.length > 5 || researchCountries.some(code => !/^[A-Za-z]{2}$/.test(code)) ||
          (researchLanguage && !/^[A-Za-z]{2}$/.test(researchLanguage))) {
        setNotice("زبان باید کد دوحرفی باشد و کشورها حداکثر پنج کد دوحرفی جداشده با کاما باشند.");
        return;
      }
      if (!researchCountries.length && !researchLanguage) {
        setNotice("برای تحقیق، حداقل کد دوحرفی زبان نتایج یا کشور هدف را وارد کن؛ جست‌وجوی پیش‌فرض آمریکا/انگلیسی اجرا نمی‌شود.");
        return;
      }
    }
    if (form.taskType === "task_execution" && form.contentType === "browser_task") {
      setNotice("مرورگر TinyFish طبق سیاست رایگان پروژه غیرفعال است؛ این درخواست ثبت یا اجرا نمی‌شود.");
      return;
    }
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setNotice("در حال ثبت درخواست در صف پایدار...");
    setResult(null);
    const id = crypto.randomUUID();
    try {
      const response = await fetch("/api/assistants/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, orderId: form.orderId, assetIds: form.taskType === "task_execution" ? form.assetIdsText.split(/[\s,;]+/).filter(Boolean).slice(0, 10) : [], id, brief: form.message, sourceText: form.taskType === "task_execution" ? sourceAttachmentText : "", allowExternalProcessing: form.contentType === "browser_task" ? false : aiConsent, allowFreeWebResearch: form.taskType === "opportunity" && opportunityTriageTestEnabled && freeWebResearchConsent, mediaGenerationApproved, browserAutomationApproved, meteredBrowserUsageApproved, browserProfileUseApproved, budgetApproved: form.contentType === "browser_task" ? browserBudgetApproved : mediaBudgetApproved, opportunityTriageTestMode: form.taskType === "opportunity" && opportunityTriageTestEnabled, humanCheckpoint: form.taskType === "task_execution" && form.checkpointActionType ? { actionType: form.checkpointActionType, title: form.checkpointTitle, description: form.checkpointDescription, providerUrl: form.checkpointProviderUrl, platform: form.checkpointPlatform || form.platform, eligibilityReviewed: kycEligibilityReviewed, eligibilityEvidenceUrl: form.checkpointEvidenceUrl } : undefined })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.ok !== true || !data?.runId) throw new Error(data?.error || "ثبت درخواست در صف انجام نشد.");
      const queued = { id: data.runId, title: form.title, status: "queued", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      setRunHistory(current => prioritizeConsentRuns([queued, ...current.filter(item => item.id !== queued.id)]).slice(0, 50));
      setSourceAttachmentText("");
      setForm(current => ({ ...current, orderId: "", assetIdsText: "", checkpointActionType: "", checkpointTitle: "", checkpointDescription: "", checkpointProviderUrl: "", checkpointEvidenceUrl: "", checkpointPlatform: "" })); setKycEligibilityReviewed(false); setKycCheckpointNotice("");
      setAvailableAssets([]);
      setNotice("درخواست در صف پایدار ثبت شد. پردازشگر ابری آن را اجرا می‌کند؛ حتی با بستن این صفحه، کار در صف باقی می‌ماند.");
      const historyResponse = await fetch("/api/assistants/run", { cache: "no-store" });
      if (historyResponse.ok) {
        const historyData = await historyResponse.json();
        if (Array.isArray(historyData.runs)) {
          const recent = historyData.runs.slice(0, 50);
          localStorage.setItem("creativeops-assistant-runs-v1", JSON.stringify(recent));
          setRunHistory(prioritizeConsentRuns(recent).slice(0, 50));
        }
      }
      window.dispatchEvent(new Event("creativeops-workspace-changed"));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ارتباط با زنجیره دستیار برقرار نشد.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
      setAiConsent(false);
      setFreeWebResearchConsent(false);
      setMediaGenerationApproved(false);
      setMediaBudgetApproved(false);
      setBrowserAutomationApproved(false);
      setMeteredBrowserUsageApproved(false);
      setBrowserBudgetApproved(false);
      setBrowserProfileUseApproved(false);
    }
  }
  return <section className="panel" id="assistant-pipeline">
    <div className="panel-head"><div><span className="eyebrow">CONNECTED ASSISTANT PIPELINE</span><h2>صف پایدار اجرای پنج دستیار</h2></div><span className="free-tag">اجرای قواعدمحور · سرویس خارجی فقط با تأیید هزینه</span></div>
    <div className="panel" style={{marginTop:14}}>
      <strong>رضایت‌های مستقل برای اجرای پنج دستیار</strong>
      <p className="hub-intro">هر دستیار رضایت جداگانه دارد. وضعیت هر انتخاب در حساب کاربری ذخیره می‌شود و پس از ورود در دستگاه دیگر نیز بازیابی خواهد شد. این رضایت‌ها فقط اجازه اجرای دستیارهای داخلی را می‌دهند و به‌معنای اجازه ارسال اطلاعات به Gemini یا سرویس خارجی نیستند.</p>
      <p className="opportunity-meta" role="status">{consentLoading ? "در حال بازیابی رضایت‌های ذخیره‌شده..." : `${assistantTasks.filter(task => assistantConsents[task.id] === true).length} از ۵ دستیار مجوز اجرا دارند.`}</p>
      <div style={{display:"grid",gap:10}}>
        {assistantTasks.map(task=><label key={task.id} style={{display:"flex",gap:12,alignItems:"flex-start",padding:12,border:"1px solid var(--line, #777)",borderRadius:10}}>
          <input type="checkbox" style={{width:24,height:24,minWidth:24,marginTop:2}} checked={assistantConsents[task.id] === true} disabled={consentLoading || consentSaving !== null} onChange={event=>updateAssistantConsent(task.id,event.target.checked)} />
          <span><strong>{task.title}</strong><br/><span>{task.description}</span><br/><small>{assistantConsents[task.id] === true ? "رضایت ثبت‌شده در حساب" : "هنوز تأیید نشده"}</small></span>
        </label>)}
      </div>
    </div>
    <p className="hub-intro">اطلاعات فرم هنگام تایپ به‌صورت خودکار در همین مرورگر ذخیره می‌شود؛ با رفتن به چت یا برگشتن به صفحه، پیش‌نویس باقی می‌ماند. پس از ثبت موفق درخواست، پیش‌نویس پاک می‌شود. یک‌بار اطلاعات پروژه را وارد کن. درخواست در صف پایدار ابری ذخیره می‌شود و پردازشگر زمان‌بندی‌شده پنج مرحله دستیار را اجرا می‌کند. پنج مرحله قواعدمحور همیشه فعال‌اند. پس از پیکربندی امن کلید مدل در Secrets سرور، هر دستیار یک تحلیل کمکی جداگانه دریافت می‌کند؛ این تحلیل‌ها جای بررسی مستند و تأیید انسانی را نمی‌گیرند. بستن صفحه کار را از صف حذف نمی‌کند؛ نتیجه در حساب و دستگاه‌های دیگر هم قابل مشاهده است.</p>
    <form className="opportunity-form" onSubmit={run}>
      <strong>۱. نوع گردش‌کار</strong>
      {opportunityTriageTestEnabled && <p role="status">حالت آزمایشی غربالگری دستی فعال است؛ فرصت‌یابی خودکار، ثبت‌نام، ارسال، تحویل و پرداخت غیرفعال‌اند. تحقیق وب عمومی فقط با رضایت جداگانه همین کار و سهمیه رایگان انجام می‌شود.</p> }
      <select value={form.taskType} onChange={e=>{update("taskType" as keyof typeof initial,e.target.value);if(e.target.value==="opportunity"){setAiConsent(false);setFreeWebResearchConsent(false);}}} aria-label="نوع گردش‌کار"><option value="opportunity" disabled={!opportunityTriageTestEnabled}>بررسی آزمایشی دستی فرصت · بدون اقدام عملیاتی</option><option value="project_ops">کار اجرایی توسعه و مدیریت پروژه</option><option value="task_execution">اجرای عمومی تسک‌ها</option></select>
      {form.taskType === "task_execution" && <><strong>حالت اجرای دستیار</strong><select value={form.assistantMode} onChange={e=>update("assistantMode",e.target.value)} aria-label="حالت اجرای دستیار"><option value="full_pipeline">گردش‌کار کامل پنج دستیار</option><option value="creative_producer">فقط دستیار دوم · Creative Producer</option><option value="quality_reviewer">فقط دستیار سوم · Quality Reviewer</option><option value="delivery_preparation">فقط دستیار چهارم · Delivery Assistant</option><option value="earnings_audit">فقط دستیار پنجم · Earnings Auditor</option></select><p className="opportunity-meta">{form.assistantMode === "creative_producer" ? "فقط پیش‌نویس تولید می‌شود؛ کنترل کیفیت، تحویل و پرداخت در مراحل جداگانه انجام می‌شوند." : form.assistantMode === "quality_reviewer" ? "فقط پیش‌نویس ارائه‌شده بررسی و اصلاح می‌شود؛ هیچ تحویل یا انتشار خودکاری انجام نمی‌شود." : form.assistantMode === "delivery_preparation" ? "مانیفست و پیام تحویل آماده می‌شود؛ هیچ فایل یا پیامی ارسال نمی‌شود." : form.assistantMode === "earnings_audit" ? "مدارک و وضعیت پرداخت ممیزی می‌شود؛ پرداخت تأیید یا درآمد ثبت نمی‌شود." : "گردش‌کار کامل پنج‌دستیار اجرا می‌شود."}</p></>}
      <strong>{form.taskType === "project_ops" ? "۲. مشخصات کار اجرایی" : form.taskType === "task_execution" ? "۲. مشخصات تسک" : "۲. مشخصات پروژه و فرصت"}</strong>
      <input required value={form.title} onChange={e=>update("title",e.target.value)} placeholder="عنوان پروژه" aria-label="عنوان پروژه"/>
      {form.taskType === "opportunity" && <>
      <input value={form.sourceUrl} onChange={e=>update("sourceUrl",e.target.value)} placeholder="لینک فرصت با HTTPS" aria-label="لینک فرصت"/>
      <select value={form.countryCheck} onChange={e=>update("countryCheck",e.target.value)} aria-label="پذیرش کشور محل اقامت"><option value="">هنوز بررسی نشده</option><option value="مجاز بودن کشور تأیید شده">کشور محل اقامت طبق منبع رسمی مجاز است</option><option value="کشور مسدود است">کشور محل اقامت صراحتاً مسدود است</option></select>
      <select value={form.citizenshipAcceptance} onChange={e=>update("citizenshipAcceptance",e.target.value)} aria-label="پذیرش تابعیت ایرانی"><option value="">هنوز بررسی نشده</option><option value="تابعیت ایرانی پذیرفته می‌شود">تابعیت ایرانی طبق منبع رسمی پذیرفته می‌شود</option><option value="تابعیت ایرانی پذیرفته نمی‌شود">تابعیت ایرانی صراحتاً پذیرفته نمی‌شود</option></select>
      <input value={form.payout} onChange={e=>update("payout",e.target.value)} placeholder="روش پرداخت: رمزارز، PayPal، انتقال بانکی و غیره" aria-label="روش پرداخت"/>
      <input value={form.payoutProvider} onChange={e=>update("payoutProvider",e.target.value)} placeholder="ارائه‌دهنده پرداخت، در صورت وجود" aria-label="ارائه‌دهنده پرداخت"/>
      <input value={form.withdrawalRoute} onChange={e=>update("withdrawalRoute",e.target.value)} placeholder="مسیر برداشت و دریافت در کشور محل اقامت" aria-label="مسیر برداشت"/>
      <input value={form.deposit} onChange={e=>update("deposit",e.target.value)} placeholder="هزینه ورود، سپرده یا خرید اجباری" aria-label="هزینه ورود"/>
      <input value={form.paymentAsset} onChange={e=>update("paymentAsset",e.target.value)} placeholder="ارز پرداخت" aria-label="ارز پرداخت"/>
      <input value={form.network} onChange={e=>update("network",e.target.value)} placeholder="شبکه پرداخت" aria-label="شبکه"/>
      <input value={form.minimum} onChange={e=>update("minimum",e.target.value)} placeholder="حداقل برداشت" aria-label="حداقل برداشت"/>
      <input value={form.fee} onChange={e=>update("fee",e.target.value)} placeholder="کارمزد" aria-label="کارمزد"/>
      <input value={form.kyc} onChange={e=>update("kyc",e.target.value)} placeholder="شرایط KYC" aria-label="KYC"/>
      <textarea rows={3} value={form.evidenceText} onChange={e=>update("evidenceText",e.target.value)} placeholder={"مدارک رسمی، هر خط به شکل field=https://...\nفیلدها: country, citizenship, sanctions, kyc, phoneVerification, payout, asset/network یا provider/withdrawalRoute, minimum, fee, entryCost"} aria-label="مدارک رسمی"/>
      <div style={{display:"grid",gap:10,padding:12,border:"1px solid var(--line, #777)",borderRadius:12}}>
        <strong>دو تأیید جداگانه پیش از ورود به مراحل بعدی</strong>
        <p className="opportunity-meta">این چک‌باکس‌ها فقط اعلام انسانی تو هستند، نه راستی‌آزمایی مستقل سیستم. اگر حتی یک شرط یا منبع رسمی نامشخص است، اولی را فعال نکن.</p>
        <label style={{display:"flex",gap:10,alignItems:"flex-start"}}>
          <input type="checkbox" checked={form.humanVerifiedEligibility} onChange={e=>update("humanVerifiedEligibility",e.target.checked)} />
          <span>محتوای منابع رسمی مربوط به کشور محل اقامت، پذیرش پاسپورت ایرانی، تحریم‌ها، KYC، تلفن، پرداخت، کارمزد و نبود هزینه اجباری را شخصاً بررسی کرده‌ام.</span>
        </label>
        <label style={{display:"flex",gap:10,alignItems:"flex-start"}}>
          <input type="checkbox" checked={form.userAcceptedOrder} disabled={!form.humanVerifiedEligibility} onChange={e=>update("userAcceptedOrder",e.target.checked)} />
          <span>این سفارش مشخص را می‌پذیرم و اجازه می‌دهم برنامه‌ریزی تولید و مراحل بعدی آغاز شوند.</span>
        </label>
      </div>
      </>}
      {/* Worker v66 supports text-only video/audio preproduction; actual media files still require a separate provider. */}
      <strong>{form.taskType === "project_ops" ? "۳. محدودیت‌ها و اطلاعات تکمیلی (اختیاری)" : form.taskType === "task_execution" ? "۳. نوع و شرح تسک" : "۲. بریف تولید محتوا"}</strong>
      <select value={form.contentType} onChange={e=>update("contentType",e.target.value)} aria-label="نوع تسک">{form.taskType === "task_execution" ? <><option value="image">تولید تصویر</option><option value="video">طرح تولید ویدئو (متنی)</option><option value="audio">طرح تولید صدا و موسیقی (متنی)</option><option value="text">مقاله و متن</option><option value="translation">ترجمه</option><option value="transcription" disabled>تبدیل صوت و ویدئو به متن · هنوز آماده نیست</option><option value="research">تحقیق</option><option value="survey">طراحی پرسشنامه (نه تکمیل نظرسنجی‌های ثالث)</option><option value="survey_response">پیش‌نویس پاسخ نظرسنجی (اطلاعات غیرحساس)</option><option value="data_labeling">برچسب‌گذاری داده</option><option value="document">ساخت سند متنی Markdown</option><option value="design">طراحی گرافیک (خروجی تصویر خصوصی)</option><option value="software_qa" disabled>تست وب‌سایت، اپ و بازی · هنوز آماده نیست</option><option value="browser_task" disabled>مرورگر TinyFish · غیرفعال طبق سیاست بدون هزینه</option><option value="coding">پیش‌نویس کد (بدون اعمال خودکار به مخزن)</option></> : <><option value="image">تصویر</option><option value="video">ویدئو</option><option value="audio">صوت</option><option value="text">متن</option></>}</select>
      {form.taskType === "task_execution" && ["video", "audio"].includes(form.contentType) && <small>این مسیر پیش‌نویس متنیِ سناریو، استوری‌بورد یا طرح تولید را آماده می‌کند؛ فایل ویدئو یا صوت واقعی ساخته نمی‌شود.</small>}
      <input value={form.platform} onChange={e=>update("platform",e.target.value)} placeholder={form.taskType === "task_execution" ? "نشانی یا پلتفرم هدف، برای تست و مرورگر" : "پلتفرم مقصد"} aria-label="پلتفرم مقصد" required={form.taskType === "opportunity" || (form.taskType === "task_execution" && form.contentType === "software_qa")}/>
      <input value={form.product} onChange={e=>update("product",e.target.value)} placeholder="محصول یا خدمت" aria-label="محصول" required={form.taskType === "opportunity"}/>
      <input value={form.audience} onChange={e=>update("audience",e.target.value)} placeholder="مخاطب هدف" aria-label="مخاطب" required={form.taskType === "opportunity"}/>
      <textarea required rows={3} value={form.message} onChange={e=>update("message",e.target.value)} placeholder={form.taskType === "project_ops" ? "هدف اجرایی: مثلاً راه‌اندازی عامل کدنویسی و اتصال آن به GitHub" : form.taskType === "task_execution" ? "شرح دقیق تسک، متن مبدأ، سؤال تحقیق، قوانین برچسب‌گذاری یا مراحل موردنیاز" : "شرح سفارش و پیام اصلی"} aria-label="شرح سفارش یا هدف اجرایی"/>
      {form.taskType === "task_execution" && form.assistantMode === "quality_reviewer" && <textarea required rows={8} value={form.draftForReview} onChange={e=>update("draftForReview",e.target.value)} placeholder="متن کامل پیش‌نویسی که باید با بریف بالا بررسی و اصلاح شود." aria-label="پیش‌نویس برای بازبینی کیفیت"/>}\n      {form.taskType === "task_execution" && form.assistantMode === "delivery_preparation" && <><textarea required rows={8} value={form.draftForDelivery} onChange={e=>update("draftForDelivery",e.target.value)} placeholder="متن/محتوای نهایی که باید برای تحویل بسته‌بندی شود." aria-label="محتوای آماده تحویل"/><textarea rows={5} value={form.qualityReview} onChange={e=>update("qualityReview",e.target.value)} placeholder="گزارش کنترل کیفیت، در صورت وجود؛ تأیید نهایی انسانی همچنان لازم است." aria-label="گزارش کنترل کیفیت"/></>}
      {form.taskType === "task_execution" && form.assistantMode === "earnings_audit" && <><textarea rows={5} value={form.draftForAudit} onChange={e=>update("draftForAudit",e.target.value)} placeholder="خلاصه انجام کار و وضعیت تحویل؛ بدون شماره تراکنش یا اطلاعات حساب." aria-label="خلاصه کار و تحویل"/><textarea rows={4} value={form.customerAcceptanceEvidence} onChange={e=>update("customerAcceptanceEvidence",e.target.value)} placeholder="وضعیت پذیرش مشتری یا تأیید تحویل، در صورت وجود؛ بدون اطلاعات هویتی." aria-label="شواهد پذیرش مشتری"/><textarea rows={4} value={form.paymentEvidence} onChange={e=>update("paymentEvidence",e.target.value)} placeholder="خلاصه وجود رسید یا تأیید پرداخت؛ شماره تراکنش، کیف پول و اطلاعات حساب را وارد نکنید." aria-label="خلاصه شواهد پرداخت"/></>}
      {form.taskType === "task_execution" && form.contentType === "survey_response" && <div style={{display:"grid",gap:8,padding:10,border:"1px solid var(--line, #777)",borderRadius:10}}>
        <textarea required rows={4} value={form.surveyQuestions} onChange={e=>update("surveyQuestions",e.target.value)} placeholder="سؤال‌های نظرسنجی را بدون اطلاعات حساس وارد کن." aria-label="سؤال‌های نظرسنجی"/>
        <textarea required rows={4} value={form.respondentFacts} onChange={e=>update("respondentFacts",e.target.value)} placeholder="فقط واقعیت‌ها و پاسخ‌هایی که خودت ارائه کرده‌ای؛ پاسخ جعلی ساخته نمی‌شود." aria-label="اطلاعات واقعی پاسخ‌دهنده"/>
        <label style={{display:"flex",gap:8,alignItems:"flex-start"}}>
          <input type="checkbox" checked={form.surveyAiAllowed} onChange={e=>{setForm(current=>({...current,surveyAiAllowed:e.target.checked}));setAiConsent(false);}}/>
          <span>قوانین همین پلتفرم کمک هوش مصنوعی را اجازه می‌دهد و اطلاعات واردشده حساس نیست.</span>
        </label>
        <small>موضوعات پزشکی، سلامت، مذهب، سیاست، گرایش جنسی، نژاد، قومیت، سوابق کیفری، هویت و اطلاعات مالی برای پردازش خارجی مسدود می‌شوند. پاسخ‌ها فقط پیش‌نویس‌اند؛ هیچ فرم یا پاسخی ارسال نمی‌شود.</small>
      </div>}
      {form.taskType === "task_execution" && <div style={{display:"grid",gap:6}}>
        <label htmlFor="task-text-attachment">ورود فایل متنی به تسک (اختیاری)</label>
        <input id="task-text-attachment" type="file" required={form.taskType === "task_execution" && form.contentType === "data_labeling"} accept=".txt,.md,.csv,.json,text/plain,text/markdown,text/csv,application/json" onChange={importTaskTextAttachment} />
        <small>{sourceAttachmentText ? "متن فایل آماده و به درخواست پیوست شده است." : "فقط TXT، Markdown، CSV و JSON؛ حجم فایل حداکثر ۱ مگابایت و متن استخراج‌شده حداکثر ۷۰۰۰ نویسه. PDF و فایل‌های رسانه‌ای هنوز قابل استخراج نیستند."}</small>
        <small>متن فایل در صف ابری همین تسک ذخیره می‌شود. ارسال آن به مدل خارجی فقط با رضایت جداگانه انجام می‌شود؛ اطلاعات محرمانه وارد نکن.</small>
        {sourceAttachmentText && <button type="button" onClick={() => { setSourceAttachmentText(""); setAiConsent(false); setMediaGenerationApproved(false); setMediaBudgetApproved(false); setNotice("متن فایل از این درخواست برداشته شد."); }}>حذف متن فایل از تسک</button>}
      </div>}
      {form.taskType === "task_execution" && ["transcription", "design", "software_qa"].includes(form.contentType) && <small>این قابلیت هنوز مجری متصل و تأییدشده ندارد؛ تا تکمیل اتصال، از ثبت تسک اجرایی آن جلوگیری شده است.</small>}
      {form.taskType === "task_execution" && form.contentType === "browser_task" && <div style={{display:"grid",gap:8}}><label htmlFor="browser-task-url">نشانی HTTPS برای بازرسی مجاز</label><input id="browser-task-url" type="url" required value={form.sourceUrl} onChange={e=>update("sourceUrl",e.target.value)} placeholder="https://example.com" aria-label="نشانی مرورگر"/><small>فقط خواندن صفحه و ذخیره گزارش خصوصی. اگر نشست ورود ذخیره‌شده را جداگانه تأیید کنی، محتوای خصوصیِ قابل‌دسترسی با همان نشست هم ممکن است به TinyFish ارسال شود. ثبت‌نام، CAPTCHA، KYC، ارسال فرم، پرداخت، دانلود خصوصی و تحویل خارجی مسدود می‌ماند.</small></div>}
      {form.taskType === "task_execution" && form.contentType === "translation" && <input required value={form.targetLanguage} onChange={e=>update("targetLanguage",e.target.value)} placeholder="زبان مقصد ترجمه" aria-label="زبان مقصد"/>}
      {form.taskType === "task_execution" && form.contentType === "research" && <div style={{display:"grid",gap:6}}>
        <label htmlFor="research-language">زبان نتایج تحقیق · کد دوحرفی</label>
        <input id="research-language" value={form.researchLanguage} onChange={e=>update("researchLanguage",e.target.value)} placeholder="مثلاً fa، en، tr، de" aria-label="زبان نتایج تحقیق" maxLength={2} pattern="[A-Za-z]{2}" title="کد دوحرفی زبان، مانند fa یا en"/>
        <label htmlFor="research-location">کشورهای هدف · حداکثر ۵ کد دوحرفی (اختیاری)</label>
        <input id="research-location" value={form.researchLocation} onChange={e=>update("researchLocation",e.target.value)} placeholder="مثلاً US,GB,DE,IN,CA" aria-label="کشورهای هدف تحقیق" maxLength={20} title="حداکثر پنج کد دوحرفی کشور، جداشده با کاما"/>
        <small>حداقل یکی از زبان یا کشور را مشخص کن. برای پوشش چندمنطقه‌ای تا پنج کد کشور را با کاما جدا کن (US,GB,DE,IN,CA). اگر فقط زبان را بدهی، جست‌وجو با همان زبان انجام می‌شود؛ اگر فقط کشور را بدهی، جست‌وجو به همان منطقه محدود می‌شود و زبان را سرویس جست‌وجو تعیین می‌کند. هیچ پیش‌فرض ثابت آمریکا/انگلیسی یا ارمنستان/انگلیسی اعمال نمی‌شود.</small>
      </div>}
      {form.taskType === "task_execution" && form.contentType === "coding" && <div style={{display:"grid",gap:6}}><label htmlFor="coding-repository-context">مخزن GitHub یا مسیر فایل‌های کد</label><input id="coding-repository-context" value={form.repoContext} onChange={e=>update("repoContext",e.target.value)} placeholder="owner/repository یا پیوند مخزن/فایل" aria-label="مخزن یا فایل‌های کد" required/><small>بدون نشانی مخزن یا فایل‌های متعلق به خودت، دستیار کدنویسی اجرا نمی‌شود.</small></div>}
      {form.taskType === "task_execution" && <div style={{display:"grid",gap:6}}>
        <input value={form.orderId} onChange={e=>{setForm(current=>({...current,orderId:e.target.value,assetIdsText:""}));setAvailableAssets([]);}} placeholder="شناسه سفارش تولید" aria-label="شناسه سفارش"/>
        <button type="button" disabled={assetsLoading} onClick={loadOrderAssets}>{assetsLoading ? "در حال خواندن فایل‌ها..." : "نمایش فایل‌های ذخیره‌شده این سفارش"}</button>
        {availableAssets.map(asset => <label key={asset.id} style={{display:"flex",gap:8,alignItems:"center"}}>
          <input type="checkbox" checked={form.assetIdsText.split(/[\s,;]+/).includes(asset.id)} onChange={e=>toggleOrderAsset(asset.id,e.target.checked)} />
          <span>{asset.file_name} · {asset.mime_type} · {Math.max(1,Math.round(asset.file_size_bytes/1024))} KB</span>
        </label>)}
        <small>{form.assetIdsText ? "فایل‌های انتخاب‌شده: "+form.assetIdsText.split(/[\s,;]+/).filter(Boolean).length+"/10" : "فایلی انتخاب نشده است."}</small>
        <small>فهرست فقط از سفارش متعلق به حساب واردشده خوانده می‌شود. مالکیت فایل‌ها هنگام ثبت و دوباره در worker بررسی می‌شود. استخراج محتوای PDF و رسانه هنوز فعال نیست.</small>
      </div>}
      {form.taskType === "task_execution" && <details style={{border:"1px solid var(--line, #777)",borderRadius:10,padding:12}}>
        <summary>مرحله انسانی لازم برای ادامه تسک (ورود، CAPTCHA یا KYC)</summary>
        <p className="opportunity-meta">برای KYC، شرط مدرک و کشور را از منبع رسمی بررسی کن، لینک همان صفحه را ثبت کن و بعد مرحله را آماده کن. پاسپورت، تصویر چهره، رمز و OTP فقط در سایت رسمی پلتفرم وارد می‌شوند؛ اپ آن‌ها را دریافت یا ذخیره نمی‌کند. پس از اقدام تو، همان تسک ادامه می‌یابد؛ اعلام «انجام شد» به‌تنهایی تأیید رسمی پلتفرم نیست.</p>
        <input value={form.kyc} onChange={e=>update("kyc" as keyof typeof initial,e.target.value)} placeholder="شرایط KYC: پاسپورت، سلفی زنده، مدرک آدرس..." aria-label="شرایط KYC برای این تسک"/>
        <input type="url" value={form.checkpointProviderUrl} onChange={e=>update("checkpointProviderUrl" as keyof typeof initial,e.target.value)} placeholder="لینک عمومی HTTPS صفحه رسمی KYC، بدون لینک نشست یک‌بارمصرف" aria-label="لینک رسمی انجام KYC"/>
        <input type="url" value={form.checkpointEvidenceUrl} onChange={e=>update("checkpointEvidenceUrl" as keyof typeof initial,e.target.value)} placeholder="لینک رسمی شرایط پذیرش تابعیت و کشور محل اقامت" aria-label="لینک رسمی شرایط پذیرش"/>
        <label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" checked={kycEligibilityReviewed} onChange={e=>setKycEligibilityReviewed(e.target.checked)}/><span>من منبع رسمی را بررسی کرده‌ام و پذیرش تابعیت و کشور محل اقامتم را تأیید می‌کنم.</span></label>
        <button type="button" onClick={prepareKycCheckpoint}>تشخیص نوع KYC و آماده‌سازی توقف دستیار</button>
        {kycCheckpointNotice && <small role="status">{kycCheckpointNotice}</small>}
        <select value={form.checkpointActionType} onChange={e=>update("checkpointActionType" as keyof typeof initial,e.target.value)} aria-label="نوع مرحله انسانی">
          <option value="">بدون مرحله انسانی</option>
          <option value="gmail_login_or_google_consent">ورود یا رضایت گوگل</option>
          <option value="phone_verification">تأیید شماره تلفن</option>
          <option value="captcha">حل CAPTCHA</option>
          <option value="passport_upload_or_scan">بارگذاری پاسپورت در سایت رسمی</option>
          <option value="face_liveness">احراز چهره و زنده‌سنجی</option>
          <option value="kyc_identity_details">اطلاعات هویتی KYC</option>
          <option value="kyc_address_proof">مدرک آدرس</option>
          <option value="legal_consent">پذیرش شرایط حقوقی</option>
          <option value="permission_consent">مجوز دسترسی</option>
          <option value="final_confirmation">تأیید نهایی</option>
          <option value="other_human_action">اقدام انسانی دیگر</option>
        </select>
        {form.checkpointActionType && <>
          {["passport_upload_or_scan","face_liveness","kyc_identity_details","kyc_address_proof"].includes(form.checkpointActionType) && <small>برای مرحله KYC، تأیید منبع رسمی و لینک شواهد لازم است. هیچ فایل هویتی به این اپ پیوست نمی‌شود.</small>}
          <input required maxLength={180} value={form.checkpointTitle} onChange={e=>update("checkpointTitle" as keyof typeof initial,e.target.value)} placeholder="عنوان مرحله انسانی" aria-label="عنوان مرحله انسانی"/>
          <textarea required rows={2} maxLength={1000} value={form.checkpointDescription} onChange={e=>update("checkpointDescription" as keyof typeof initial,e.target.value)} placeholder="توضیح کوتاه کاری که باید در سایت رسمی انجام شود" aria-label="توضیح مرحله انسانی"/>
          <input required type="url" value={form.checkpointProviderUrl} onChange={e=>update("checkpointProviderUrl" as keyof typeof initial,e.target.value)} placeholder="لینک رسمی HTTPS سرویس" aria-label="لینک رسمی مرحله انسانی"/>
          <input value={form.checkpointPlatform} onChange={e=>update("checkpointPlatform" as keyof typeof initial,e.target.value)} placeholder="نام سرویس یا پلتفرم" aria-label="پلتفرم مرحله انسانی"/>
        </>}
      </details>}
      <textarea rows={2} value={form.specifications} onChange={e=>update("specifications",e.target.value)} placeholder="ابعاد، فرمت، زبان و محدودیت‌ها" aria-label="مشخصات"/>
      <input value={form.existingAssets} onChange={e=>update("existingAssets",e.target.value)} placeholder="دارایی‌های موجود، هر مورد در یک خط" aria-label="دارایی‌های موجود"/>
      <select value={form.rights} onChange={e=>update("rights",e.target.value)} aria-label="حقوق محتوا"><option value="unknown">حقوق نامشخص</option><option value="owned">مالکیت خودم</option><option value="licensed">دارای مجوز</option><option value="client_supplied">ارائه‌شده توسط مشتری</option></select>
      <input value={form.rightsEvidenceReference} onChange={e=>update("rightsEvidenceReference",e.target.value)} placeholder="مرجع مجوز یا مالکیت" aria-label="مدرک حقوق محتوا"/>
      {form.taskType === "task_execution" && <>
        <input value={form.currency} onChange={e=>update("currency",e.target.value)} placeholder="ارز پرداخت مورد انتظار" aria-label="ارز پرداخت مورد انتظار"/>
        <input value={form.expectedAmount} onChange={e=>update("expectedAmount",e.target.value)} placeholder="مبلغ خالص مورد انتظار" aria-label="مبلغ خالص مورد انتظار"/>
      </>}
      {!(form.taskType === "task_execution" && form.contentType === "browser_task") && <input value={form.budget} onChange={e=>update("budget",e.target.value)} placeholder="بودجه ابزار، صفر یعنی رایگان" aria-label="بودجه ابزار"/>}
      {form.taskType === "task_execution" && form.contentType !== "browser_task" && <label style={{display:"flex",gap:8,alignItems:"flex-start",margin:"12px 0"}}>
        <input type="checkbox" checked={aiConsent} onChange={event=>setAiConsent(event.target.checked)} />
        <span>رضایت می‌دهم نوع تسک، زبان مقصد، دستورهای لازم و بریف همین تسک پس از فیلتر الگوهای رایج ایمیل، شماره تماس و اطلاعات حساس به مدل خارجی ارسال شود. این فیلتر کامل و تضمینی نیست؛ گذرنامه، اطلاعات بانکی، رمز عبور، کلید خصوصی، عبارت بازیابی یا اطلاعات محرمانه را در بریف ننویس. ممکن است از اعتبار یا بودجه API استفاده شود؛ بدون این تأیید هیچ درخواست خارجی انجام نمی‌شود. این اجازه به معنی اجازه پرداخت، ثبت‌نام یا ارسال خروجی نیست.</span>
      </label>}
      {form.taskType === "task_execution" && form.contentType === "browser_task" && <div style={{display:"grid",gap:8,margin:"12px 0"}}><label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" checked={browserAutomationApproved} onChange={event=>setBrowserAutomationApproved(event.target.checked)} /><span>اجازه می‌دهم TinyFish فقط صفحه عمومی مشخص‌شده را در حالت فقط‌خواندنی بازرسی کند؛ هیچ ورود یا اقدام خارجی مجاز نیست.</span></label><label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" checked={meteredBrowserUsageApproved} onChange={event=>setMeteredBrowserUsageApproved(event.target.checked)} /><span>مصرف اعتبار اندازه‌گیری‌شده TinyFish برای همین بازرسی را تأیید می‌کنم.</span></label><label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" checked={browserBudgetApproved} onChange={event=>setBrowserBudgetApproved(event.target.checked)} /><span>می‌پذیرم این اجرا ممکن است از موجودی کیف پول TinyFish هزینه کند و سقف دلاری سخت ندارد.</span></label><small>TinyAgent حتی در طرح Hobby از اولین اجرا اعتبار کیف پول مصرف می‌کند؛ بنابراین این سه تأیید برای هر تسک جداگانه الزامی‌اند. این اتصال فعلاً سقف دلاری سخت برای هر اجرا به TinyFish ارسال نمی‌کند؛ مهلت ۷۵ ثانیه‌ای و درخواست لغو، کنترل احتیاطی‌اند و سقف قطعی هزینه نیستند. فقط اگر احتمال مصرف موجودی کیف پول TinyFish را می‌پذیری تأیید کن. برنامه خودش کیف پول را شارژ یا اشتراک نمی‌خرد و وضعیت شارژ خودکار حساب TinyFish را کنترل نمی‌کند؛ پیش از اجرای زنده، شارژ خودکار را در داشبورد ارائه‌دهنده بررسی کن. استفاده از نشست ورود ذخیره‌شده اختیاری و جداگانه است؛ فقط اگر تیک بعدی را بزنی، و فقط در صورت فعال‌بودن این قابلیت در Secrets سرور، از پروفایل پیش‌فرض یا شناسه تنظیم‌شده استفاده می‌شود. این کار ممکن است محتوای صفحات خصوصیِ قابل‌دسترسی با آن نشست را به TinyFish ارسال کند؛ فقط برای سایت و حسابی که مالک آن هستی فعالش کن. ورود، ثبت‌نام، CAPTCHA، KYC، ارسال فرم، پرداخت و تحویل خارجی همچنان مسدودند. این مجوزها فقط برای همین تسک هستند و رضایت ارسال بریف به مدل Gemini را فعال نمی‌کنند. اگر مرورگر یا قابلیت پروفایل در سرور متصل و مجاز نباشد، تسک بدون اجرای مرورگر متوقف می‌شود.</small><label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" checked={browserProfileUseApproved} onChange={event=>setBrowserProfileUseApproved(event.target.checked)} /><span>برای همین تسک اجازه می‌دهم از نشست ورود ذخیره‌شده TinyFish استفاده شود؛ محتوای صفحه‌های خصوصیِ قابل‌دسترسی ممکن است برای پردازش به TinyFish برسد. این گزینه پیش‌فرض خاموش است.</span></label></div>}
      {form.taskType === "task_execution" && ["image", "design"].includes(form.contentType) && <>
        <label style={{display:"flex",gap:8,alignItems:"flex-start",margin:"12px 0"}}>
          <input type="checkbox" checked={mediaGenerationApproved} onChange={event=>setMediaGenerationApproved(event.target.checked)} />
          <span>اجازه تولید واقعی تصویر یا طرح گرافیکی با مدل Gemini و ذخیره فایل در فضای خصوصی حساب را می‌دهم. این تأیید فقط برای همین درخواست است و به معنی تأیید تجاری بودن حقوق تصویر یا اجازه ارسال آن به مشتری نیست.</span>
        </label>
        <label style={{display:"flex",gap:8,alignItems:"flex-start",margin:"12px 0"}}>
          <input type="checkbox" checked={mediaBudgetApproved} onChange={event=>setMediaBudgetApproved(event.target.checked)} />
          <span>بودجه یا هزینه احتمالی API برای تولید همین تصویر یا طرح را جداگانه تأیید می‌کنم؛ حتی اگر بودجه واردشده صفر باشد، ممکن است ارائه‌دهنده هزینه دریافت کند.</span>
        </label>
      </>}
      {form.taskType !== "task_execution" && <>
      <strong>{form.taskType === "project_ops" ? "۴. کنترل هزینه و مجوزهای اجرا" : "۳. پیش‌نویس حساب درآمد"}</strong>
      <input value={form.currency} onChange={e=>update("currency",e.target.value)} placeholder="ارز مورد انتظار، اختیاری" aria-label="ارز"/>
      <input value={form.expectedAmount} onChange={e=>update("expectedAmount",e.target.value)} placeholder="مبلغ مورد انتظار، اختیاری" aria-label="مبلغ مورد انتظار"/>
      {form.taskType === "opportunity" && opportunityTriageTestEnabled
        ? <><p role="status">پردازش مدل خارجی خاموش می‌ماند. تحقیق وب فقط با رضایت جداگانه همین کار و سهمیه رایگان مجاز است.</p><label style={{display:"flex",gap:8,alignItems:"flex-start",margin:"12px 0"}}>
            <input type="checkbox" checked={freeWebResearchConsent} onChange={event=>setFreeWebResearchConsent(event.target.checked)} />
            <span>برای همین فرصت رضایت می‌دهم فقط اطلاعات عمومی و غیرحساس آن (عنوان، نام پلتفرم، پیوند عمومی آگهی و پیوندهای عمومی شرایط/شواهد واردشده) با TinyFish Search/Fetch فقط در سهمیه رایگان بررسی شود؛ اگر این سهمیه در دسترس نباشد، فقط URLهای رسمیِ از پیش واردشده و دامنه‌های دقیقاً مجاز با دریافت HTTPS بومی خود پروژه بررسی شوند. هیچ جست‌وجوی جایگزین پولی، مدل هوش مصنوعی، TinyBrowser یا TinyAgent اجرا نمی‌شود؛ هیچ شارژ، پرداخت یا استفاده پولی مجاز نیست. اگر سهمیه رایگان در دسترس نباشد، تحقیق متوقف می‌شود. اطلاعات گذرنامه، تابعیت، اقامت، KYC، حساب و کیف پول ارسال نمی‌شوند.</span>
          </label></>
        : <label style={{display:"flex",gap:8,alignItems:"flex-start",margin:"12px 0"}}>
            <input type="checkbox" checked={aiConsent} onChange={event=>setAiConsent(event.target.checked)} />
            <span>رضایت می‌دهم اطلاعات عمومی فرصت و بریف غیرحساس تولید محتوا برای پنج تحلیل کمکی به ارائه‌دهنده مدل خارجی ارسال شود. این درخواست ممکن است از اعتبار یا بودجه API مصرف کند؛ فقط در صورت پذیرش هزینه احتمالی همین اجرا تیک بزن. تابعیت، محل اقامت، گذرنامه، جزئیات KYC، مبالغ دقیق، اطلاعات حساب و کیف پول ارسال نمی‌شوند.</span>
          </label>}
      </>}
      <button type="submit" disabled={aiBusy || submitting}>{submitting ? "در حال ثبت..." : "ثبت در صف و اجرای خودکار پنج دستیار"}</button>
    </form>
    {form.taskType !== "task_execution" && !(form.taskType === "opportunity" && opportunityTriageTestEnabled) &&     <div className="panel" style={{marginTop:16}}>
      <strong>۴. مشاوره اختیاری مدل هوش مصنوعی</strong>
      <p className="hub-intro">تحلیل‌های مدل فقط پس از فعال‌کردن رضایت در فرم اصلی اجرا می‌شوند. اطلاعات هویتی، تابعیت، محل اقامت، KYC، شناسه حساب، مبالغ دقیق، کیف پول و شناسه تراکنش ارسال نمی‌شوند.</p>
      <p className="backup-notice" role="status" aria-live="polite">{aiStatus === "checking" ? "در حال بررسی اتصال دستیار..." : aiStatus === "ready" ? "تنظیمات مدل روی سرور ثبت شده است؛ اتصال واقعی، دسترسی مدل و سهمیه هنوز تأیید نشده‌اند. ارسال هر بریف همچنان به رضایت جداگانه نیاز دارد." : aiStatus === "login_required" ? "برای بررسی و استفاده از اتصال مدل، ابتدا وارد حساب شو." : aiStatus === "disabled" ? "اتصال مدل روی سرور خاموش یا ناقص است؛ پنج مرحله قواعدمحور بدون مدل خارجی همچنان اجرا می‌شوند." : "وضعیت ارائه‌دهنده قابل بررسی نیست؛ مراحل قواعدمحور همچنان در دسترس‌اند."}</p>
      <p className="opportunity-meta">{aiConsent ? "رضایت پردازش خارجی برای ثبت بعدی فعال است؛ ممکن است هزینه API داشته باشد." : "رضایت پردازش خارجی فعال نیست؛ اجرای قواعدمحور همچنان انجام می‌شود."}</p>
      <button type="button" onClick={requestAiAdvice} disabled={aiBusy || !form.title || !form.message}>{aiBusy ? "در حال دریافت پیشنهاد..." : "دریافت پیشنهاد هوش مصنوعی"}</button>
      {aiAdvice && <article className="saved-opportunity" style={{marginTop:12}}><strong>پیشنهاد مشورتی مدل</strong><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{aiAdvice}</pre><p className="opportunity-meta">این متن به‌تنهایی مجوز محتوا، کیفیت، تحویل یا پرداخت را تأیید نمی‌کند.</p></article>}
    </div>}
    {notice && <p className="backup-notice" role="status">{notice}</p>}
    {runHistory.length > 0 && <section className="saved-opportunities" aria-label="تاریخچه اجرای دستیارها"><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><strong>تاریخچه پردازش دستیارها</strong><button type="button" className="secondary" disabled={historyRefreshing} onClick={refreshHistoryNow}>{historyRefreshing ? "در حال تازه‌خوانی..." : "به‌روزرسانی وضعیت از سرور"}</button>{runHistory.some(item=>item.canEnableModelConsent===true) && <button type="button" disabled={consentBusyRun!==null} onClick={authorizeVisibleConsentRuns}>اجازه پردازش خارجی برای {Math.min(50,runHistory.filter(item=>item.canEnableModelConsent===true).length)} کارِ نمایش‌داده‌شده</button>}</div>{runHistory.some(item=>item.canEnableModelConsent===true) && <p className="hub-intro">با انتخاب این دکمه، فقط اطلاعات کاری همین موارد نمایش‌داده‌شده برای تحلیل به سرویس مدل خارجی فرستاده می‌شود. فیلدهای ساختاریافته هویت، تابعیت، اقامت، KYC، حساب و مبالغ درآمد/پرداخت واقعی ارسال نمی‌شوند؛ الگوهای رایج ایمیل، تلفن و آدرس کیف پول در متن آزاد هم تا حدی حذف می‌شوند، اما این حذف کامل نیست. قبل از تأیید مطمئن شو توضیحات آزاد اطلاعات خصوصی ندارد. پردازش ممکن است از اعتبار یا بودجه API مصرف کند؛ کارهای خارج از این فهرست تأیید نمی‌شوند.</p>}{runHistory.map((item:any)=><article className="saved-opportunity" key={item.id}><div><strong>{item.title || item.result?.project?.title || "اجرای دستیار"}</strong><p>وضعیت: {item.status === "queued" ? "در صف" : item.status === "running" ? "در حال اجرا" : item.status === "review_required" ? (item.result?.execution?.outputKind === "browser_report" ? "گزارش مرورگر ذخیره شد · تحویل خارجی انجام نشده" : "تحلیل دستیارها تکمیل شد · اقدام خارجی انجام نشده") : item.status === "paused_for_human" ? "متوقف تا اقدام انسانی" : item.status === "failed" ? "ناموفق" : item.status}</p><small>{item.updatedAt ? new Date(item.updatedAt).toLocaleString() : ""}</small><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:8,marginTop:12}}>{assistantTasks.map(task=>{const stage=item.result?.stages?.find((entry:any)=>entry.id===task.id);const taskStatus=stage?.status || (item.status==="queued" ? "در صف اجرا" : item.status==="running" ? "در حال اجرا" : item.status==="paused_for_human" ? "منتظر اقدام انسانی" : item.status==="failed" ? "اجرا نشد" : "خروجی ثبت نشده");return <div key={task.id} style={{padding:10,border:"1px solid var(--line, #777)",borderRadius:10,minWidth:0}}><strong style={{display:"block"}}>{task.title}</strong><p style={{margin:"5px 0",fontSize:13}}>{task.description}</p><small>وضعیت: {taskStatus}</small>{stage && <details style={{marginTop:6}}><summary>خروجی این تسک</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(stage.output,null,2)}</pre></details>}</div>})}</div>{item.result?.taskType === "opportunity" && <PublicResearchEvidence research={item.result?.webResearch} />}{item.status === "running" && item.payload?.contentType === "browser_task" && typeof item.browserPreviewUrl !== "string" && <div className="opportunity-meta" style={{marginTop:12,padding:12,border:"1px solid var(--line, #777)",borderRadius:12}}>در حال آماده‌سازی پیش‌نمایش زنده TinyFish…</div>}{item.status === "running" && typeof item.browserPreviewUrl === "string" && <div style={{marginTop:12,padding:12,border:"1px solid var(--line, #777)",borderRadius:12}}><strong>نمایش زنده مرورگر TinyFish</strong><p className="opportunity-meta">این پیش‌نمایش زنده به همان نشست در حال اجرا وصل است. URL از نظر فنی امکان کنترل مرورگر را می‌دهد، اما رابط فعلی عمداً فقط مشاهده را فعال کرده است؛ تا تکمیل توقف و ادامه امن همان نشست، کلیک یا اقدام انسانی در این قاب غیرفعال است. URL فقط داخل حساب مالک نمایش داده می‌شود و در حافظه دائمی ذخیره نمی‌شود.</p><iframe src={item.browserPreviewUrl} title="TinyFish live browser preview" referrerPolicy="no-referrer" tabIndex={-1} style={{display:"block",width:"100%",height:420,pointerEvents:"none",border:"1px solid var(--line, #777)",borderRadius:10,background:"#171326"}} /></div>}{item.status === "review_required" && item.result?.taskType === "task_execution" && item.result?.stages?.some((stage:any)=>stage.id === "creative_production" && stage.output?.kind === "text_draft") && <VerifiedTextPreview runId={item.id} onVerifiedChange={(artifactSha256) => setVerifiedTextPreviews(current => ({ ...current, [item.id]: artifactSha256 || "" }))} />}{item.status === "review_required" && item.result?.taskType === "task_execution" && item.result?.stages?.some((stage:any)=>stage.id === "creative_production" && stage.output?.kind === "text_draft") && <a href={`/api/assistants/jobs/${encodeURIComponent(item.id)}/deliverable`} className="button secondary" style={{display:"inline-flex",alignItems:"center",marginTop:10,textDecoration:"none"}}>دانلود خروجی ذخیره‌شده (Markdown)</a>}{item.status === "review_required" && item.result?.taskType === "task_execution" && item.result?.execution?.outputKind === "browser_report" && <a href={`/api/assistants/jobs/${encodeURIComponent(item.id)}/deliverable`} className="button secondary" style={{display:"inline-flex",alignItems:"center",marginTop:10,textDecoration:"none"}}>دانلود گزارش خصوصی مرورگر (Markdown)</a>}{item.status === "review_required" && item.result?.taskType === "task_execution" && item.result?.execution?.outputKind === "browser_report" && <p role="note" style={{marginTop:8,padding:10,border:"1px solid var(--line, #777)",borderRadius:10,fontSize:13,lineHeight:1.7}}>این گزارش فقط از نظر یکپارچگی فایل و ذخیره‌سازی بررسی شده است؛ صحت محتوای آن هنوز تأیید نشده. بازبینی انسانی محتوا لازم است. تا آن زمان تأیید تحویل، تحویل دستی و ثبت درآمد برای این گزارش مجاز نیست.</p>}{item.status === "review_required" && item.result?.taskType === "task_execution" && (() => { const media:any = item.result?.execution?.generatedMedia; const mediaReady = ["image", "design"].includes(media?.kind) && typeof media?.assetId === "string" && typeof media?.orderId === "string" && typeof media?.sha256 === "string" && media?.humanVisualReviewRequired === true && media?.externallyDelivered === false; return mediaReady ? <div style={{marginTop:12,padding:12,border:"1px solid var(--line, #777)",borderRadius:12}}><strong>بازبینی انسانی تصویر تولیدشده</strong><PrivateMediaReview orderId={media.orderId} assetId={media.assetId} fileName={media.fileName} kind={media.kind} /><p style={{fontSize:13,lineHeight:1.7}}>تأیید فقط مجوز تحویل دستی همین فایل خصوصی است؛ هیچ فایلی خودکار برای مشتری ارسال نمی‌شود.</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" disabled={reviewBusyRun !== null} onClick={()=>reviewDeliverable(item.id,"approved_for_manual_delivery")}>{reviewBusyRun === item.id ? "در حال ثبت..." : "تأیید برای تحویل دستی"}</button><button type="button" className="secondary" disabled={reviewBusyRun !== null} onClick={()=>reviewDeliverable(item.id,"revision_requested")}>درخواست اصلاح</button></div></div> : null; })()}{item.status === "review_required" && item.result?.taskType === "task_execution" && (() => { const draft:any = item.result?.stages?.find((stage:any)=>stage.id === "creative_production")?.output; return draft?.kind === "text_draft" && typeof draft?.content === "string" && typeof draft?.artifact?.sha256 === "string" ? <div style={{marginTop:12,padding:12,border:"1px solid var(--line, #777)",borderRadius:12}}><strong>بازبینی انسانی خروجی</strong><p style={{fontSize:13,lineHeight:1.7}}>ابتدا پیش‌نویس را بررسی و در صورت نیاز دانلود کن. تأیید فقط مجوز تحویل دستی است و چیزی برای مشتری ارسال نمی‌کند.</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" disabled={reviewBusyRun !== null || verifiedTextPreviews[item.id] !== draft?.artifact?.sha256} onClick={()=>reviewDeliverable(item.id,"approved_for_manual_delivery")}>{reviewBusyRun === item.id ? "در حال ثبت..." : "تأیید برای تحویل دستی"}</button><button type="button" className="secondary" disabled={reviewBusyRun !== null || verifiedTextPreviews[item.id] !== draft?.artifact?.sha256} onClick={()=>reviewDeliverable(item.id,"revision_requested")}>درخواست اصلاح</button></div></div> : null; })()}{item.status === "review_required" && item.result?.taskType === "task_execution" && (item.result?.stages?.some((stage:any)=>stage.id === "creative_production" && stage.output?.kind === "text_draft") || ["image", "design"].includes(item.result?.execution?.generatedMedia?.kind)) && <ManualDeliveryLedger runId={item.id} />}{item.canEnableModelConsent === true && item.payload?.taskType === "task_execution" && item.result?.taskType === "task_execution" && <div style={{marginTop:12,padding:12,border:"1px solid var(--line, #777)",borderRadius:12}}><p style={{fontSize:14,lineHeight:1.8,marginTop:0}}>این اجرای قدیمی هنوز رضایت ارسال بریف غیرحساس به مدل خارجی را ندارد. این درخواست ممکن است از اعتبار یا بودجه API مصرف کند؛ فقط در صورت پذیرش هزینه احتمالی همین اجرا تأیید کن. اطلاعات هویتی، تابعیت، اقامت، KYC، مبالغ دقیق و کیف پول ارسال نمی‌شوند. رضایت فقط با فشردن دکمه زیر ثبت می‌شود و فقط مربوط به همین اجراست.</p><button type="button" style={{width:"100%"}} disabled={consentBusyRun !== null} onClick={()=>authorizeExistingRun(item.id)}>{consentBusyRun === item.id ? "در حال ثبت رضایت همین کار..." : "تأیید ارسال و هزینه احتمالی همین تسک و اجرای مجدد"}</button></div>}</div></article>)}</section>}
    {result?.ok && <div className="discovery-assessment">
      <strong>{result.project?.title} · گزارش اجرای زنجیره</strong><p className="opportunity-meta">وضعیت مدل: {result.modelExecution?.status === "draft_generated" ? "پیش‌نویس متنی تولید شد؛ بازبینی انسانی لازم است" : result.modelExecution?.status === "provider_unavailable" ? "مدل متصل یا آماده نیست؛ هیچ پیش‌نویسی تولید نشد" : result.modelExecution?.status === "consent_required" ? "رضایت همین تسک برای پردازش خارجی ثبت نشده؛ هیچ درخواست خارجی انجام نشد" : result.modelExecution?.status === "all_advisories_generated" ? "هر پنج تحلیل کمکی تولید شد" : result.modelExecution?.status === "disabled" ? "مدل خارجی هنوز پیکربندی نشده؛ اجرای قواعدمحور فعال است" : result.modelExecution?.status || "اطلاعات وضعیت مدل موجود نیست"}</p>
      {result.taskType === "opportunity" && <PublicResearchEvidence research={result.webResearch} />}
      {result.automationPolicy && <article className="saved-opportunity" style={{marginBottom:12}}><strong>وضعیت مجوز اجرای خودکار</strong><p>{result.automationPolicy.explanation}</p><p className="opportunity-meta">آماده‌سازی داخلی: {result.automationPolicy.internalTasksAllowed ? "مجاز، بدون نیاز به تأیید تک‌تک کارها" : "به‌دلیل محدودیت قطعی متوقف"} · اقدام خارجی: {result.automationPolicy.externalActionsAllowed ? "مجاز" : "قفل تا تأیید لازم"}</p>{result.automationPolicy.riskLabels.length>0 && <><strong>ابهام‌ها و ریسک‌ها</strong><ul>{result.automationPolicy.riskLabels.map((risk,index)=><li key={index}>{risk}</li>)}</ul></>}<strong>اقدام‌هایی که همچنان نیازمند تأیید مالک‌اند</strong><p className="opportunity-meta">ثبت‌نام، ارسال مدارک هویتی، اتصال یا امضای کیف پول، پذیرش قرارداد، ارسال درخواست/پیشنهاد، انتشار عمومی، پیام یا تحویل به مشتری، خرید و انتقال وجه.</p></article>}
      {result.intakeValidation && <section className="saved-opportunity" aria-label="پیش‌نیازهای دریافت و حسابرسی" style={{marginBottom:12}}>
        <strong>کنترل ورودی اولیه و پیش‌نیاز تحویل</strong>
        <p>وضعیت اطلاعات مالی: {result.intakeValidation.status === "intake_complete_for_audit" ? "مبلغ و ارز ساختاریافته ثبت شده" : "برای حسابرسی، مبلغ و ارز دقیق لازم است"}</p>
        {Array.isArray(result.intakeValidation.missingBeforeAudit) && result.intakeValidation.missingBeforeAudit.length > 0 && <p>موارد لازم: {result.intakeValidation.missingBeforeAudit.map((field:string)=>field === "currency" ? "ارز پرداخت" : field === "expectedAmount" ? "مبلغ مورد انتظار" : field).join("، ")}</p>}
        <p>مدرک حقوق محتوا: {result.intakeValidation.rightsEvidenceVerification === "reference_recorded_not_verified" ? "مرجع مدرک ثبت شده، اما هنوز تأیید نشده" : "مرجع مدرک ثبت نشده"}</p>
        <p className="opportunity-meta">تحویل تا ثبت مرجع مدرک مالکیت/مجوز و بازبینی انسانی آن مسدود می‌ماند. هیچ پرداختی تأیید یا هیچ فایل/پیامی ارسال نشده است.</p>
      </section>}
      <div className="saved-opportunities">{result.stages?.map(stage=><article className="saved-opportunity" key={stage.id}><div><strong>{result.taskType === "task_execution" && stage.id === "opportunity_triage" ? "دریافت و دسته‌بندی تسک" : labels[stage.id]} · {stage.assistant}</strong><p>وضعیت: {stage.status}</p><p className="opportunity-meta">{stage.handoff}</p><details><summary>مشاهده خروجی ساختاریافته</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(stage.output,null,2)}</pre></details><details><summary>تحلیل کمکی مدل · {stage.modelReview?.status === "advisory_generated" ? "دریافت شد" : stage.modelReview?.status === "model_disabled" ? "مدل هنوز فعال نشده" : stage.modelReview?.status || "در انتظار اجرا"}</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{stage.modelReview?.output || (stage.modelReview?.status === "model_disabled" ? "برای فعال‌شدن تحلیل مدل، کلید ارائه‌دهنده باید در Secrets امن Supabase ثبت شود." : stage.modelReview?.error || "خروجی مدل در این اجرا موجود نیست.")}</pre><p className="opportunity-meta">این تحلیل صرفاً مشورتی است و هیچ شرطی را تأیید یا هیچ اقدام خارجی را اجرا نمی‌کند.</p></details></div></article>)}</div>
      {result.taskType === "task_execution" && typeof (result.stages?.find(stage => stage.id === "creative_production")?.output as any)?.content === "string" && <button type="button" onClick={downloadTaskDraft}>دانلود پیش‌نویس متنی (Markdown)</button>}
      <strong>محدودیت‌ها و کنترل انسانی</strong>
      <ul>{result.limitations?.map(item=><li key={item}>{item}</li>)}</ul>
      <button type="button" onClick={()=>{navigator.clipboard?.writeText(JSON.stringify(result,null,2));setNotice("گزارش JSON برای کپی آماده شد؛ در صورت پشتیبانی مرورگر کپی می‌شود.");}}>کپی گزارش کامل</button>
    </div>}
  </section>;
}
