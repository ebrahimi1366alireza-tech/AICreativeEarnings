"use client";

import { useState } from "react";
import "./preview.css";

const assistants = [
  { icon: "⌕", name: "فرصت‌یاب هوشمند", detail: "کشف و غربال فرصت‌های درآمدی", color: "cyan", state: "پیکربندی‌شده" },
  { icon: "✦", name: "تولیدکننده خلاق", detail: "متن، تصویر، ویدئو و موسیقی", color: "pink", state: "در انتظار اتصال ابزار" },
  { icon: "✓", name: "کنترل کیفیت", detail: "بررسی خروجی پیش از تحویل", color: "violet", state: "پیکربندی‌شده" },
  { icon: "⇧", name: "دستیار تحویل", detail: "پیگیری سفارش و تحویل کار", color: "mint", state: "در انتظار سفارش" },
  { icon: "◈", name: "حسابرسی درآمد", detail: "ثبت درآمد و بررسی پرداخت", color: "gold", state: "در انتظار داده" },
];

const activities = [
  { icon: "⌕", title: "بخش فرصت‌یابی در داشبورد", detail: "اتصال و بررسی زنده در نسخه عملیاتی", time: "آماده‌سازی", color: "cyan" },
  { icon: "✦", title: "پنج دستیار در چیدمان اصلی", detail: "وضعیت اجرا در نسخه عملیاتی بررسی می‌شود", time: "پیش‌نمایش", color: "pink" },
  { icon: "◈", title: "درآمد تأییدشده‌ای ثبت نشده", detail: "مبالغ نمایشی نیستند", time: "—", color: "gold" },
];

export default function DashboardPreview() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState("خانه");
  const nav = ["خانه", "فرصت‌های درآمدی", "تولید محتوا", "دستیارهای هوشمند", "حساب کاربری"];
  return (
    <main className="preview-shell" dir="rtl">
      <div className={`preview-backdrop ${menuOpen ? "show" : ""}`} onClick={() => setMenuOpen(false)} />
      <aside className={`preview-drawer ${menuOpen ? "open" : ""}`}>
        <div className="drawer-brand"><span className="brand-mark">✦</span><div><b>AI CREATIVE</b><small>EARNINGS</small></div><button className="drawer-x" onClick={() => setMenuOpen(false)}>×</button></div>
        <div className="drawer-caption">فضای کاری</div>
        {nav.map((item, i) => <button key={item} className={`drawer-link ${active === item ? "selected" : ""}`} onClick={() => { setActive(item); setMenuOpen(false); }}><span>{["⌂","⌕","✧","✦","◉"][i]}</span>{item}</button>)}
        <div className="drawer-foot"><span className="online-dot"/> فضای کاری ابری <small>نسخه پیش‌نمایش</small></div>
      </aside>

      <div className="preview-content">
        <header className="preview-topbar">
          <button className="menu-trigger" onClick={() => setMenuOpen(true)}><span>☰</span> منو</button>
          <div className="top-brand"><span className="brand-mark">✦</span><div><b>AI Creative Earnings</b><small>داشبورد هوشمند درآمد</small></div></div>
          <div className="top-actions"><span className="live-pill"><i/> آنلاین</span><span className="avatar">A</span></div>
        </header>

        <section className="welcome-row"><div><div className="eyebrow"><span/> فضای کاری شخصی</div><h1>سلام، خوش اومدی <em>✦</em></h1><p>همه مسیرهای ساخت، مدیریت و پیگیری درآمدت یک‌جا.</p></div><div className="date-chip">امروز · فضای کاری</div></section>

        <section className="income-hero">
          <div className="hero-orb orb-one"/><div className="hero-orb orb-two"/>
          <div className="hero-copy"><span className="hero-kicker">مجموع درآمد تأییدشده</span><div className="hero-amount">$0.00 <small>USD</small></div><p>هنوز پرداختی تأییدشده‌ای ثبت نشده است.</p><div className="hero-actions"><button onClick={() => {setActive("فرصت‌های درآمدی"); window.scrollTo({top:0,behavior:"smooth"});}}>مشاهده فرصت‌ها <span>←</span></button><span className="secure-note">◈ فقط مبالغ واقعی</span></div></div>
          <div className="hero-visual"><div className="visual-ring ring-a"/><div className="visual-ring ring-b"/><div className="visual-core">✦</div><span className="float-chip chip-a">AI</span><span className="float-chip chip-b">✧</span></div>
        </section>

        <section className="metric-grid">
          <article className="metric-card metric-purple"><div className="metric-head"><span className="metric-icon">⌕</span><span className="metric-trend">LIVE</span></div><strong>۰</strong><b>فرصت تأییدشده</b><small>نیازمند بررسی شرایط</small></article>
          <article className="metric-card metric-cyan"><div className="metric-head"><span className="metric-icon">✦</span><span className="metric-trend">AI</span></div><strong>۵</strong><b>دستیار در طراحی</b><small>وضعیت اجرا جداگانه بررسی می‌شود</small></article>
          <article className="metric-card metric-pink"><div className="metric-head"><span className="metric-icon">⇧</span><span className="metric-trend">WORK</span></div><strong>۰</strong><b>سفارش در حال انجام</b><small>پس از ثبت سفارش به‌روزرسانی می‌شود</small></article>
          <article className="metric-card metric-gold"><div className="metric-head"><span className="metric-icon">◈</span><span className="metric-trend">USD</span></div><strong>$0</strong><b>موجودی دریافتی</b><small>فقط پرداخت ثبت‌شده</small></article>
        </section>

        <section className="dashboard-grid">
          <article className="glass-panel chart-panel">
            <div className="panel-heading"><div><span className="section-kicker">نمای کلی</span><h2>روند درآمد</h2></div><span className="period-chip">۷ روز اخیر</span></div>
            <div className="chart-empty"><div className="chart-lines"><i/><i/><i/><i/></div><svg viewBox="0 0 560 150" preserveAspectRatio="none" aria-label="نمودار درآمد خالی"><defs><linearGradient id="chartStroke" x1="0" x2="1"><stop offset="0" stopColor="#55e8ef"/><stop offset="1" stopColor="#d78cff"/></linearGradient></defs><path d="M0 124 C65 124 65 124 120 124 S190 124 240 124 S310 124 360 124 S430 124 480 124 S530 124 560 124" fill="none" stroke="url(#chartStroke)" strokeWidth="3" strokeDasharray="5 8" opacity=".8"/></svg><div className="chart-center"><span>✧</span><b>هنوز داده‌ای برای نمودار نیست</b><small>پس از ثبت اولین درآمد، این بخش به‌روزرسانی می‌شود.</small></div></div>
            <div className="chart-labels"><span>شنبه</span><span>یکشنبه</span><span>دوشنبه</span><span>سه‌شنبه</span><span>چهارشنبه</span><span>پنجشنبه</span><span>جمعه</span></div>
          </article>
          <article className="glass-panel quick-panel"><div className="panel-heading"><div><span className="section-kicker">شروع سریع</span><h2>دسترسی سریع</h2></div><span className="sparkle">✦</span></div>
            <button className="quick-link" onClick={() => setActive("فرصت‌های درآمدی")}><span className="quick-icon q-cyan">⌕</span><span><b>کشف فرصت درآمدی</b><small>فرصت‌های تازه را بررسی کن</small></span><i>←</i></button>
            <button className="quick-link" onClick={() => setActive("تولید محتوا")}><span className="quick-icon q-pink">✧</span><span><b>ساخت محتوای خلاق</b><small>متن، تصویر و ویدئو</small></span><i>←</i></button>
            <button className="quick-link" onClick={() => setActive("دستیارهای هوشمند")}><span className="quick-icon q-violet">✦</span><span><b>مدیریت دستیارها</b><small>مشاهده پنج دستیار</small></span><i>←</i></button>
          </article>
        </section>

        <section className="glass-panel assistants-panel"><div className="panel-heading"><div><span className="section-kicker">موتور هوشمند</span><h2>دستیارهای تو</h2></div><span className="count-chip">۵ دستیار</span></div><div className="assistant-grid">{assistants.map((a) => <article className="assistant-card" key={a.name}><div className={`assistant-icon ${a.color}`}>{a.icon}</div><div className="assistant-info"><b>{a.name}</b><small>{a.detail}</small></div><span className="assistant-state">{a.state}</span></article>)}</div></section>

        <section className="glass-panel activity-panel"><div className="panel-heading"><div><span className="section-kicker">آخرین رویدادها</span><h2>فعالیت اخیر</h2></div><span className="activity-live"><i/> به‌روز</span></div>{activities.map((a) => <div className="activity-row" key={a.title}><span className={`activity-icon ${a.color}`}>{a.icon}</span><div><b>{a.title}</b><small>{a.detail}</small></div><time>{a.time}</time></div>)}</section>
        <footer className="preview-footer"><span>AI CREATIVE EARNINGS</span><span>پیش‌نمایش طراحی · داده‌ها نمایشی نیستند</span></footer>
      </div>
    </main>
  );
}
