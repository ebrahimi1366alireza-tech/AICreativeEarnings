"use client";

import { useState } from "react";

const items = [
  { id: "opportunities", icon: "◈", title: "کشف فرصت‌های درآمدی", desc: "فرصت‌های تأییدنشده، وضعیت کشور، KYC و روش پرداخت", tag: "۲ فرصت برای بررسی", tone: "cyan" },
  { id: "production", icon: "✦", title: "مرکز اجرای سفارش", desc: "از brief تا تولید، کنترل کیفیت و تحویل محتوا", tag: "مسیر تولید", tone: "violet" },
  { id: "assistants", icon: "⬡", title: "دستیارهای هوشمند", desc: "هماهنگی دستیارها و صف کارهای در حال پردازش", tag: "مدیریت خودکار", tone: "blue" },
  { id: "earnings", icon: "◇", title: "مرکز درآمد", desc: "درآمد ثبت‌شده، پرداخت‌های در انتظار و کیف پول", tag: "بدون درآمد ساختگی", tone: "gold" },
];

const flow = [
  ["01", "کشف فرصت", "پیدا کردن سفارش‌های واقعی"],
  ["02", "بررسی شرایط", "کشور، KYC، کارمزد و پرداخت"],
  ["03", "تولید محتوا", "متن، تصویر، ویدئو یا موسیقی"],
  ["04", "کنترل کیفیت", "بازبینی پیش از تحویل"],
  ["05", "تحویل و درآمد", "ثبت فقط پس از تأیید واقعی"],
];

function Glyph({ children }: { children: React.ReactNode }) {
  return <span className="glyph" aria-hidden="true">{children}</span>;
}

export default function NavigationPreview() {
  const [drawer, setDrawer] = useState(false);
  const [active, setActive] = useState("home");
  const [notice, setNotice] = useState("این یک پیش‌نمایش مستقل است؛ منوی فعلی برنامه هنوز تغییر نکرده است.");
  const jump = (id: string, label: string) => {
    setActive(id);
    setDrawer(false);
    setNotice(`بخش «${label}» در طرح جدید انتخاب شد.`);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <main className="preview-shell" dir="rtl">
      <header className="top">
        <button className="menu-button" onClick={() => setDrawer(true)} aria-label="باز کردن منو"><span/><span/><span/></button>
        <div className="brand"><div className="brand-mark">✧</div><div><b>AI CREATIVE EARNINGS</b><small>COMMAND CENTER · PREVIEW</small></div></div>
        <div className="top-right"><span className="live"><i/> محیط پیش‌نمایش</span><div className="avatar">AE</div></div>
      </header>

      {drawer && <div className="scrim" onClick={() => setDrawer(false)}>
        <aside className="drawer" onClick={e => e.stopPropagation()}>
          <div className="drawer-head"><div className="brand-mark">✧</div><div><b>AI CREATIVE</b><small>ناوبری فضای کاری</small></div><button className="close" onClick={() => setDrawer(false)}>×</button></div>
          <p className="drawer-label">فضای کاری</p>
          {[["home","⌂","فرماندهی"],["opportunities","◈","فرصت‌های درآمدی"],["production","✦","اجرای سفارش"],["assistants","⬡","دستیارها"],["earnings","◇","درآمد و پرداخت"],["account","◎","حساب و اتصال‌ها"]].map(([id,icon,label]) =>
            <button key={id} className={active===id ? "drawer-link selected" : "drawer-link"} onClick={() => jump(id,label)}><Glyph>{icon}</Glyph><span>{label}</span><b>›</b></button>
          )}
          <div className="drawer-foot"><span className="avatar">AE</span><div><b>فضای کاری شخصی</b><small>تنظیمات و پشتیبانی</small></div></div>
        </aside>
      </div>}

      <div className="layout">
        <section className="welcome" id="home">
          <div className="welcome-copy"><span className="eyebrow">داشبورد فرماندهی</span><h1>همه مسیرهای درآمد،<br/><em>در یک نقطه.</em></h1><p>فرصت‌ها را پیدا کن، شرایط را بسنج، سفارش را اجرا کن و درآمد واقعی را پیگیری کن.</p><button className="primary" onClick={() => jump("opportunities","فرصت‌های درآمدی")}>مشاهده فرصت‌ها <span>←</span></button></div>
          <div className="orb-scene" aria-hidden="true"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="core">✧</div><div className="float f1">AI <b>WORKFLOW</b></div><div className="float f2">+ درآمد واقعی</div><div className="float f3">۰۵ مرحله</div></div>
          <div className="welcome-glow"/>
        </section>

        <section className="overview">
          <div className="section-title"><div><span className="eyebrow">نمای کلی</span><h2>وضعیت فضای کاری</h2></div><span className="subtle">اطلاعات نمایشی، نه آمار ساختگی</span></div>
          <div className="metrics">
            <article className="metric"><span className="metric-icon cyan">◈</span><small>فرصت‌های ثبت‌شده</small><strong>۲</strong><label>نیازمند بررسی</label></article>
            <article className="metric"><span className="metric-icon violet">✦</span><small>سفارش‌های در حال اجرا</small><strong>۰</strong><label>هنوز سفارشی شروع نشده</label></article>
            <article className="metric"><span className="metric-icon gold">◇</span><small>درآمد تأییدشده</small><strong>۰</strong><label>تا زمان دریافت، صفر می‌ماند</label></article>
            <article className="metric"><span className="metric-icon blue">⬡</span><small>دستیارهای متصل</small><strong>۰</strong><label>وضعیت اتصال باید بررسی شود</label></article>
          </div>
        </section>

        <section className="access">
          <div className="section-title"><div><span className="eyebrow">دسترسی سریع</span><h2>از اینجا ادامه بده</h2></div><span className="subtle">چهار بخش اصلی، بدون منوی تکراری</span></div>
          <div className="access-grid">{items.map(item => <button id={item.id} key={item.id} className="access-card" onClick={() => jump(item.id,item.title)}><span className={`access-icon ${item.tone}`}>{item.icon}</span><span className="card-arrow">↗</span><b>{item.title}</b><p>{item.desc}</p><small>{item.tag}</small></button>)}</div>
        </section>

        <section className="workflow" id="production">
          <div className="section-title"><div><span className="eyebrow">گردش کار</span><h2>مسیر اجرای یک سفارش</h2></div><span className="subtle">مرحله‌به‌مرحله و قابل پیگیری</span></div>
          <div className="flow-track">{flow.map(([n,title,desc],i) => <div className="flow-step" key={n}><div className="step-node">{n}</div><b>{title}</b><small>{desc}</small>{i<flow.length-1 && <span className="connector">←</span>}</div>)}</div>
        </section>

        <section className="bottom-row">
          <article className="income-panel" id="earnings"><span className="eyebrow">مرکز درآمد</span><h2>درآمد واقعی، شفاف و قابل ردیابی</h2><div className="income-number">۰ <small>ثبت‌شده</small></div><p>درآمد فقط بعد از تأیید دریافت وجه ثبت می‌شود. هیچ عدد تخمینی به‌عنوان درآمد نمایش داده نمی‌شود.</p><button onClick={() => setNotice("مرکز درآمد در این پیش‌نمایش نمایشی است؛ داده واقعی حساب دست‌نخورده می‌ماند.")}>جزئیات درآمد <span>←</span></button></article>
          <article className="assistant-panel" id="assistants"><span className="eyebrow">هماهنگ‌کننده هوشمند</span><h2>صف دستیارها</h2><div className="assistant-visual"><div className="assistant-orb">✧</div><div><b>آماده بررسی اتصال</b><small>وضعیت واقعی اتصال‌ها در نسخه اصلی خوانده می‌شود.</small></div></div><div className="queue-line"><span>کارهای در صف</span><b>۰</b></div></article>
        </section>
        <section className="account-strip" id="account"><span className="account-symbol">◎</span><div><b>حساب، کیف پول و اتصال‌ها</b><small>مدیریت دسترسی‌ها در بخش مستقل، بدون شلوغ کردن صفحه فرماندهی</small></div><button onClick={() => setNotice("بخش حساب در نسخه اصلی به تنظیمات و اتصال‌های فعلی متصل خواهد شد.")}>نمایش بخش <span>←</span></button></section>
        <p className="notice" role="status">{notice}</p>
        <footer>AI CREATIVE EARNINGS <span>طرح آزمایشی ناوبری · مستقل از منوی فعلی</span></footer>
      </div>
      <style jsx>{`
        .preview-shell{min-height:100vh;background:#070d1a;color:#edf6ff;font-family:var(--font-vazirmatn,'Vazirmatn'),Tahoma,sans-serif;padding:0 0 30px;overflow:hidden}
        .top{height:82px;padding:0 clamp(18px,5vw,70px);display:flex;align-items:center;gap:18px;border-bottom:1px solid #1b2b43;background:#091426;position:relative;z-index:2}
        .menu-button{width:44px;height:44px;border:1px solid #29425e;background:linear-gradient(145deg,#172d49,#0b1729);border-radius:14px;display:grid;align-content:center;justify-items:center;gap:5px;cursor:pointer;box-shadow:inset 0 1px 1px #ffffff18,0 7px 20px #0006}.menu-button span{height:2px;width:17px;background:#83eaff;border-radius:4px}
        .brand{display:flex;align-items:center;gap:11px}.brand-mark{width:42px;height:42px;border-radius:14px;background:linear-gradient(145deg,#7cecff,#3979e9 55%,#8254ed);box-shadow:0 0 24px #3d9eff55,inset 0 2px 3px #fff8;display:grid;place-items:center;font-size:26px;color:white}.brand b,.brand small{display:block}.brand b{font-size:12px;letter-spacing:1px}.brand small{font-size:9px;color:#7d9ab8;letter-spacing:1.6px;margin-top:4px}.top-right{margin-right:auto;display:flex;align-items:center;gap:17px}.live{font-size:10px;color:#a8c7df;border:1px solid #24445d;border-radius:30px;padding:8px 12px}.live i{display:inline-block;width:6px;height:6px;background:#49e5b1;border-radius:50%;margin-left:7px;box-shadow:0 0 9px #49e5b1}.avatar{width:36px;height:36px;border-radius:12px;background:linear-gradient(145deg,#293f60,#17243b);display:grid;place-items:center;color:#aeeaff;font-size:11px;font-weight:800;border:1px solid #3b5c7e}
        .layout{width:min(1160px,calc(100% - 36px));margin:30px auto}.welcome{min-height:300px;border:1px solid #26486c;border-radius:26px;background:linear-gradient(115deg,#111f38,#141c39 58%,#201a45);position:relative;overflow:hidden;display:flex;align-items:center;padding:38px 48px;box-shadow:0 22px 60px #0005}.welcome-copy{position:relative;z-index:1;max-width:550px}.eyebrow{font-size:10px;color:#76dcf5;letter-spacing:1.3px;font-weight:700}.welcome h1{font-size:clamp(28px,4vw,43px);line-height:1.45;margin:13px 0}.welcome h1 em{font-style:normal;color:#8ceaff;text-shadow:0 0 22px #3ab7ff55}.welcome p{font-size:12px;color:#9bb2cc;line-height:2;max-width:450px}.primary{margin-top:13px;border:1px solid #6acff0;background:linear-gradient(110deg,#167eaa,#5447bb);border-radius:12px;color:white;padding:12px 18px;font:inherit;font-size:11px;box-shadow:0 8px 22px #167eaa55;cursor:pointer}.primary span,.income-panel button span,.account-strip button span{margin-right:12px}.welcome-glow{position:absolute;width:480px;height:480px;border-radius:50%;background:#5d3ecb25;filter:blur(45px);left:8%;top:-80px}.orb-scene{position:absolute;width:350px;height:260px;left:6%;top:20px}.orbit{position:absolute;left:50%;top:50%;border:1px solid #5cbce477;border-radius:50%;transform:translate(-50%,-50%)}.orbit-a{width:270px;height:110px;rotate:-25deg}.orbit-b{width:170px;height:240px;rotate:36deg;border-color:#a78bfa77}.core{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:100px;height:100px;border-radius:30px;display:grid;place-items:center;font-size:48px;background:linear-gradient(145deg,#8ceaff,#3c7ee5 52%,#8156e9);box-shadow:0 0 65px #4c9cff99,inset 0 3px 5px #fff9;color:white}.float{position:absolute;border:1px solid #52769c;background:linear-gradient(145deg,#203653dd,#111e34dd);padding:9px 13px;border-radius:10px;font-size:9px;color:#b8dfff;box-shadow:0 10px 24px #0006}.float b{color:#8deaff}.f1{top:18px;right:15px}.f2{bottom:20px;right:30px}.f3{top:112px;left:0}
        .overview,.access,.workflow{margin-top:30px}.section-title{display:flex;align-items:end;justify-content:space-between;margin-bottom:14px}.section-title h2,.income-panel h2,.assistant-panel h2{font-size:17px;margin:5px 0 0}.subtle{font-size:10px;color:#718ba8}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.metric{padding:17px;border-radius:17px;border:1px solid #1c3551;background:linear-gradient(145deg,#101d31,#0c1728);min-height:135px;box-shadow:inset 0 1px #ffffff09}.metric-icon{width:36px;height:36px;display:grid;place-items:center;border-radius:12px;font-size:19px;margin-bottom:12px;box-shadow:inset 0 2px 3px #fff2,0 6px 15px #0005}.cyan{color:#83eaff;background:linear-gradient(145deg,#18506a,#12334d)}.violet{color:#c3a2ff;background:linear-gradient(145deg,#48316e,#29254b)}.gold{color:#ffdc91;background:linear-gradient(145deg,#71532a,#3c3022)}.blue{color:#a9caff;background:linear-gradient(145deg,#315d91,#1b3457)}.metric small,.metric label{display:block;color:#8da5be;font-size:10px}.metric strong{display:block;font-size:25px;margin:3px 0;color:#f0f7ff}.metric label{font-size:9px;color:#607e9e}
        .access-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.access-card{text-align:right;position:relative;min-height:190px;padding:18px;border:1px solid #24415f;border-radius:18px;background:linear-gradient(150deg,#13243a,#0d192b);color:inherit;cursor:pointer;transition:transform .2s,border-color .2s;box-shadow:inset 0 1px #ffffff0c,0 12px 28px #0003}.access-card:hover{transform:translateY(-4px);border-color:#5dbde4}.access-icon{width:53px;height:53px;border-radius:17px;display:grid;place-items:center;font-size:28px;margin-bottom:17px;box-shadow:inset 0 3px 5px #fff3,0 10px 18px #0006}.access-card b{display:block;font-size:12px}.access-card p{font-size:10px;color:#91a9c2;line-height:1.8;min-height:38px}.access-card small{font-size:9px;color:#79d7ef}.card-arrow{position:absolute;left:17px;top:17px;color:#6e9bbd}
        .workflow{padding:21px;border:1px solid #203b58;border-radius:18px;background:#0c1829}.flow-track{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:24px}.flow-step{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:0 7px}.step-node{width:47px;height:47px;border-radius:16px;background:linear-gradient(145deg,#1c4262,#26234c);border:1px solid #4d83a9;box-shadow:inset 0 2px 4px #fff2,0 8px 18px #0005;display:grid;place-items:center;color:#9ceaff;font-size:12px}.flow-step b{font-size:11px}.flow-step small{font-size:9px;line-height:1.8;color:#7f9bb7}.connector{position:absolute;left:-11px;top:12px;color:#537b9e;font-size:20px}
        .bottom-row{display:grid;grid-template-columns:1.1fr .9fr;gap:13px;margin-top:14px}.income-panel,.assistant-panel{padding:22px;border:1px solid #274363;border-radius:18px;background:linear-gradient(145deg,#12233a,#101a30)}.income-number{font-size:42px;color:#9ceaff;font-weight:800;margin:16px 0 3px}.income-number small{font-size:11px;color:#7f9bb7}.income-panel p{font-size:10px;color:#8da5be;line-height:1.9}.income-panel button,.account-strip button{border:1px solid #3a6a8c;border-radius:10px;background:#183653;color:#b9edff;padding:10px 14px;font:inherit;font-size:10px;cursor:pointer}.assistant-visual{display:flex;align-items:center;gap:14px;margin:20px 0}.assistant-orb{width:57px;height:57px;border-radius:19px;background:linear-gradient(145deg,#8ceaff,#4a67ce,#8154dd);box-shadow:0 0 27px #547fff66,inset 0 3px 4px #fff8;display:grid;place-items:center;font-size:30px}.assistant-visual b,.assistant-visual small{display:block}.assistant-visual b{font-size:11px}.assistant-visual small{font-size:9px;color:#819bb5;margin-top:6px}.queue-line{border-top:1px solid #29415c;padding-top:13px;display:flex;justify-content:space-between;font-size:10px;color:#8da5be}.queue-line b{color:#a5eaff}.account-strip{margin-top:14px;border:1px solid #203c5a;background:#0d192b;border-radius:15px;padding:15px 18px;display:flex;align-items:center;gap:13px}.account-symbol{width:40px;height:40px;border-radius:13px;background:#24385a;color:#a7dfff;display:grid;place-items:center;font-size:22px}.account-strip div{flex:1}.account-strip b,.account-strip small{display:block}.account-strip b{font-size:11px}.account-strip small{font-size:9px;color:#819bb5;margin-top:4px}.notice{font-size:10px;color:#7897b6;min-height:18px;margin:17px 2px}footer{border-top:1px solid #1b2c43;padding-top:15px;display:flex;justify-content:space-between;color:#54718f;font-size:9px}
        .scrim{position:fixed;inset:0;z-index:10;background:#020713b8;backdrop-filter:blur(5px);display:flex;justify-content:flex-start}.drawer{width:min(340px,88vw);height:100%;background:linear-gradient(160deg,#10233b,#091426 75%);border-left:1px solid #345778;padding:22px 17px;box-shadow:18px 0 55px #0009;animation:slide .2s ease-out}.drawer-head{display:flex;align-items:center;gap:11px;padding-bottom:25px;border-bottom:1px solid #29415b}.drawer-head b,.drawer-head small{display:block}.drawer-head b{font-size:12px}.drawer-head small{font-size:9px;color:#83a2bf;margin-top:4px}.close{margin-right:auto;border:0;background:transparent;color:#9bc9e6;font-size:27px;cursor:pointer}.drawer-label{font-size:9px;color:#6285a5;margin:23px 9px 10px}.drawer-link{width:100%;border:1px solid transparent;border-radius:12px;background:transparent;color:#a8c0d7;display:flex;align-items:center;gap:13px;padding:12px 10px;margin:4px 0;text-align:right;font:inherit;font-size:11px;cursor:pointer}.drawer-link .glyph{width:30px;height:30px;border-radius:10px;background:linear-gradient(145deg,#203d5d,#142842);display:grid;place-items:center;color:#8deaff;font-size:18px;box-shadow:inset 0 1px #fff2}.drawer-link b{margin-right:auto;color:#54799a;font-size:17px}.drawer-link.selected{border-color:#3b7395;background:linear-gradient(100deg,#173a54,#1e2850);color:#e4f8ff}.drawer-foot{position:absolute;bottom:22px;display:flex;align-items:center;gap:10px;border-top:1px solid #29415b;padding-top:15px;width:calc(min(340px,88vw) - 34px)}.drawer-foot b,.drawer-foot small{display:block;font-size:10px}.drawer-foot small{font-size:9px;color:#7896b2;margin-top:4px}@keyframes slide{from{transform:translateX(-30px);opacity:.6}to{transform:translateX(0);opacity:1}}
        @media(max-width:850px){.orb-scene{opacity:.55;left:-75px}.metrics,.access-grid{grid-template-columns:repeat(2,1fr)}.welcome{padding:30px 25px}.flow-track{grid-template-columns:repeat(5,minmax(95px,1fr));overflow-x:auto;padding-bottom:10px}.bottom-row{grid-template-columns:1fr}}
        @media(max-width:520px){.top{height:70px;padding:0 13px;gap:10px}.brand b{font-size:9px}.brand small{font-size:7px}.brand-mark{width:36px;height:36px}.live{font-size:8px;padding:7px}.top-right{gap:8px}.layout{width:calc(100% - 24px);margin:15px auto}.welcome{min-height:270px;padding:24px 20px}.welcome-copy{max-width:100%}.welcome h1{font-size:29px}.welcome p{max-width:260px}.orb-scene{transform:scale(.68);transform-origin:left center;left:-115px;opacity:.28}.section-title{align-items:start;gap:8px}.section-title h2{font-size:15px}.subtle{font-size:8px;text-align:left;max-width:110px}.metrics{gap:8px}.metric{padding:12px;min-height:125px}.metric strong{font-size:22px}.access-grid{gap:8px}.access-card{padding:13px;min-height:185px}.access-card b{font-size:10px}.access-card p{font-size:9px}.access-icon{width:45px;height:45px}.workflow{padding:15px}.account-strip{align-items:flex-start;flex-wrap:wrap}.account-strip div{min-width:calc(100% - 60px)}.account-strip button{margin-right:52px}footer{gap:10px;line-height:1.8;font-size:8px}}
      `}</style>
    </main>
  );
}
