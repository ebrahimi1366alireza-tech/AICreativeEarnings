"use client";

import { useCallback, useEffect, useState } from "react";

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

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/windsor/status", { cache: "no-store" });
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

  return (
    <section className="panel social-connections-panel" id="windsor-social-bridge">
      <div className="panel-head">
        <div><span className="eyebrow">WINDSOR SOCIAL BRIDGE</span><h2>اتصال مستقیم شبکه‌ها از طریق Windsor</h2></div>
        <button type="button" onClick={() => void load()} disabled={loading}>{loading ? "در حال بررسی..." : "بررسی دوباره"}</button>
      </div>
      <p className="connection-intro">این بخش وضعیت حساب‌های متصل در Windsor و قابلیت‌های مجاز هر حساب را از سمت سرور می‌خواند. کلید API در مرورگر نمایش داده نمی‌شود و این بخش فقط برای حساب مالک پروژه است.</p>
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
      {!loading && !error && <p className="connection-actions" role="status">آخرین بررسی: {checkedAt}. فعلاً این پنل فقط وضعیت و مجوزها را می‌خواند؛ انتشار یا ارسال پیام بدون تأیید جداگانه انجام نمی‌شود.</p>}
    </section>
  );
}
