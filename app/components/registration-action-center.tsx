"use client";

import { useCallback, useEffect, useState } from "react";

type RegistrationAction = {
  id: string;
  title: string;
  platform: string;
  reason: string;
  url: string;
  kind: "email" | "phone" | "face" | "document" | "manual";
  createdAt: string;
};

const STORAGE_KEY = "creativeops-registration-actions-v1";
const EVENT_NAME = "creativeops-registration-action-required";

function readActions(): RegistrationAction[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value.filter((item) =>
      item && typeof item.id === "string" && typeof item.title === "string" &&
      typeof item.platform === "string" && typeof item.reason === "string" &&
      typeof item.url === "string"
    ) : [];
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

export type RegistrationActionRequest = {
  id?: string;
  title: string;
  platform: string;
  reason: string;
  url: string;
  kind?: RegistrationAction["kind"];
};

/** Call from a registration flow when the user must complete a sensitive step. */
export function requestRegistrationAction(request: RegistrationActionRequest) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: request }));
}

const kindLabels: Record<RegistrationAction["kind"], string> = {
  email: "تأیید ایمیل",
  phone: "تأیید شماره تلفن",
  face: "احراز هویت چهره",
  document: "بررسی مدرک یا KYC",
  manual: "اقدام دستی"
};

export default function RegistrationActionCenter() {
  const [actions, setActions] = useState<RegistrationAction[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const activeAction = actions.find((item) => item.id === activeId) || null;

  const persist = useCallback((next: RegistrationAction[]) => {
    setActions(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("creativeops-registration-actions-changed", { detail: { count: next.length } }));
  }, []);

  useEffect(() => {
    const initial = readActions();
    setActions(initial);
    if (initial.length) setActiveId(initial[0].id);
    setPermission("Notification" in window ? Notification.permission : "unsupported");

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
        kind: ["email", "phone", "face", "document", "manual"].includes(detail.kind || "")
          ? detail.kind as RegistrationAction["kind"] : "manual",
        createdAt: new Date().toISOString()
      };
      setActions((current) => {
        const next = [action, ...current.filter((item) => item.id !== action.id)];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
      setActiveId(action.id);
      if ("Notification" in window && Notification.permission === "granted") {
        try {
          const notification = new Notification("اقدام لازم برای ثبت‌نام", {
            body: `${action.platform}: ${kindLabels[action.kind]}`,
            tag: action.id
          });
          notification.onclick = () => {
            window.focus();
            setActiveId(action.id);
            notification.close();
          };
        } catch {
          // The in-app action panel remains available if system notifications are blocked.
        }
      }
    };

    window.addEventListener(EVENT_NAME, receive);
    return () => window.removeEventListener(EVENT_NAME, receive);
  }, []);

  function complete(id: string) {
    const next = actions.filter((item) => item.id !== id);
    persist(next);
    setActiveId(next[0]?.id || null);
  }

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
  }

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
            <a className="registration-action-open" href={safeHttpUrl(activeAction.url)} target="_blank" rel="noopener noreferrer">بازکردن صفحه رسمی و ادامه ثبت‌نام ↗</a>
            <div className="registration-action-buttons">
              <button type="button" onClick={() => complete(activeAction.id)}>انجام شد</button>
              <button type="button" onClick={() => setActiveId(null)}>بعداً</button>
            </div>
            {actions.length > 1 && <p className="registration-action-remaining">همچنین {actions.length - 1} مرحله دیگر در انتظار است.</p>}
          </section>
        </div>
      )}

      <div className="registration-notification-settings">
        <span>{permission === "granted" ? "اعلان‌های مرورگر فعال‌اند." : permission === "denied" ? "اعلان‌ها در تنظیمات مرورگر مسدود شده‌اند." : permission === "unsupported" ? "اعلان سیستمی در این محیط پشتیبانی نمی‌شود؛ پنل داخل اپ فعال است." : "برای دریافت هشدار هنگام باز بودن اپ، اعلان مرورگر را فعال کن."}</span>
        {permission === "default" && <button type="button" onClick={() => void enableNotifications()}>فعال‌سازی اعلان‌ها</button>}
      </div>
    </>
  );
}
