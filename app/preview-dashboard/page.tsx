"use client";
import { useState } from "react";
import "./preview.css";

const menu = [
  ["💼","فرصت‌ها","bag"],["🛒","مارکت","cart"],["👛","کیف پول","wallet"],
  ["💬","پیام‌ها","chat"],["🔔","اعلان‌ها","bell"],["⚙️","تنظیمات","gear"]
];
const assistants = [
  ["🔎","فرصت‌یاب هوشمند","کشف و غربال فرصت‌های درآمدی","آماده"],
  ["✨","تولیدکننده خلاق","متن، تصویر، ویدئو و موسیقی","آماده‌سازی"],
  ["🛡️","کنترل کیفیت","بررسی خروجی پیش از تحویل","آماده"],
  ["📦","دستیار تحویل","مدیریت سفارش و تحویل کار","آماده‌سازی"],
  ["💰","حسابرسی درآمد","ثبت و بررسی پرداخت‌ها","آماده‌سازی"]
];
export default function DashboardPreview(){
 const [open,setOpen]=useState(false); const [active,setActive]=useState("خانه");
 return <main className="ace" dir="rtl">
  <div className={`ace-shade ${open?"visible":""}`} onClick={()=>setOpen(false)}/>
  <aside className={`ace-drawer ${open?"opened":""}`}>
   <div className="ace-brand"><span className="brand-gem">✦</span><div><b>AI CREATIVE</b><small>EARNINGS</small></div><button onClick={()=>setOpen(false)}>×</button></div>
   <label>منوی اصلی</label>
   <button className={active==="خانه"?"selected":""} onClick={()=>{setActive("خانه");setOpen(false)}}><span className="nav-3d">🏠</span>خانه</button>
   {menu.map(([ico,name,cls])=><button key={name} className={active===name?"selected":""} onClick={()=>{setActive(name);setOpen(false)}}><span className={`nav-3d ${cls}`}>{ico}</span>{name}</button>)}
   <div className="drawer-foot"><i/> فضای کاری ابری <small>همیشه در دسترس</small></div>
  </aside>
  <div className="ace-content">
   <header className="ace-top"><button className="menu-btn" onClick={()=>setOpen(true)}>☰ <span>منو</span></button><div className="ace-brand"><span className="brand-gem">✦</span><div><b>AI Creative Earnings</b><small>مرکز هوشمند درآمد تو</small></div></div><div className="top-right"><span className="online"><i/> آنلاین</span><span className="top-bell">🔔</span><span className="avatar">A</span></div></header>
   <section className="ace-welcome"><div><small>✦ فضای کاری شخصی</small><h1>سلام، خوش اومدی</h1><p>فرصت‌ها، ابزارهای خلاق و درآمدت را یک‌جا مدیریت کن.</p></div><span className="welcome-tag">داشبورد اصلی　✦</span></section>
   <section className="hero"><div className="hero-copy"><small>مجموع درآمد تأییدشده</small><strong>$0.00 <em>USD</em></strong><p>فقط درآمد و پرداخت‌های تأییدشده نمایش داده می‌شوند.</p><button onClick={()=>setActive("فرصت‌ها")}>مشاهده فرصت‌ها　↗</button></div><div className="wallet-art" aria-label="کیف پول سه‌بعدی با سکه‌های طلایی"><span className="coin c1">$</span><span className="coin c2">✦</span><span className="coin c3">$</span><span className="wallet-back"/><span className="wallet-front"><i/><b/></span><span className="wallet-star">✦</span></div><span className="hero-orbit orbit-a"/><span className="hero-orbit orbit-b"/></section>
   <section className="stats">
    <article className="stat violet"><span>💼</span><small>فرصت‌های نیازمند بررسی</small><b>۱۲۵</b><em>فرصت‌های شناسایی‌شده</em></article>
    <article className="stat cyan"><span>✨</span><small>دستیارهای هوشمند</small><b>۵</b><em>پنج نقش تخصصی</em></article>
    <article className="stat pink"><span>🎬</span><small>سفارش‌های فعال</small><b>۰</b><em>سفارش در حال انجام</em></article>
    <article className="stat gold"><span>👛</span><small>موجودی دریافتی</small><b>$0</b><em>پرداخت ثبت‌شده</em></article>
   </section>
   <section className="two-col">
    <article className="panel"><div className="panel-head"><div><small>شروع درآمد</small><h2>دسترسی سریع</h2></div><span className="pill">LIVE</span></div>
     <div className="quick"><span className="quick-icon">💼</span><div><b>فرصت‌های درآمدی</b><small>بررسی فرصت‌ها و شرایط دریافت پول</small></div><button onClick={()=>setActive("فرصت‌ها")}>ورود　↗</button></div>
     <div className="quick"><span className="quick-icon pink-icon">🎨</span><div><b>مارکت تولید محتوا</b><small>سفارش تصویر، ویدئو، متن و موسیقی</small></div><button onClick={()=>setActive("مارکت")}>ورود　↗</button></div>
     <div className="quick"><span className="quick-icon gold-icon">📊</span><div><b>گزارش درآمد</b><small>پیگیری سفارش‌ها و پرداخت‌ها</small></div><button onClick={()=>setActive("کیف پول")}>ورود　↗</button></div>
    </article>
    <article className="panel income"><div className="panel-head"><div><small>نمای کلی</small><h2>وضعیت درآمد</h2></div><span className="sparkle">✦</span></div><div className="chart"><div className="chart-lines"/><svg viewBox="0 0 400 130" preserveAspectRatio="none"><path d="M0 104 C55 104 65 104 105 104 S165 104 205 104 S270 104 310 104 S360 104 400 104" fill="none" stroke="#76e9f3" strokeWidth="3" strokeDasharray="5 7"/></svg><div><b>$0.00</b><small>هنوز درآمدی ثبت نشده است</small></div></div><footer><span>۷ روز اخیر</span><span>درآمد تأییدشده</span></footer></article>
   </section>
   <section className="panel assistants"><div className="panel-head"><div><small>موتور هوشمند</small><h2>پنج دستیار تخصصی</h2></div><span className="pill">۵ دستیار</span></div><div className="assistant-grid">{assistants.map(([ico,title,desc,status],i)=><article className="assistant" key={title}><span className={`assistant-icon a${i}`}>{ico}</span><b>{title}</b><small>{desc}</small><em>{status}</em></article>)}</div></section>
   <footer className="ace-footer"><b>✦ AI CREATIVE EARNINGS</b><span>پیش‌نمایش طراحی داشبورد</span></footer>
  </div>
 </main>;
}
