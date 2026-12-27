"use client";

import { useEffect, useRef, useState } from "react";
import { opportunityDedupeKey, reviewSingleOpportunity, summarizeOpportunityReviews } from "../../lib/opportunity-batch-review.mjs";

type Props<T extends { id: string; title: string; platform: string; reviewedAt?: string }> = { opportunities: T[]; onUpdate: (rows: T[]) => void };

export default function OpportunityBatchReview<T extends { id: string; title: string; platform: string; reviewedAt?: string }>({ opportunities, onUpdate }: Props<T>) {
  const [running, setRunning] = useState(false);
  const [processed, setProcessed] = useState(0);
  const [notice, setNotice] = useState("");
  const [lastSummary, setLastSummary] = useState<ReturnType<typeof summarizeOpportunityReviews> | null>(null);
  const autoAttemptedIds = useRef(new Set<string>());

  async function processAll() {
    if (running || opportunities.length === 0) return;
    setRunning(true);
    setProcessed(0);
    setNotice("");
    const firstByKey = new Map<string, string>();
    for (const item of opportunities) {
      const key = opportunityDedupeKey(item);
      if (key && !firstByKey.has(key)) firstByKey.set(key, item.id);
    }
    const updated: T[] = [];
    const chunkSize = 25;
    try {
      for (let start = 0; start < opportunities.length; start += chunkSize) {
        const chunk = opportunities.slice(start, start + chunkSize).map(item => {
          const key = opportunityDedupeKey(item);
          const firstId = key ? firstByKey.get(key) || "" : "";
          return reviewSingleOpportunity(item as any, firstId && firstId !== item.id ? firstId : "") as unknown as T;
        });
        updated.push(...chunk);
        onUpdate([...updated, ...opportunities.slice(updated.length)]);
        setProcessed(updated.length);
        await new Promise(resolve => window.setTimeout(resolve, 0));
      }
      const summary = summarizeOpportunityReviews(updated);
      setLastSummary(summary);
      localStorage.setItem("creativeops-opportunity-review-summary-v2", JSON.stringify({
        ...summary, completedAt: new Date().toISOString(), version: 2,
        note: "بررسی قواعدی محلی؛ بدون راستی‌آزمایی مستقل منابع یا اقدام خارجی"
      }));
      setNotice("بررسی دسته‌ای تمام شد. نتایج در فهرست فرصت‌های همین دستگاه ذخیره شدند؛ موارد نامشخص حذف نشده‌اند.");
    } catch {
      setNotice("پردازش متوقف شد. مواردی که تا این مرحله بررسی شده‌اند ذخیره شده‌اند؛ دوباره اجرا کن تا کل فهرست تکمیل شود.");
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    if (running || opportunities.length === 0) return;
    const pending = opportunities.filter(item => !item.reviewedAt && !autoAttemptedIds.current.has(item.id));
    if (pending.length === 0) return;
    pending.forEach(item => autoAttemptedIds.current.add(item.id));
    void processAll();
  }, [opportunities, running]);

  const summary = lastSummary || summarizeOpportunityReviews(opportunities);
  return (
    <section className="panel" aria-label="بررسی دسته‌ای فرصت‌ها" style={{ marginBottom: 18 }}>
      <div className="panel-head">
        <div><span className="eyebrow">BATCH OPPORTUNITY REVIEW</span><h2>فیلتر دسته‌ای همه فرصت‌ها</h2></div>
        <span className="free-tag">محلی · بدون هزینه API</span>
      </div>
      <p className="hub-intro">تمام {opportunities.length.toLocaleString("fa-IR")} فرصت ذخیره‌شده در این دستگاه با قواعد محلی بررسی می‌شوند. پذیرش پاسپورت ایرانی و محدودیت تحریمی فقط با داده صریح و سند رسمی می‌تواند باعث رد شود؛ شرط اقامت یا نداشتن اجازه اقامت به‌تنهایی رد خودکار نیست. لینک‌ها از اینجا بازبینی محتوایی نمی‌شوند، بنابراین موارد نامشخص برای بررسی انسانی باقی می‌مانند. روش پرداخت فیات و رمزارز بدون اولویت است.</p>
      <div className="income-manager-stats">
        <div><small>کل فرصت‌ها</small><strong>{summary.total.toLocaleString("fa-IR")}</strong></div>
        <div><small>نیازمند بررسی</small><strong>{summary.reviewRequired.toLocaleString("fa-IR")}</strong></div>
        <div><small>ردشده با شرط صریح</small><strong>{summary.ineligible.toLocaleString("fa-IR")}</strong></div>
        <div><small>تکراری احتمالی</small><strong>{summary.possibleDuplicates.toLocaleString("fa-IR")}</strong></div>
      </div>
      {running && <div role="status" style={{ marginTop: 12 }}>
        <p>پردازش: {processed.toLocaleString("fa-IR")} از {opportunities.length.toLocaleString("fa-IR")}</p>
        <progress max={Math.max(opportunities.length, 1)} value={processed} style={{ width: "100%" }} />
      </div>}
      <button type="button" className="primary-button" onClick={processAll} disabled={running || opportunities.length === 0}>
        {running ? "در حال بررسی دسته‌ای..." : "فیلتر و بررسی همه فرصت‌ها"}
      </button>
      {notice && <p className="backup-notice" role="status">{notice}</p>}
      <p className="hub-footnote">وضعیت «واجد شرایط» خودکار صادر نمی‌شود. فقط محدودیت صریح و هزینه اجباریِ ثبت‌شده می‌تواند باعث رد شود. تشخیص تکراری صرفاً برچسب می‌زند و هیچ رکوردی را حذف یا ادغام نمی‌کند. بررسی فعلی قواعدی است، نه تحقیق زنده درباره ۳۱۴ منبع.</p>
    </section>
  );
}
