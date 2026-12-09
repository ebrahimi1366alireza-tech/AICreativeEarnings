"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type WindsorAction = { id: string; name: string; description: string; requiresFiles: boolean; destructive: boolean };
type WindsorAccount = { connector: string; accountId: string; accountName: string; status: string };
type ConnectorStatus = { id: string; accounts: WindsorAccount[]; actions: WindsorAction[] };
type StatusResponse = { success?: boolean; connectors?: ConnectorStatus[]; error?: string };

const TITLES: Record<string, string> = {
  instagram: "اینستاگرام",
  facebook_organic: "صفحه فیسبوک"
};

export default function WindsorSocialBridge() {
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [checkedAt, setCheckedAt] = useState("");
  const [selectedConnector, setSelectedConnector] = useState("instagram");
  const [imageUrl, setImageUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [publishResult, setPublishResult] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/windsor/status", { cache: "no-store", credentials: "same-origin" });
      const data = await response.json() as StatusResponse;
      if (!response.ok) throw new Error(data.error || "وضعیت Windsor دریافت نشد.");
      setConnectors(Array.isArray(data.connectors) ? data.connectors : []);
      setCheckedAt(new Date().toLocaleTimeString("fa-IR"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "اتصال به Windsor بررسی نشد.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const selected = connectors.find(item => item.id === selectedConnector);
  const activeAccount = useMemo(
    () => selected?.accounts.find(account => account.status.toLowerCase() === "active"),
    [selected]
  );
  const isInstagram = selectedConnector === "instagram";
  const canPublish = Boolean(
    activeAccount &&
    confirmed &&
    !publishing &&
    (isInstagram ? /^https:\/\//i.test(imageUrl.trim()) : message.trim().length > 0)
  );

  const publish = async () => {
    if (!activeAccount || !canPublish) return;
    setPublishing(true);
    setPublishError("");
    setPublishResult("");
    try {
      const action = isInstagram ? "create_image_post" : "create_post";
      const params = isInstagram
        ? { image_url: imageUrl.trim(), caption: caption.trim() }
        : { message: message.trim() };
      const response = await fetch("/api/windsor/action", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirm: true,
          connector: selectedConnector,
          account: activeAccount.accountId,
          action,
          params
        })
      });
      const data = await response.json().catch(() => ({})) as { success?: boolean; error?: string; result?: unknown };
      if (!response.ok || !data.success) throw new Error(data.error || "انتشار انجام نشد.");
      setPublishResult("درخواست انتشار با موفقیت به Windsor ارسال شد. نتیجه نهایی را در خود اینستاگرام یا فیسبوک بررسی کن.");
      setConfirmed(false);
    } catch (cause) {
      setPublishError(cause instanceof Error ? cause.message : "خطا در ارسال درخواست انتشار.");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section className="panel social-connections-panel" id="windsor-social-bridge">
      <div className="panel-head">
        <div><span className="eyebrow">WINDSOR SOCIAL BRIDGE</span><h2>اتصال مستقیم شبکه‌ها از طریق Windsor</h2></div>
        <button type="button" onClick={() => void load()} disabled={loading}>{loading ? "در حال بررسی..." : "بررسی دوباره"}</button>
      </div>
      <p className="connection-intro">وضعیت حساب‌ها و مجوزهای Windsor از سمت سرور خوانده می‌شود. کلید API در مرورگر نمایش داده نمی‌شود و این بخش فقط برای حساب مالک پروژه است.</p>
      {loading && <p role="status">در حال بررسی حساب‌ها و دسترسی‌ها...</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && connectors.map(connector => {
        const active = connector.accounts.filter(account => account.status.toLowerCase() === "active");
        const inactive = connector.accounts.filter(account => account.status.toLowerCase() !== "active");
        return (
          <article className="social-provider-card" key={connector.id}>
            <div className="social-provider-head">
              <strong>{TITLES[connector.id] || connector.id}</strong>
              <span className={active.length ? "social-state connected" : "social-state"}>
                {active.length ? "حساب فعال" : inactive.length ? "نیازمند ورود مجدد" : "حساب متصل پیدا نشد"}
              </span>
            </div>
            {active.map(account => <p key={account.accountId}>حساب فعال: <strong>{account.accountName || account.accountId}</strong></p>)}
            {inactive.map(account => <p key={account.accountId}>حساب غیرفعال: <strong>{account.accountName || account.accountId}</strong> · {account.status === "password_changed" ? "رمز حساب تغییر کرده؛ باید دوباره در Windsor وارد شوی." : account.status}</p>)}
            <small>عملیات در دسترس: {connector.actions.length}</small>
            {connector.actions.length > 0 && <p>{connector.actions.map(action => action.name).join("، ")}</p>}
          </article>
        );
      })}
      {!loading && !error && connectors.length === 0 && <p>هنوز اطلاعاتی از Windsor دریافت نشده است.</p>}

      {!loading && !error && (
        <div className="social-publish-composer">
          <div className="panel-head">
            <div><span className="eyebrow">PUBLISH WITH CONFIRMATION</span><h3>انتشار محتوا از داخل اپ</h3></div>
          </div>
          <p className="connection-intro">انتشار فقط پس از واردکردن محتوا و زدن تأیید نهایی انجام می‌شود. فعلاً انتشار عکس اینستاگرام و پست متنی فیسبوک فعال است.</p>
          <label className="social-form-field">
            <span>حساب مقصد</span>
            <select value={selectedConnector} onChange={event => { setSelectedConnector(event.target.value); setConfirmed(false); setPublishError(""); setPublishResult(""); }}>
              <option value="instagram">اینستاگرام</option>
              <option value="facebook_organic">صفحه فیسبوک</option>
            </select>
          </label>
          {!activeAccount && <p role="alert">{selectedConnector === "facebook_organic" ? "صفحه فیسبوک به دلیل تغییر رمز نیاز به ورود مجدد در Windsor دارد." : "حساب فعال برای این سرویس پیدا نشد."}</p>}
          {isInstagram ? (
            <>
              <label className="social-form-field"><span>لینک عمومی عکس (JPEG)</span><input type="url" inputMode="url" placeholder="https://example.com/photo.jpg" value={imageUrl} onChange={event => { setImageUrl(event.target.value); setConfirmed(false); }} /></label>
              <label className="social-form-field"><span>کپشن</span><textarea rows={4} maxLength={2200} value={caption} onChange={event => { setCaption(event.target.value); setConfirmed(false); }} placeholder="متن کپشن اینستاگرام..." /></label>
              <small>لینک عکس باید عمومی و بدون ورود باشد؛ فایل محلی گوشی در این نسخه مستقیماً بارگذاری نمی‌شود.</small>
            </>
          ) : (
            <label className="social-form-field"><span>متن پست فیسبوک</span><textarea rows={5} maxLength={63206} value={message} onChange={event => { setMessage(event.target.value); setConfirmed(false); }} placeholder="متن پست صفحه فیسبوک..." /></label>
          )}
          <label className="social-publish-confirm">
            <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
            <span>محتوا و حساب مقصد را بررسی کردم و انتشار عمومی همین محتوا را تأیید می‌کنم.</span>
          </label>
          <button type="button" onClick={() => void publish()} disabled={!canPublish}>
            {publishing ? "در حال ارسال..." : "انتشار همین محتوا"}
          </button>
          {publishError && <p role="alert">{publishError}</p>}
          {publishResult && <p role="status">{publishResult}</p>}
        </div>
      )}
      {!loading && !error && <p className="connection-actions" role="status">آخرین بررسی: {checkedAt}. هر انتشار نیازمند تأیید جداگانه است.</p>}
    </section>
  );
}
