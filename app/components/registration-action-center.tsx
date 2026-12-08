"use client";

import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { LocalNotifications } from "@capacitor/local-notifications";

type RegistrationAction = {
  id: string;
  title: string;
  platform: string;
  reason: string;
  url: string;
  kind: "email" | "phone" | "face" | "document" | "manual";
  createdAt: string;
  handoffId?: string;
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

function notificationId(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) | 0;
  return Math.abs(hash) || 1;
}

export type RegistrationActionRequest = {
  id?: string;
  title: string;
  platform: string;
  reason: string;
  url: string;
  kind?: RegistrationAction["kind"];
};

/** Call from a registration flow when the account owner must complete a sensitive step. */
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
  const [permission, setPermission] = useState<NotificationPermission | "prompt" | "prompt-with-rationale" | "unsupported" | "checking">("checking");
  const [opening, setOpening] = useState(false);
  const activeAction = actions.find((item) => item.id === activeId) || null;

  const persist = useCallback((next: RegistrationAction[]) => {
    setActions(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("creativeops-registration-actions-changed", { detail: { count: next.length } }));
  }, []);

  useEffect(() => {
    let notificationListener: { remove: () => Promise<void> } | undefined;
    let mounted = true;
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
      const actionType = action.kind === "face" ? "face_liveness"
         : action.kind === "document" ? "kyc_identity_details"
         : action.kind === "email" ? "gmail_login_or_google_consent"
         : action.kind === "phone" ? "phone_verification"
         : "other_human_action";
      void fetch("/api/verification-handoffs", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actionType, title: action.title, description: action.reason, providerUrl: action.url, platform: action.platform })
      }).then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        const handoffId = data?.handoff?.id;
        if (typeof handoffId !== "string") return;
        setActions((current) => {
          const next = current.map((item) => item.id === action.id ? { ...item, handoffId } : item);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return next;
        });
      }).catch(() => undefined);

      if (Capacitor.isNativePlatform()) {
        void LocalNotifications.checkPermissions().then(async (result) => {
          if (result.display === "granted") {
            await LocalNotifications.schedule({ notifications: [{
              id: notificationId(action.id),
              title: "اقدام لازم برای ثبت‌نام",
              body: `${action.platform}: ${kindLabels[action.kind]}`,
              schedule: { at: new Date(Date.now() + 1200) },
              extra: { actionId: action.id },
              channelId: "registration-actions"
            }] });
          }
        }).catch(() => undefined);
      } else if ("Notification" in window && Notification.permission === "granted") {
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

    if (Capacitor.isNativePlatform()) {
      void LocalNotifications.createChannel({
        id: "registration-actions",
        name: "اقدامات ثبت‌نام",
        description: "هشدار تأیید ایمیل، شماره و احراز هویت",
        importance: 5,
        vibration: true
      }).catch(() => undefined);
      void LocalNotifications.checkPermissions().then((result) => {
        if (mounted) setPermission(result.display);
      }).catch(() => { if (mounted) setPermission("unsupported"); });
      void LocalNotifications.addListener("localNotificationActionPerformed", (event) => {
        const actionId = event.notification.extra?.actionId;
        if (typeof actionId === "string") {
          setActiveId(actionId);
          window.setTimeout(() => window.focus(), 0);
        }
      }).then((listener) => {
        notificationListener = listener;
      }).catch(() => undefined);
    } else {
      setPermission("Notification" in window ? Notification.permission : "unsupported");
    }

    return () => {
      mounted = false;
      window.removeEventListener(EVENT_NAME, receive);
      void notificationListener?.remove();
    };
  }, []);

  async function complete(id: string) {
    const action = actions.find((item) => item.id === id);
    if (action?.handoffId) {
      await fetch("/api/verification-handoffs/" + action.handoffId, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "user_marked_complete" })
      }).catch(() => undefined);
    }
    const next = actions.filter((item) => item.id !== id);
    persist(next);
    setActiveId(next[0]?.id || null);
  }

  async function enableNotifications() {
    if (Capacitor.isNativePlatform()) {
      try {
        const result = await LocalNotifications.requestPermissions();
        setPermission(result.display);
      } catch {
        setPermission("unsupported");
      }
      return;
    }
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(await Notification.requestPermission());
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

  const permissionText = permission === "granted"
    ? "اعلان‌های اندروید فعال‌اند؛ با لمس اعلان، همین مرحله در اپ باز می‌شود."
    : permission === "denied"
      ? "اعلان‌ها مسدودند؛ از تنظیمات اندروید، مجوز اعلان AI Creative Earnings را فعال کن."
      : permission === "unsupported"
        ? "اعلان بومی در این محیط پشتیبانی نمی‌شود؛ پنل داخل اپ همچنان فعال است."
        : permission === "checking"
          ? "در حال بررسی مجوز اعلان‌ها..."
          : "برای دریافت هشدار حتی هنگام بسته بودن اپ، اعلان اندروید را فعال کن.";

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
            <button className="registration-action-open" type="button" disabled={opening} onClick={() => void openOfficialPage()}>{opening ? "در حال بازکردن..." : "بازکردن در Chrome گوشی و ادامه ثبت‌نام ↗"}</button>
            <div className="registration-action-buttons">
              <button type="button" onClick={() => complete(activeAction.id)}>انجام شد</button>
              <button type="button" onClick={() => setActiveId(null)}>بعداً</button>
            </div>
            {actions.length > 1 && <p className="registration-action-remaining">همچنین {actions.length - 1} مرحله دیگر در انتظار است.</p>}
          </section>
        </div>
      )}

      <div className="registration-notification-settings">
        <span>{permissionText}</span>
        {permission !== "granted" && permission !== "unsupported" && <button type="button" onClick={() => void enableNotifications()}>فعال‌سازی اعلان اندروید</button>}
      </div>
    </>
  );
}
