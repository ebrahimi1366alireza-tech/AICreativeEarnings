"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Stage = "not_started" | "started" | "submitted" | "verified" | "blocked";
type Pending = { name: string; stage: Stage };
const STORAGE_KEY = "creativeops-platform-registration-v1";
const labels: Record<Stage, string> = {
  not_started: "شروع نشده",
  started: "ثبت‌نام نیمه‌تمام، اقدام لازم",
  submitted: "ارسال شده، منتظر پاسخ سایت",
  verified: "حساب تأیید شده",
  blocked: "متوقف / نامجاز"
};

export default function ApprovalCenter() {
  const [items, setItems] = useState<Pending[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const stages = raw ? JSON.parse(raw) as Record<string, Stage> : {};
      setItems(Object.entries(stages)
        .filter(([, stage]) => stage === "started" || stage === "submitted")
        .map(([name, stage]) => ({ name, stage })));
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    refresh();
    setReady(true);
    const onChange = () => refresh();
    window.addEventListener("creativeops-registration-changed", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("creativeops-registration-changed", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [refresh]);

  const actionable = useMemo(() => items.filter(item => item.stage === "started"), [items]);
  const waiting = items.length - actionable.length;

  return (
    <section className="panel approval-center" id="approval-center">
      <div className="panel-head">
        <div><span className="eyebrow">ONE PLACE · ACTION QUEUE</span><h2>مرکز پیگیری و تأییدها</h2></div>
        <span className="free-tag">{ready ? actionable.length + waiting : "…"} مورد باز</span>
      </div>
      <p className="hub-intro">همه کارهایی که واقعاً به اقدام تو نیاز دارند در همین بخش جمع می‌شوند. برای ثبت‌نام‌های نیمه‌تمام، سایت و مرحله بعد مشخص است؛ موارد ارسال‌شده فقط تا دریافت پاسخ پیگیری می‌شوند و دوباره از تو تأیید نمی‌خواهند.</p>
      <div className="approval-summary">
        <div><strong>{actionable.length}</strong><span>اقدام لازم از طرف تو</span></div>
        <div><strong>{waiting}</strong><span>منتظر پاسخ پلتفرم</span></div>
      </div>
      {actionable.length === 0 && waiting === 0 ? (
        <div className="approval-empty"><strong>فعلاً کاری در صف تأیید نیست.</strong><p>وقتی ثبت‌نامی به مرحله اقدام انسانی برسد، همین‌جا ظاهر می‌شود.</p></div>
      ) : (
        <div className="approval-list">
          {items.map(item => (
            <article className="approval-item" key={item.name}>
              <div><strong>{item.name}</strong><small>{labels[item.stage]}</small></div>
              <a href="#platform-registration">رفتن به جزئیات ثبت‌نام ↗</a>
            </article>
          ))}
        </div>
      )}
      <div className="approval-footnote">
        <strong>ایمیل‌های تأیید:</strong> اتصال Gmail به این اپ هنوز از طریق OAuth و سمت سرور پیاده‌سازی نشده است؛ بنابراین این صفحه فعلاً ادعای خواندن خودکار ایمیل یا کد ورود ندارد. اتصال Gmail در ChatGPT جدا از اتصال Gmail داخل اپ است. کدهای یک‌بارمصرف نباید در تاریخچه یا فضای ذخیره‌سازی اپ نگهداری شوند.
      </div>
    </section>
  );
}
