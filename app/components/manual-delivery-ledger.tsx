"use client";

import { useEffect, useState } from "react";

type DeliveryState = {
  reviewApproved: boolean;
  delivery: null | { id: string; delivery_status: string; destination_label: string; confirmed_at: string };
  earnings: null | { currency: string; expected_amount: string; received_amount: string | null; fee_amount: string; payment_status: string; verification_status: string; transaction_reference: string; evidence_reference: string; payment_date: string | null; notes: string };
};

const initialDelivery = { destinationLabel: "", externalReference: "", proofReference: "", notes: "" };
const initialEarnings = { currency: "USDT", expectedAmount: "", receivedAmount: "", feeAmount: "0", paymentStatus: "pending", transactionReference: "", evidenceReference: "", paymentDate: "", notes: "" };
type EarningsAuditSummary = {
  status: string;
  netReceivedAmount: string;
  difference: string;
  referenceRecorded: boolean;
  referenceVerification: string;
  followUpDraft: string;
};

export default function ManualDeliveryLedger({ runId }: { runId: string }) {
  const [state, setState] = useState<DeliveryState | null>(null);
  const [delivery, setDelivery] = useState(initialDelivery);
  const [earning, setEarning] = useState(initialEarnings);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [auditSummary, setAuditSummary] = useState<EarningsAuditSummary | null>(null);
  const endpoint = `/api/assistants/jobs/${encodeURIComponent(runId)}/delivery`;

  async function refresh() {
    const response = await fetch(endpoint, { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok !== true) throw new Error(data.error || "خواندن وضعیت تحویل انجام نشد.");
    setState(data);
    if (data.earnings) {
      setEarning(current => ({
        ...current,
        currency: data.earnings.currency || "USDT",
        expectedAmount: data.earnings.expected_amount || "",
        receivedAmount: data.earnings.received_amount || "",
        feeAmount: data.earnings.fee_amount || "0",
        paymentStatus: data.earnings.payment_status || "pending",
        transactionReference: data.earnings.transaction_reference || "",
        evidenceReference: data.earnings.evidence_reference || "",
        paymentDate: data.earnings.payment_date || "",
        notes: data.earnings.notes || ""
      }));
    }
  }

  useEffect(() => {
    let active = true;
    fetch(endpoint, { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok !== true) throw new Error(data.error || "خواندن وضعیت تحویل انجام نشد.");
        if (active) {
          setState(data);
          if (data.earnings) setEarning(current => ({
            ...current,
            currency: data.earnings.currency || "USDT",
            expectedAmount: data.earnings.expected_amount || "",
            receivedAmount: data.earnings.received_amount || "",
            feeAmount: data.earnings.fee_amount || "0",
            paymentStatus: data.earnings.payment_status || "pending",
            transactionReference: data.earnings.transaction_reference || "",
            evidenceReference: data.earnings.evidence_reference || "",
            paymentDate: data.earnings.payment_date || "",
            notes: data.earnings.notes || ""
          }));
        }
      })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : "وضعیت تحویل در دسترس نیست."); });
    return () => { active = false; };
  }, [endpoint]);

  async function submitDelivery(event: React.FormEvent) {
    event.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...delivery, confirmed: true })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) throw new Error(data.error || "ثبت تحویل انجام نشد.");
      setMessage(data.message || "تحویل ثبت شد.");
      setConfirmed(false);
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "ثبت تحویل انجام نشد."); }
    finally { setBusy(false); }
  }

  async function submitEarning(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/assistants/jobs/${encodeURIComponent(runId)}/earnings`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(earning)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) throw new Error(data.error || "ثبت درآمد انجام نشد.");
      setMessage(data.message || "اطلاعات درآمد ثبت شد.");
      setAuditSummary(data.audit && typeof data.audit.status === "string" ? data.audit as EarningsAuditSummary : null);
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "ثبت درآمد انجام نشد."); }
    finally { setBusy(false); }
  }

  const updateDelivery = (key: keyof typeof initialDelivery, value: string) => setDelivery(current => ({ ...current, [key]: value }));
  const updateEarning = (key: keyof typeof initialEarnings, value: string) => {
    setEarning(current => ({ ...current, [key]: value }));
    setAuditSummary(null);
  };

  return <section style={{ marginTop: 12, padding: 12, border: "1px solid var(--line, #777)", borderRadius: 12 }}>
    <strong>ثبت تحویل و دفتر درآمد</strong>
    {!state && <p className="opportunity-meta">وضعیت تحویل در حال بارگذاری است یا migration پایگاه داده هنوز اعمال نشده است.</p>}
    {state && !state.reviewApproved && <p className="opportunity-meta">ثبت تحویل پس از تأیید انسانی همین نسخه از خروجی فعال می‌شود.</p>}
    {state?.reviewApproved && !state.delivery && <form onSubmit={submitDelivery} style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <p className="opportunity-meta">این فرم فقط بعد از اینکه خودت فایل را از مسیر توافق‌شده تحویل دادی استفاده می‌شود. هیچ پیامی ارسال یا فایلی بارگذاری نمی‌شود.</p>
      <input required maxLength={180} value={delivery.destinationLabel} onChange={e => updateDelivery("destinationLabel", e.target.value)} placeholder="مقصد یا کانال تحویل، مثلاً پورتال مشتری" aria-label="مقصد تحویل" />
      <input maxLength={1000} value={delivery.externalReference} onChange={e => updateDelivery("externalReference", e.target.value)} placeholder="شناسه سفارش یا مرجع تحویل، اختیاری" aria-label="مرجع تحویل" />
      <input maxLength={2000} value={delivery.proofReference} onChange={e => updateDelivery("proofReference", e.target.value)} placeholder="لینک یا مرجع مدرک تحویل، اختیاری" aria-label="مدرک تحویل" />
      <textarea rows={2} maxLength={3000} value={delivery.notes} onChange={e => updateDelivery("notes", e.target.value)} placeholder="یادداشت، اختیاری" aria-label="یادداشت تحویل" />
      <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
        <span>تأیید می‌کنم تحویل این نسخه را شخصاً خارج از برنامه انجام داده‌ام.</span>
      </label>
      <button type="submit" disabled={busy || !confirmed}>{busy ? "در حال ثبت..." : "ثبت تأیید تحویل دستی"}</button>
    </form>}
    {state?.delivery && <>
      <p>وضعیت تحویل: <strong>تحویل دستی با تأیید کاربر</strong></p>
      <p className="opportunity-meta">مقصد: {state.delivery.destination_label} · {state.delivery.confirmed_at ? new Date(state.delivery.confirmed_at).toLocaleString() : ""}</p>
      {state.earnings && <p className="opportunity-meta">دفتر درآمد: {state.earnings.expected_amount} {state.earnings.currency} · وضعیت پرداخت: {state.earnings.payment_status} · راستی‌آزمایی: فقط اظهار کاربر</p>}
      <form onSubmit={submitEarning} style={{ display: "grid", gap: 8, marginTop: 10 }}>
        <strong>ثبت یا به‌روزرسانی وضعیت پرداخت</strong>
        <input required maxLength={20} value={earning.currency} onChange={e => updateEarning("currency", e.target.value)} placeholder="ارز، مانند USDT" aria-label="ارز" />
        <input required inputMode="decimal" value={earning.expectedAmount} onChange={e => updateEarning("expectedAmount", e.target.value)} placeholder="مبلغ خالص مورد انتظار" aria-label="مبلغ مورد انتظار" />
        <input inputMode="decimal" value={earning.receivedAmount} onChange={e => updateEarning("receivedAmount", e.target.value)} placeholder="مبلغ ناخالص دریافتی، اختیاری" aria-label="مبلغ دریافتی" />
        <input inputMode="decimal" value={earning.feeAmount} onChange={e => updateEarning("feeAmount", e.target.value)} placeholder="کارمزد" aria-label="کارمزد" />
        <select value={earning.paymentStatus} onChange={e => updateEarning("paymentStatus", e.target.value)} aria-label="وضعیت پرداخت">
          <option value="pending">در انتظار پرداخت</option><option value="received">دریافت‌شده، به اظهار کاربر</option><option value="disputed">مورد اختلاف</option><option value="refunded">بازپرداخت‌شده، به اظهار کاربر</option>
        </select>
        <input value={earning.transactionReference} onChange={e => updateEarning("transactionReference", e.target.value)} placeholder="شناسه تراکنش، اختیاری" aria-label="شناسه تراکنش" />
        <input value={earning.evidenceReference} onChange={e => updateEarning("evidenceReference", e.target.value)} placeholder="لینک مدرک پرداخت، اختیاری" aria-label="مدرک پرداخت" />
        <input type="date" value={earning.paymentDate} onChange={e => updateEarning("paymentDate", e.target.value)} aria-label="تاریخ پرداخت" />
        <textarea rows={2} value={earning.notes} onChange={e => updateEarning("notes", e.target.value)} placeholder="یادداشت، اختیاری" aria-label="یادداشت درآمد" />
        <p className="opportunity-meta">مبالغ و شناسه تراکنش فقط به‌عنوان اطلاعات اظهارشده ثبت می‌شوند؛ کیف پول یا بلاکچین بررسی نمی‌شود و پرداخت تأییدشده محسوب نمی‌شود.</p>
        <button type="submit" disabled={busy}>{busy ? "در حال ثبت..." : "ثبت دفتر درآمد"}</button>
      </form>
    </>}
    {auditSummary && <div className="discovery-assessment" role="status" style={{ marginTop: 10 }}>
      <strong>نتیجه حسابرسی مبلغ: {
        auditSummary.status === "amount_mismatch" ? "مغایرت مبلغ" :
        auditSummary.status === "received_reference_recorded" ? "مبلغ با مرجع ثبت‌شده تطبیق دارد" :
        auditSummary.status === "received_unreferenced" ? "دریافت ثبت شده، بدون مرجع تراکنش" :
        auditSummary.status === "pending_payment" ? "در انتظار پرداخت" :
        auditSummary.status === "disputed" ? "پرداخت مورد اختلاف" :
        auditSummary.status === "refunded" ? "بازپرداخت‌شده، به اظهار کاربر" : auditSummary.status
      }</strong>
      {auditSummary.netReceivedAmount && <p>خالص دریافتی پس از کسر کارمزد: {auditSummary.netReceivedAmount}</p>}
      {auditSummary.status === "amount_mismatch" && <p>اختلاف با مبلغ مورد انتظار: {auditSummary.difference}. مبلغ واردشده با انتظار ثبت‌شده برابر نیست.</p>}
      <p className="opportunity-meta">مرجع تراکنش: {auditSummary.referenceRecorded ? "ثبت شده، اما مستقل تأیید نشده" : "ثبت نشده"} · وضعیت مدرک: {auditSummary.referenceVerification === "not_verified" ? "تأییدنشده" : auditSummary.referenceVerification}</p>
      {auditSummary.followUpDraft && <details><summary>متن پیشنهادی پیگیری پرداخت</summary><p style={{ whiteSpace: "pre-wrap" }}>{auditSummary.followUpDraft}</p></details>}
      <p className="opportunity-meta">این حسابرسی فقط بر اساس اطلاعات واردشده است؛ کیف پول یا بلاکچین بررسی نشده است.</p>
    </div>}
    {message && <p className="backup-notice" role="status">{message}</p>}
  </section>;
}
