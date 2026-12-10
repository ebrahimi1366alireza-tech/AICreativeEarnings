"use client";

import { useEffect, useState } from "react";

type Profile = {
  fullName: string;
  phone: string;
  location: string;
  profession: string;
  experienceYears: string;
  languages: string;
  bio: string;
};

const emptyProfile: Profile = {
  fullName: "", phone: "", location: "", profession: "",
  experienceYears: "", languages: "", bio: ""
};
const ownerProfile: Profile = {
  fullName: "Alireza Nazari Pirkoei", phone: "", location: "ارمنستان", profession: "سرآشپز اجرایی · متخصص آشپزی ایرانی و افغانی",
  experienceYears: "22", languages: "فارسی (مادری)، انگلیسی (محدود)، ترکی (محدود)", bio: "بیش از ۲۲ سال تجربه در آشپزی حرفه‌ای؛ تخصص در غذاهای ایرانی و افغانی، انواع کباب، فست‌فود و فینگر فود. تجربه کاری در استانبول و تفلیس. آشنایی با توسعه دستور غذا، برنامه‌ریزی منو و نگارش توضیحات غذا."
};

export default function ProfileEditor() {
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [connected, setConnected] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("پس از ورود، پروفایل کاری‌ات را تکمیل کن.");

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const statusResponse = await fetch("/api/auth/status", { cache: "no-store" });
        const status = statusResponse.ok ? await statusResponse.json() : null;
        if (!active) return;
        if (!status?.connected) {
          setConnected(false);
          setNotice("برای تکمیل و ذخیره پروفایل ابتدا وارد حساب شو.");
          return;
        }
        setConnected(true);
        const ownerResponse = await fetch("/api/job-intelligence/status", { cache: "no-store" });
        const ownerStatus = ownerResponse.ok ? await ownerResponse.json() : null;
        const owner = ownerStatus?.enabled === true;
        if (!active) return;
        setIsOwner(owner);
        const defaults = owner ? ownerProfile : emptyProfile;
        const response = await fetch("/api/profile", { cache: "no-store" });
        const data = response.ok ? await response.json() : null;
        if (active) {
          const saved = data?.profile && typeof data.profile === "object" ? data.profile : {};
          setProfile(Object.fromEntries(Object.entries({ ...defaults, ...saved }).map(([key, value]) => [key, typeof value === "string" && value.trim() ? value : defaults[key as keyof Profile]])) as Profile);
          setNotice(owner ? "پروفایل شخصی شما به حساب متصل است." : "پروفایل این حساب آماده تکمیل است.");
        }
      } catch {
        if (active) setNotice("وضعیت پروفایل بررسی نشد؛ اتصال را دوباره امتحان کن.");
      }
    }
    const onAuthChanged = () => { void loadProfile(); };
    void loadProfile();
    window.addEventListener("creativeops-auth-changed", onAuthChanged);
    return () => {
      active = false;
      window.removeEventListener("creativeops-auth-changed", onAuthChanged);
    };
  }, []);

  function change(field: keyof Profile, value: string) {
    setProfile(current => ({ ...current, [field]: value }));
  }

  const englishHeadline = "Executive Chef | Persian & Afghan Cuisine Specialist";
  const englishSummary = "Executive Chef with 22+ years of professional kitchen experience. Specialist in Persian and Afghan cuisine, kebabs, fast food, and finger foods. Work experience in Istanbul and Tbilisi; currently based in Armenia. Skilled in recipe development, menu planning, and clear menu and dish descriptions.";
  async function copyEnglishProfile() {
    try {
      await navigator.clipboard.writeText(`${englishHeadline}\n\n${englishSummary}`);
      setNotice("معرفی انگلیسی آماده کپی شد.");
    } catch {
      setNotice("کپی خودکار در این مرورگر در دسترس نیست؛ متن معرفی را انتخاب و کپی کن.");
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected) { setNotice("ابتدا وارد حساب شو."); return; }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/profile", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ذخیره پروفایل ناموفق بود.");
      setNotice("پروفایل در حساب کاربری ذخیره شد.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ذخیره پروفایل ناموفق بود.");
    } finally { setBusy(false); }
  }

  return (
    <section className="panel profile-editor" id="profile">
      <div className="panel-head"><div><span className="eyebrow">PERSONAL & WORK PROFILE</span><h2>تکمیل پروفایل</h2></div><span className="free-tag">ذخیره ابری</span></div>
      <p className="connection-intro">اطلاعات پایه و مهارت‌های کاری را ثبت کن تا برای تطبیق فرصت‌ها و آماده‌سازی درخواست‌ها استفاده شوند. شماره تلفن در این بخش فقط اطلاعات تماس است و به معنی تأیید شماره نیست.</p>
      {isOwner && <div className="panel" style={{marginBottom:14}}>
        <div className="panel-head"><div><strong>معرفی آماده برای پلتفرم‌های فریلنسری</strong><p className="connection-intro">{englishHeadline}</p></div><button type="button" onClick={copyEnglishProfile}>کپی معرفی انگلیسی</button></div>
        <p className="hub-intro">{englishSummary}</p>
        <small className="opportunity-meta">این متن پیش‌نویس معرفی شخصی شماست؛ پیش از انتشار در هر سایت، اطلاعات و شرایط همان پلتفرم را بررسی کن.</small>
      </div>}
      <form className="profile-form" onSubmit={save}>
        <label>نام و نام خانوادگی<input value={profile.fullName} onChange={e => change("fullName", e.target.value)} maxLength={120} autoComplete="name" required /></label>
        <label>شماره تماس (اختیاری)<input type="tel" value={profile.phone} onChange={e => change("phone", e.target.value)} maxLength={40} autoComplete="tel" /></label>
        <label>کشور / شهر فعلی<input value={profile.location} onChange={e => change("location", e.target.value)} maxLength={120} placeholder="مثلاً ایروان، ارمنستان" /></label>
        <label>عنوان شغلی و تخصص<input value={profile.profession} onChange={e => change("profession", e.target.value)} maxLength={120} placeholder="مثلاً سرآشپز اجرایی · آشپزی ایرانی" required /></label>
        <label>سابقه کار به سال<input inputMode="numeric" value={profile.experienceYears} onChange={e => change("experienceYears", e.target.value.replace(/\D/g, "").slice(0, 3))} maxLength={3} /></label>
        <label>زبان‌ها<input value={profile.languages} onChange={e => change("languages", e.target.value)} maxLength={160} placeholder="مثلاً فارسی، انگلیسی، ترکی" /></label>
        <label className="profile-bio">مهارت‌ها و معرفی کوتاه<textarea value={profile.bio} onChange={e => change("bio", e.target.value)} maxLength={1200} rows={4} placeholder="تخصص‌ها، نوع کارها و تجربه‌های مرتبط..." /></label>
        <button type="submit" disabled={!connected || busy}>{busy ? "در حال ذخیره..." : "ذخیره پروفایل"}</button>
      </form>
      <p className="connection-actions" role="status">{notice}</p>
      <p className="connection-safety">رمز عبور، تصویر مدرک هویتی، اطلاعات بانکی، کلید خصوصی و عبارت بازیابی کیف پول را اینجا وارد نکن.</p>
    </section>
  );
}
