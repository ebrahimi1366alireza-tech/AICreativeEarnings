"use client";

import { useState } from "react";
import { prepareDeliveryPack } from "../../lib/delivery-assistant.mjs";

const statusLabels: Record<string, string> = {
  blocked: "مسدود",
  revision_required: "نیازمند تکمیل، اصلاح یا تأیید QC",
  ready_for_human_approval: "آماده تأیید نهایی انسانی"
};

function lines(value: string) {
  return value.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
}

export default function DeliveryAssistant() {
  const [orderId, setOrderId] = useState("");
  const [brief, setBrief] = useState("");
  const [clientName, setClientName] = useState("");
  const [recipientReference, setRecipientReference] = useState("");
  const [deliveryChannel, setDeliveryChannel] = useState("");
  const [version, setVersion] = useState("");
  const [requiredAssetsText, setRequiredAssetsText] = useState("");
  const [includedAssetsText, setIncludedAssetsText] = useState("");
  const [format, setFormat] = useState("");
  const [qcStatus, setQcStatus] = useState("not_reviewed");
  const [rightsStatus, setRightsStatus] = useState("unknown");
  const [rightsEvidenceReference, setRightsEvidenceReference] = useState("");
  const [outstandingText, setOutstandingText] = useState("");
  const [deadline, setDeadline] = useState("");
  const [revisionNotes, setRevisionNotes] = useState("");
  const [result, setResult] = useState<ReturnType<typeof prepareDeliveryPack> | null>(null);

  function buildPack(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(prepareDeliveryPack({
      orderId, brief, clientName, recipientReference, deliveryChannel, version,
      requiredAssets: lines(requiredAssetsText),
      includedAssets: lines(includedAssetsText),
      format, qcStatus, rightsStatus, rightsEvidenceReference,
      outstanding: lines(outstandingText), deadline, revisionNotes
    }));
  }

  return (
    <section className="panel delivery-assistant">
      <div className="panel-head"><div><span className="eyebrow">DELIVERY ASSISTANT · HUMAN APPROVAL</span><h2>دستیار آماده‌سازی بسته تحویل</h2></div><span className="free-tag">بدون آپلود یا ارسال</span></div>
      <p className="hub-intro">اطلاعات سفارش، مقصد، فهرست فایل‌ها و وضعیت بازبینی را ثبت کن. این ابزار فقط بسته و پیش‌نویس تحویل می‌سازد؛ وجود یا سلامت فایل‌ها را بررسی نمی‌کند.</p>
      <form className="opportunity-form" onSubmit={buildPack}>
        <input required value={orderId} onChange={e => setOrderId(e.target.value)} placeholder="شناسه سفارش" aria-label="شناسه سفارش"/>
        <textarea required rows={2} value={brief} onChange={e => setBrief(e.target.value)} placeholder="شرح سفارش و خروجی مورد انتظار" aria-label="شرح سفارش"/>
        <input value={clientName} onChange={e => setClientName(e.target.value)} placeholder="نام مشتری، اختیاری" aria-label="نام مشتری"/>
        <input required value={recipientReference} onChange={e => setRecipientReference(e.target.value)} placeholder="شناسه دقیق گیرنده یا مقصد توافق‌شده" aria-label="شناسه گیرنده یا مقصد"/>
        <input required value={deliveryChannel} onChange={e => setDeliveryChannel(e.target.value)} placeholder="کانال توافق‌شده تحویل، مثلاً پورتال مشتری" aria-label="کانال تحویل"/>
        <input required value={version} onChange={e => setVersion(e.target.value)} placeholder="نسخه خروجی، مثلاً v2" aria-label="نسخه"/>
        <textarea rows={3} value={requiredAssetsText} onChange={e => setRequiredAssetsText(e.target.value)} placeholder={"فهرست فایل‌های موردنیاز، هر فایل در یک خط"} aria-label="فایل‌های موردنیاز"/>
        <textarea rows={3} value={includedAssetsText} onChange={e => setIncludedAssetsText(e.target.value)} placeholder={"فهرست فایل‌های آماده، هر فایل در یک خط"} aria-label="فایل‌های آماده"/>
        <input required value={format} onChange={e => setFormat(e.target.value)} placeholder="فرمت، ابعاد و مدت خروجی" aria-label="فرمت خروجی"/>
        <select value={qcStatus} onChange={e => setQcStatus(e.target.value)} aria-label="وضعیت کنترل کیفیت">
          <option value="not_reviewed">کنترل کیفیت انجام نشده</option>
          <option value="ready_for_human_review">فقط آماده بازبینی انسانی، هنوز تأیید نشده</option>
          <option value="revision_required">نیازمند اصلاح</option>
          <option value="blocked">مسدود</option>
          <option value="approved_for_manual_delivery">بازبینی انسانی انجام شد و برای تحویل دستی تأیید شد</option>
        </select>
        <select value={rightsStatus} onChange={e => setRightsStatus(e.target.value)} aria-label="وضعیت حقوق محتوا">
          <option value="unknown">حقوق یا مجوز نامشخص</option>
          <option value="confirmed_owned">مالکیت تأییدشده توسط کاربر</option>
          <option value="licensed">مجوز ثبت‌شده توسط کاربر</option>
          <option value="client_permission">اجازه مشتری ثبت شده</option>
          <option value="prohibited">استفاده تجاری ممنوع</option>
        </select>
        <input value={rightsEvidenceReference} onChange={e => setRightsEvidenceReference(e.target.value)} placeholder="مرجع مدرک مالکیت/مجوز/اجازه مشتری" aria-label="مرجع مدرک حقوق محتوا"/>
        <textarea rows={2} value={outstandingText} onChange={e => setOutstandingText(e.target.value)} placeholder={"اقدام‌ها و اصلاحات باقی‌مانده، هر مورد در یک خط"} aria-label="موارد باقی‌مانده"/>
        <input value={deadline} onChange={e => setDeadline(e.target.value)} placeholder="مهلت تحویل، اختیاری" aria-label="مهلت تحویل"/>
        <textarea rows={2} value={revisionNotes} onChange={e => setRevisionNotes(e.target.value)} placeholder="یادداشت نسخه و تغییرات انجام‌شده" aria-label="یادداشت اصلاحات"/>
        <button type="submit">ساخت بسته تحویل</button>
      </form>
      {result && <div className="discovery-assessment" role="status">
        <strong>{statusLabels[result.status]}</strong>
        <p>{result.decision}</p>
        {result.missing.length > 0 && <p>اطلاعات ثبت‌نشده: {result.missing.join("، ")}</p>}
        {result.absentAssets.length > 0 && <><strong>فایل‌های موردنیازِ فهرست‌نشده</strong><ul>{result.absentAssets.map(item => <li key={item}>{item}</li>)}</ul></>}
        {result.invalidAssets.length > 0 && <><strong>نام یا مسیر نامعتبر فایل‌ها</strong><ul>{result.invalidAssets.map((item, index) => <li key={index}>{item.name} · {item.list}</li>)}</ul></>}
        {result.outstanding.length > 0 && <><strong>موارد باز</strong><ul>{result.outstanding.map(item => <li key={item}>{item}</li>)}</ul></>}
        <strong>مانیفست فایل‌ها</strong>
        {result.manifest.length ? <ul>{result.manifest.map(item => <li key={item.name}>{item.name} · {item.version} · {item.format}</li>)}</ul> : <p>هنوز فایلی در فهرست خروجی ثبت نشده است.</p>}
        <strong>پیش‌نویس پیام مشتری</strong>
        <pre className="delivery-message-draft">{result.clientMessageDraft}</pre>
        <small>گیرنده: {result.recipientProvided ? result.recipientReference : "ثبت نشده"} · کانال: {result.deliveryChannel || "ثبت نشده"} · مهلت: {result.deadline || "ثبت نشده"} · QC: {result.qcStatus} · تأیید QC: {result.qcApprovalAttested ? "اظهار شده، مستقل راستی‌آزمایی نشده" : "ثبت نشده"} · حقوق: {result.rightsStatus} · مدرک حقوق: {result.rightsEvidenceVerification}</small>
        <ul>{result.limitations.map(item => <li key={item}>{item}</li>)}</ul>
        <strong>ارسال انجام نشده · آپلود انجام نشده · تأیید نهایی انسانی الزامی است.</strong>
      </div>}
    </section>
  );
}
