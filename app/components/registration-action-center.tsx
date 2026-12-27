"use client";

import { useCallback, useEffect, useState } from "react";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";

type RegistrationAction = {
  id: string;
  title: string;
  platform: string;
  reason: string;
  url: string;
  kind: "email" | "phone" | "captcha" | "face" | "document" | "manual";
  createdAt: string;
  handoffId?: string;
  assistantJobId?: string;
  formFields?: Array<{ label: string; value: string }>;
};

const STORAGE_KEY = "creativeops-registration-actions-v1";
const EVENT_NAME = "creativeops-registration-action-required";
// All signup and registration handoffs stay dormant while opportunity work is paused.
const REGISTRATION_ACTIONS_ENABLED = true;

function readActions(): RegistrationAction[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value.filter((item) =>
      item && typeof item.id === "string" && typeof item.title === "string" &&
      typeof item.platform === "string" && typeof item.reason === "string" &&
      typeof item.url === "string"
    ).map((item) => ({ ...item, formFields: safePreparedFields(item.formFields) })) : [];
  } catch {
    return [];
  }
}

function safeHttpUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function safePreparedFields(value: unknown): Array<{ label: string; value: string }> {
  if (!Array.isArray(value)) return [];
  const blocked = /password|passcode|one.?time|otp|verification.?code|token|secret|private.?key|recovery|passport|national.?id|identity.?document|biometric|face.?scan|wallet|bank|payment/i;
  return value.slice(0, 8).flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const field = entry as { label?: unknown; value?: unknown };
    if (typeof field.label !== "string" || typeof field.value !== "string") return [];
    const label = field.label.trim().slice(0, 60);
    const text = field.value.trim().slice(0, 2500);
    if (!label || !text || blocked.test(label)) return [];
    return [{ label, value: text }];
  });
}

async function copyPreparedText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    return copied;
  } catch {
    return false;
  }
}

export type RegistrationActionRequest = {
  id?: string;
  assistantJobId?: string;
  title: string;
  platform: string;
  reason: string;
  url: string;
  kind?: RegistrationAction["kind"];
  /** Non-sensitive text prepared for manual copy/paste on the official site. */
  formFields?: Array<{ label: string; value: string }>;
};

/** Call from a registration flow when the account owner must complete a sensitive step. */
export function requestRegistrationAction(request: RegistrationActionRequest) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: request }));
}

const kindLabels: Record<RegistrationAction["kind"], string> = {
  email: "تأیید ایمیل",
  phone: "تأیید شماره تلفن",
  captcha: "حل CAPTCHA",
  face: "احراز هویت چهره",
  document: "بررسی مدرک یا KYC",
  manual: "اقدام دستی"
};

export default function RegistrationActionCenter() {
  const [actions, setActions] = useState<RegistrationAction[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [copyNotice, setCopyNotice] = useState("");
  const activeAction = actions.find((item) => item.id === activeId) || null;

  const persist = useCallback((next: RegistrationAction[]) => {
    setActions(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("creativeops-registration-actions-changed", { detail: { count: next.length } }));
  }, []);

  useEffect(() => {
    if (!REGISTRATION_ACTIONS_ENABLED) return;
    const initial = readActions();
    setActions(initial);
    if (initial.length) setActiveId(initial[0].id);

    const receive = (event: Event) => {
      const detail = (event as CustomEvent<Partial<RegistrationAction>>).detail;
      if (!detail || typeof detail.title !== "string" || typeof detail.platform !== "string" ||
          typeof detail.reason !== "string" || typeof detail.url !== "string") return;
      const url = safeHttpUrl(detail.url);
      if (!url) return;
      const action: RegistrationAction = {
        id: typeof detail.id === "string" && detail.id ? detail.id : `registration-${Date.now()}`,
        title: detail.title.slice(0, 140),
        platform: detail.platform.slice(0, 100),
        reason: detail.reason.slice(0, 500),
        url,
        kind: ["email", "phone", "captcha", "face", "document", "manual"].includes(detail.kind || "")
          ? detail.kind as RegistrationAction["kind"] : "manual",
        createdAt: new Date().toISOString(),
        formFields: safePreparedFields(detail.formFields),
        assistantJobId: typeof detail.assistantJobId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(detail.assistantJobId) ? detail.assistantJobId : undefined
      };
      setActions((current) => {
        const next = [action, ...current.filter((item) => item.id !== action.id)];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
      setActiveId(action.id);
      const actionType = action.kind === "face" ? "other_human_action"
         : action.kind === "document" ? "other_human_action"
         : action.kind === "email" ? "gmail_login_or_google_consent"
         : action.kind === "phone" ? "phone_verification"
         : action.kind === "captcha" ? "captcha"
         : "other_human_action";
      void fetch("/api/verification-handoffs", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actionType, title: action.title, description: action.reason, providerUrl: action.url, platform: action.platform, assistantJobId: action.assistantJobId })
      }).then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setCopyNotice("ثبت مرحله انسانی در سرور انجام نشد؛ تسک متوقف می‌ماند تا ثبت آن تأیید شود.");
          return;
        }
        const handoffId = data?.handoff?.id;
        if (typeof handoffId !== "string") {
          setCopyNotice("شناسه مرحله انسانی از سرور دریافت نشد؛ تسک همچنان متوقف است.");
          return;
        }
        setActions((current) => {
          const next = current.map((item) => item.id === action.id ? { ...item, handoffId } : item);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return next;
        });
        if (data.pushStatus === "sent_unmarked") {
          // FCM already delivered; suppress the local fallback to avoid a duplicate alert.
          localStorage.setItem("creativeops-handoff-notified-" + handoffId, "sent");
        }
        const pushMessages: Record<string, string> = {
          sent: "اعلان پوش به دستگاه ثبت‌شده ارسال شد.",
          sent_unmarked: "اعلان پوش ارسال شد، اما وضعیت اعلان در سرور همگام نشد.",
          not_configured: "اعلان پوش سرور پیکربندی نشده؛ مرحله در فهرست اقدامات داخل اپ باقی است.",
          no_devices: "دستگاه اندرویدی برای اعلان پوش ثبت نشده؛ مرحله داخل اپ باقی است.",
          failed: "ارسال اعلان پوش ناموفق بود؛ مرحله داخل اپ باقی است."
        };
        setCopyNotice(pushMessages[data.pushStatus] || "مرحله انسانی ثبت شد؛ وضعیت اعلان پوش نامشخص است.");
      }).catch(() => setCopyNotice("ارتباط با سرور برای ثبت مرحله انسانی برقرار نشد؛ تسک متوقف می‌ماند."));

      // Notifications are sent only by HumanVerificationCenter after the authenticated
      // handoff is persisted. This prevents duplicate alerts for the same checkpoint.
    };

    window.addEventListener(EVENT_NAME, receive);

    return () => {
      window.removeEventListener(EVENT_NAME, receive);
    };
  }, []);

  async function complete(id: string) {
    const action = actions.find((item) => item.id === id);
    if (!action) return;
    if (action.assistantJobId && !action.handoffId) {
      setCopyNotice("ثبت مرحله در سرور کامل نشده است؛ تسک همچنان متوقف است.");
      return;
    }
    if (action.handoffId) {
      try {
        const response = await fetch("/api/verification-handoffs/" + action.handoffId, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "user_marked_complete" })
        });
        if (!response.ok) {
          setCopyNotice("ادامه تسک تأیید نشد؛ مرحله در فهرست باقی ماند.");
          return;
        }
        const result = await response.json().catch(() => null);
        if (action.assistantJobId && result?.verified !== true) {
          setCopyNotice("اعلام کاربر ثبت شد؛ تأیید رسمی انجام نشده و تسک همچنان متوقف است.");
          return;
        }
      } catch {
        setCopyNotice("ارتباط برقرار نشد؛ مرحله در فهرست باقی ماند.");
        return;
      }
    }
    const next = actions.filter((item) => item.id !== id);
    persist(next);
    setActiveId(next[0]?.id || null);
  }

  async function openOfficialPage() {
    if (!activeAction) return;
    const url = safeHttpUrl(activeAction.url);
    if (!url) return;
    setOpening(true);
    try {
      if (Capacitor.isNativePlatform()) {
        // Android opens the system browser/Chrome Custom Tab, never the cloud desktop.
        await Browser.open({ url, presentationStyle: "popover" });
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } finally {
      setOpening(false);
    }
  }

  if (!REGISTRATION_ACTIONS_ENABLED) return null;

  return (
    <>
      {actions.length > 0 && (
        <aside className="registration-action-banner" role="status" aria-live="polite">
          <div><strong>اقدام ثبت‌نام لازم است</strong><span>{actions.length} مرحله منتظر اقدام توست.</span></div>
          <button type="button" onClick={() => setActiveId(actions[0].id)}>بازکردن مرحله</button>
        </aside>
      )}

      {activeAction && (
        <div className="registration-action-backdrop" role="presentation">
          <section className="registration-action-dialog" role="dialog" aria-modal="true" aria-labelledby="registration-action-title">
            <div className="registration-action-topline"><span>AI CREATIVE EARNINGS · ACTION REQUIRED</span><button type="button" aria-label="بستن" onClick={() => setActiveId(null)}>×</button></div>
            <h2 id="registration-action-title">{activeAction.title}</h2>
            <p className="registration-action-platform">{activeAction.platform} · {kindLabels[activeAction.kind]}</p>
            <p className="registration-action-reason">{activeAction.reason}</p>
            <div className="registration-action-safety">این مرحله را خودت در سایت رسمی انجام بده. رمز، کد یک‌بارمصرف، تصویر چهره یا مدرک را داخل اپ یا گفتگو ارسال نکن.</div>
            {activeAction.formFields && activeAction.formFields.length > 0 && <section className="registration-form-fields" aria-label="متن‌های آماده برای کپی">
              <strong>متن‌های آماده برای فرم سایت</strong>
              <p>می‌توانی همه متن‌های مجاز را یک‌جا کپی کنی یا هر فیلد را جداگانه برداری. این کار فرم سایت را خودکار پر یا ارسال نمی‌کند.</p>
              <button type="button" onClick={() => void copyPreparedText(activeAction.formFields!.map((field) => field.label + ":\n" + field.value).join("\n\n")).then((ok) => setCopyNotice(ok ? "همه متن‌های مجاز کپی شدند؛ در فرم سایت جای‌گذاری کن." : "کپی خودکار در این دستگاه در دسترس نیست."))}>کپی همه متن‌های مجاز</button>
              {activeAction.formFields.map((field, index) => <div className="registration-form-field" key={field.label + "-" + index}>
                <div><b>{field.label}</b><span>{field.value}</span></div>
                <button type="button" onClick={() => void copyPreparedText(field.value).then((ok) => setCopyNotice(ok ? "«" + field.label + "» کپی شد." : "کپی خودکار در این دستگاه در دسترس نیست."))}>کپی</button>
              </div>)}
            </section>}
            <button className="registration-action-open" type="button" disabled={opening} onClick={() => void openOfficialPage()}>{opening ? "در حال بازکردن..." : "بازکردن در Chrome گوشی و ادامه ثبت‌نام ↗"}</button>
            <div className="registration-action-buttons">
              <button type="button" onClick={() => complete(activeAction.id)}>انجام شد</button>
              <button type="button" onClick={() => setActiveId(null)}>بعداً</button>
            </div>
            {copyNotice && <small role="status">{copyNotice}</small>}
            {actions.length > 1 && <p className="registration-action-remaining">همچنین {actions.length - 1} مرحله دیگر در انتظار است.</p>}
          </section>
        </div>
      )}


    </>
  );
}
