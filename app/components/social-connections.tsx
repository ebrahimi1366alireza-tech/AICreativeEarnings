"use client";

const providers = [
  {
    name: "Instagram",
    detail: "اتصال رسمی از مسیر Meta OAuth و Instagram Graph API؛ نیازمند اپ Meta، مجوزهای تأییدشده و حساب حرفه‌ای سازگار.",
    portal: "https://developers.facebook.com/apps/",
    label: "Meta for Developers"
  },
  {
    name: "TikTok",
    detail: "اتصال رسمی از مسیر TikTok Login Kit و مجوزهای لازم؛ دسترسی انتشار محتوا جداگانه و فقط با اجازه کاربر فعال می‌شود.",
    portal: "https://developers.tiktok.com/",
    label: "TikTok for Developers"
  },
  {
    name: "YouTube",
    detail: "اتصال رسمی با Google OAuth و YouTube Data API؛ دسترسی کانال و هرگونه انتشار باید در صفحه رضایت گوگل تأیید شود.",
    portal: "https://console.cloud.google.com/",
    label: "Google Cloud Console"
  }
];

export default function SocialConnections() {
  return (
    <section className="panel social-connections-panel" aria-labelledby="social-connections-title">
      <div className="panel-head">
        <div><span className="eyebrow">SOCIAL ACCOUNT CONNECTIONS</span><h2 id="social-connections-title">اتصال شبکه‌های اجتماعی</h2></div>
        <span className="free-tag">OAuth رسمی</span>
      </div>
      <p className="hub-intro">اتصال حساب‌ها فقط از صفحه رسمی هر سرویس انجام می‌شود. رمز عبور شبکه اجتماعی را در این برنامه وارد نکن. تا وقتی شناسه اپ، کلیدهای OAuth و نشانی بازگشت امن در سرور تنظیم نشده‌اند، هیچ حسابی متصل اعلام نمی‌شود.</p>
      <div className="connection-grid">
        {providers.map(provider => (
          <article className="connection-card" key={provider.name}>
            <div className="connection-icon">{provider.name === "Instagram" ? "◎" : provider.name === "TikTok" ? "♪" : "▶"}</div>
            <div className="connection-body">
              <strong>{provider.name}</strong>
              <p>{provider.detail}</p>
              <small>وضعیت: اتصال OAuth هنوز در سرور پیکربندی نشده</small>
              <a href={provider.portal} target="_blank" rel="noreferrer">{provider.label} ↗</a>
            </div>
          </article>
        ))}
      </div>
      <p className="connection-safety">انتشار خودکار، خواندن پیام‌ها یا دسترسی به آمار تا زمان انتخاب مجوزهای دقیق و تأیید جداگانه فعال نمی‌شود.</p>
    </section>
  );
}
