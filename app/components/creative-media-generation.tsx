"use client";

import { useEffect, useRef, useState } from "react";
import { isTerminalCreativeJobStatus } from "../../lib/creative-job-status.mjs";

type Run = {
  id: string;
  status: string;
  result?: {
    ok?: boolean;
    execution?: { status?: string; generatedMedia?: { assetId?: string; orderId?: string; fileName?: string; sha256?: string; humanVisualReviewRequired?: boolean } | null };
    modelExecution?: { status?: string; externalCalls?: number };
    project?: { status?: string };
  };
  error?: string;
};

const REQUIRED = ["opportunity_triage", "creative_production", "quality_review", "delivery_preparation", "earnings_audit"];

export default function CreativeMediaGeneration() {
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [rights, setRights] = useState("owned");
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [consentLoading, setConsentLoading] = useState(true);
  const [externalConsent, setExternalConsent] = useState(false);
  const [mediaApproved, setMediaApproved] = useState(false);
  const [budgetApproved, setBudgetApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [finished, setFinished] = useState(false);
  const [asset, setAsset] = useState<{ file_name: string; signedUrl: string | null; sha256: string | null } | null>(null);
  const [error, setError] = useState("");
  const pollLock = useRef(false);
  const pollDone = useRef(false);
  const assetLookupAttempts = useRef(0);

  useEffect(() => {
    let active = true;
    fetch("/api/assistants/consents", { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "خواندن مجوز دستیارها انجام نشد.");
        const next: Record<string, boolean> = {};
        for (const row of Array.isArray(data.consents) ? data.consents : []) {
          if (typeof row.assistant_id === "string") next[row.assistant_id] = row.granted === true;
        }
        if (active) setConsents(next);
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "وضعیت مجوزها در دسترس نیست."); })
      .finally(() => { if (active) setConsentLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!runId) return;
    let active = true;
    pollDone.current = false;
    assetLookupAttempts.current = 0;
    const poll = async () => {
      if (pollLock.current || pollDone.current) return;
      pollLock.current = true;
      try {
        const response = await fetch("/api/assistants/run", { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.runs)) throw new Error(data.error || "خواندن وضعیت تولید انجام نشد.");
        const found = data.runs.find((item: Run) => item.id === runId);
        if (!active || !found) return;
        setRun(found);
        const media = found.result?.execution?.generatedMedia;
        if (media?.orderId) {
          try {
            const filesResponse = await fetch(`/api/production-orders/${encodeURIComponent(media.orderId)}/assets`, { cache: "no-store" });
            const filesData = await filesResponse.json().catch(() => ({}));
            if (filesResponse.ok && Array.isArray(filesData.assets)) {
              const saved = filesData.assets.find((item: any) => item.id === media.assetId);
              if (saved && active) {
                setAsset({ file_name: saved.file_name, signedUrl: saved.signedUrl || null, sha256: saved.sha256 || null });
                pollDone.current = true;
                setFinished(true);
              } else {
                assetLookupAttempts.current += 1;
              }
            } else {
              assetLookupAttempts.current += 1;
            }
          } catch {
            // A transient private-asset API/network error also consumes one bounded retry.
            assetLookupAttempts.current += 1;
          }
        }
        // A terminal job can finish before its private asset becomes visible.
        // Retry that lookup for at most six polls (30 seconds), then stop cleanly.
        if (!pollDone.current && isTerminalCreativeJobStatus(found.status)) {
          const waitingForAsset = Boolean(media?.orderId && media?.assetId);
          if (waitingForAsset && assetLookupAttempts.current < 6) return;
          if (waitingForAsset) {
            setError("اجرای تولید پایان یافته، اما فایل خصوصی پس از چند تلاش هنوز در دسترس نیست. شناسه سفارش را برای بازیابی نگه دار.");
          }
          pollDone.current = true;
          setFinished(true);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "بررسی وضعیت انجام نشد.");
      } finally {
        pollLock.current = false;
      }
    };
    void poll();
    const timer = window.setInterval(poll, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [runId]);

  const allAssistantConsents = REQUIRED.every(id => consents[id] === true);
  const approvalsReady = externalConsent && mediaApproved && budgetApproved && allAssistantConsents;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!approvalsReady || busy) return;
    setBusy(true);
    setError("");
    setRun(null);
    setFinished(false);
    setAsset(null);
    setRunId("");
    try {
      const response = await fetch("/api/assistants/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          taskType: "task_execution",
          contentType: "image",
          aspectRatio,
          message: brief.trim(),
          specifications: `Aspect ratio: ${aspectRatio}. Output: one private 1K image draft.`,
          rights,
          budget: "0.07 USD",
          allowExternalProcessing: true,
          mediaGenerationApproved: true,
          budgetApproved: true
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true || typeof data.runId !== "string") {
        throw new Error(data.error || "ثبت درخواست تولید تصویر انجام نشد.");
      }
      setRunId(data.runId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ثبت درخواست تولید انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  const status = run?.result?.execution?.status || run?.status || "";
  const generated = Boolean(run?.result?.execution?.generatedMedia?.assetId);

  return (
    <section className="discovery-assessment" style={{ marginTop: 16 }}>
      <strong>تولید تصویر داخل استودیو</strong>
      <p>این مسیر از صف عمومی فرصت‌ها جداست. بریف فقط برای اجرای همین سفارش به مدل‌های لازم ارسال می‌شود. وضعیت فعال‌بودن ارائه‌دهنده در سمت سرور هنوز از این فرم قابل تأیید نیست؛ اگر سرویس و کلید معتبر فعال باشند، درخواست تأییدشده آن را در عمل می‌آزماید، وگرنه بدون تولید متوقف می‌شود. هزینه احتمالی درخواست حتی در صورت خطای ارائه‌دهنده باید در سقف بودجه‌ات لحاظ شود. خروجی در فضای خصوصی سفارش ذخیره می‌شود و پیش از تحویل باید انسانی بازبینی شود.</p>
      <form className="opportunity-form" onSubmit={submit}>
        <input required maxLength={180} value={title} onChange={event => setTitle(event.target.value)} placeholder="عنوان تصویر" aria-label="عنوان تصویر" />
        <textarea required rows={3} maxLength={2000} value={brief} onChange={event => setBrief(event.target.value)} placeholder="شرح دقیق تصویر، سوژه، سبک، رنگ، ترکیب‌بندی و متن داخل تصویر" aria-label="شرح تصویر" />
        <select value={aspectRatio} onChange={event => setAspectRatio(event.target.value)} aria-label="نسبت تصویر">
          <option value="1:1">مربع 1:1</option><option value="16:9">افقی 16:9</option><option value="9:16">عمودی 9:16</option><option value="4:5">عمودی 4:5</option><option value="3:2">افقی 3:2</option>
        </select>
        <select value={rights} onChange={event => setRights(event.target.value)} aria-label="حقوق منابع">
          <option value="owned">بریف و منابع متعلق به من است</option><option value="licensed">منابع دارای مجوز هستند</option><option value="client_supplied">منابع مشتری، نیازمند بررسی مجوز</option>
        </select>
        <div style={{ display: "grid", gap: 8, margin: "8px 0" }}>
          <label><input type="checkbox" checked={externalConsent} onChange={event => setExternalConsent(event.target.checked)} /> رضایت می‌دهم بریف همین تصویر برای پردازش به سرویس خارجی ارسال شود.</label>
          <label><input type="checkbox" checked={mediaApproved} onChange={event => setMediaApproved(event.target.checked)} /> تولید واقعی یک تصویر را برای همین سفارش تأیید می‌کنم.</label>
          <label><input type="checkbox" checked={budgetApproved} onChange={event => setBudgetApproved(event.target.checked)} /> هزینه احتمالی API را می‌پذیرم: خروجی تصویر 1K حدود ۰٫۰۶۷ دلار است؛ هزینه بررسی‌های متنی دستیارها متغیر است و این عدد سقف قطعی صورتحساب نیست.</label>
        </div>
        {consentLoading ? <small>در حال بررسی مجوزهای پنج دستیار...</small> : allAssistantConsents
          ? <small>مجوزهای پنج دستیار فعال‌اند.</small>
          : <small role="alert">برای اجرای زنجیره، مجوز هر پنج دستیار باید از بخش دستیارها فعال باشد. این فرم مجوزهای حساب را تغییر نمی‌دهد.</small>}
        <button type="submit" disabled={!approvalsReady || busy || consentLoading || !title.trim() || !brief.trim() || Boolean(runId && !finished)}>
          {busy ? "در حال ثبت..." : "تأیید و ثبت تولید تصویر"}
        </button>
      </form>
      {runId && <p>شناسه اجرا: <code>{runId}</code></p>}
      {runId && !generated && <p role="status">وضعیت: {status || "در صف اجرا"} · به‌روزرسانی خودکار هر ۵ ثانیه</p>}
      {generated && <div role="status">
        <strong>تصویر تولید و در فضای خصوصی ذخیره شد.</strong>
        <p>بازبینی بصری انسانی لازم است؛ این فایل به مشتری ارسال نشده است.</p>
        {asset?.signedUrl && <a href={asset.signedUrl} target="_blank" rel="noreferrer">مشاهده / دریافت {asset.file_name}</a>}
        {asset?.sha256 && <small> · SHA-256 ثبت شد</small>}
      </div>}
      {run?.status === "failed" && <p role="alert">{run.error || status || "تولید ناموفق بود."}</p>}
      {error && <p role="alert">{error}</p>}
      <small>ویدئو و صدا تا زمان اتصال API دارای مجوز و بودجه قابل اجرا، به‌صورت لینک ابزار باقی می‌مانند؛ فرم، قابلیت غیرمتصل را فعال نشان نمی‌دهد.</small>
    </section>
  );
}
