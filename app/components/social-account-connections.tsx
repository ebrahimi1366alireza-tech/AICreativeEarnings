"use client";

import { useCallback, useEffect, useState } from "react";

type SocialAccount = { id?: string; label?: string; scopes?: string[]; tokenExpiresAt?: string | null };
type Provider = {
  id: string;
  name: string;
  note?: string;
  developerPortal?: string;
  configurationStatus: string;
  connectionState: string;
  canConnect: boolean;
  account?: SocialAccount | null;
};
type ApiResponse = { providers?: Provider[]; error?: string };

const STATUS_LABELS: Record<string, string> = {
  credentials_missing: "اطلاعات توسعه‌دهنده ثبت نشده",
  server_setup_incomplete: "تنظیمات امن سرور ناقص است",
  credentials_configured_not_connected: "آماده اتصال",
  bot_credentials_configured_not_connected: "ربات آماده نصب",
  manual_setup_required: "نیازمند راه‌اندازی دستی"
};

export default function SocialAccountConnections() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/social/connections", { cache: "no-store" });
      const data = await response.json() as ApiResponse;
      if (!response.ok) throw new Error(data.error || "وضعیت اتصال حساب‌ها دریافت نشد.");
      setProviders(Array.isArray(data.providers) ? data.providers : []);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "خطا در دریافت وضعیت اتصال.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const onAuthChanged = () => { void load(); };
    window.addEventListener("creativeops-auth-changed", onAuthChanged);
    return () => window.removeEventListener("creativeops-auth-changed", onAuthChanged);
  }, [load]);

  async function refresh(provider: Provider) {
    setBusy(provider.id);
    setNotice("");
    try {
      const response = await fetch(`/api/social/connections/${encodeURIComponent(provider.id)}/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "تمدید دسترسی انجام نشد.");
      await load();
      setNotice(`دسترسی ${provider.name} به‌روزرسانی شد.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تمدید دسترسی انجام نشد.");
    } finally {
      setBusy(null);
    }
  }

  async function openInstagramBrowser() {
    setBusy("instagram-browser");
    setNotice("");
    try {
      const response = await fetch("/api/browser/session/grants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "instagram", accountId: "primary" })
      });
      const data = await response.json() as { error?: string; created?: boolean };
      if (!response.ok || data.created !== true) throw new Error(data.error || "ساخت مجوز ورود مرورگر انجام نشد.");
      window.location.assign("/browser/continue");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "شروع مرورگر اختصاصی انجام نشد.");
      setBusy(null);
    }
  }

  async function revokeInstagramBrowserSession() {
    setBusy("instagram-browser-revoke");
    setNotice("");
    try {
      const response = await fetch("/api/browser/session/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "instagram", accountId: "primary" })
      });
      const data = await response.json() as { error?: string; revoked?: boolean };
      if (!response.ok || data.revoked !== true) throw new Error(data.error || "لغو نشست مرورگر انجام نشد.");
      setNotice("نشست ذخیره‌شده اینستاگرام لغو شد؛ ورود بعدی به احراز هویت تازه نیاز دارد.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "لغو نشست مرورگر انجام نشد.");
    } finally {
      setBusy(null);
    }
  }

  async function disconnect(provider: Provider) {
    if (!provider.account?.id) return;
    setBusy(provider.id);
    setNotice("");
    try {
      const response = await fetch(`/api/social/connections/${encodeURIComponent(provider.id)}/disconnect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerAccountId: provider.account.id })
      });
      const data = await response.json() as { error?: string; providerRevoked?: boolean };
      if (!response.ok) throw new Error(data.error || "قطع اتصال انجام نشد.");
      await load();
      setNotice(data.providerRevoked
        ? `اتصال ${provider.name} و مجوز آن در سرویس لغو شد.`
        : `اتصال ${provider.name} از برنامه قطع شد؛ لغو مجوز سمت سرویس تأیید نشد.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "قطع اتصال انجام نشد.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel social-connections-panel" id="social-accounts">
      <div className="panel-head">
        <div><span className="eyebrow">SOCIAL ACCOUNT CONNECTIONS</span><h2>اتصال شبکه‌های اجتماعی</h2></div>
        <button type="button" onClick={() => void load()} disabled={loading || busy !== null}>به‌روزرسانی وضعیت</button>
      </div>
      <p className="connection-intro">اتصال رسمی هر سرویس با تأیید خودت انجام می‌شود. برای اینستاگرام، ورود دستی در مرورگر جداگانه ممکن است؛ متن و رمز از کادر کنترل این صفحه به‌صورت موقت از سرور عبور می‌کنند و در اپ یا گزارش‌ها ذخیره نمی‌شوند. اتصال حساب به معنی مجوز انتشار خودکار نیست.</p>
      <div className="social-provider-actions" style={{ margin: "12px 0 18px" }}>
        <button type="button" onClick={() => void openInstagramBrowser()} disabled={busy !== null || loading}>
          {busy === "instagram-browser" ? "در حال آماده‌سازی مرورگر..." : "ورود دستی اینستاگرام با مرورگر اختصاصی"}
        </button>
        <button type="button" className="text-action" onClick={() => void revokeInstagramBrowserSession()} disabled={busy !== null || loading}>
          {busy === "instagram-browser-revoke" ? "در حال لغو نشست..." : "لغو نشست ذخیره‌شده اینستاگرام"}
        </button>
      </div>
      {loading && <p role="status">در حال بررسی وضعیت اتصال‌ها...</p>}
      {!loading && providers.length === 0 && !notice && <p>فهرست سرویس‌ها در دسترس نیست.</p>}
      <div className="social-provider-grid">
        {providers.map(provider => {
          const connected = provider.connectionState === "connected";
          const ready = provider.configurationStatus === "credentials_configured_not_connected" && provider.canConnect;
          const label = connected ? "متصل" : STATUS_LABELS[provider.configurationStatus] || "نیازمند بررسی";
          return (
            <article className="social-provider-card" key={provider.id}>
              <div className="social-provider-head">
                <strong>{provider.name}</strong>
                <span className={connected ? "social-state connected" : "social-state"}>{label}</span>
              </div>
              {connected ? (
                <>
                  <p>حساب: {provider.account?.label || provider.account?.id || "متصل‌شده"}</p>
                  <small>مجوزها: {provider.account?.scopes?.join("، ") || "در پاسخ سرویس مشخص نشده"}</small>
                  <div className="social-provider-actions">
                    <button type="button" onClick={() => void refresh(provider)} disabled={busy !== null}>{busy === provider.id ? "در حال انجام..." : "تمدید دسترسی"}</button>
                    <button type="button" className="text-action" onClick={() => void disconnect(provider)} disabled={busy !== null}>قطع اتصال</button>
                  </div>
                </>
              ) : (
                <>
                  <p>{provider.note || "اتصال رسمی این سرویس نیازمند تنظیمات توسعه‌دهنده است."}</p>
                  <div className="social-provider-actions">
                    {ready ? (
                      <button type="button" disabled={busy !== null} onClick={() => { window.location.assign(`/api/social/connect/${encodeURIComponent(provider.id)}`); }}>
                        اتصال حساب
                      </button>
                    ) : provider.developerPortal ? (
                      <a href={provider.developerPortal} target="_blank" rel="noreferrer">پنل رسمی توسعه‌دهنده ↗</a>
                    ) : <small>اتصال این سرویس باید جداگانه راه‌اندازی شود.</small>}
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
      <p className="connection-actions" role="status">{notice || (loading ? " " : "انتشار، پیام‌دادن، دنبال‌کردن یا هر اقدام بیرونی بدون تأیید مستقیم تو انجام نمی‌شود.")}</p>
    </section>
  );
}
