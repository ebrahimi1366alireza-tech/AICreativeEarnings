"use client";
import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";

type ApiPayload = {
  error?: string;
  verification?: Verification | null;
  configurationReady?: boolean;
  checks?: Partial<Record<"safeEnvironment" | "apiKeyPresent" | "apiKeyTestPrefix" | "apiKeyLegacyFormat" | "legacySandboxConfirmed" | "workflowIdPresent" | "workflowIdValid", boolean>>;
  diagnosticId?: string;
  providerStatus?: number;
  providerCode?: string;
  providerDetail?: string;
  databaseStatus?: number;
  url?: string;
};

async function readApiPayload(response: Response): Promise<ApiPayload> {
  const body = await response.text();
  let data: ApiPayload;
  try {
    data = JSON.parse(body) as ApiPayload;
  } catch {
    throw new Error(`پاسخ سرور قابل خواندن نیست (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const diagnostics = [
      data.providerStatus ? `Didit HTTP ${data.providerStatus}` : null,
      data.providerCode ? `کد: ${data.providerCode}` : null,
      data.providerDetail ? `جزئیات: ${data.providerDetail}` : null,
      data.databaseStatus ? `ذخیره‌سازی HTTP ${data.databaseStatus}` : null,
      data.diagnosticId ? `شناسه پیگیری: ${data.diagnosticId}` : null,
    ].filter(Boolean).join("؛ ");
    throw new Error(`${data.error || "درخواست انجام نشد."} (HTTP ${response.status})${diagnostics ? ` ${diagnostics}` : ""}`);
  }
  return data;
}

type Verification = {
  id: string;
  status: string;
  provider_status?: string | null;
  provider_url?: string | null;
  created_at?: string;
  didit_environment?: string;
};

const labels: Record<string, string> = {
  "Not Started": "شروع نشده",
  "Awaiting User": "منتظر اقدام شما",
  "In Progress": "در حال انجام",
  "In Review": "در حال بررسی",
  Approved: "تأیید آزمایشی Didit",
  Declined: "رد آزمایشی Didit",
  Abandoned: "ناتمام",
  Expired: "منقضی",
  "Kyc Expired": "منقضی",
  Resubmitted: "ارسال مجدد",
};

export default function DiditKycCard() {
  const [verification, setVerification] = useState<Verification | null>(null);
  const [configurationReady, setConfigurationReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("وضعیت اتصال Sandbox بررسی می‌شود.");
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/kyc/didit/session", { cache: "no-store", credentials: "same-origin" });
      const data = await readApiPayload(response);
      setVerification(data.verification || null);
      setConfigurationReady(data.configurationReady === true);
      const checks = data.checks || {};
      const missing = [
        !checks.safeEnvironment ? "محیط باید غیر Live باشد" : null,
        !checks.apiKeyPresent ? "DIDIT_API_KEY ثبت نشده" : null,
        checks.apiKeyPresent && !checks.apiKeyTestPrefix && !(checks.apiKeyLegacyFormat && checks.legacySandboxConfirmed) ? "کلید قدیمی بدون پیشوند است؛ تأیید Sandbox برای آن فعال نیست" : null,
        !checks.workflowIdPresent ? "DIDIT_WORKFLOW_ID ثبت نشده" : null,
        checks.workflowIdPresent && !checks.workflowIdValid ? "شناسه Workflow قالب UUID معتبر ندارد" : null,
      ].filter(Boolean);
      setNotice(data.configurationReady
        ? (data.verification
          ? "نشست Sandbox ذخیره شده است؛ نتیجه فقط برای آزمایش فنی است."
          : "اتصال Sandbox آماده است؛ هنوز نشست آزمایشی ساخته نشده است.")
        : "راه‌اندازی متوقف است: " + (missing.length ? missing.join("؛ ") : "تنظیمات Sandbox معتبر نیست") + ". هیچ کلید یا رمز را در چت ارسال نکن.");
    } catch (error) {
      setConfigurationReady(false);
      setNotice(error instanceof Error ? error.message : "وضعیت Sandbox در دسترس نیست؛ دوباره تلاش کن.");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onAuthChanged = () => { void refresh(); };
    window.addEventListener("creativeops-auth-changed", onAuthChanged);
    return () => window.removeEventListener("creativeops-auth-changed", onAuthChanged);
  }, [refresh]);

  async function start() {
    setBusy(true);
    setNotice("در حال تازه‌سازی نشست ورود و آماده‌سازی درخواست Didit...");
    try {
      // The KYC route consumes the access cookie. Refresh it first because the
      // app's auth-status endpoint is the shared path that rotates expired
      // access tokens using the refresh cookie and writes the renewed cookies.
      const authResponse = await fetch("/api/auth/status", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const authState = await authResponse.json().catch(() => ({})) as { connected?: boolean };
      if (!authResponse.ok || authState.connected !== true) {
        throw new Error("نشست ورود معتبر نیست؛ یک‌بار از حساب خارج شو و دوباره وارد شو.");
      }
      setNotice("نشست ورود تأیید شد؛ در حال ساخت نشست آزمایشی رایگان...");
      const response = await fetch("/api/kyc/didit/session", { method: "POST", cache: "no-store", credentials: "same-origin" });
      const data = await readApiPayload(response);
      setVerification(data.verification as Verification);
      try {
        if (Capacitor.isNativePlatform()) await Browser.open({ url: String(data.url), presentationStyle: "popover" });
        else window.open(String(data.url), "_blank", "noopener,noreferrer");
      } catch {
        setNotice("نشست آزمایشی ساخته شد، اما بازکردن صفحه رسمی Didit ناموفق بود. از دکمه «بازکردن صفحه Didit» استفاده کن.");
        return;
      }
      setNotice("صفحه رسمی Didit باز شد. اطلاعات هویتی را فقط همان‌جا و با رضایت خودت وارد کن.");
    } catch (error) {
      const base = error instanceof Error ? error.message : "ساخت نشست آزمایشی ناموفق بود.";
      setNotice(base);
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel" id="didit-sandbox-kyc">
    <div className="panel-head"><div><span className="eyebrow">IDENTITY VERIFICATION · SANDBOX</span><h2>آزمایش احراز هویت با Didit</h2></div><span className="counter">رایگان · آزمایشی</span></div>
    <p className="handoff-note">این بخش فقط مسیر فنی احراز هویت را در محیط آزمایشی تست می‌کند. نتیجه Sandbox تأیید واقعی هویت نیست و تضمین نمی‌کند پلتفرم‌های درآمدزا پاسپورت ایرانی را بپذیرند.</p>
    {verification ? <div className="handoff-item">
      <div className="handoff-copy"><strong>آخرین نشست آزمایشی</strong><p>وضعیت Didit: {labels[verification.provider_status || ""] || verification.provider_status || "در انتظار نتیجه"}</p><small>وضعیت داخلی: {verification.status}</small></div>
      <div className="handoff-actions">
        {verification.provider_url ? <button type="button" onClick={() => verification.provider_url && (Capacitor.isNativePlatform() ? void Browser.open({ url: verification.provider_url }) : window.open(verification.provider_url, "_blank", "noopener,noreferrer"))}>بازکردن صفحه Didit</button> : null}
        <button type="button" className="secondary" onClick={() => void refresh()}>به‌روزرسانی وضعیت</button>
      </div>
    </div> : null}
    <p className="handoff-note didit-status" role="status" aria-live="assertive" aria-atomic="true" data-testid="didit-status">{notice}</p>
    <div className="handoff-actions"><button type="button" disabled={busy} onClick={() => void start()}>{busy ? "در حال اتصال..." : configurationReady ? (verification ? "ساخت نشست آزمایشی جدید" : "شروع آزمایش احراز هویت") : "بررسی تنظیمات و تلاش مجدد"}</button></div>
    <p className="handoff-safety">عکس پاسپورت و داده چهره در اپ ذخیره نمی‌شود. هرگونه تصویر، اسکن یا زنده‌سنجی فقط در صفحه رسمی Didit انجام می‌شود. هیچ بررسی زنده یا هزینه‌دار فعال نیست.</p>
  </section>;
}
