"use client";

import { useEffect, useRef, useState } from "react";

type CreativeAsset = {
  assetId: string;
  mimeType: string;
  byteLength: number;
  sha256: string;
  status: string;
};

type CreativeJob = {
  jobId: string;
  state: string;
  capability: string;
  result?: {
    draft?: string;
    outputType?: string;
    assets?: CreativeAsset[];
    status?: string;
    checks?: Array<{ id: string; passed: boolean; severity: string; message: string }>;
    warnings?: string[];
    humanReviewRequired?: boolean;
  } | null;
  error?: string | null;
};

const CAPABILITIES = [
  ["text", "تولید متن"],
  ["translation", "ترجمه"],
  ["image", "تولید تصویر"],
  ["video", "تولید ویدئو"],
  ["audio", "تولید صوت"],
  ["quality", "کنترل کیفیت متن"]
];

const STATUS_LABELS: Record<string, string> = {
  queued: "در صف میزبان اختصاصی",
  running: "در حال اجرا روی میزبان اختصاصی",
  review_required: "آماده بازبینی انسانی",
  failed: "اجرا ناموفق",
  cancelled: "لغو شده"
};

export default function LocalCreativeEngine() {
  const [capability, setCapability] = useState("text");
  const [brief, setBrief] = useState("");
  const [language, setLanguage] = useState("فارسی");
  const [audience, setAudience] = useState("");
  const [platform, setPlatform] = useState("");
  const [style, setStyle] = useState("شفاف، طبیعی و حرفه‌ای");
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState<CreativeJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pollLock = useRef(false);
  const pollDone = useRef(false);

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    pollDone.current = false;
    const poll = async () => {
      if (!active || pollLock.current || pollDone.current) return;
      pollLock.current = true;
      try {
        const response = await fetch(`/api/creative-engine/jobs?jobId=${encodeURIComponent(jobId)}`, {
          cache: "no-store"
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok !== true || !data.job) {
          throw new Error(data.error || "خواندن وضعیت وظیفه انجام نشد.");
        }
        if (!active) return;
        setJob(data.job as CreativeJob);
        if (["review_required", "failed", "cancelled"].includes(data.job.state)) {
          pollDone.current = true;
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "ارتباط با میزبان محلی برقرار نشد.");
      } finally {
        pollLock.current = false;
      }
    };
    void poll();
    const timer = window.setInterval(poll, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [jobId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !brief.trim()) return;
    setBusy(true);
    setError("");
    setJob(null);
    setJobId("");
    try {
      const payload = capability === "quality"
        ? { output: brief.trim() }
        : {
            brief: brief.trim(),
            language,
            audience: audience.trim(),
            platform: platform.trim(),
            style
          };
      const response = await fetch("/api/creative-engine/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          capability,
          payload,
          idempotencyKey: crypto.randomUUID()
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true || typeof data.job?.jobId !== "string") {
        throw new Error(data.error || "ثبت کار در صف موتور محلی انجام نشد.");
      }
      setJob(data.job as CreativeJob);
      setJobId(data.job.jobId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ثبت درخواست انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  const result = job?.result;
  const assets = Array.isArray(result?.assets) ? result.assets : [];

  return (
    <section className="discovery-assessment local-creative-engine" style={{ marginTop: 16 }}>
      <strong>موتور تولید محتوای اختصاصی · Self-hosted</strong>
      <p>این مسیر فقط از مدل‌ها و فایل‌های نصب‌شده روی میزبان اختصاصی استفاده می‌کند. هیچ سرویس خارجی یا مسیر پولی جایگزین نمی‌شود. تا آماده‌شدن میزبان و HTTPS Relay، درخواست با خطای روشن متوقف خواهد شد.</p>
      <form className="local-creative-form" onSubmit={submit}>
        <label htmlFor="local-creative-capability">نوع کار</label>
        <select id="local-creative-capability" value={capability} onChange={event => setCapability(event.target.value)} disabled={busy || Boolean(jobId && !pollDone.current)}>
          {CAPABILITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label htmlFor="local-creative-brief">{capability === "quality" ? "متنی که باید بررسی شود" : "بریف یا دستور تولید"}</label>
        <textarea
          id="local-creative-brief"
          required
          rows={4}
          maxLength={capability === "quality" ? 30000 : 12000}
          value={brief}
          onChange={event => setBrief(event.target.value)}
          placeholder={capability === "quality" ? "متن خروجی را برای کنترل کیفیت وارد کن..." : "شرح دقیق محتوای موردنظر را بنویس..."}
        />
        {capability !== "quality" && <>
          <label htmlFor="local-creative-language">زبان خروجی</label>
          <input id="local-creative-language" maxLength={80} value={language} onChange={event => setLanguage(event.target.value)} />
          <label htmlFor="local-creative-audience">مخاطب هدف (اختیاری)</label>
          <input id="local-creative-audience" maxLength={240} value={audience} onChange={event => setAudience(event.target.value)} />
          <label htmlFor="local-creative-platform">پلتفرم مقصد (اختیاری)</label>
          <input id="local-creative-platform" maxLength={120} value={platform} onChange={event => setPlatform(event.target.value)} />
          <label htmlFor="local-creative-style">سبک خروجی</label>
          <input id="local-creative-style" maxLength={240} value={style} onChange={event => setStyle(event.target.value)} />
        </>}
        <button type="submit" disabled={busy || !brief.trim() || Boolean(jobId && !pollDone.current)}>
          {busy ? "در حال ثبت..." : "ثبت در صف موتور اختصاصی"}
        </button>
      </form>

      {jobId && <p>شناسه وظیفه: <code>{jobId}</code></p>}
      {job && <p role="status">وضعیت: {STATUS_LABELS[job.state] || job.state}</p>}
      {job?.state === "failed" && <p role="alert">کد خطا: <code>{job.error || "creative_job_failed"}</code></p>}
      {result?.draft && <div style={{ whiteSpace: "pre-wrap", marginTop: 12 }}>
        <strong>پیش‌نویس تولیدشده</strong>
        <p>{result.draft}</p>
      </div>}
      {result?.checks && <div>
        <strong>گزارش کنترل کیفیت</strong>
        <ul>{result.checks.map(check => <li key={check.id}>{check.passed ? "✓" : "!"} {check.message}</li>)}</ul>
        <small>این بررسی خودکار جایگزین بررسی صحت، حقوق محتوا و تأیید انسانی نیست.</small>
      </div>}
      {assets.length > 0 && <div>
        <strong>فایل‌های خصوصی تولیدشده</strong>
        <ul>{assets.map(asset => <li key={asset.assetId}>
          {asset.mimeType} · {(asset.byteLength / 1024 / 1024).toFixed(2)} MB · {asset.status}
          {" · "}<a href={`/api/creative-engine/assets/${asset.assetId}`} download>دریافت فایل</a>
          <small style={{ display: "block" }}>SHA-256: <code>{asset.sha256}</code></small>
        </li>)}</ul>
      </div>}
      {result?.humanReviewRequired && <p>این خروجی پیش‌نویس خصوصی است و پیش از استفاده یا تحویل، بازبینی انسانی لازم دارد.</p>}
      {error && <p role="alert">{error}</p>}
      {jobId && pollDone.current && <button type="button" onClick={() => { setJobId(""); setJob(null); setBrief(""); setError(""); }}>کار جدید</button>}
    </section>
  );
}
