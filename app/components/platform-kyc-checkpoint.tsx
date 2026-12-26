"use client";

import { useState } from "react";
import { buildKycCheckpoint } from "@/lib/kyc-checkpoint.mjs";

const requirements = [
  { value: "passport identity document", label: "مدارک هویتی / پاسپورت" },
  { value: "face selfie liveness", label: "سلفی و زنده‌سنجی چهره" },
  { value: "address proof of address", label: "مدرک نشانی" },
  { value: "passport and face liveness", label: "پاسپورت + سلفی و زنده‌سنجی" },
] as const;

export default function PlatformKycCheckpoint() {
  const [platform, setPlatform] = useState("");
  const [verificationUrl, setVerificationUrl] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [requirement, setRequirement] = useState<(typeof requirements)[number]["value"]>("passport identity document");
  const [eligibilityReviewed, setEligibilityReviewed] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("برای هر پلتفرم، مسیر احراز هویت و منبع رسمی شرایط پذیرش را جدا ثبت کن.");

  async function save() {
    if (!platform.trim() || platform.trim().length > 120) {
      setNotice("ثبت انجام نشد: نام پلتفرم الزامی است و باید حداکثر ۱۲۰ نویسه باشد.");
      document.getElementById("kyc-platform")?.focus();
      return;
    }
    const prepared = buildKycCheckpoint({
      requirement,
      providerUrl: verificationUrl,
      evidenceUrl,
      platform: platform.trim(),
      eligibilityReviewed
    });
    if (!prepared.ok || !prepared.checkpoint) {
      setNotice("ثبت انجام نشد: " + prepared.error);
      const targetId = !verificationUrl.trim() ? "kyc-verification-url"
        : !evidenceUrl.trim() ? "kyc-evidence-url"
        : !eligibilityReviewed ? "kyc-eligibility-reviewed" : "kyc-verification-url";
      const target = document.getElementById(targetId);
      target?.focus();
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setBusy(true);
    setNotice("در حال ثبت مرحله KYC...");
    try {
      const description = [
        prepared.checkpoint.description,
        "منبع رسمی شرایط پذیرش: " + prepared.checkpoint.eligibilityEvidenceUrl,
        notes.trim() ? "یادداشت بررسی کاربر: " + notes.trim().slice(0, 500) : ""
      ].filter(Boolean).join("\n");
      const response = await fetch("/api/verification-handoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          actionType: prepared.checkpoint.actionType,
          title: "بررسی KYC · " + prepared.checkpoint.platform,
          description,
          providerUrl: prepared.checkpoint.providerUrl,
          platform: prepared.checkpoint.platform,
          eligibilityReviewed: prepared.checkpoint.eligibilityReviewed,
          eligibilityEvidenceUrl: prepared.checkpoint.eligibilityEvidenceUrl
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "ثبت checkpoint ناموفق بود.");
      setNotice("مرحله برای " + platform.trim() + " ثبت شد. بازکردن صفحه مقصد و ارائه مدارک فقط با اقدام خودت انجام می‌شود؛ ثبت این مورد به معنی تأیید KYC نیست.");
      setPlatform(""); setVerificationUrl(""); setEvidenceUrl(""); setNotes(""); setEligibilityReviewed(false);
      window.dispatchEvent(new Event("creativeops-kyc-checkpoint-created"));
    } catch (error) {
      setNotice("خطا در ثبت: " + (error instanceof Error ? error.message : "ثبت مرحله انجام نشد."));
    } finally { setBusy(false); }
  }

  return <section className="panel" id="platform-kyc-checkpoint">
    <div className="panel-head"><div><span className="eyebrow">PLATFORM KYC · MANUAL CHECKPOINT</span><h2>مدیریت مستقل احراز هویت پلتفرم‌ها</h2></div><span className="counter">بدون سرویس واسطه</span></div>
    <p className="handoff-note">این ابزار برای هر سایت جداگانه مسیر KYC را آماده می‌کند؛ مدارک و اطلاعات چهره در اپ ذخیره نمی‌شوند. تأیید رسمی فقط از طرف همان پلتفرم انجام می‌شود.</p>
    <div className="form-grid">
      <label>نام پلتفرم<input id="kyc-platform" value={platform} onChange={e=>setPlatform(e.target.value)} maxLength={120} required aria-required="true" placeholder="مثلاً یک سایت درآمدزایی" /></label>
      <label>نوع مرحله<select value={requirement} onChange={e=>setRequirement(e.target.value as typeof requirement)}>{requirements.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
      <label>پیوند رسمی صفحه احراز هویت<input id="kyc-verification-url" value={verificationUrl} onChange={e=>setVerificationUrl(e.target.value)} type="url" required aria-required="true" placeholder="https://..." /></label>
      <label>پیوند رسمی شرایط تابعیت و اقامت<input id="kyc-evidence-url" value={evidenceUrl} onChange={e=>setEvidenceUrl(e.target.value)} type="url" required aria-required="true" placeholder="https://..." /></label>
      <label className="full-width"><span><input id="kyc-eligibility-reviewed" type="checkbox" checked={eligibilityReviewed} onChange={e=>setEligibilityReviewed(e.target.checked)} /> من منبع رسمی پذیرش تابعیت، مدرک و کشور محل اقامت را بررسی کرده‌ام.</span></label>
      <label className="full-width">یادداشت بررسی (بدون اطلاعات حساس)<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500} placeholder="مثلاً وضعیت پذیرش پاسپورت ایرانی یا اقامت ارمنستان، فقط بر اساس منبع رسمی" rows={3} /></label>
    </div>
    <p className="handoff-note" role="status" aria-live="assertive" aria-atomic="true">{notice}</p>
    <div className="handoff-actions"><button type="button" disabled={busy} onClick={()=>void save()}>{busy ? "در حال ثبت..." : "ثبت مرحله KYC"}</button></div>
  </section>;
}
