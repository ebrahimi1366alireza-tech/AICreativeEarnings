"use client";
import { useCallback, useEffect, useState } from "react";
type Provider = "instagram" | "tiktok" | "youtube";
type Account = { provider: Provider; provider_account_id: string; account_label: string; scopes: string[]; token_expires_at: string | null; connected_at: string; status: string };
type Status = { connected: boolean; configured: Record<Provider, boolean>; accounts: Account[]; error?: string };
const providers: Array<{ id: Provider; name: string; detail: string; setup: string; mark: string; url: string }> = [
 { id:"instagram",name:"Instagram",detail:"Meta OAuth برای حساب Professional متصل به Facebook Page. فعلاً اطلاعات پایه حساب خوانده می‌شود.",setup:"Meta for Developers",mark:"◎",url:"https://developers.facebook.com/apps/" },
 { id:"tiktok",name:"TikTok",detail:"TikTok Login Kit با PKCE و مجوز پایه پروفایل. انتشار ویدئو مجوز جداگانه می‌خواهد.",setup:"TikTok for Developers",mark:"♪",url:"https://developers.tiktok.com/" },
 { id:"youtube",name:"YouTube",detail:"Google OAuth برای شناسایی کانال. مجوز فعلی فقط خواندن کانال است و انتشار فعال نیست.",setup:"Google Cloud Console",mark:"▶",url:"https://console.cloud.google.com/" }
];
const messages: Record<string,string> = { connected:"حساب با موفقیت متصل شد.",not_configured:"کلیدهای OAuth این سرویس هنوز در سرور تنظیم نشده‌اند.",login_required:"برای اتصال، ابتدا وارد حساب برنامه شو.",cancelled:"درخواست اتصال در صفحه سرویس لغو شد.",invalid_state:"اعتبارسنجی امنیتی OAuth ناموفق بود؛ دوباره شروع کن.",missing_code:"کد تأیید از سرویس دریافت نشد.",instagram_professional_account_not_found:"حساب Professional متصل به Facebook Page پیدا نشد.",error:"اتصال انجام نشد. تنظیمات OAuth، مجوزها و پایگاه داده را بررسی کن."};
export default function SocialConnections() {
 const [status,setStatus]=useState<Status|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState<string|null>(null);
 const load=useCallback(async()=>{try{const r=await fetch("/api/social/status",{cache:"no-store"});setStatus(await r.json() as Status);}catch{setMessage("وضعیت اتصال‌ها دریافت نشد.");}},[]);
 useEffect(()=>{void load();const p=new URLSearchParams(window.location.search),s=p.get("social");if(s){setMessage(messages[s]||messages.error);}},[load]);
 async function disconnect(a:Account){const id=a.provider+a.provider_account_id;setBusy(id);try{const r=await fetch("/api/social/disconnect",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider:a.provider,providerAccountId:a.provider_account_id})});if(!r.ok)throw new Error();setMessage("توکن از برنامه پاک شد. برای لغو کامل دسترسی، مجوز برنامه را در تنظیمات سرویس هم لغو کن.");await load();}catch{setMessage("قطع اتصال انجام نشد.");}finally{setBusy(null);}}
 return <section className="panel social-connections-panel" id="connections" aria-labelledby="social-connections-title">
  <div className="panel-head"><div><span className="eyebrow">SOCIAL ACCOUNT CONNECTIONS</span><h2 id="social-connections-title">اتصال شبکه‌های اجتماعی</h2></div><span className="free-tag">OAuth رسمی و امن</span></div>
  <p className="hub-intro">اتصال فقط از صفحه رسمی هر سرویس انجام می‌شود. رمز عبور شبکه اجتماعی را در این برنامه وارد نکن. توکن‌ها در سرور رمزگذاری می‌شوند و فقط اطلاعات اتصال متعلق به حساب خودت نمایش داده می‌شود.</p>
  {message&&<p className="backup-notice" role="status">{message}</p>}{status?.error&&<p className="backup-notice" role="status">{status.error}</p>}
  <div className="connection-grid">{providers.map(p=>{const a=status?.accounts?.find(x=>x.provider===p.id),ready=Boolean(status?.configured?.[p.id]);return <article className="connection-card" key={p.id}><div className="connection-icon" aria-hidden="true">{p.mark}</div><div className="connection-body"><strong>{p.name}</strong><p>{p.detail}</p>{a?<><small>متصل: {a.account_label}</small><small>وضعیت: {a.status==="connected"?"متصل":"نیازمند اتصال مجدد"}</small><small>مجوزها: {a.scopes.join(", ")||"ثبت نشده"}</small><button type="button" className="remove-opportunity" disabled={busy===a.provider+a.provider_account_id} onClick={()=>void disconnect(a)}>{busy===a.provider+a.provider_account_id?"در حال قطع...":"قطع اتصال"}</button></>:<><small>{ready?"آماده اتصال امن":"در انتظار شناسه و کلیدهای OAuth سمت سرور"}</small><a aria-disabled={!ready||!status?.connected} className={!ready||!status?.connected?"connection-disabled":""} href={ready&&status?.connected?`/api/social/${p.id}/authorize`:undefined} onClick={e=>{if(!ready||!status?.connected)e.preventDefault();}}>اتصال {p.name} ↗</a>{!ready&&<a href={p.url} target="_blank" rel="noreferrer">{p.setup} ↗</a>}</>}</div></article>;})}</div>
  <p className="connection-safety">انتشار محتوا، خواندن پیام‌ها و دسترسی تبلیغاتی فعال نیست. هر مجوز اضافه باید جداگانه بررسی و با رضایت روشن کاربر اضافه شود.</p>
 </section>;
}
