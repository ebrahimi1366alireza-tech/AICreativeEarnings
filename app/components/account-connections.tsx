"use client";

import { useEffect, useState } from "react";

type AuthStatus = { connected: boolean; profile: { email: string; name?: string } | null; emailAuthConfigured?: boolean };

export default function AccountConnections() {
  const [wallet, setWallet] = useState("");
  const [asset, setAsset] = useState("");
  const [network, setNetwork] = useState("");
  const [saved, setSaved] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletStatus, setWalletStatus] = useState("");
  const [auth, setAuth] = useState<AuthStatus>({ connected: false, profile: null });
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  async function refreshAuth() {
    setChecking(true);
    try {
      const response = await fetch("/api/auth/status", { cache: "no-store", credentials: "same-origin" });
      const status = await response.json() as AuthStatus;
      setAuth(status);
      if (status.connected) {
        try {
          const walletResponse = await fetch("/api/payout-wallet", { cache: "no-store" });
          if (walletResponse.ok) {
            const payload = await walletResponse.json() as { wallet: { asset: string; network: string; address: string; addressVerified: boolean } | null };
            setAsset(payload.wallet?.asset || "");
            setNetwork(payload.wallet?.network || "");
            setWallet(payload.wallet?.address || "");
            setWalletStatus(payload.wallet ? "آدرس در حساب کاربری ذخیره است؛ مالکیت آن هنوز تأیید نشده." : "برای این حساب هنوز آدرس دریافت ثبت نشده است.");
          } else {
            setWalletStatus("خواندن آدرس ابری ممکن نشد؛ آدرس محلی دست‌نخورده باقی ماند.");
          }
        } catch {
          setWalletStatus("ارتباط با ذخیره‌سازی ابری کیف پول برقرار نشد؛ وضعیت ورود حفظ شد.");
        }
      } else {
        try {
          const value = localStorage.getItem("creativeops-connections-v1");
          const parsed = value ? JSON.parse(value) as { wallet?: string; asset?: string; network?: string } : {};
          setWallet(parsed.wallet || "");
          setAsset(parsed.asset || "");
          setNetwork(parsed.network || "");
          setWalletStatus(parsed.wallet ? "آدرس فقط روی همین دستگاه ذخیره شده است." : "");
        } catch {
          setWallet(""); setAsset(""); setNetwork(""); setWalletStatus("");
        }
      }
      window.dispatchEvent(new Event("creativeops-auth-changed"));
    } catch { setAuth({ connected: false, profile: null }); window.dispatchEvent(new Event("creativeops-auth-changed")); }
    finally { setChecking(false); }
  }

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const recoveryType = fragment.get("type");
    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    if (recoveryType === "recovery" && accessToken && refreshToken) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setRecoveryBusy(true);
      fetch("/api/auth/recovery/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "recovery", accessToken, refreshToken })
      }).then(async response => {
        const payload = await response.json() as { error?: string };
        if (!response.ok) throw new Error(payload.error || "پیوند بازیابی معتبر نیست.");
        setRecoveryMode(true);
        setNotice("پیوند بازیابی تأیید شد. رمز جدیدت را تعیین کن.");
        await refreshAuth();
      }).catch(error => {
        setNotice(error instanceof Error ? error.message : "پیوند بازیابی معتبر نیست یا منقضی شده است.");
      }).finally(() => setRecoveryBusy(false));
    } else {
      void refreshAuth();
    }
  }, []);

  async function requestPasswordReset() {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setNotice("ابتدا ایمیل معتبر حسابت را وارد کن.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/auth/email/recover", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail })
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "درخواست بازیابی انجام نشد.");
      setNotice(data.message || "اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی ارسال می‌شود.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ارسال درخواست بازیابی انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function submitNewPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 12 || newPassword.length > 128) {
      setNotice("رمز جدید باید بین ۱۲ تا ۱۲۸ نویسه باشد.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/auth/email/password", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword })
      });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "تغییر رمز انجام نشد.");
      setRecoveryMode(false);
      setNewPassword("");
      setNotice(data.message || "رمز عبور تغییر کرد.");
      await refreshAuth();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تغییر رمز انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function submitEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "signup" && (password.length < 12 || password.length > 128)) {
      setNotice("برای ساخت حساب، رمز عبور باید بین ۱۲ تا ۱۲۸ نویسه باشد.");
      return;
    }
    setBusy(true); setNotice("");
    try {
      const response = await fetch(mode === "login" ? "/api/auth/email/login" : "/api/auth/email/signup", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password })
      });
      const data = await response.json() as { error?: string; message?: string; needsEmailConfirmation?: boolean };
      if (!response.ok) throw new Error(data.error || "ورود انجام نشد.");
      setNotice(data.message || "عملیات انجام شد.");
      if (!data.needsEmailConfirmation) await refreshAuth();
    } catch (error) { setNotice(error instanceof Error ? error.message : "خطای نامشخص"); }
    finally { setBusy(false); }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    await refreshAuth();
    setPassword("");
    setNotice("از حساب خارج شدی.");
  }

  async function saveWallet() {
    const cleanAsset = asset.trim().toUpperCase();
    const cleanNetwork = network.trim();
    const cleanAddress = wallet.trim();
    if (!/^[A-Z0-9]{2,12}$/.test(cleanAsset) ||
        !/^[A-Za-z0-9][A-Za-z0-9 ._-]{1,39}$/.test(cleanNetwork) ||
        cleanAddress.length < 20 || cleanAddress.length > 180 ||
        /\s/.test(cleanAddress) || /^(?:0x)?[a-f0-9]{64,128}$/i.test(cleanAddress)) {
      setNotice("نماد دارایی، شبکه و آدرس عمومی معتبر لازم است؛ عبارت بازیابی یا کلید خصوصی را وارد نکن.");
      return;
    }
    setWalletBusy(true);
    setSaved(false);
    setNotice("");
    try {
      if (auth.connected) {
        const response = await fetch("/api/payout-wallet", {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ asset, network, address: wallet })
        });
        const payload = await response.json() as { error?: string };
        if (!response.ok) throw new Error(payload.error || "ذخیره کیف پول انجام نشد.");
        setWalletStatus("آدرس در حساب کاربری ذخیره شد؛ مالکیت کیف پول تأیید نشده است.");
      } else {
        localStorage.setItem("creativeops-connections-v1", JSON.stringify({
          wallet: wallet.trim(), asset: asset.trim().toUpperCase(), network: network.trim()
        }));
        setWalletStatus("آدرس فقط روی همین دستگاه ذخیره شد. برای همگام‌سازی بین دستگاه‌ها وارد حساب شو.");
      }
      setSaved(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ذخیره آدرس انجام نشد.");
    } finally {
      setWalletBusy(false);
    }
  }

  async function clearWallet() {
    setWalletBusy(true);
    try {
      if (auth.connected) {
        const response = await fetch("/api/payout-wallet", { method: "DELETE", credentials: "same-origin" });
        if (!response.ok) throw new Error("حذف آدرس از حساب انجام نشد.");
      } else {
        localStorage.removeItem("creativeops-connections-v1");
      }
      setWallet(""); setAsset(""); setNetwork(""); setSaved(false);
      setWalletStatus("آدرس ذخیره‌شده پاک شد.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "حذف آدرس انجام نشد.");
    } finally {
      setWalletBusy(false);
    }
  }

  return (
    <section className="panel connections-panel" id="accounts">
      <div className="panel-head">
        <div><span className="eyebrow">ACCOUNT ACCESS</span><h2>حساب کاربری</h2></div>
        <span className="free-tag">رایگان برای شروع</span>
      </div>
      <p className="connection-intro">برای ورود و نگهداری نشست کاربری فقط از ایمیل و رمز عبور استفاده می‌شود. اطلاعات ورود از طریق Supabase Auth مدیریت می‌شود.</p>

      <div className="connection-grid">
        <div className="connection-card">
          <div className="connection-icon">✉</div>
          <div className="connection-body">
            <strong>ورود با ایمیل و رمز عبور</strong>
            {recoveryMode ? <>
              <p>لینک بازیابی معتبر است. رمز جدید و منحصربه‌فردی انتخاب کن.</p>
              <form onSubmit={submitNewPassword}>
                <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="رمز جدید (حداقل ۱۲ نویسه)" autoComplete="new-password" minLength={12} maxLength={128} required />
                <button type="submit" disabled={busy || recoveryBusy}>{busy ? "در حال تغییر رمز..." : "ثبت رمز جدید"}</button>
              </form>
            </> : auth.connected ? <>
              <p>وارد شده‌ای: {auth.profile?.email}</p>
              <button type="button" onClick={logout}>خروج از حساب</button>
            </> : <>
              <form onSubmit={submitEmail}>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ایمیل" autoComplete="email" required />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "login" ? "رمز عبور" : "رمز عبور (حداقل ۱۲ نویسه)"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "signup" ? 12 : 1} maxLength={128} required />
                <button type="submit" disabled={busy}>{busy ? "در حال انجام..." : mode === "login" ? "ورود" : "ساخت حساب"}</button>
              </form>
              {mode === "login" && <button type="button" className="text-action" onClick={requestPasswordReset} disabled={busy}>فراموشی رمز عبور؟</button>}
              <button type="button" className="text-action" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setNotice(""); }}>{mode === "login" ? "ساخت حساب جدید" : "قبلاً حساب ساخته‌ام، ورود"}</button>
            </>}
            <small>{checking ? "در حال بررسی وضعیت حساب..." : auth.emailAuthConfigured ? "ورود ایمیلی فعال است." : "تنظیمات Supabase در سرور کامل نیست."}</small>
          </div>
        </div>

        <div className="connection-card">
          <div className="connection-icon wallet-icon">₿</div>
          <div className="connection-body">
            <strong>کیف پول دریافت درآمد</strong>
            <p>فقط آدرس عمومی را ثبت کن؛ عبارت بازیابی و کلید خصوصی را هرگز وارد نکن.</p>
            <input value={asset} onChange={e => { setAsset(e.target.value.toUpperCase()); setSaved(false); }} placeholder="نماد دارایی، مثل USDT یا USDC" aria-label="نماد دارایی" autoComplete="off" />
            <input value={network} onChange={e => { setNetwork(e.target.value); setSaved(false); }} placeholder="شبکه، مثل TRC20 یا ERC20" aria-label="شبکه کیف پول" autoComplete="off" />
            <input value={wallet} onChange={e => { setWallet(e.target.value); setSaved(false); }} placeholder="آدرس عمومی کیف پول" aria-label="آدرس عمومی کیف پول" autoComplete="off" />
            <button type="button" onClick={saveWallet} disabled={walletBusy}>{walletBusy ? "در حال ذخیره..." : auth.connected ? "ذخیره امن در حساب" : "ذخیره در این دستگاه"}</button>
            {(wallet || saved) && <button type="button" className="secondary" onClick={clearWallet} disabled={walletBusy}>پاک‌کردن آدرس</button>}
            <a href="https://www.okx.com/web3" target="_blank" rel="noreferrer">باز کردن OKX Web3 ↗</a>
            {walletStatus && <small role="status">{walletStatus}</small>}
            {saved && <small>ذخیره انجام شد.</small>}
          </div>
        </div>
      </div>
      <p className="connection-actions" role="status">{notice || (checking ? "در حال بررسی..." : "رمز عبور در برنامه ذخیره نمی‌شود و نشست ورود در کوکی امن نگهداری می‌شود.")}</p>
      <p className="connection-safety">امنیت: هیچ رمز Gmail، کد یک‌بارمصرف یا کلید خصوصی درخواست نمی‌شود. ورود فقط با ایمیل و رمز عبور انجام می‌شود.</p>
    </section>
  );
}
