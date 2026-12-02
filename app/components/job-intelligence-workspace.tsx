"use client";

import { useEffect, useState } from "react";

type CareerProfile = {
  headline: string;
  experience: string;
  skills: string;
  languages: string;
  targetRoles: string;
  targetCountries: string;
  workMode: string;
  visaSupport: string;
  salaryExpectation: string;
  notes: string;
};

const STORAGE_KEY = "creativeops-private-job-profile-v1";
const emptyProfile: CareerProfile = {
  headline: "",
  experience: "",
  skills: "",
  languages: "",
  targetRoles: "",
  targetCountries: "",
  workMode: "remote-or-relocation",
  visaSupport: "required",
  salaryExpectation: "",
  notes: ""
};

const fields: { key: keyof CareerProfile; label: string; placeholder: string; multiline?: boolean }[] = [
  { key: "headline", label: "عنوان حرفه‌ای", placeholder: "مثلاً Executive Chef | Persian Cuisine Specialist" },
  { key: "experience", label: "سوابق و تجربه کاری", placeholder: "سمت‌ها، سال‌های تجربه و مسئولیت‌های اصلی", multiline: true },
  { key: "skills", label: "مهارت‌ها", placeholder: "مهارت‌ها را با ویرگول جدا کن", multiline: true },
  { key: "languages", label: "زبان‌ها و سطح مهارت", placeholder: "مثلاً فارسی: زبان مادری، انگلیسی: پایه" },
  { key: "targetRoles", label: "عنوان‌های شغلی هدف", placeholder: "عنوان شغل‌های موردنظر", multiline: true },
  { key: "targetCountries", label: "کشورها و مناطق هدف", placeholder: "کشورهای موردنظر برای کار یا مهاجرت کاری", multiline: true },
  { key: "salaryExpectation", label: "حقوق مورد انتظار", placeholder: "مبلغ، ارز و دوره پرداخت" },
  { key: "notes", label: "ملاحظات دیگر", placeholder: "محدودیت‌ها، زمان شروع، نوع قرارداد و موارد مهم", multiline: true }
];

export default function JobIntelligenceWorkspace() {
  const [profile, setProfile] = useState<CareerProfile>(emptyProfile);
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setProfile({ ...emptyProfile, ...JSON.parse(raw) });
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setReady(true);
  }, []);

  function update(key: keyof CareerProfile, value: string) {
    setProfile(current => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    setSaved(true);
    window.dispatchEvent(new Event("creativeops-workspace-changed"));
  }

  function clearProfile() {
    localStorage.removeItem(STORAGE_KEY);
    setProfile(emptyProfile);
    setSaved(false);
    window.dispatchEvent(new Event("creativeops-workspace-changed"));
  }

  if (!ready) return <main className="app-shell" dir="rtl"><section className="panel">در حال بارگذاری پروفایل خصوصی…</section></main>;

  return (
    <main className="app-shell" dir="rtl">
      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">OWNER-ONLY · JOB INTELLIGENCE</span>
            <h1>دستیار خصوصی کاریابی</h1>
          </div>
          <span className="free-tag">فقط حساب مالک</span>
        </div>
        <p className="hub-intro">این ماژول از فرصت‌های درآمدی عمومی اپ جداست. ابتدا پروفایل شغلی را تکمیل می‌کنیم؛ سپس جست‌وجوی آگهی‌های عمومی، تطبیق شرایط، بررسی حمایت ویزا و آماده‌سازی درخواست به آن اضافه می‌شود.</p>
        <div className="notice">
          پروفایل در دستگاه ذخیره می‌شود و پس از ورود به حساب مالک، از همگام‌سازی ابری خصوصی فضای کاری نیز استفاده می‌کند. اتصال به LinkedIn، Indeed یا سرویس دیگری هنوز پیاده‌سازی نشده است. رمز عبور، اطلاعات ورود و مدارک هویتی را اینجا وارد نکن.
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><div><span className="eyebrow">PRIVATE CAREER PROFILE</span><h2>پروفایل حرفه‌ای</h2></div></div>
        <form onSubmit={save} className="form-grid">
          {fields.map(field => (
            <label className={field.multiline ? "field field-wide" : "field"} key={field.key}>
              <span>{field.label}</span>
              {field.multiline ? (
                <textarea rows={4} value={profile[field.key]} placeholder={field.placeholder} onChange={event => update(field.key, event.target.value)} />
              ) : (
                <input value={profile[field.key]} placeholder={field.placeholder} onChange={event => update(field.key, event.target.value)} />
              )}
            </label>
          ))}
          <label className="field">
            <span>نوع همکاری</span>
            <select value={profile.workMode} onChange={event => update("workMode", event.target.value)}>
              <option value="remote-or-relocation">دورکاری یا جابه‌جایی</option>
              <option value="remote">فقط دورکاری</option>
              <option value="relocation">فقط حضوری با امکان جابه‌جایی</option>
              <option value="hybrid">ترکیبی</option>
            </select>
          </label>
          <label className="field">
            <span>حمایت ویزا و بلیت</span>
            <select value={profile.visaSupport} onChange={event => update("visaSupport", event.target.value)}>
              <option value="required">ضروری است</option>
              <option value="preferred">ترجیحاً داشته باشد</option>
              <option value="not-required">نیازی نیست</option>
              <option value="unknown">هنوز مشخص نیست</option>
            </select>
          </label>
          <div className="field field-wide form-actions">
            <button className="primary-button" type="submit">ذخیره پروفایل خصوصی</button>
            <button className="secondary-button" type="button" onClick={clearProfile}>پاک‌کردن پروفایل</button>
            {saved && <span role="status">پروفایل ذخیره شد؛ همگام‌سازی ابری پس از ورود حساب مالک انجام می‌شود.</span>}
          </div>
        </form>
      </section>

      <section className="panel">
        <span className="eyebrow">NEXT IMPLEMENTATION STAGES</span>
        <h2>مراحل بعدی</h2>
        <ol className="workflow-list">
          <li><strong>ورود رزومه</strong><span>بارگذاری CV و استخراج سوابق با تأیید کاربر</span></li>
          <li><strong>جست‌وجوی جهانی</strong><span>آگهی‌های عمومی و رسمی، بدون ورود به حساب‌های شخصی یا دور زدن محدودیت‌ها</span></li>
          <li><strong>فیلتر ویزا و شرایط</strong><span>تفکیک حمایت ویزا، بلیت، زبان، حقوق و امکان درخواست از محل اقامت</span></li>
          <li><strong>تطبیق و آماده‌سازی</strong><span>امتیاز تطبیق با رزومه و آماده‌سازی CV یا نامه؛ ارسال فقط با تأیید کاربر</span></li>
          <li><strong>پیگیری درخواست‌ها</strong><span>ثبت وضعیت، مصاحبه، پاسخ کارفرما و مهلت‌ها در فضای خصوصی</span></li>
        </ol>
      </section>
      <p><a href="/">بازگشت به داشبورد اصلی</a></p>
    </main>
  );
}
