"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import CloudWorkspaceSync from "../components/cloud-workspace-sync";

type Job = { id: string; title: string; company?: string; url: string; location?: string; salary?: string; description?: string; source: string; stream?: string; score?: number; sourceType?: string; actionNote?: string; paymentNote?: string };
type Auth = { connected: boolean; profile?: { email: string; name?: string } | null };
type AssistantStatus = { authenticated?: boolean; enabled?: boolean; reason?: string };
type Income = { id: string; source: string; amount: number; currency: string; received: boolean; date: string };
type Delivery = { id: string; title: string; client: string; due: string; status: string };
type SavedOpportunity = Job & { platform: string; pay: string; status: string; proofUrl: string; payout: string; country: string; kyc: string };

const tabs = [{ id: "home", label: "خانه", icon: "⌂" }, { id: "opps", label: "فرصت‌ها", icon: "⌕" }, { id: "work", label: "کارها", icon: "▣" }, { id: "assistants", label: "دستیارها", icon: "◉" }, { id: "income", label: "درآمد", icon: "◈" }];
const read = <T,>(key: string, fallback: T): T => { try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; } catch { return fallback; } };

export default function ConnectedDashboard() {
  const [tab, setTab] = useState("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [sources, setSources] = useState<{ total: number; connected: number; catalogOnly: number; restricted: number } | null>(null);
  const [auth, setAuth] = useState<Auth | null>(null);
  const [assistant, setAssistant] = useState<AssistantStatus | null>(null);
  const [saved, setSaved] = useState<SavedOpportunity[]>([]);
  const [income, setIncome] = useState<Income[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");
  const [notice, setNotice] = useState("");

  const loadWorkspace = useCallback(() => {
    setSaved(read<SavedOpportunity[]>("creativeops-opportunities-v1", []));
    setIncome(read<Income[]>("creativeops-income-v1", []));
    setDeliveries(read<Delivery[]>("creativeops-deliveries-v1", []));
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [feedRes, authRes, assistantRes] = await Promise.all([
        fetch("/api/opportunities/discover", { cache: "no-store" }),
        fetch("/api/auth/status", { cache: "no-store" }),
        fetch("/api/assistants/status", { cache: "no-store" })
      ]);
      const feed = await feedRes.json();
      if (!feedRes.ok) throw new Error(feed.error || "دریافت فرصت‌های زنده ناموفق بود.");
      setJobs(Array.isArray(feed.jobs) ? feed.jobs : []);
      setSources(feed.sourceRegistry || null);
      setUpdated(new Date().toLocaleString("fa-IR"));
      setAuth(authRes.ok ? await authRes.json() : { connected: false });
      setAssistant(await assistantRes.json().catch(() => ({ enabled: false, reason: "unavailable" })));
      loadWorkspace();
    } catch (e) { setError(e instanceof Error ? e.message : "خطای دریافت اطلاعات"); }
    finally { setLoading(false); }
  }, [loadWorkspace]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const sync = () => loadWorkspace();
    window.addEventListener("storage", sync);
    window.addEventListener("creativeops-workspace-changed", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("creativeops-workspace-changed", sync); };
  }, [loadWorkspace]);

  const received = useMemo(() => income.filter(x => x.received).reduce((n, x) => n + x.amount, 0), [income]);
  function addToRadar(job: Job) {
    const current = read<SavedOpportunity[]>("creativeops-opportunities-v1", []);
    if (current.some(x => x.id === job.id || x.proofUrl === job.url)) { setNotice("این فرصت قبلاً به فهرستت اضافه شده است."); return; }
    const lead: SavedOpportunity = { ...job, platform: job.source, pay: job.salary || "مبلغ در آگهی مشخص نشده", status: "نیازمند بررسی", proofUrl: job.url, payout: "نیازمند بررسی", country: job.location || "نامشخص", kyc: "نامشخص" };
    const next = [lead, ...current];
    localStorage.setItem("creativeops-opportunities-v1", JSON.stringify(next));
    window.dispatchEvent(new Event("creativeops-workspace-changed"));
    setSaved(next); setNotice("به فهرست فرصت‌ها اضافه شد؛ کشور، KYC و پرداخت هنوز تأیید نشده‌اند.");
  }
  function addIncome(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const source = String(form.get("source") || "").trim();
    const amount = Number(form.get("amount"));
    const currency = String(form.get("currency") || "").trim().toUpperCase();
    if (!source || !Number.isFinite(amount) || amount <= 0 || !/^[A-Z0-9._-]{2,20}$/.test(currency)) return;
    const next = [{ id: crypto.randomUUID(), source, amount, currency, received: form.get("received") === "on", date: new Date().toISOString().slice(0, 10) }, ...income];
    localStorage.setItem("creativeops-income-v1", JSON.stringify(next)); setIncome(next);
    window.dispatchEvent(new Event("creativeops-workspace-changed")); event.currentTarget.reset();
  }
  function addDelivery(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const f = new FormData(event.currentTarget); const title = String(f.get("title") || "").trim(); if (!title) return;
    const next = [{ id: crypto.randomUUID(), title, client: String(f.get("client") || "نامشخص"), due: String(f.get("due") || ""), status: "در حال آماده‌سازی" }, ...deliveries];
    localStorage.setItem("creativeops-deliveries-v1", JSON.stringify(next)); setDeliveries(next);
    window.dispatchEvent(new Event("creativeops-workspace-changed")); event.currentTarget.reset();
  }

  return <main className="real-app" dir="rtl">
    <style jsx global>{`
      *{box-sizing:border-box}.real-app{min-height:100dvh;color:#edf4ff;background:radial-gradient(700px 420px at 85% -5%,#183b83 0,transparent 65%),radial-gradient(600px 500px at 0 100%,#27165e 0,transparent 62%),linear-gradient(160deg,#030717,#07123c 60%,#030817);font-family:Tahoma,Arial,sans-serif;padding:0 0 94px}
      .ra-top{height:76px;display:flex;align-items:center;justify-content:space-between;padding:12px 16px;position:sticky;top:0;z-index:5;background:#050d2be8;backdrop-filter:blur(16px);border-bottom:1px solid #4773bc55}
      .ra-brand{font-weight:900;font-size:16px;line-height:1.2;background:linear-gradient(90deg,#6deaff,#a88bff);color:transparent;background-clip:text}.ra-brand small{display:block;color:#a8bee9;font-size:10px;font-weight:500;margin-top:4px}
      .ra-icon{width:44px;height:44px;border-radius:15px;color:#eaf8ff;background:linear-gradient(145deg,#2856a8,#101d54);border:1px solid #80caff88;box-shadow:inset 0 1px #ffffff55,0 8px 18px #0008;font-size:22px}
      .ra-body{max-width:760px;margin:auto;padding:16px}.ra-card{background:linear-gradient(150deg,#152b69dd,#09143deF);border:1px solid #80aefb55;border-radius:22px;padding:16px;margin:0 0 13px;box-shadow:inset 0 1px #ffffff1c,0 12px 30px #0005}.ra-hero{display:flex;gap:12px;align-items:center;min-height:140px}.ra-hero h1{font-size:20px;margin:0 0 8px}.ra-muted{color:#a8bbe0;font-size:12px;line-height:1.8}.ra-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ra-stat{min-height:100px}.ra-stat strong{display:block;font-size:25px;margin-top:8px;color:#7beaff}.ra-heading{font-size:17px;margin:0 0 12px}.ra-btn{border:1px solid #76dfff;border-radius:14px;padding:10px 14px;background:linear-gradient(180deg,#5be5ff,#2987df);color:#04152f;font-weight:800;cursor:pointer}.ra-btn:disabled{opacity:.5}.ra-row{display:flex;align-items:center;justify-content:space-between;gap:10px}.ra-job{padding:13px 0;border-top:1px solid #7da9ee33}.ra-job:first-of-type{border-top:0}.ra-job h3{font-size:14px;margin:0 0 5px}.ra-job p{font-size:12px;color:#b3c5e8;line-height:1.7;margin:4px 0}.ra-tag{font-size:10px;border:1px solid #80caff66;border-radius:20px;padding:4px 8px;color:#bdeeff;white-space:nowrap}.ra-bottom{position:fixed;z-index:6;bottom:10px;left:10px;right:10px;max-width:740px;margin:auto;height:68px;border:1px solid #7aaaff66;border-radius:22px;background:#09163eee;backdrop-filter:blur(16px);display:flex;justify-content:space-around;align-items:center;box-shadow:0 0 30px #0009}.ra-bottom button{border:0;background:none;color:#9db3dd;font-size:10px;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:52px}.ra-bottom button b{font-size:22px}.ra-bottom button.active{color:#79eaff}.ra-field{width:100%;padding:12px;border-radius:12px;border:1px solid #7298d866;background:#071333;color:#fff;margin:5px 0 10px}.ra-form{display:grid;grid-template-columns:1fr 1fr;gap:6px}.ra-check{font-size:12px;color:#c6d6f3;display:flex;align-items:center;gap:7px}.ra-notice{font-size:12px;color:#7deaff;margin:8px 0}.ra-drawer{position:fixed;z-index:10;inset:0 0 0 auto;width:min(82vw,340px);padding:20px;background:#091638;border-left:1px solid #75bfff66;box-shadow:-15px 0 50px #0009;transform:translateX(110%);transition:.25s}.ra-drawer.open{transform:translateX(0)}.ra-drawer button{display:block;width:100%;text-align:right;padding:14px;border:0;border-bottom:1px solid #8dbaff22;background:none;color:#eaf4ff}.ra-error{color:#ffb3be}.ra-link{color:#83eaff;text-decoration:underline;font-size:12px}
      @media(max-width:420px){.ra-body{padding:12px}.ra-form{grid-template-columns:1fr}.ra-hero h1{font-size:18px}}
    `}</style>
    <header className="ra-top"><button className="ra-icon" onClick={() => setMenuOpen(true)} aria-label="منو">☰</button><div className="ra-brand">AI CREATIVE EARNINGS<small>فضای کاری متصل به سرویس‌های واقعی</small></div><button className="ra-icon" onClick={() => void refresh()} aria-label="بروزرسانی" disabled={loading}>↻</button></header>
    <CloudWorkspaceSync />\n    <section className="ra-body">
      {tab === "home" && <><div className="ra-card ra-hero"><div style={{flex:1}}><h1>مرکز مدیریت درآمد خلاق</h1><p className="ra-muted">داده‌های زنده فرصت‌ها و اطلاعات ثبت‌شده فضای کاری در یک صفحه.</p><button className="ra-btn" onClick={() => setTab("opps")}>مشاهده فرصت‌های زنده</button></div><div style={{fontSize:70,filter:"drop-shadow(0 0 16px #42dfff)"}}>✧</div></div><div className="ra-grid"><div className="ra-card ra-stat"><span className="ra-muted">فرصت‌های زنده دریافتی</span><strong>{jobs.length}</strong></div><div className="ra-card ra-stat"><span className="ra-muted">فرصت‌های ذخیره‌شده</span><strong>{saved.length}</strong></div><div className="ra-card ra-stat"><span className="ra-muted">سفارش‌های تولید</span><strong>{deliveries.length}</strong></div><div className="ra-card ra-stat"><span className="ra-muted">پرداخت‌های دریافت‌شده</span><strong>{income.filter(x=>x.received).length}</strong></div></div><div className="ra-card"><h2 className="ra-heading">وضعیت اتصال سرویس‌ها</h2><p className="ra-muted">حساب کاربری: {auth?.connected ? auth.profile?.email : "وارد نشده"}</p>{!auth?.connected && <p><a className="ra-link" href="/">ورود یا ساخت حساب از صفحه اصلی ↗</a></p>}<p className="ra-muted">دستیار هوشمند: {assistant?.enabled ? "ارائه‌دهنده فعال" : assistant?.reason === "authentication_required" ? "برای بررسی وضعیت وارد حساب شو" : "فعلاً غیرفعال یا تنظیم‌نشده"}</p><p className="ra-muted">منابع فید: {sources ? `${sources.connected} متصل از ${sources.total} منبع؛ ${sources.catalogOnly} فقط کاتالوگ` : "در انتظار دریافت"}</p><p className="ra-muted">آخرین دریافت: {updated || "هنوز دریافت نشده"}</p></div></>}
      {tab === "opps" && <div className="ra-card"><div className="ra-row"><h2 className="ra-heading">فرصت‌های واقعی از فید زنده</h2><button className="ra-btn" onClick={() => void refresh()} disabled={loading}>{loading ? "..." : "تازه‌سازی"}</button></div><p className="ra-muted">آگهی‌ها از API فعلی پروژه خوانده می‌شوند. وجود آگهی به معنی تأیید کشور، KYC یا تضمین پرداخت نیست.</p>{error && <p className="ra-error">{error}</p>}{jobs.length===0&&!loading&&<p className="ra-muted">در حال حاضر آگهی مرتبطی از فید دریافت نشد.</p>}{jobs.map(job=><article className="ra-job" key={job.id}><div className="ra-row"><h3>{job.title}</h3><span className="ra-tag">{job.sourceType==="employment"?"استخدام":job.sourceType==="freelance"?"فریلنسری":"درخواست"}</span></div><p>{job.source} · {job.company||"کارفرما مشخص نشده"} · {job.salary||"بودجه نامشخص"}</p><p>{job.description||job.actionNote||"شرح تکمیلی ثبت نشده"}</p><div className="ra-row"><a className="ra-link" href={job.url} target="_blank" rel="noreferrer">مشاهده آگهی اصلی ↗</a><button className="ra-btn" onClick={()=>addToRadar(job)}>افزودن به فهرست</button></div></article>)}</div>}
      {tab === "work" && <><div className="ra-card"><h2 className="ra-heading">ثبت سفارش تولید</h2><form onSubmit={addDelivery}><input className="ra-field" name="title" required placeholder="عنوان سفارش / نوع محتوا"/><input className="ra-field" name="client" placeholder="مشتری یا پلتفرم"/><input className="ra-field" name="due" type="date"/><button className="ra-btn">ثبت سفارش</button></form></div><div className="ra-card"><h2 className="ra-heading">سفارش‌های ثبت‌شده ({deliveries.length})</h2>{deliveries.map(x=><article className="ra-job" key={x.id}><h3>{x.title}</h3><p>{x.client} · {x.due||"بدون مهلت"} · {x.status}</p></article>)}{!deliveries.length&&<p className="ra-muted">هنوز سفارشی ثبت نشده است.</p>}</div></>}
      {tab === "assistants" && <div className="ra-card"><h2 className="ra-heading">وضعیت واقعی دستیارها</h2><p className="ra-muted">وضعیت از endpoint احراز هویت و تنظیمات ارائه‌دهنده خوانده می‌شود، نه از نشانگر ساختگی.</p><p>{assistant?.enabled ? "ارائه‌دهنده مدل فعال است." : "ارائه‌دهنده مدل در حال حاضر فعال نیست یا تنظیم نشده است."}</p><p className="ra-muted">جزئیات: {assistant?.reason||"در انتظار بررسی"}</p><p className="ra-muted">حساب: {auth?.connected ? "متصل" : "وارد نشده"}</p></div>}
      {tab === "income" && <><div className="ra-card"><h2 className="ra-heading">ثبت پرداخت واقعی</h2><p className="ra-muted">فقط پس از دریافت واقعی، گزینه دریافت‌شده را فعال کن. این فرم تراکنش یا برداشت انجام نمی‌دهد.</p><form onSubmit={addIncome}><input className="ra-field" name="source" required placeholder="منبع درآمد / سفارش"/><div className="ra-form"><input className="ra-field" name="amount" type="number" min="0.01" step="0.01" required placeholder="مبلغ"/><input className="ra-field" name="currency" required maxLength={20} placeholder="USD / EUR / USDT"/></div><label className="ra-check"><input type="checkbox" name="received"/> مبلغ واقعاً دریافت شده</label><p/><button className="ra-btn">ثبت در دفتر درآمد</button></form></div><div className="ra-card"><h2 className="ra-heading">دفتر درآمد</h2><p className="ra-muted">جمع مبالغ دریافتی با ارزهای مختلف جمع ریاضی نشده است.</p>{income.map(x=><article className="ra-job" key={x.id}><h3>{x.source}</h3><p>{x.amount} {x.currency} · {x.date} · {x.received?"دریافت شده":"در انتظار دریافت"}</p></article>)}{!income.length&&<p className="ra-muted">هنوز درآمدی ثبت نشده است.</p>}</div></>}
      {notice && <p className="ra-notice" role="status">{notice}</p>}
    </section>
    <nav className="ra-bottom">{tabs.map(x=><button key={x.id} className={tab===x.id?"active":""} onClick={()=>setTab(x.id)}><b>{x.icon}</b>{x.label}</button>)}</nav>
    <div className={"ra-drawer"+(menuOpen?" open":"")}><div className="ra-row"><strong>منوی اصلی</strong><button className="ra-icon" onClick={()=>setMenuOpen(false)}>×</button></div>{tabs.map(x=><button key={x.id} onClick={()=>{setTab(x.id);setMenuOpen(false)}}>{x.icon}　{x.label}</button>)}<button onClick={()=>{window.location.href="/"}}>بازگشت به داشبورد فعلی</button></div>
    {menuOpen&&<button aria-label="بستن منو" onClick={()=>setMenuOpen(false)} style={{position:"fixed",inset:0,zIndex:8,background:"#0009",border:0}}/>}
  </main>;
}
