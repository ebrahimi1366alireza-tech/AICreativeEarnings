"use client";

import { useEffect, useRef, useState } from "react";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

export default function PushNotificationSetup() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const listeners = useRef<PluginListenerHandle[]>([]);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const listener of listeners.current) void listener.remove();
      listeners.current = [];
    };
  }, []);

  async function enableNotifications() {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
        throw new Error("ثبت اعلان راه‌دور فقط داخل نسخه اندروید نصب‌شده پشتیبانی می‌شود.");
      }

      await PushNotifications.createChannel({
        id: "verification-handoffs",
        name: "تأییدهای موردنیاز",
        description: "یادآوری اقدام‌های انسانی لازم برای ادامه کار",
        importance: 5,
        visibility: 1,
        sound: "default"
      });

      const permission = await PushNotifications.checkPermissions();
      const granted = permission.receive === "granted"
        ? permission
        : await PushNotifications.requestPermissions();
      if (granted.receive !== "granted") {
        throw new Error("اجازه اعلان داده نشد. از تنظیمات اندروید، اعلان‌های برنامه را فعال کن.");
      }

      const registrationListener = await PushNotifications.addListener("registration", async token => {
        try {
          const response = await fetch("/api/push-tokens", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ token: token.value, platform: "android" })
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || data.registered !== true) {
            throw new Error(data.error || "ثبت توکن اعلان در حساب انجام نشد.");
          }
          if (mounted.current) setStatus("اعلان‌های راه‌دور برای این دستگاه فعال شد.");
        } catch (cause) {
          if (mounted.current) setError(cause instanceof Error ? cause.message : "ثبت دستگاه انجام نشد.");
        }
      });
      listeners.current.push(registrationListener);

      const errorListener = await PushNotifications.addListener("registrationError", cause => {
        if (mounted.current) setError(cause?.error || "ثبت دستگاه در سرویس اعلان ناموفق بود.");
      });
      listeners.current.push(errorListener);

      await PushNotifications.register();
      if (mounted.current) setStatus("درخواست ثبت دستگاه ارسال شد؛ در انتظار دریافت توکن امن اعلان...");
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : "فعال‌سازی اعلان انجام نشد.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <section className="push-setup" aria-label="تنظیم اعلان‌های راه‌دور">
      <div>
        <strong>اعلان روی گوشی</strong>
        <p>برای دریافت یادآوری تأییدهای انسانی، این دستگاه را با اجازه خودت ثبت کن.</p>
        {status && <small role="status">{status}</small>}
        {error && <small role="alert">{error}</small>}
      </div>
      <button type="button" onClick={enableNotifications} disabled={busy}>
        {busy ? "در حال فعال‌سازی..." : "فعال‌کردن اعلان‌های گوشی"}
      </button>
    </section>
  );
}
