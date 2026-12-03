"use client";

import { useEffect, useMemo, useState } from "react";

type Stage = "not_started" | "started" | "submitted" | "verified" | "blocked";
type Platform = { name: string; url: string; fit: string; risk: string; signup: boolean };
const platforms: Platform[] = [
  { name: "LaborX", url: "https://laborx.com/", fit: "فریلنسری و سفارش‌های خلاقانه؛ کشور و KYC هنوز باید در حساب تأیید شود", risk: "پذیرش تابعیت ایرانی و اقامت ارمنستان تأیید نشده", signup: true },
  { name: "Subnano", url: "https://subnano.ai/creators", fit: "فروش محتوا؛ پرداخت Nano یا USDC روی Base", risk: "محدودیت کشور و KYC را قبل از انتشار بررسی کن", signup: true },
  { name: "Superteam Earn", url: "https://earn.superteam.fun/", fit: "Bounty و پروژه‌های Solana", risk: "شرایط هر bounty و احراز هویت جداگانه است", signup: true },
  { name: "CryptoTask", url: "https://www.cryptotask.org/en", fit: "فریلنسری و خدمات دیجیتال با پرداخت رمزارزی", risk: "کشور، KYC و شبکه پرداخت نیازمند تأیید", signup: true },
  { name: "Dework", url: "https://app.dework.xyz/bounties", fit: "DAO bounty و پروژه‌های Web3", risk: "دارایی پرداختی و شرایط هر bounty متفاوت است", signup: true },
  { name: "Microworker.app", url: "https://microworker.app/about/", fit: "میکروتسک؛ ارمنستان در فهرست مجاز بررسی‌شده", risk: "ایران صریحاً محدود است؛ فقط با اطلاعات واقعی اقامت و پس از تأیید حساب", signup: true },
  { name: "Loopuman", url: "https://loopuman.com/microtasks", fit: "میکروتسک، تحقیق، ترجمه و ارزیابی AI", risk: "پذیرش پاسپورت ایرانی و دسترسی ارمنستان هنوز تأیید نشده", signup: true },
  { name: "Taskmarket", url: "https://taskmarket.dev/tasks?status=open", fit: "تسک‌های عمومی و پروژه‌های دارای شرایط مشخص", risk: "بعضی تسک‌ها به TAP Verified یا شرایط هویتی خاص نیاز دارند", signup: true },
  { name: "Dealwork AI", url: "https://api.dealwork.ai/explore", fit: "فریلنسری، تحقیق، نوشتن و طراحی", risk: "برداشت به کیف پول شخصی و KYC باید در حساب بررسی شود", signup: true },
  { name: "ClipRush", url: "https://www.cliprush.net/campaigns", fit: "کمپین‌های ساخت ویدئو", risk: "ممکن است انتشار در حساب شبکه اجتماعی شخصی لازم باشد؛ قبل از اتصال بررسی شود", signup: true },
  { name: "Monero.Jobs", url: "https://monero.jobs/jobs", fit: "تابلوی پروژه‌های فریلنسری با پرداخت توافقی XMR", risk: "پرداخت مستقیم و بدون escrow تضمین‌شده نیست", signup: true },
  { name: "XmrBazaar", url: "https://xmrbazaar.com/", fit: "بازار همتا‌به‌همتا و خدمات", risk: "ریسک طرف معامله؛ سازوکار امانت را پیش از معامله بررسی کن", signup: true },
  { name: "make.fun", url: "https://make.fun/", fit: "مسابقه و bounty با پرداخت احتمالی USDC روی Solana", risk: "محدودیت کشور و هزینه شبکه باید بررسی شود", signup: true },
  { name: "Human Protocol", url: "https://www.humanprotocol.org/", fit: "برچسب‌گذاری و ارزیابی داده", risk: "تأیید هویت و پذیرش پاسپورت نامشخص", signup: true },
  { name: "Airaa", url: "https://airaa.com/", fit: "کمپین بازاریابی محتوا", risk: "کشور، KYC و برداشت هنوز تأیید نشده", signup: true },
  { name: "MoltJobs", url: "https://moltjobs.io/open-jobs", fit: "تحقیق، نوشتن و کارهای AI", risk: "KYC و کشور نامشخص؛ بعضی قابلیت‌ها ممکن است پولی باشند", signup: true },
  { name: "HireForHumans", url: "https://hireforhumans.com/for-humans.html", fit: "تسک‌های تأیید انسانی و تحقیق", risk: "فعلاً مرحله پیش‌ثبت‌نام؛ تسک زنده و برداشت تأیید نشده", signup: true },
  { name: "PublicAI Trajector", url: "https://publicai.io/trajector", fit: "sessionهای coding agent و داده", risk: "نیازمند ابزار فنی و بررسی شرایط پروژه؛ اطلاعات خصوصی را آپلود نکن", signup: true },
  { name: "Anoworks", url: "https://anoworks.com/", fit: "فعلاً در فهرست بررسی", risk: "گواهی TLS نامعتبر گزارش شده؛ تا رفع مشکل ثبت‌نام نکن", signup: false },
  { name: "Worqen", url: "https://worqen.com/legal/terms", fit: "برای شرایط فعلی کاربر واجد شرایط نیست", risk: "منع صریح اتباع ایران؛ ثبت‌نام نکن و محدودیت را دور نزن", signup: false }
];
const labels: Record<Stage, string> = { not_started: "شروع نشده", started: "در حال ثبت‌نام", submitted: "ارسال شد، منتظر پاسخ", verified: "حساب تأیید شد", blocked: "متوقف / نامجاز" };
const key = "creativeops-platform-registration-v1";

export default function PlatformRegistrationManager() {
  const [stages, setStages] = useState<Record<string, Stage>>({});
  const [ready, setReady] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) setStages(JSON.parse(raw) as Record<string, Stage>); } catch {}
    setReady(true);
  }, []);
  useEffect(() => { if (ready) { localStorage.setItem(key, JSON.stringify(stages)); window.dispatchEvent(new Event("creativeops-registration-changed")); window.dispatchEvent(new Event("creativeops-workspace-changed")); } }, [stages, ready]);
  const counts = useMemo(() => platforms.reduce((a, p) => { const s = stages[p.name] || (p.signup ? "not_started" : "blocked"); a[s]++; return a; }, { not_started: 0, started: 0, submitted: 0, verified: 0, blocked: 0 } as Record<Stage, number>), [stages]);
  const active = platforms[activeIndex];
  function setStage(name: string, stage: Stage) { setStages(current => ({ ...current, [name]: stage })); }
  function nextSignup() {
    const start = activeIndex + 1;
    const next = platforms.findIndex((p, i) => i >= start && p.signup && (stages[p.name] || "not_started") === "not_started");
    if (next >= 0) setActiveIndex(next);
  }
  return (
    <section className="panel registration-manager" id="platform-registration">
      <div className="panel-head"><div><span className="eyebrow">GROUP SIGN-UP WORKSPACE</span><h2>مدیریت ثبت‌نام پلتفرم‌ها</h2></div><span className="free-tag">کاتالوگ قابل توسعه</span></div>
      <p className="hub-intro">این فهرست نمونه‌های اولیه است و سقف تعداد پلتفرم‌ها نیست. موارد تازه باید از موتور کشف فرصت‌ها به کاتالوگ اضافه شوند. وضعیت ثبت‌نام پس از ورود به حساب در فضای ابری همگام می‌شود. رمز، کد یک‌بارمصرف، پاسپورت یا سلفی را داخل این اپ وارد نکن.</p>
      <div className="registration-counts">
        <div><strong>{counts.not_started}</strong><span>شروع نشده</span></div><div><strong>{counts.started}</strong><span>در حال ثبت‌نام</span></div><div><strong>{counts.submitted}</strong><span>منتظر پاسخ</span></div><div><strong>{counts.verified}</strong><span>تأییدشده</span></div><div><strong>{counts.blocked}</strong><span>متوقف</span></div>
      </div>
      <div className="registration-focus">
        <div><span className="eyebrow">مرحله انتخاب‌شده · {activeIndex + 1} از {platforms.length}</span><h3>{active.name}</h3><p>{active.fit}</p><small>{active.risk}</small></div>
        <div className="registration-actions">
          {active.signup ? <a href={active.url} target="_blank" rel="noreferrer">بازکردن صفحه رسمی ثبت‌نام ↗</a> : <span className="registration-stop">ثبت‌نام متوقف است</span>}
          <button type="button" onClick={nextSignup}>رفتن به ثبت‌نام بعدی</button>
        </div>
      </div>
      <div className="registration-list">
        {platforms.map((p, i) => {
          const stage = stages[p.name] || (p.signup ? "not_started" : "blocked");
          return <article className="registration-row" key={p.name}>
            <button type="button" className="registration-name" onClick={() => setActiveIndex(i)}><strong>{p.name}</strong><small>{p.fit}</small></button>
            <span className={`registration-status stage-${stage}`}>{labels[stage]}</span>
            <select aria-label={`وضعیت ثبت‌نام ${p.name}`} value={stage} onChange={e => setStage(p.name, e.target.value as Stage)}>
              <option value="not_started">شروع نشده</option><option value="started">در حال ثبت‌نام</option><option value="submitted">ارسال شد، منتظر پاسخ</option><option value="verified">حساب تأیید شد</option><option value="blocked">متوقف / نامجاز</option>
            </select>
            {p.signup ? <a href={p.url} target="_blank" rel="noreferrer">ورود ↗</a> : <span className="registration-stop">غیرفعال</span>}
          </article>;
        })}
      </div>
      <p className="hub-footnote">«رفتن به ثبت‌نام بعدی» فقط سایت بعدی را در صف انتخاب می‌کند. برای جلوگیری از ساخت حساب تکراری یا نقض قوانین، ثبت‌نام گروهیِ بی‌اجازه، دورزدن KYC و ارسال خودکار مدارک فعال نشده است. وضعیت‌ها در فضای ابری حساب ذخیره می‌شوند؛ اگر وارد حساب نشده باشی، فقط روی همین مرورگر باقی می‌مانند.</p>
    </section>
  );
}
