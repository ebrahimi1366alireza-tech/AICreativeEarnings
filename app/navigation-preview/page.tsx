"use client";

import { useState } from "react";

type Section = "home" | "opportunities" | "production" | "assistants" | "earnings" | "account";
type IconName = "compass" | "layers" | "bot" | "wallet" | "grid" | "user" | "shield" | "arrow";
const nav: { id: Section; label: string; icon: IconName; hint: string }[] = [
  { id: "home", label: "مرکز فرماندهی", icon: "grid", hint: "نمای کلی فضای کاری" },
  { id: "opportunities", label: "کشف فرصت‌ها", icon: "compass", hint: "فرصت‌های واقعی و شرایط احراز" },
  { id: "production", label: "اتاق اجرای سفارش", icon: "layers", hint: "تولید تا تحویل نهایی" },
  { id: "assistants", label: "دستیارهای هوشمند", icon: "bot", hint: "هماهنگی و صف پردازش" },
  { id: "earnings", label: "مالی و درآمد", icon: "wallet", hint: "پرداخت‌ها و دریافتی‌ها" },
  { id: "account", label: "حساب و اتصال‌ها", icon: "user", hint: "کیف پول و سرویس‌ها" },
];
const services = [
  { id: "opportunities" as Section, title: "فرصت‌یاب هوشمند", sub: "جست‌وجو، ارزیابی کشور، KYC و پرداخت", icon: "compass" as IconName, tone: "cyan", state: "۲ مورد در صف بررسی" },
  { id: "production" as Section, title: "استودیوی سفارش", sub: "متن، تصویر، ویدئو و موسیقی", icon: "layers" as IconName, tone: "violet", state: "آماده دریافت سفارش" },
  { id: "assistants" as Section, title: "ناوگان دستیارها", sub: "تقسیم کار و کنترل اجرای خودکار", icon: "bot" as IconName, tone: "blue", state: "اتصال نیازمند بررسی" },
  { id: "earnings" as Section, title: "مرکز مالی", sub: "درآمد تأییدشده، تسویه و کیف پول", icon: "wallet" as IconName, tone: "gold", state: "بدون دریافتی ثبت‌شده" },
];
function Icon3D({ name, size = 34 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    compass: <><circle cx="24" cy="24" r="15" /><path d="m31 16-5 12-12 5 5-12z" /><circle cx="24" cy="24" r="2" /></>,
    layers: <><path d="m24 8 16 9-16 9-16-9z" /><path d="m8 24 16 9 16-9M8 31l16 9 16-9" /></>,
    bot: <><rect x="10" y="15" width="28" height="23" rx="7" /><path d="M24 8v7M18 25h.1M30 25h.1M18 32h12M7 22v10M41 22v10" /></>,
    wallet: <><rect x="8" y="13" width="32" height="25" rx="6" /><path d="M8 19h32M29 27h11v7H29a3.5 3.5 0 0 1 0-7z" /><circle cx="32" cy="30.5" r="1" /></>,
    grid: <><rect x="8" y="8" width="14" height="14" rx="4" /><rect x="26" y="8" width="14" height="14" rx="4" /><rect x="8" y="26" width="14" height="14" rx="4" /><rect x="26" y="26" width="14" height="14" rx="4" /></>,
    user: <><circle cx="24" cy="17" r="8" /><path d="M9 40c1-8 6-12 15-12s14 4 15 12" /></>,
    shield: <><path d="M24 6 39 12v11c0 10-6 16-15 20C15 39 9 33 9 23V12z" /><path d="m17 24 5 5 10-11" /></>,
    arrow: <><path d="M12 24h24M26 14l10 10-10 10" /></>,
  };
  return <span className="glass-icon" style={{ width: size, height: size }} aria-hidden="true">
    <span className="glass-icon__back" />
    <span className="glass-icon__shine" />
    <svg width={size * .72} height={size * .72} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <g>{paths[name]}</g>
    </svg>
  </span>;
}
export default function NavigationPreview() {
  const [drawer, setDrawer] = useState(false);
  const [active, setActive] = useState<Section>("home");
  const [notice, setNotice] = useState("پیش‌نمایش مستقل؛ هیچ داده یا تنظیمی از حساب اصلی تغییر نمی‌کند.");
  const go = (id: Section) => {
    setActive(id); setDrawer(false);
    document.getElementById("section-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setNotice("بخش «" + nav.find(x => x.id === id)?.label + "» انتخاب شد.");
  };
  return <main className="app" dir="rtl">
    <header className="topbar">
      <button className="menu-trigger" onClick={() => setDrawer(true)} aria-label="باز کردن منو"><span/><span/><span/></button>
      <div className="identity"><div className="brand-cube"><Icon3D name="grid" size={27}/></div><div><b>AI CREATIVE EARNINGS</b><small>CREATIVE OPERATIONS SYSTEM</small></div></div>
      <div className="top-actions"><span className="preview-state"><i/> پیش‌نمایش ناوبری</span><div className="profile">AE</div></div>
    </header>

    {drawer && <div className="scrim" onClick={() => setDrawer(false)}><aside className="drawer" onClick={e => e.stopPropagation()}>
      <div className="drawer-brand"><div className="brand-cube"><Icon3D name="grid" size={25}/></div><div><b>فضای کاری</b><small>ناوبری اصلی</small></div><button className="close" onClick={() => setDrawer(false)}>×</button></div>
      <div className="drawer-caption">دسترسی به بخش‌ها</div>
      {nav.map(n => <button key={n.id} className={"nav-item " + (active === n.id ? "active" : "")} onClick={() => go(n.id)}><span className="nav-icon"><Icon3D name={n.icon} size={25}/></span><span className="nav-copy"><b>{n.label}</b><small>{n.hint}</small></span><span className="chevron">‹</span></button>)}
      <div className="drawer-security"><Icon3D name="shield" size={24}/><span><b>کنترل دسترسی امن</b><small>عملیات حساس نیازمند تأیید کاربر است.</small></span></div>
    </aside></div>}

    <div className="content">
      <section className="command-hero" id="section-home">
        <div className="hero-copy"><span className="kicker">مرکز فرماندهی هوشمند</span><h1>تمام عملیات درآمدی<br/><em>در یک مرکز کنترل.</em></h1><p>فرصت را کشف کن، شرایط را بررسی کن، سفارش را بساز و درآمد واقعی را پیگیری کن.</p><button className="hero-cta" onClick={() => go("opportunities")}>شروع از فرصت‌یاب <Icon3D name="arrow" size={19}/></button></div>
        <div className="control-visual" aria-hidden="true"><div className="ring ring-one"/><div className="ring ring-two"/><div className="ring ring-three"/><div className="control-core"><Icon3D name="grid" size={58}/></div><div className="satellite sat-a"><Icon3D name="compass" size={25}/></div><div className="satellite sat-b"><Icon3D name="bot" size={25}/></div><div className="satellite sat-c"><Icon3D name="wallet" size={25}/></div></div>
        <div className="hero-foot"><span><i/> موتور عملیات</span><span>۶ حوزه کاری یکپارچه</span><span>تأیید انسانی برای اقدامات حساس</span></div>
      </section>

      <section className="status-area">
        <div className="section-heading"><div><span className="kicker">وضعیت سیستم</span><h2>نمای کلی عملیات</h2></div><span className="muted">داده‌های نمونه، نه اطلاعات زنده حساب</span></div>
        <div className="status-grid">
          <article className="status-card"><span className="status-icon cyan"><Icon3D name="compass" size={27}/></span><small>فرصت‌های نیازمند بررسی</small><b>۰۲</b><label>نمونه نمایشی</label></article>
          <article className="status-card"><span className="status-icon violet"><Icon3D name="layers" size={27}/></span><small>سفارش‌های در حال اجرا</small><b>۰۰</b><label>هنوز سفارشی شروع نشده</label></article>
          <article className="status-card"><span className="status-icon gold"><Icon3D name="wallet" size={27}/></span><small>درآمد تأییدشده</small><b>۰</b><label>فقط دریافتی واقعی</label></article>
          <article className="status-card"><span className="status-icon blue"><Icon3D name="bot" size={27}/></span><small>دستیارهای متصل</small><b>۰۰</b><label>اتصال بررسی نشده</label></article>
        </div>
      </section>

      <section className="systems-area" id="section-opportunities">
        <div className="section-heading"><div><span className="kicker">کنسول عملیات</span><h2>واحدهای اصلی سیستم</h2></div><span className="muted">هر بخش یک مقصد مستقل دارد</span></div>
        <div className="systems-grid">{services.map(s => <button key={s.id} className="system-card" onClick={() => go(s.id)}><span className={"system-icon " + s.tone}><Icon3D name={s.icon} size={39}/></span><span className="system-arrow"><Icon3D name="arrow" size={19}/></span><b>{s.title}</b><p>{s.sub}</p><small>{s.state}</small></button>)}</div>
      </section>

      <section className="production-area" id="section-production">
        <div className="section-heading"><div><span className="kicker">خط تولید محتوا</span><h2>گردش کار سفارش</h2></div><span className="muted">پنج مرحله قابل پیگیری</span></div>
        <div className="pipeline">{[["01","کشف سفارش","فرصت واقعی"],["02","ارزیابی","کشور و شرایط"],["03","تولید","متن، تصویر، ویدئو"],["04","کنترل کیفیت","بازبینی خروجی"],["05","تحویل و تسویه","پس از تأیید"]].map((x,i)=><div className="pipe-step" key={x[0]}><div className="pipe-node">{x[0]}</div><b>{x[1]}</b><small>{x[2]}</small>{i<4&&<span className="pipe-line"/>}</div>)}</div>
      </section>

      <section className="lower-grid">
        <article className="detail-panel" id="section-assistants"><span className="kicker">هماهنگ‌کننده هوشمند</span><h2>ناوگان دستیارها</h2><div className="assistant-state"><div className="assistant-orb"><Icon3D name="bot" size={39}/></div><div><b>وضعیت اتصال نیازمند بررسی</b><small>صف پردازش و اجرای دستیارها در این نمونه به داده زنده متصل نیست.</small></div></div><div className="panel-foot"><span>کارهای در صف</span><b>۰</b></div></article>
        <article className="detail-panel finance" id="section-earnings"><span className="kicker">کنترل مالی</span><h2>درآمد و تسویه</h2><div className="balance">۰ <small>دریافتی تأییدشده</small></div><p>هیچ درآمدی تا زمان تأیید واقعی دریافت وجه ثبت نمی‌شود.</p><button onClick={() => setNotice("بخش مالی در نسخه اصلی باید به سوابق واقعی تراکنش متصل شود.")}>جزئیات مالی <Icon3D name="arrow" size={17}/></button></article>
      </section>
      <section className="account-panel" id="section-account"><span className="account-icon"><Icon3D name="user" size={30}/></span><div><b>حساب کاربری، کیف پول و اتصال سرویس‌ها</b><small>مدیریت حساب و مجوزها در یک بخش مستقل</small></div><button onClick={() => setNotice("تنظیمات حساب در نسخه اصلی جداگانه و با کنترل دسترسی نمایش داده می‌شود.")}>مدیریت حساب <Icon3D name="arrow" size={17}/></button></section>
      <p className="notice" role="status">{notice}</p>
      <footer>AI CREATIVE EARNINGS <span>طرح آزمایشی ناوبری · نسخه مستقل</span></footer>
    </div>
    <style jsx>{`
      .app{min-height:100vh;background:radial-gradient(ellipse at 78% 0%,#14294b 0,transparent 38%),#070d19;color:#edf6ff;font-family:var(--font-vazirmatn,'Vazirmatn'),Tahoma,sans-serif;overflow:hidden}
      .topbar{height:76px;padding:0 clamp(16px,5vw,66px);display:flex;align-items:center;gap:16px;border-bottom:1px solid #20344e;background:#091426eF;position:sticky;top:0;z-index:5;backdrop-filter:blur(16px)}
      button{font-family:inherit;cursor:pointer}.menu-trigger{width:45px;height:45px;border:1px solid #345477;border-radius:14px;background:linear-gradient(145deg,#1d3858,#0d1b30);display:grid;align-content:center;justify-items:center;gap:5px;box-shadow:inset 0 1px 2px #fff3,0 8px 20px #0006}.menu-trigger span{width:18px;height:2px;background:#8be9ff;border-radius:3px}
      .identity,.top-actions{display:flex;align-items:center;gap:11px}.brand-cube{width:42px;height:42px;border-radius:14px;background:linear-gradient(145deg,#8df3ff,#347de3 55%,#754be2);display:grid;place-items:center;box-shadow:inset 0 2px 4px #fff9,0 8px 23px #347de355,0 3px 0 #263b89}.identity b,.identity small{display:block}.identity b{font-size:11px;letter-spacing:1px}.identity small{font-size:8px;color:#829fbd;letter-spacing:1.4px;margin-top:4px}.top-actions{margin-right:auto}.preview-state{font-size:9px;color:#a7c3dc;border:1px solid #2a4964;padding:8px 11px;border-radius:30px}.preview-state i,.hero-foot i{display:inline-block;width:6px;height:6px;background:#54e3b0;border-radius:50%;margin-left:6px;box-shadow:0 0 9px #54e3b0}.profile{width:36px;height:36px;border:1px solid #456482;border-radius:12px;display:grid;place-items:center;background:linear-gradient(145deg,#263f60,#101d32);font-size:10px;color:#b9eaff;font-weight:800}
      .content{width:min(1160px,calc(100% - 34px));margin:27px auto}.command-hero{min-height:360px;position:relative;overflow:hidden;border:1px solid #315579;border-radius:27px;background:linear-gradient(115deg,#10213a,#111c37 58%,#211b46);padding:40px 48px 65px;box-shadow:0 22px 65px #0006}.command-hero:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 45%,#6e62d00b);pointer-events:none}.hero-copy{position:relative;z-index:2;max-width:530px}.kicker{font-size:9px;letter-spacing:1px;color:#78def7;font-weight:800}.hero-copy h1{font-size:clamp(29px,4vw,44px);line-height:1.5;margin:14px 0}.hero-copy h1 em{font-style:normal;color:#91eaff;text-shadow:0 0 24px #49baff66}.hero-copy p{font-size:11px;line-height:2;color:#a1b7d0;max-width:430px}.hero-cta{display:flex;align-items:center;gap:9px;margin-top:19px;padding:11px 16px;border:1px solid #62d7f4;border-radius:12px;background:linear-gradient(110deg,#167da7,#5146ae);color:white;font-size:10px;box-shadow:0 8px 25px #247fc355}
      .control-visual{position:absolute;width:380px;height:300px;left:3%;top:16px;display:grid;place-items:center;perspective:700px}.ring{position:absolute;border:1px solid #68c9f577;border-radius:50%;transform:rotateX(62deg) rotateZ(-25deg);box-shadow:0 0 24px #3ca9ff20}.ring-one{width:290px;height:290px}.ring-two{width:230px;height:230px;transform:rotateX(62deg) rotateZ(35deg);border-color:#a78bfa88}.ring-three{width:165px;height:165px;transform:rotateX(62deg) rotateZ(90deg);border-color:#4de0dc77}.control-core{width:112px;height:112px;border-radius:34px;display:grid;place-items:center;background:linear-gradient(145deg,#b3f8ff 0%,#398ce8 48%,#784be0 100%);box-shadow:inset 0 4px 7px #fff9,inset 0 -8px 15px #182a8a88,0 19px 30px #0009,0 0 65px #478dff99;transform:rotateX(10deg) rotateY(-13deg)}.satellite{position:absolute;width:53px;height:53px;border-radius:18px;display:grid;place-items:center;background:linear-gradient(145deg,#2a557a,#172847);border:1px solid #75c9ee;box-shadow:inset 0 2px 4px #fff5,0 9px 20px #0009}.sat-a{top:27px;right:65px}.sat-b{bottom:28px;right:80px}.sat-c{left:38px;top:115px}.hero-foot{position:absolute;bottom:0;right:0;left:0;display:flex;gap:25px;padding:14px 25px;border-top:1px solid #ffffff13;background:#07142655;color:#8daac5;font-size:8px}
      .status-area,.systems-area,.production-area{margin-top:31px}.section-heading{display:flex;align-items:end;justify-content:space-between;margin-bottom:14px}.section-heading h2,.detail-panel h2{font-size:17px;margin:5px 0 0}.muted{font-size:9px;color:#728eaa}.status-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.status-card{border:1px solid #223b58;border-radius:17px;padding:16px;background:linear-gradient(145deg,#13243a,#0b1728);box-shadow:inset 0 1px #ffffff0b,0 10px 25px #0003}.status-icon{width:43px;height:43px;border-radius:14px;display:grid;place-items:center;margin-bottom:12px;box-shadow:inset 0 2px 4px #fff4,0 7px 15px #0006}.cyan{background:linear-gradient(145deg,#1d6078,#12314d)}.violet{background:linear-gradient(145deg,#65469a,#2a2554)}.gold{background:linear-gradient(145deg,#80612f,#393020)}.blue{background:linear-gradient(145deg,#3a679c,#1a3152)}.status-card small,.status-card label{display:block;color:#9bb2c9;font-size:9px}.status-card b{display:block;font-size:25px;margin:5px 0;color:#f1f8ff}.status-card label{font-size:8px;color:#66839f}
      .systems-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.system-card{position:relative;text-align:right;min-height:190px;padding:18px;border:1px solid #2a4665;border-radius:19px;color:inherit;background:linear-gradient(145deg,#172a43,#0d192b);box-shadow:inset 0 1px #ffffff12,0 13px 28px #0004;transition:transform .2s,border-color .2s}.system-card:hover{transform:translateY(-4px);border-color:#69c8e9}.system-icon{width:61px;height:61px;border-radius:20px;display:grid;place-items:center;margin-bottom:16px;box-shadow:inset 0 3px 5px #fff4,0 11px 19px #0007,0 3px 0 #080e1b}.system-arrow{position:absolute;left:17px;top:18px;color:#83b8d9}.system-card>b{font-size:12px}.system-card p{font-size:9px;line-height:1.8;color:#9ab0c7;min-height:34px}.system-card small{font-size:8px;color:#7bdcf1}
      .production-area{padding:21px;border:1px solid #24415f;border-radius:19px;background:linear-gradient(145deg,#101f34,#0b1728)}.pipeline{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;padding:16px 0 5px}.pipe-step{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px}.pipe-node{width:51px;height:51px;border-radius:17px;border:1px solid #578cb4;background:linear-gradient(145deg,#28567b,#20254e);display:grid;place-items:center;color:#a8edff;font-size:12px;box-shadow:inset 0 2px 5px #fff3,0 8px 17px #0007}.pipe-step b{font-size:10px}.pipe-step small{font-size:8px;color:#829db8}.pipe-line{position:absolute;left:-22px;top:24px;width:calc(100% - 38px);height:1px;background:linear-gradient(90deg,#527ba0,#29445f)}
      .lower-grid{display:grid;grid-template-columns:1fr 1fr;gap:13px;margin-top:14px}.detail-panel{padding:22px;border:1px solid #294664;border-radius:19px;background:linear-gradient(145deg,#142740,#0d192c);scroll-margin-top:90px}.assistant-state{display:flex;align-items:center;gap:14px;margin:22px 0}.assistant-orb{width:65px;height:65px;border-radius:22px;display:grid;place-items:center;background:linear-gradient(145deg,#8ff1ff,#427cdd 55%,#764fe0);box-shadow:inset 0 3px 5px #fff9,0 0 28px #547fff55,0 8px 18px #0008}.assistant-state b,.assistant-state small{display:block}.assistant-state b{font-size:10px}.assistant-state small{font-size:8px;line-height:1.8;color:#8ca7c2;margin-top:6px}.panel-foot{border-top:1px solid #2b425c;padding-top:12px;display:flex;justify-content:space-between;font-size:9px;color:#8da7c0}.panel-foot b{color:#a8edff}.balance{font-size:38px;font-weight:800;color:#9ceaff;margin:17px 0 0}.balance small{font-size:10px;color:#8ba6c1}.finance p{font-size:9px;line-height:1.8;color:#91a8c1}.finance button,.account-panel button{display:flex;align-items:center;gap:9px;border:1px solid #3b7294;border-radius:10px;background:#183754;color:#c1efff;padding:9px 13px;font-size:9px}
      .account-panel{display:flex;align-items:center;gap:13px;margin-top:14px;padding:15px 18px;border:1px solid #25415f;border-radius:16px;background:#0d192b;scroll-margin-top:90px}.account-icon{width:45px;height:45px;border-radius:14px;background:linear-gradient(145deg,#315b83,#1a2b4b);display:grid;place-items:center}.account-panel div{flex:1}.account-panel b,.account-panel small{display:block}.account-panel b{font-size:10px}.account-panel small{font-size:8px;color:#829db8;margin-top:5px}.notice{font-size:9px;color:#7898b7;min-height:16px;margin:15px 2px}footer{border-top:1px solid #1b3049;padding-top:14px;display:flex;justify-content:space-between;color:#587795;font-size:8px}
      .scrim{position:fixed;inset:0;z-index:20;background:#020713c7;backdrop-filter:blur(6px);display:flex;justify-content:flex-start}.drawer{width:min(355px,89vw);height:100%;overflow-y:auto;background:linear-gradient(160deg,#142b46,#091426 78%);border-left:1px solid #426486;padding:22px 17px;box-shadow:18px 0 55px #000b;animation:enter .2s ease-out}.drawer-brand{display:flex;align-items:center;gap:11px;padding-bottom:22px;border-bottom:1px solid #2a4561}.drawer-brand b,.drawer-brand small{display:block}.drawer-brand b{font-size:12px}.drawer-brand small{font-size:9px;color:#8ba8c2;margin-top:4px}.close{margin-right:auto;background:transparent;border:0;color:#b7d9ed;font-size:27px}.drawer-caption{font-size:9px;color:#6f91af;margin:23px 8px 11px}.nav-item{width:100%;display:flex;align-items:center;gap:12px;padding:10px;border:1px solid transparent;border-radius:13px;background:transparent;color:#a9c2d9;text-align:right;margin:5px 0}.nav-icon{width:43px;height:43px;border-radius:14px;background:linear-gradient(145deg,#294c70,#142742);display:grid;place-items:center;box-shadow:inset 0 2px 4px #fff3,0 5px 10px #0006}.nav-copy{flex:1}.nav-copy b,.nav-copy small{display:block}.nav-copy b{font-size:10px}.nav-copy small{font-size:8px;color:#7795b2;margin-top:4px}.chevron{font-size:22px;color:#6388a8}.nav-item.active{border-color:#4384a9;background:linear-gradient(100deg,#1a405a,#25294d);color:#effbff}.drawer-security{position:absolute;bottom:20px;display:flex;align-items:center;gap:10px;width:calc(min(355px,89vw) - 34px);padding:13px;border:1px solid #294b62;border-radius:13px;background:#10243a;color:#8beaff}.drawer-security b,.drawer-security small{display:block}.drawer-security b{font-size:9px}.drawer-security small{font-size:8px;color:#89a5be;margin-top:4px}@keyframes enter{from{transform:translateX(-25px);opacity:.6}to{transform:translateX(0);opacity:1}}
      @media(max-width:850px){.control-visual{left:-65px;opacity:.6}.status-grid,.systems-grid{grid-template-columns:repeat(2,1fr)}.command-hero{padding-right:28px}.pipeline{overflow-x:auto;grid-template-columns:repeat(5,minmax(105px,1fr));padding-bottom:13px}}
      @media(max-width:520px){.topbar{height:68px;padding:0 12px;gap:9px}.brand-cube{width:36px;height:36px}.identity b{font-size:8px}.identity small{font-size:6px}.preview-state{font-size:7px;padding:7px}.top-actions{gap:7px}.content{width:calc(100% - 22px);margin:13px auto}.command-hero{min-height:310px;padding:25px 19px 66px;border-radius:21px}.hero-copy h1{font-size:29px}.hero-copy p{max-width:245px;font-size:9px}.control-visual{transform:scale(.7);transform-origin:left center;left:-145px;top:10px;opacity:.35}.hero-foot{gap:10px;padding:12px 13px;font-size:7px;justify-content:space-between}.section-heading{align-items:flex-start;gap:8px}.section-heading h2,.detail-panel h2{font-size:14px}.muted{font-size:7px;text-align:left;max-width:105px}.status-grid,.systems-grid{gap:8px}.status-card{padding:12px}.status-card small{font-size:8px}.status-card b{font-size:22px}.system-card{padding:13px;min-height:180px}.system-icon{width:52px;height:52px}.system-card>b{font-size:10px}.system-card p{font-size:8px}.pipeline{gap:5px}.production-area{padding:14px}.lower-grid{grid-template-columns:1fr}.account-panel{flex-wrap:wrap;align-items:flex-start}.account-panel div{min-width:calc(100% - 65px)}.account-panel button{margin-right:58px}footer{font-size:7px;gap:8px}.drawer-security{position:static;width:auto;margin-top:25px}}
          :global(.glass-icon){--glass-a:#bffaff;--glass-b:#63dfff;--glass-c:#a78bfa;position:relative;isolation:isolate;display:inline-grid;place-items:center;flex:0 0 auto;border-radius:29%;perspective:260px;transform-style:preserve-3d;transform:rotateX(8deg) rotateY(-10deg);color:#eaffff;filter:drop-shadow(0 5px 5px #0008) drop-shadow(0 0 9px #59dfff35)}
      :global(.glass-icon__back){position:absolute;inset:4%;border-radius:inherit;z-index:-2;background:linear-gradient(145deg,#d8ffffd9 0%,#4acdfc9c 25%,#3676dba8 62%,#8d6af2c9 100%);border:1px solid #e7ffffb8;box-shadow:inset 0 2px 2px #fff, inset 0 -5px 9px #172d6d88,0 3px 0 #263d85,0 7px 12px #0008;transform:translateZ(-5px)}
      :global(.glass-icon__back):before{content:"";position:absolute;inset:3px;border-radius:inherit;border:1px solid #bdf8ff77;box-shadow:inset 0 0 8px #d9ffff77}
      :global(.glass-icon__shine){position:absolute;inset:8% 10% 48%;border-radius:70% 70% 35% 35%;z-index:-1;background:linear-gradient(180deg,#ffffffd9,#ffffff24 75%,transparent);filter:blur(.35px);transform:translateZ(4px);pointer-events:none}
      :global(.glass-icon) svg{position:relative;z-index:1;overflow:visible;filter:drop-shadow(0 1px 1px #12345c);transform:translateZ(8px)}
      :global(.glass-icon) svg g{stroke:#f1ffff;filter:drop-shadow(0 0 2px #83eaff)}
      :global(.glass-icon):after{content:"";position:absolute;inset:1px;border-radius:inherit;border:1px solid #ffffff72;box-shadow:inset 1px 1px 2px #fff9,inset -2px -3px 5px #1c3d8277;pointer-events:none;transform:translateZ(6px)}
      .brand-cube :global(.glass-icon){filter:none;transform:rotateX(7deg) rotateY(-8deg)}
      .status-icon :global(.glass-icon),.system-icon :global(.glass-icon),.assistant-orb :global(.glass-icon){filter:drop-shadow(0 3px 4px #0007);transform:rotateX(7deg) rotateY(-8deg)}
      .system-card:hover :global(.glass-icon){transform:rotateX(0) rotateY(0) translateY(-2px) scale(1.06);transition:transform .2s ease}
      @media(max-width:680px){:global(.glass-icon){filter:drop-shadow(0 4px 4px #0008) drop-shadow(0 0 7px #59dfff30)}}
    `}
    </style>
  </main>;
}
