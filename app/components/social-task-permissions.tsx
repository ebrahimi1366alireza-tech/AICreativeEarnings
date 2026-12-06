"use client";

import { useEffect, useState } from "react";

const platforms = [
  { id: "linkedin", name: "LinkedIn", priority: true, detail: "اولویت درآمدی: ارتباط با کارفرما و مشتری، شبکه‌سازی و فرصت‌های فریلنسری؛ دسترسی‌ها تابع مجوز رسمی LinkedIn است." },
  { id: "youtube", name: "YouTube", priority: true, detail: "اولویت درآمدی: مدیریت و بررسی کانال و فرصت‌های محتوایی؛ اتصال اولیه فقط دسترسی خواندن دارد." },
  { id: "instagram", name: "Instagram", priority: true, detail: "اولویت درآمدی: نمایش نمونه‌کار و جذب مشتری؛ اتصال رسمی برای حساب حرفه‌ای و مجوزهای تأییدشده." },
  { id: "telegram", name: "Telegram", priority: true, detail: "اولویت درآمدی: ارتباط با مشتری و مدیریت کانال؛ اتصال از مسیر ربات یا Telegram Login و با تأیید نصب." },
  { id: "facebook", name: "Facebook", detail: "صفحات و محتوای مجاز؛ دسترسی حساب شخصی محدود است" },
  { id: "tiktok", name: "TikTok", detail: "اتصال حساب و محتوای ویدئویی؛ انتشار فقط با مجوز رسمی و تأیید کاربر" },
  { id: "x", name: "X / Twitter", detail: "Follow، Like، Repost، Reply و انتشار پست" },
  { id: "discord", name: "Discord", detail: "Join سرور، پذیرش قوانین و مدرک عضویت" },
  { id: "reddit", name: "Reddit", detail: "پست‌ها و انجمن‌ها؛ API و دسترسی تجاری تابع تأیید و سیاست Reddit" },
  { id: "pinterest", name: "Pinterest", detail: "پروفایل، بردها و Pinها با دامنه مجوز OAuth تأییدشده" }
] as const;

const actions = [
  { id: "follow", label: "Follow / Subscribe" },
  { id: "join", label: "Join کانال، گروه یا سرور" },
  { id: "like", label: "Like / Reaction" },
  { id: "comment", label: "Comment / Reply" },
  { id: "share", label: "Share / Repost" },
  { id: "publish", label: "Publish Post / ویدئو" },
  { id: "community", label: "Community Engagement و Ambassador" },
  { id: "referral", label: "Referral و Marketing Bounty" }
] as const;

type Preferences = {
  platforms: string[];
  actions: string[];
  allowProofPreparation: boolean;
  allowProofSubmission: boolean;
};

const STORAGE_KEY = "creativeops-social-task-preferences-v1";
const defaults: Preferences = {
  platforms: [],
  actions: [],
  allowProofPreparation: true,
  allowProofSubmission: false
};

export default function SocialTaskPermissions() {
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [providerReadiness, setProviderReadiness] = useState<Record<string, { configurationStatus: string; connectionState: string; accountLabel?: string | null; accountId?: string | null; developerPortal?: string | null; requiredEnv?: string[]; callbackUrl?: string | null; canConnect?: boolean }>>({});
  const [readinessNotice, setReadinessNotice] = useState("وضعیت اتصال پس از ورود به حساب بررسی می‌شود.");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("social_connected");
    const failed = params.get("social_error");
    const names: Record<string, string> = {
      instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", discord: "Discord",
      x: "X", tiktok: "TikTok", linkedin: "LinkedIn", reddit: "Reddit", pinterest: "Pinterest"
    };
    if (connected && names[connected]) setNotice("حساب " + names[connected] + " با موفقیت متصل شد.");
    if (failed && names[failed]) setNotice("اتصال " + names[failed] + " کامل نشد؛ مجوزها و تنظیمات برنامه را بررسی کن.");
    if (connected || failed) {
      params.delete("social_connected");
      params.delete("social_error");
      const query = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/social/connections", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("برای بررسی وضعیت پیکربندی، ابتدا وارد حساب شو.");
        return response.json();
      })
      .then(data => {
        if (!active || !Array.isArray(data.providers)) return;
        const next: Record<string, { configurationStatus: string; connectionState: string; accountLabel?: string | null; accountId?: string | null; developerPortal?: string | null; requiredEnv?: string[]; callbackUrl?: string | null; canConnect?: boolean }> = {};
        for (const provider of data.providers) {
          if (provider && typeof provider.id === "string" && typeof provider.configurationStatus === "string" && typeof provider.connectionState === "string") {
            next[provider.id] = { configurationStatus: provider.configurationStatus, connectionState: provider.connectionState, accountLabel: typeof provider.account?.label === "string" ? provider.account.label : null, accountId: typeof provider.account?.id === "string" ? provider.account.id : null, developerPortal: typeof provider.developerPortal === "string" ? provider.developerPortal : null, requiredEnv: Array.isArray(provider.requiredEnv) ? provider.requiredEnv.filter((value: unknown): value is string => typeof value === "string") : [], callbackUrl: typeof provider.callbackUrl === "string" ? provider.callbackUrl : null, canConnect: provider.canConnect === true };
          }
        }
        setProviderReadiness(next);
        setReadinessNotice("وضعیت پیکربندی و اتصال حساب‌ها از سرور دریافت شد.");
      })
      .catch(error => { if (active) setReadinessNotice(error instanceof Error ? error.message : "وضعیت پیکربندی قابل دریافت نیست."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Preferences>;
        setPreferences({
          platforms: Array.isArray(saved.platforms) ? saved.platforms.filter(value => platforms.some(platform => platform.id === value)) : [],
          actions: Array.isArray(saved.actions) ? saved.actions.filter(value => actions.some(action => action.id === value)) : [],
          allowProofPreparation: saved.allowProofPreparation !== false,
          allowProofSubmission: saved.allowProofSubmission === true
        });
      }
    } catch {
      setNotice("تنظیمات قبلی قابل خواندن نبود؛ انتخاب‌های جدید را ذخیره کن.");
    }
    setLoaded(true);
  }, []);

  function toggleList(key: "platforms" | "actions", value: string, checked: boolean) {
    setPreferences(current => ({
      ...current,
      [key]: checked ? [...current[key].filter(item => item !== value), value] : current[key].filter(item => item !== value)
    }));
    setNotice("");
  }

  async function copyCallbackUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setReadinessNotice("نشانی بازگشت برای ثبت در پنل توسعه‌دهنده کپی شد.");
    } catch {
      setReadinessNotice("کپی خودکار در دسترس نیست؛ نشانی بازگشت را انتخاب و دستی کپی کن.");
    }
  }

  async function refreshPlatform(provider: string) {
    try {
      const response = await fetch("/api/social/connections/" + provider + "/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "تمدید دسترسی انجام نشد.");
      setNotice("دسترسی حساب با موفقیت تمدید شد.");
      window.location.reload();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تمدید دسترسی انجام نشد.");
    }
  }

  async function disconnectPlatform(provider: string) {
    const accountId = providerReadiness[provider]?.accountId;
    if (!accountId) return;
    setReadinessNotice("در حال قطع اتصال حساب...");
    try {
      const response = await fetch("/api/social/connections/" + provider + "/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerAccountId: accountId })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "قطع اتصال انجام نشد.");
      setProviderReadiness(current => ({
        ...current,
        [provider]: { ...current[provider], connectionState: "revoked", accountLabel: null, accountId: null }
      }));
      setReadinessNotice(data.providerRevoked === true
        ? "توکن در سرویس اصلی لغو شد و اتصال از برنامه نیز پاک شد."
        : "اتصال از برنامه پاک شد؛ این سرویس لغو مستقیم توکن را از مسیر فعلی پشتیبانی نمی‌کند. برای لغو مجوز بیرونی، بخش برنامه‌های متصل آن سرویس را بررسی کن.");
    } catch (error) {
      setReadinessNotice(error instanceof Error ? error.message : "قطع اتصال انجام نشد.");
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    window.dispatchEvent(new Event("creativeops-workspace-changed"));
    setNotice("ترجیحات تسک‌های اجتماعی در همین دستگاه ذخیره شد. هیچ اقدام اجتماعی اجرا نشده است.");
  }

  return (
    <section className="panel" id="social-task-permissions" aria-labelledby="social-task-title">
      <div className="panel-head">
        <div>
          <span className="eyebrow">SOCIAL & COMMUNITY TASKS</span>
          <h2 id="social-task-title">اتصال شبکه‌های اجتماعی و مجوز تسک‌ها</h2>
        </div>
        <span className="free-tag">اختیاری · مرحله‌ای</span>
      </div>
      <p className="connection-intro">
        این بخش مشخص می‌کند برای کدام شبکه‌ها و چه نوع تسک‌هایی آمادگی داری. انتخاب‌ها به معنی اتصال حساب یا اجازه اجرای خودکار نیستند.
        اتصال واقعی فقط از مسیر رسمی هر سرویس و پس از تکمیل OAuth و تأیید مجوزها انجام می‌شود.
      </p>

      <div className="connection-grid">
        <div className="connection-card">
          <div className="connection-body">
            <strong>۱. کدام حساب‌ها را می‌خواهی برای تسک‌ها آماده کنی؟</strong>
            <p>فقط شبکه‌های موردنظرت را انتخاب کن. وضعیت اتصال هر حساب از سرور خوانده می‌شود.</p>
            {platforms.map(platform => (
              <label key={platform.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0", borderBottom: "1px solid var(--line, #777)" }}>
                <input type="checkbox" checked={preferences.platforms.includes(platform.id)} onChange={event => toggleList("platforms", platform.id, event.target.checked)} />
                <span><strong>{platform.name}</strong>{"priority" in platform && platform.priority ? <small style={{ display: "inline-block", marginRight: 8, color: "#8ee0bb", fontWeight: 700 }}>اولویت درآمدی</small> : null}<small style={{ display: "block" }}>{platform.detail}</small><small style={{ display: "block", color: "#d7b96e" }}>وضعیت حساب: {providerReadiness[platform.id]?.connectionState === "connected" ? "متصل" : providerReadiness[platform.id]?.connectionState === "reauthorization_required" ? "نیازمند اتصال مجدد" : providerReadiness[platform.id]?.connectionState === "revoked" ? "دسترسی لغو شده" : providerReadiness[platform.id]?.connectionState === "error" ? "دارای خطا" : "متصل نیست"}</small><small style={{ display: "block", color: "#a6d9d1" }}>{providerReadiness[platform.id]?.accountLabel ? `حساب: ${providerReadiness[platform.id]?.accountLabel}` : ""}</small><small style={{ display: "block", color: "#9fb6d6" }}>{providerReadiness[platform.id]?.configurationStatus === "credentials_configured_not_connected" ? "کلیدهای برنامه تنظیم شده، اما OAuth و اتصال واقعی هنوز انجام نشده" : providerReadiness[platform.id]?.configurationStatus === "bot_credentials_configured_not_connected" ? "توکن ربات تنظیم شده، اما نصب و اتصال انجام نشده" : providerReadiness[platform.id]?.configurationStatus === "manual_setup_required" ? "نیازمند راه‌اندازی اختصاصی ربات یا ورود تلگرام" : providerReadiness[platform.id]?.configurationStatus === "credentials_missing" ? "کلیدهای توسعه‌دهنده این سرویس روی سرور تنظیم نشده" : providerReadiness[platform.id]?.configurationStatus === "server_setup_incomplete" ? "کلیدهای امنیتی و نشانی امن برنامه روی سرور کامل نشده" : "برای مشاهده وضعیت، وارد حساب شو"}</small>{providerReadiness[platform.id]?.configurationStatus === "credentials_missing" && providerReadiness[platform.id]?.requiredEnv?.length ? <small style={{ display: "block", color: "#9fb6d6" }}>متغیرهای لازم: {providerReadiness[platform.id]?.requiredEnv?.join(", ")}</small> : null}{providerReadiness[platform.id]?.callbackUrl ? <><small style={{ display: "block", color: "#9fb6d6", overflowWrap: "anywhere" }}>Redirect URI: {providerReadiness[platform.id]?.callbackUrl}</small><button type="button" onClick={() => copyCallbackUrl(providerReadiness[platform.id]?.callbackUrl || "")} style={{ display: "inline-block", marginTop: 4 }}>کپی نشانی بازگشت</button></> : null}{providerReadiness[platform.id]?.developerPortal && providerReadiness[platform.id]?.connectionState !== "connected" ? <a href={providerReadiness[platform.id]?.developerPortal || "#"} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 6 }}>پنل توسعه‌دهنده ↗</a> : null}{platform.id !== "telegram" && providerReadiness[platform.id]?.canConnect === true && providerReadiness[platform.id]?.configurationStatus === "credentials_configured_not_connected" && providerReadiness[platform.id]?.connectionState !== "connected" ? <a href={"/api/social/connect/" + platform.id} style={{ display: "inline-block", marginTop: 6 }}>اتصال امن حساب</a> : null}{providerReadiness[platform.id]?.connectionState === "connected" && providerReadiness[platform.id]?.accountId ? <><button type="button" onClick={() => refreshPlatform(platform.id)} style={{ display: "inline-block", marginTop: 6 }}>تمدید دسترسی</button><button type="button" onClick={() => disconnectPlatform(platform.id)} style={{ display: "inline-block", marginTop: 6 }}>قطع اتصال از برنامه</button></> : null}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="connection-card">
          <div className="connection-body">
            <strong>۲. چه نوع تسک‌هایی را می‌خواهی ببینی؟</strong>
            <p>این انتخاب‌ها فقط برای فیلتر و آماده‌سازی فرصت‌ها هستند.</p>
            {actions.map(action => (
              <label key={action.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0" }}>
                <input type="checkbox" checked={preferences.actions.includes(action.id)} onChange={event => toggleList("actions", action.id, event.target.checked)} />
                <span>{action.label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="connection-card" style={{ marginTop: 14 }}>
        <div className="connection-body">
          <strong>۳. حدود دسترسی دستیارها</strong>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0" }}>
            <input type="checkbox" checked={preferences.allowProofPreparation} onChange={event => setPreferences(current => ({ ...current, allowProofPreparation: event.target.checked }))} />
            <span>اجازه آماده‌سازی متن یا مدرک انجام تسک برای بازبینی من</span>
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0" }}>
            <input type="checkbox" checked={preferences.allowProofSubmission} onChange={event => setPreferences(current => ({ ...current, allowProofSubmission: event.target.checked }))} />
            <span>پس از نمایش مدرک و تأیید جداگانه من، ارسال مدرک به پلتفرم مجاز باشد</span>
          </label>
          <p className="connection-safety">
            قانون ثابت پروژه: قبل از هر Follow، Like، Comment، Join، Repost، انتشار محتوا یا ارسال مدرک، تأیید همان اقدام لازم است.
            دستیارها نباید تعامل جعلی، اسپم یا اقدامی برخلاف قوانین پلتفرم انجام دهند. رمز عبور، کد یک‌بارمصرف و کوکی ورود ذخیره نمی‌شود.
          </p>
        </div>
      </div>

      <div className="connection-card" style={{ marginTop: 14 }}>
        <div className="connection-body">
          <strong>۴. ابزار زمان‌بندی محتوا: Publer</strong>
          <p>ثبت‌نام Publer با Google قبلاً انجام شده، اما اتصال Publer و شبکه‌های داخل آن هنوز از طرف اپ تأیید نشده است. تا زمان تأیید API یا OAuth رسمی، وضعیت آن «متصل نیست» می‌ماند.</p>
          <a href="https://publer.com/" target="_blank" rel="noreferrer">باز کردن وب‌سایت Publer ↗</a>
        </div>
      </div>

      <button type="button" onClick={save} disabled={!loaded} style={{ marginTop: 14 }}>ذخیره ترجیحات تسک‌های اجتماعی</button>
      <p className="backup-notice" role="status" aria-live="polite">
        {notice || "هنوز تنظیمات ذخیره نشده‌اند. این مرحله فقط ترجیحات را ثبت می‌کند؛ اتصال OAuth و مجوزهای واقعی در مرحله بعد لازم است."}
        {" "}{readinessNotice}
      </p>
    </section>
  );
}
