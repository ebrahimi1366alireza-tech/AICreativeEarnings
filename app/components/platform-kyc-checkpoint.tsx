"use client";

import { useState } from "react";

const requirements = [
  { value: "kyc_identity_details", label: "مدارک هویتی / پاسپورت" },
  { value: "face_liveness", label: "سلفی و زنده‌سنجی چهره" },
  { value: "kyc_address_proof", label: "مدرک نشانی" },
] as const;

export default function PlatformKycCheckpoint() {
  const [platform, setPlatform] = useState("");
  const [verificationUrl, setVerificationUrl] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [requirement, setRequirement] = useState<(typeof requirements)[number]["value"]>("kyc_identity_details");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("برای هر پلتفرم، مسیر احراز هویت و منبع رسمی شرایط پذیرش را جدا ثبت کن.");

  function validHttps(value: string) {
    try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }
    catch { return false; }
  }

  async function save() {
    const missingMessage = !platform.trim()
      ? "ابتدا نام پلتفرم را وارد کن."
      : platform.trim().length > 120
        ? "نام پلتفرم نباید بیشتر از ۱۲۰ نویسه باشد."
        : !validHttps(verificationUrl)
          ? "پیوند رسمی احراز هویت باید HTTPS معتبر باشد."
          : !validHttps(evidenceUrl)
            ? "پیوند رسمی شرایط تابعیت و اقامت باید HTTPS معتبر باشد."
            : "";
    if (missingMessage) {
      setNotice("ثبت انجام نشد: " + missingMessage);
      const targetId = !platform.trim() || platform.trim().length > 120
        ? "kyc-platform"
        : !validHttps(verificationUrl) ? "kyc-verification-url" : "kyc-evidence-url";
      const target = document.getElementById(targetId);
      target?.focus();
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    setNotice("در حال ثبت مرحله KYC...");
    try {
      const description = [
        "این مورد یک checkpoint مدیریتی است، نه تأیید هویت.",
        "نوع مرحله: " + requirements.find(x => x.value === requirement)!.label,
        "منبع رسمی شرایط پذیرش: " + evidenceUrl.trim(),
        notes.trim() ? "یادداشت بررسی کاربر: " + notes.trim().slice(0, 500) : "",
        "پذیرش تابعیت، محل اقامت و مدرک هنوز فقط در صورت وجود سند رسمی قابل علامت‌گذاری است."
      ].filter(Boolean).join("\n");
      const response = await fetch("/api/verification-handoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          actionType: requirement,
          title: "بررسی KYC · " + platform.trim(),
          description,
          providerUrl: verificationUrl.trim(),
          platform: platform.trim()
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "ثبت checkpoint ناموفق بود.");
      setNotice("مرحله برای " + platform.trim() + " ثبت شد. بازکردن صفحه مقصد و ارائه مدارک فقط با اقدام خودت انجام می‌شود؛ ثبت این مورد به معنی تأیید KYC نیست.");
      setPlatform(""); setVerificationUrl(""); setEvidenceUrl(""); setNotes("");
      window.dispatchEvent(new Event("creativeops-kyc-checkpoint-created"));
    } catch (error) {
      setNotice("خطا در ثبت: " + (error instanceof Error ? error.message : "ثبت مرحله انجام نشد."));
    } finally { setBusy(false); }
  }

  return <section className="panel" id="platform-kyc-checkpoint">
    <div className="panel-head"><div><span className="eyebrow">PLATFORM KYC · MANUAL CHECKPOINT</span><h2>مدیریت مستقل احراز هویت پلتفرم‌ها</h2></div><span className="counter">بدون سرویس واسطه</span></div>
    <p className="handoff-note">این ابزار KYC را برای هر سایت جداگانه پیگیری می‌کند؛ مدارک و اطلاعات چهره در اپ ذخیره نمی‌شوند. تأیید رسمی فقط از طرف همان پلتفرم انجام می‌شود.</p>
    <div className="form-grid">
      <label>نام پلتفرم<input id="kyc-platform" value={platform} onChange={e=>setPlatform(e.target.value)} maxLength={120} required aria-required="true" placeholder="مثلاً یک سایت درآمدزایی" /></label>
      <label>نوع مرحله<select value={requirement} onChange={e=>setRequirement(e.target.value as typeof requirement)}>{requirements.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
      <label>پیوند رسمی صفحه احراز هویت<input id="kyc-verification-url" value={verificationUrl} onChange={e=>setVerificationUrl(e.target.value)} type="url" required aria-required="true" placeholder="https://..." /></label>
      <label>پیوند رسمی شرایط تابعیت و اقامت<input id="kyc-evidence-url" value={evidenceUrl} onChange={e=>setEvidenceUrl(e.target.value)} type="url" required aria-required="true" placeholder="https://..." /></label>
      <label className="full-width">یادداشت بررسی (بدون اطلاعات حساس)<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500} placeholder="مثلاً وضعیت پذیرش پاسپورت ایرانی یا اقامت ارمنستان، فقط بر اساس منبع رسمی" rows={3} /></label>
    </div>
    <p className="handoff-note" role="status" aria-live="assertive" aria-atomic="true">{notice}</p>
    <div className="handoff-actions"><button type="button" disabled={busy} onClick={()=>void save()}>{busy ? "در حال ثبت..." : "ثبت مرحله KYC"}</button></div>
  </section>;
}
