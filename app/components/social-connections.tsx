"use client";

import { useCallback, useEffect, useState } from "react";

type Provider = "instagram" | "tiktok" | "youtube";
type Account = { provider: Provider; provider_account_id: string; account_name: string; granted_scopes: string[]; token_expires_at: string | null; connected_at: string };
type Status = { connected: boolean; configured: Record<Provider, boolean>; accounts: Account[]; error?: string };

const providers: Array<{ id: Provider; name: string; detail: string; setup: string; mark: string }> = [
  { id: "instagram", name: "Instagram", detail: "اتصال امن Meta OAuth به حساب Professional متصل به Facebook Page. فعلاً فقط اطلاعات پایه حساب خوانده می‌شود.", setup: "Meta for Developers", mark: "◎" },
  { id: "tiktok", name: "TikTok", detail: "ورود رسمی TikTok Login Kit با PKCE و مجوز اطلاعات پایه پروفایل. انتشار ویدئو مجوز جداگانه می‌خواهد.", setup: "TikTok for Developers", mark: "♪" },
  { id: "youtube", name: "YouTube", detail: "اتصال رسمی Google OAuth و شناسایی کانال. مجوز فعلی فقط خواندن کانال است و انتشار فعال نیست.", setup: "Google Cloud Console", mark: "▶" }
];

const statusText: Record<string, string> = {
  connected: "حساب با موفقیت متصل شد.",
  not_configured: "کلیدهای OAuth این سرویس هنوز در سرور تنظیم نشده‌اند.",
  login_required: "برای اتصال، ابتدا وارد حساب برنامه شو.",
  cancelled: "درخواست اتصال در صفحه سرویس لغو شد.",
  invalid_state: "اعتبارسنجی امنیتی OAuth ناموفق بود؛ دوباره از برنامه شروع کن.",
  missing_code: "کد تأیید از سرویس دریافت نشد.",
  error: "اتصال انجام نشد. تنظیمات OAuth، مجوزها و migration پایگاه داده را بررسی کن."
};

export default function SocialConnections() {
  const [status, setStatus] = useState<Status | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<Provider | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/social/status", { cache: "no-store" });
      const data = await response.json() as Status;
      setStatus(data);
    } catch {
      setMessage("وضعیت اتصال‌ها دریافت نشد. اتصال اینترنت را بررسی کن.");
    }
  }, []);

  useEffect(() => {
    void load();
    const params = new URLSearchParams(window.location.search);
    const result = params.get("social");
    if (result) {
      setMessage(statusText[result] || statusText.error);
      window.history.replaceState({}, "", "/#connections");
    }
  }, [load]);

  async function disconnect(provider: Provider) {
    setBusy(provider);
    try {
      const response = await fetch("/api/social/disconnect", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider })
      });
      if (!response.ok) throw new Error();
      setMessage("اتصال از برنامه حذف شد. برای لغو کامل مجوز، دسترسی برنامه را در تنظیمات خود سرویس هم لغو کن.");
      await load();
    } catch {
      setMessage("قطع اتصال انجام نشد. دوباره تلاش کن.");
    } finally {
      setBusy(null);
    }
  }

  const accountFor = (provider: Provider) => status?.accounts?.find(account => account.provider === provider);

  return (
    <section className="panel social-connections-panel" id="connections" aria-labelledby="social-connections-title">
      <div className="panel-head">
        <div><span className="eyebrow">SOCIAL ACCOUNT CONNECTIONS</span><h2 id="social-connections-title">اتصال شبکه‌های اجتماعی</h2></div>
        <span className="free-tag">OAuth رسمی و امن</span>
      </div>
      <p className="hub-intro">اتصال فقط از صفحه رسمی هر سرویس انجام می‌شود. رمز عبور شبکه اجتماعی را در این برنامه وارد نکن. توکن‌ها در سرور رمزگذاری می‌شوند و هر حساب فقط اتصال متعلق به خودش را می‌بیند.</p>
      {message && <p className="backup-notice" role="status">{message}</p>}
      {status?.error && <p className="backup-notice" role="status">{status.error}</p>}
      <div className="connection-grid">
        {providers.map(provider => {
          const account = accountFor(provider.id);
          const configured = Boolean(status?.configured?.[provider.id]);
          return (
            <article className="connection-card" key={provider.id}>
              <div className="connection-icon" aria-hidden="true">{provider.mark}</div>
              <div className="connection-body">
                <strong>{provider.name}</strong>
                <p>{provider.detail}</p>
                {account ? (
                  <>
                    <small>متصل: {account.account_name}</small>
                    <small>مجوزها: {account.granted_scopes.join(", ") || "ثبت نشده"}</small>
                    <button type="button" className="remove-opportunity" disabled={busy === provider.id} onClick={() => void disconnect(provider.id)}>{busy === provider.id ? "در حال قطع..." : "قطع اتصال"}</button>
                  </>
                ) : (
                  <>
                    <small>{configured ? "آماده اتصال امن" : "در انتظار شناسه و کلیدهای OAuth سمت سرور"}</small>
                    <a aria-disabled={!configured || !status?.connected} className={!configured || !status?.connected ? "connection-disabled" : ""} href={configured && status?.connected ? `/api/social/${provider.id}/authorize` : undefined} onClick={event => { if (!configured || !status?.connected) event.preventDefault(); }}>اتصال {provider.name} ↗</a>
                    {!configured && <a href={provider.id === "instagram" ? "https://developers.facebook.com/apps/" : provider.id === "tiktok" ? "https://developers.tiktok.com/" : "https://console.cloud.google.com/"} target="_blank" rel="noreferrer">{provider.setup} ↗</a>}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <p className="connection-safety">انتشار محتوا، خواندن پیام‌ها و دسترسی تبلیغاتی فعال نیست. هر مجوز اضافه باید جداگانه بررسی و با رضایت روشن کاربر اضافه شود.</p>
    </section>
  );
}
