"use client";

import { useEffect, useState } from "react";

type AuthStatus = {
  connected: boolean;
  profile: { id: string; email?: string | null; phone?: string | null; identifier?: string | null; name?: string } | null;
  emailAuthConfigured?: boolean;
  phoneAuthUiEnabled?: boolean;
};

const PHONE_COUNTRY_CODES = [
  { value: "+374", label: "ارمنستان +374" },
  { value: "+98", label: "ایران +98" }
];

function normalizeLocalPhone(value: string) {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

export default function AccountConnections() {
  const [wallet, setWallet] = useState("");
  const [saved, setSaved] = useState(false);
  const [auth, setAuth] = useState<AuthStatus>({ connected: false, profile: null });
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [phoneCountryCode, setPhoneCountryCode] = useState("+374");
  const [phoneLocal, setPhoneLocal] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneMode, setPhoneMode] = useState<"login" | "signup">("signup");
  const [phoneSent, setPhoneSent] = useState(false);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneNotice, setPhoneNotice] = useState("");

  const [changeCountryCode, setChangeCountryCode] = useState("+374");
  const [changePhoneLocal, setChangePhoneLocal] = useState("");
  const [changeCode, setChangeCode] = useState("");
  const [changeSent, setChangeSent] = useState(false);
  const [changeBusy, setChangeBusy] = useState(false);
  const [changeNotice, setChangeNotice] = useState("");

  async function refreshAuth() {
    setChecking(true);
    try {
      const response = await fetch("/api/auth/status", { cache: "no-store" });
      setAuth(await response.json() as AuthStatus);
      window.dispatchEvent(new Event("creativeops-auth-changed"));
    } catch {
      setAuth({ connected: false, profile: null });
      window.dispatchEvent(new Event("creativeops-auth-changed"));
    } finally { setChecking(false); }
  }

  useEffect(() => {
    try {
      const value = localStorage.getItem("creativeops-connections-v1");
      if (value) {
        const parsed = JSON.parse(value) as { wallet?: string };
        setWallet(parsed.wallet || "");
      }
    } catch { /* ignore invalid local data */ }
    void refreshAuth();
  }, []);

  async function submitEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setNotice("");
    try {
      const response = await fetch(mode === "login" ? "/api/auth/email/login" : "/api/auth/email/signup", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password })
      });
      const data = await response.json() as { error?: string; message?: string; needsEmailConfirmation?: boolean };
      if (!response.ok) throw new Error(data.error || "ورود انجام نشد.");
      setNotice(data.message || "عملیات انجام شد.");
      if (!data.needsEmailConfirmation) await refreshAuth();
    } catch (error) { setNotice(error instanceof Error ? error.message : "خطای نامشخص"); }
    finally { setBusy(false); }
  }

  async function sendPhoneCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = phoneCountryCode + normalizeLocalPhone(phoneLocal);
    setPhoneBusy(true); setPhoneNotice("");
    try {
      const response = await fetch("/api/auth/phone/send", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, mode: phoneMode })
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "ارسال کد انجام نشد.");
      setPhoneSent(true);
      setPhoneNotice(data.message || "درخواست ارسال کد ثبت شد.");
    } catch (error) { setPhoneNotice(error instanceof Error ? error.message : "خطای نامشخص"); }
    finally { setPhoneBusy(false); }
  }

  async function verifyPhoneCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = phoneCountryCode + normalizeLocalPhone(phoneLocal);
    setPhoneBusy(true); setPhoneNotice("");
    try {
      const response = await fetch("/api/auth/phone/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, token: phoneCode })
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "تأیید شماره انجام نشد.");
      setPhoneNotice(data.message || "شماره تأیید شد.");
      setPhoneCode("");
      setPhoneSent(false);
      await refreshAuth();
    } catch (error) { setPhoneNotice(error instanceof Error ? error.message : "خطای نامشخص"); }
    finally { setPhoneBusy(false); }
  }

  async function sendPhoneChangeCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = changeCountryCode + normalizeLocalPhone(changePhoneLocal);
    setChangeBusy(true); setChangeNotice("");
    try {
      const response = await fetch("/api/auth/phone/change/send", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone })
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "ارسال کد تغییر شماره انجام نشد.");
      setChangeSent(true);
      setChangeNotice(data.message || "کد تغییر شماره ارسال شد.");
    } catch (error) { setChangeNotice(error instanceof Error ? error.message : "خطای نامشخص"); }
    finally { setChangeBusy(false); }
  }

  async function verifyPhoneChangeCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = changeCountryCode + normalizeLocalPhone(changePhoneLocal);
    setChangeBusy(true); setChangeNotice("");
    try {
      const response = await fetch("/api/auth/phone/change/verify", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, token: changeCode })
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "تأیید شماره جدید انجام نشد.");
      setChangeNotice(data.message || "شماره جدید تأیید شد.");
      setChangeCode("");
      setChangeSent(false);
      setChangePhoneLocal("");
      await refreshAuth();
    } catch (error) { setChangeNotice(error instanceof Error ? error.message : "خطای نامشخص"); }
    finally { setChangeBusy(false); }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await refreshAuth();
    setPassword("");
    setNotice("از حساب خارج شدی.");
    setPhoneSent(false);
    setPhoneCode("");
  }

  function saveWallet() {
    localStorage.setItem("creativeops-connections-v1", JSON.stringify({ wallet: wallet.trim() }));
    setSaved(true);
  }

  return (
    <section className="panel connections-panel" id="accounts">
      <div className="panel-head">
        <div><span className="eyebrow">ACCOUNT ACCESS</span><h2>حساب کاربری</h2></div>
        <span className="free-tag">رایگان برای شروع</span>
      </div>
      <p className="connection-intro">ورود با ایمیل و رمز عبور یا شماره تلفن و کد یک‌بارمصرف پیامکی. شماره تلفن می‌تواند بعداً تغییر کند و شناسه ثابت حساب، سوابق و اطلاعات ابری را حفظ می‌کند.</p>

      <div className="connection-grid">
        <div className="connection-card">
          <div className="connection-icon">✉</div>
          <div className="connection-body">
            <strong>ورود با ایمیل و رمز عبور</strong>
            {auth.connected ? <>
              <p>حساب فعال: {auth.profile?.email || auth.profile?.phone || "حساب تأییدشده"}</p>
              <button type="button" onClick={logout}>خروج از حساب</button>
            </> : <>
              <form onSubmit={submitEmail}>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ایمیل" autoComplete="email" required />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "login" ? "رمز عبور" : "رمز عبور (حداقل ۸ کاراکتر)"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required />
                <button type="submit" disabled={busy}>{busy ? "در حال انجام..." : mode === "login" ? "ورود" : "ساخت حساب"}</button>
              </form>
              <button type="button" className="text-action" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setNotice(""); }}>{mode === "login" ? "ساخت حساب جدید" : "قبلاً حساب ساخته‌ام، ورود"}</button>
            </>}
            <small>{checking ? "در حال بررسی وضعیت حساب..." : auth.emailAuthConfigured ? "ورود ایمیلی از طریق Supabase مدیریت می‌شود." : "تنظیمات Supabase در سرور کامل نیست."}</small>
          </div>
        </div>

        <div className="connection-card">
          <div className="connection-icon">▣</div>
          <div className="connection-body">
            <strong>{auth.connected ? "شماره تلفن حساب" : "ثبت‌نام و ورود با شماره تلفن"}</strong>
            {auth.connected ? <>
              <p>شماره تأییدشده فعلی: {auth.profile?.phone || "هنوز به حساب متصل نشده است."}</p>
              <form onSubmit={changeSent ? verifyPhoneChangeCode : sendPhoneChangeCode}>
                <label htmlFor="change-phone-country">پیش‌شماره کشور</label>
                <select id="change-phone-country" value={changeCountryCode} onChange={e => setChangeCountryCode(e.target.value)}>
                  {PHONE_COUNTRY_CODES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
                <input type="tel" inputMode="numeric" value={changePhoneLocal} onChange={e => setChangePhoneLocal(e.target.value)} placeholder="شماره موبایل بدون صفر اول" autoComplete="tel-national" required />
                {changeSent && <input inputMode="numeric" autoComplete="one-time-code" value={changeCode} onChange={e => setChangeCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="کد شش‌رقمی پیامک‌شده" minLength={6} maxLength={6} required />}
                <button type="submit" disabled={changeBusy || normalizeLocalPhone(changePhoneLocal).length < 6 || (changeSent && changeCode.length !== 6)}>
                  {changeBusy ? "در حال انجام..." : changeSent ? "تأیید شماره جدید" : "ارسال کد برای اتصال یا تغییر شماره"}
                </button>
              </form>
              {changeSent && <button type="button" className="text-action" onClick={() => { setChangeSent(false); setChangeCode(""); }}>ویرایش شماره</button>}
              <small role="status">{changeNotice || "تغییر شماره فقط پس از تأیید کد انجام می‌شود و شناسه حساب تغییر نمی‌کند."}</small>
            </> : <>
              <form onSubmit={phoneSent ? verifyPhoneCode : sendPhoneCode}>
                <label htmlFor="phone-auth-mode">نوع عملیات</label>
                <select id="phone-auth-mode" value={phoneMode} onChange={e => { setPhoneMode(e.target.value as "login" | "signup"); setPhoneSent(false); setPhoneCode(""); setPhoneNotice(""); }}>
                  <option value="signup">ساخت حساب جدید با شماره</option>
                  <option value="login">ورود به حساب موجود</option>
                </select>
                <label htmlFor="phone-country-code">پیش‌شماره کشور</label>
                <select id="phone-country-code" value={phoneCountryCode} onChange={e => setPhoneCountryCode(e.target.value)}>
                  {PHONE_COUNTRY_CODES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
                <input type="tel" inputMode="numeric" value={phoneLocal} onChange={e => setPhoneLocal(e.target.value)} placeholder="شماره موبایل بدون صفر اول" autoComplete="tel-national" required />
                {phoneSent && <input inputMode="numeric" autoComplete="one-time-code" value={phoneCode} onChange={e => setPhoneCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="کد شش‌رقمی پیامک‌شده" minLength={6} maxLength={6} required />}
                <button type="submit" disabled={phoneBusy || normalizeLocalPhone(phoneLocal).length < 6 || (phoneSent && phoneCode.length !== 6)}>
                  {phoneBusy ? "در حال انجام..." : phoneSent ? "تأیید کد و ورود" : "ارسال کد پیامکی"}
                </button>
              </form>
              {phoneSent && <button type="button" className="text-action" onClick={() => { setPhoneSent(false); setPhoneCode(""); }}>ویرایش شماره</button>}
              <small role="status">{phoneNotice || "شماره را با پیش‌شماره ایران یا ارمنستان انتخاب کن. ثبت‌نام واقعی پس از فعال‌شدن سرویس پیامک در Supabase ممکن می‌شود."}</small>
            </>}
          </div>
        </div>

        <div className="connection-card">
          <div className="connection-icon wallet-icon">₿</div>
          <div className="connection-body">
            <strong>کیف پول دریافت درآمد</strong>
            <p>فقط آدرس عمومی؛ عبارت بازیابی و کلید خصوصی را وارد نکن.</p>
            <input value={wallet} onChange={e => { setWallet(e.target.value); setSaved(false); }} placeholder="آدرس عمومی کیف پول (اختیاری)" aria-label="آدرس عمومی کیف پول" autoComplete="off" />
            <button type="button" onClick={saveWallet}>ذخیره آدرس در این دستگاه</button>
            <a href="https://www.okx.com/web3" target="_blank" rel="noreferrer">باز کردن OKX Web3 ↗</a>
            {saved && <small>آدرس در همین مرورگر ذخیره شد.</small>}
          </div>
        </div>
        <div className="connection-card" aria-label="PayPal payout status">
          <div className="connection-icon">P</div>
          <div className="connection-body">
            <strong>برداشت از طریق PayPal</strong>
            <p>روش برداشت PayPal در اپلیکیشن پیش‌بینی شده، اما هنوز حساب PayPal به نام خودت دریافت و تأیید نشده است.</p>
            <button type="button" disabled aria-disabled="true">قفل است · منتظر اعلام تأیید حساب</button>
            <small role="status">تا اعلام صریح تو، هیچ پروژه یا سفارشی با پرداخت PayPal وارد مسیر اجرا نمی‌شود. این گزینه نه حسابی متصل می‌کند و نه پرداختی انجام می‌دهد.</small>
          </div>
        </div>
      </div>
      <p className="connection-actions" role="status">{notice || (checking ? "در حال بررسی..." : "رمز عبور و کدهای یک‌بارمصرف در برنامه ذخیره نمی‌شوند؛ نشست ورود در کوکی امن نگهداری می‌شود.")}</p>
      <p className="connection-safety">امنیت: کد یک‌بارمصرف فقط توسط خودت وارد می‌شود. پیامک از طریق ارائه‌دهنده SMS متصل به Supabase ارسال خواهد شد. هیچ هزینه‌ای بدون تأیید تو فعال نمی‌شود.</p>
    </section>
  );
}
