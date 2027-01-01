"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type WheelEvent } from "react";

type Screenshot = { mimeType: "image/jpeg"; imageBase64: string; capturedAt?: number };
type ApiResult = { screenshot?: Screenshot; error?: string; started?: boolean; saved?: boolean; provider?: string; accountId?: string; expiresAt?: number; restored?: boolean; resumed?: boolean };

const panel: CSSProperties = {
  background: "rgba(34, 17, 66, .92)", border: "1px solid rgba(204,190,255,.22)",
  borderRadius: 20, padding: 16, color: "#eadfff"
};
const control: React.CSSProperties = {
  background: "#19083a", border: "1px solid rgba(204,190,255,.35)", color: "#f5efff",
  borderRadius: 12, padding: "11px 13px", minHeight: 44, fontSize: 14
};
const actionButton: React.CSSProperties = {
  ...control, background: "#c53c69", border: "1px solid #e77a9b", color: "white",
  fontWeight: 700, cursor: "pointer"
};

export default function InteractiveBrowserContinue() {
  const [screenshot, setScreenshot] = useState<Screenshot | null>(null);
  const [text, setText] = useState("");
  const [showText, setShowText] = useState(false);
  const [url, setUrl] = useState("https://www.instagram.com/");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("در حال آماده‌سازی مرورگر امن...");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [saved, setSaved] = useState(false);
  const started = useRef(false);

  const readResponse = useCallback(async (response: Response): Promise<ApiResult> => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "عملیات مرورگر انجام نشد.");
    return data;
  }, []);

  const start = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const existingResponse = await fetch("/api/browser/session/screenshot", {
        method: "POST", credentials: "same-origin", cache: "no-store"
      });
      if (existingResponse.ok) {
        const existing = await existingResponse.json() as ApiResult;
        if (!existing.screenshot) throw new Error("تصویر نشست فعال دریافت نشد.");
        setScreenshot(existing.screenshot);
        setExpiresAt(existing.expiresAt || null);
        setStatus("نشست مرورگر فعال دوباره متصل شد.");
        return;
      }
      if (existingResponse.status !== 410) await readResponse(existingResponse);
      let claimResponse = await fetch("/api/browser/session/claim", {
        method: "POST", credentials: "same-origin", cache: "no-store"
      });
      if (claimResponse.status === 410) {
        await readResponse(await fetch("/api/browser/session/grants", {
          method: "POST", credentials: "same-origin", cache: "no-store",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ provider: "instagram", accountId: "primary" })
        }));
        claimResponse = await fetch("/api/browser/session/claim", {
          method: "POST", credentials: "same-origin", cache: "no-store"
        });
      }
      const data = await readResponse(claimResponse);
      if (!data.screenshot) throw new Error("تصویر مرورگر دریافت نشد.");
      setScreenshot(data.screenshot);
      setExpiresAt(data.expiresAt || null);
      setStatus(data.resumed ? "نشست فعال دوباره متصل شد." : data.restored ? "نشست رمزنگاری‌شده قبلی بازیابی شد. ورود را بررسی کن." : "مرورگر اختصاصی آماده است. ورود را دستی انجام بده.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "اتصال مرورگر انجام نشد.");
      setStatus("اتصال برقرار نشد.");
    } finally {
      setBusy(false);
    }
  }, [readResponse]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  const sendInput = useCallback(async (action: string, values: Record<string, unknown> = {}) => {
    if (busy || saved) return;
    setBusy(true);
    setError("");
    try {
      const data = await readResponse(await fetch("/api/browser/session/input", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...values })
      }));
      if (data.screenshot) setScreenshot(data.screenshot);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "فرمان به مرورگر نرسید.");
    } finally {
      setBusy(false);
    }
  }, [busy, readResponse, saved]);

  const refresh = useCallback(async () => {
    if (busy || saved) return;
    setBusy(true);
    setError("");
    try {
      const data = await readResponse(await fetch("/api/browser/session/screenshot", {
        method: "POST", credentials: "same-origin", cache: "no-store"
      }));
      if (data.screenshot) setScreenshot(data.screenshot);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "گرفتن تصویر تازه انجام نشد.");
    } finally {
      setBusy(false);
    }
  }, [busy, readResponse, saved]);

  const finish = useCallback(async () => {
    if (busy || saved) return;
    setBusy(true);
    setError("");
    try {
      await readResponse(await fetch("/api/browser/session/finish", {
        method: "POST", credentials: "same-origin", cache: "no-store"
      }));
      setSaved(true);
      setStatus("نشست مرورگر با رمزنگاری ذخیره شد. می‌توانی این صفحه را ببندی.");
      setScreenshot(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ذخیره نشست انجام نشد.");
    } finally {
      setBusy(false);
    }
  }, [busy, readResponse, saved]);

  const clickScreenshot = (event: MouseEvent<HTMLImageElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.round((event.clientX - rect.left) * 1280 / rect.width);
    const y = Math.round((event.clientY - rect.top) * 800 / rect.height);
    void sendInput("click", { x, y });
  };

  const wheelScreenshot = (event: WheelEvent<HTMLImageElement>) => {
    event.preventDefault();
    void sendInput("scroll", { deltaY: Math.max(-1000, Math.min(1000, Math.round(event.deltaY))) });
  };

  const sendText = () => {
    if (!text.trim()) return;
    const value = text;
    setText("");
    void sendInput("type", { text: value });
  };

  const navigate = () => {
    void sendInput("navigate", { url });
  };

  const remainingSeconds = expiresAt ? Math.max(0, Math.floor((expiresAt - clockNow) / 1000)) : null;

  return (
    <main dir="rtl" style={{ minHeight: "100vh", background: "#19083a", color: "#eadfff", padding: "18px 14px 36px", fontFamily: "Vazirmatn, sans-serif" }}>
      <div style={{ maxWidth: 900, margin: "0 auto", display: "grid", gap: 14 }}>
        <header style={panel}>
          <div style={{ color: "#ccbeff", fontSize: 11, letterSpacing: 1.5 }}>CREATIVEOPS · PRIVATE BROWSER</div>
          <h1 style={{ fontSize: 23, fontWeight: 800, margin: "8px 0" }}>ورود دستی به اینستاگرام</h1>
          <p style={{ margin: 0, lineHeight: 1.9, fontSize: 13, color: "#d5c9ee" }}>
            این مرورگر فقط برای ورود دستی است. متن و رمز را در کادر همین صفحه وارد می‌کنی؛ برای کنترل لحظه‌ای از سرور برنامه عبور می‌کنند، اما در گزارش‌ها یا مخزن ذخیره نمی‌شوند. اگر با این مسیر موافق نیستی، ادامه نده.
          </p>
          <p aria-live="polite" style={{ margin: "10px 0 0", color: saved ? "#b8f3d2" : "#e4b7f4", fontSize: 13 }}>{status}</p>
          {remainingSeconds !== null && !saved && <p style={{ margin: "6px 0 0", fontSize: 12, color: "#ccbeff" }}>مهلت این نشست: {Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, "0")}</p>}
        </header>

        {error && <div role="alert" style={{ ...panel, borderColor: "rgba(255,120,145,.6)", color: "#ffc3d0" }}>{error}</div>}

        {screenshot && !saved && (
          <section style={panel}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
              <strong>صفحه مرورگر زنده</strong>
              <button type="button" onClick={() => void refresh()} disabled={busy} style={control}>به‌روزرسانی تصویر</button>
            </div>
            <img
              src={"data:image/jpeg;base64," + screenshot.imageBase64}
              alt="تصویر مرورگر اختصاصی"
              onClick={clickScreenshot}
              onWheel={wheelScreenshot}
              draggable={false}
              style={{ display: "block", width: "100%", height: "auto", borderRadius: 12, border: "1px solid rgba(204,190,255,.28)", cursor: busy ? "wait" : "crosshair", touchAction: "pan-y" }}
            />
            <p style={{ fontSize: 11, color: "#cbbce8", lineHeight: 1.8, margin: "8px 0 0" }}>
              برای لمس دکمه‌ها یا کادرهای صفحه، روی تصویر بزن. برای حرکت صفحه، روی تصویر اسکرول کن.
            </p>
          </section>
        )}

        {screenshot && !saved && (
          <section style={panel}>
            <strong style={{ display: "block", marginBottom: 10 }}>ورود متن و کلیدها</strong>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                aria-label="متن برای تایپ در مرورگر"
                type={showText ? "text" : "password"}
                autoComplete="off"
                value={text}
                onChange={event => setText(event.target.value)}
                onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); sendText(); } }}
                placeholder="متن را اینجا وارد کن"
                style={{ ...control, flex: 1, minWidth: 0 }}
              />
              <button type="button" onClick={() => setShowText(value => !value)} style={control}>{showText ? "پنهان" : "نمایش"}</button>
              <button type="button" onClick={sendText} disabled={busy || !text} style={actionButton}>تایپ</button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {["Enter", "Tab", "Backspace", "Escape"].map(key => (
                <button key={key} type="button" disabled={busy} onClick={() => void sendInput("key", { key })} style={control}>{key}</button>
              ))}
            </div>
          </section>
        )}

        {screenshot && !saved && (
          <section style={panel}>
            <strong style={{ display: "block", marginBottom: 10 }}>رفتن به نشانی مجاز</strong>
            <div style={{ display: "flex", gap: 8 }}>
              <input aria-label="نشانی وب" value={url} onChange={event => setUrl(event.target.value)} style={{ ...control, flex: 1, minWidth: 0, direction: "ltr" }} />
              <button type="button" disabled={busy} onClick={navigate} style={actionButton}>برو</button>
            </div>
            <p style={{ color: "#cbbce8", fontSize: 11, lineHeight: 1.8, marginBottom: 0 }}>فقط دامنه‌هایی که روی Relay مجاز شده‌اند باز می‌شوند.</p>
          </section>
        )}

        <section style={{ ...panel, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div style={{ fontSize: 12, lineHeight: 1.8, color: "#d5c9ee" }}>
            پس از ورود موفق، «ذخیره امن نشست» را بزن. کوکی‌ها در مخزن رمزنگاری‌شده سرور ذخیره می‌شوند.
          </div>
          {!saved && <button type="button" disabled={busy || !screenshot} onClick={() => void finish()} style={actionButton}>ذخیره امن نشست</button>}
          {saved && <span style={{ color: "#b8f3d2", fontWeight: 700 }}>ذخیره شد</span>}
        </section>

        {busy && <div aria-live="polite" style={{ textAlign: "center", color: "#ccbeff", fontSize: 12 }}>در حال ارتباط با مرورگر...</div>}
      </div>
    </main>
  );
}
