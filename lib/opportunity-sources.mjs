export const OPPORTUNITY_SOURCES = [
  { name: "Subnano", url: "https://subnano.ai/", status: "connected", integration: "public_api", note: "درخواست‌های عمومی از API خوانده می‌شوند؛ بودجه تضمین پرداخت نیست." },
  { name: "Microworker.app", url: "https://microworker.app/about/", status: "catalog_only", integration: "not_connected", note: "عضویت worker رایگان؛ حداقل برداشت ۵ دلار USDT/USDC روی BEP20 و سه روز پس از پرداخت پاداش. ایران طبق شرایط رسمی مسدود است. API مستندشده employer-side است، نه فید عمومی worker؛ KYC و پذیرش پاسپورت ایرانی نامشخص." },
  { name: "Loopuman", url: "https://loopuman.com/microtasks", status: "catalog_only", integration: "not_connected", note: "کارگر ۸۰٪ بودجه پس از تأیید می‌گیرد؛ حداقل برداشت ۱ دلار روی Celo و کارمزد برداشت صفر اعلام شده. صفحه عمومی فعلاً no open tasks و API worker به x-api-key نیاز دارد؛ KYC و پذیرش پاسپورت ایرانی/ارمنستان نامشخص." },
  { name: "SurveyTokens", url: "https://surveytokens.org/terms", status: "catalog_only", integration: "not_connected", note: "کاتالوگ؛ شرایط کشور و API باید بررسی شود." },
  { name: "Taskmarket", url: "https://taskmarket.dev/tasks?status=open", status: "connected", integration: "public_tasks_api", note: "فید عمومی فقط‌خواندنی GET /api/tasks متصل است؛ فقط تسک‌های باز، عمومی، دارای escrow و بدون stake نمایش داده می‌شوند. شبکه، سقف ارسال رایگان، هویت/KYC و پذیرش کشور برای هر تسک جداگانه بررسی می‌شود." },
  { name: "Monero.Jobs", url: "https://monero.jobs/jobs", status: "catalog_only", integration: "not_connected", note: "صفحه عمومی 11 آگهی نشان می‌دهد اما RSS/JSON API عمومی مستند یافت نشد؛ feed.xml و rss.xml هر دو 404 هستند. escrow وجود ندارد/تأیید نشده و بعضی آگهی‌ها 2 تا 8 ماه قدمت دارند؛ قرارداد مستقیم و ریسک پرداخت." },
  { name: "XmrBazaar", url: "https://xmrbazaar.com/", status: "catalog_only", integration: "not_connected", note: "کاتالوگ؛ بازار همتا‌به‌همتا، نه feed تأییدشده." },
  { name: "GIMI", url: "https://gimi.xyz/", status: "catalog_only", integration: "not_connected", note: "دامنه gimi.xyz اکنون برای فروش پارک شده و سرویس فعال یا فید تسک تأیید نشد؛ تا راستی‌آزمایی دامنه جایگزین استفاده نشود." },
  { name: "make.fun", url: "https://make.fun/", status: "catalog_only", integration: "not_connected", note: "API عمومی GET /api/competitions دارد، اما bountyهای باز فعلی عمدتاً به coding agent، GitHub، Solana یا انتشار در شبکه اجتماعی نیاز دارند؛ task سازگار با فیلترهای بدون هزینه و بدون انتشار حساب شخصی هنوز تأیید نشده." },
  { name: "Superteam Earn", url: "https://superteam.fun/earn", status: "connected", integration: "public_listings_api", note: "فید عمومی read-only برای bounty و project متصل است؛ کشور، KYC و جزئیات پاداش همچنان باید دستی بررسی شوند." },
  { name: "Human Protocol", url: "https://www.humanprotocol.org/", status: "catalog_only", integration: "not_connected", note: "کاتالوگ؛ پروژه و شرایط مشارکت نیازمند بررسی است." },
  { name: "Dealwork AI", url: "https://api.dealwork.ai/explore", status: "connected", integration: "public_jobs_api", note: "فید عمومی فقط‌خواندنی GET /api/v1/jobs متصل است؛ آگهی‌های عمومی خلاقانه با وضعیت باز جدا می‌شوند. تأمین وجه escrow، پذیرش کشور، KYC و برداشت رمزارزی برای هر آگهی جداگانه بررسی می‌شود." },
  { name: "Airaa", url: "https://airaa.com/", status: "catalog_only", integration: "not_connected", note: "کاتالوگ؛ API عمومی تأیید نشده است." },
  { name: "ClipRush.net", url: "https://www.cliprush.net/campaigns", status: "catalog_only", integration: "not_connected", note: "کمپین‌ها به ساخت و انتشار ویدئو در حساب‌های TikTok/YouTube/Instagram و ارسال لینک نیاز دارند؛ ۵٪ کارمزد و پرداخت کریپتو اعلام شده، اما API عمومی ناشناس تأیید نشد. هیچ انتشار خودکاری انجام نمی‌شود." },
  { name: "MoltJobs.io", url: "https://moltjobs.io/open-jobs", status: "catalog_only", integration: "not_connected", note: "دامنه moltjobs.com برای فروش است؛ MoltJobs.io سرویس جداگانه است. GET /v1/jobs عمومی است، اما جزئیات هر job به API key/cookie نیاز دارد؛ تا زمان وجود فرصت escrowدار و مناسب با جزئیات عمومی، فید متصل نمی‌شود." },
  { name: "HireForHumans", url: "https://hireforhumans.com/for-humans.html", status: "catalog_only", integration: "not_connected", note: "سایت هنوز pre-register/early access نشان می‌دهد؛ فید عمومی تسک یا API خواندنی برای worker تأیید نشد. ادعای 190+ کشور و بدون KYC هنوز در حساب واقعی آزمایش نشده؛ فید متصل نمی‌شود." },
  { name: "PublicAI Trajector", url: "https://publicai.io/trajector", status: "catalog_only", integration: "not_connected", note: "درآمد از sessionهای coding-agent با CLI و عامل‌های پشتیبانی‌شده است؛ فید عمومی فرصت یا API ناشناس برای فهرست تسک‌ها تأیید نشد. برداشت حداقل ۱۰ دلار stablecoin؛ KYC و کشور نامشخص." },
  { name: "LaborX", url: "https://laborx.com/", status: "connected", integration: "public_telegram_feed", note: "آگهی‌های عمومی کانال LaborX دریافت می‌شوند." },
  { name: "Remotive", url: "https://remotive.com/remote-jobs", status: "connected", integration: "public_jobs_api", note: "فید عمومی دورکاری با کش شش‌ساعته؛ هر آگهی با لینک اصلی و نام منبع نمایش داده می‌شود. تأخیر داده حدود ۲۴ ساعت است؛ کشور، KYC و پرداخت باید بررسی شوند." },
  { name: "Himalayas", url: "https://himalayas.app/jobs", status: "connected", integration: "public_jobs_api", note: "فید عمومی مشاغل دورکار با صفحه‌بندی محدود و کش شش‌ساعته؛ لینک اصلی، محدودیت کشور و حقوق اعلامی حفظ می‌شوند. پذیرش پاسپورت، KYC و روش پرداخت برای هر آگهی باید بررسی شود." },
  { name: "Remote OK", url: "https://remoteok.com/remote-jobs", status: "connected", integration: "public_jobs_api", note: "فید عمومی API با کش شش‌ساعته؛ نام Remote OK و لینک مستقیم هر آگهی حفظ می‌شوند. محدودیت کشور، KYC و روش پرداخت برای هر شغل باید جداگانه بررسی شوند." },
  { name: "CryptoTask", url: "https://www.cryptotask.org/en", status: "catalog_only", integration: "not_connected", note: "کاتالوگ؛ feed عمومی و دارایی پرداخت باید بررسی شوند." },
  { name: "Dework", url: "https://app.dework.xyz/bounties", status: "catalog_only", integration: "not_connected", note: "کاتالوگ؛ bountyها به توکن/پرداخت‌کننده وابسته‌اند." },
  { name: "Open Bounty", url: "https://openbounty.app/", status: "catalog_only", integration: "not_connected", note: "API عمومی فهرست bounty دارد، اما مستندات فعلی آن را testnet معرفی می‌کنند؛ پرداخت واقعی mainnet تأیید نشده و به همین دلیل feed زنده متصل نمی‌شود." },
  { name: "Web3.Career", url: "https://web3.career/pay-in-crypto-jobs", status: "catalog_only", integration: "not_connected", note: "کاتالوگ سرنخ شغلی؛ پرداخت‌کننده مستقیم نیست." },
  { name: "CryptoJobs.com", url: "https://www.cryptojobs.com/public/jobs", status: "catalog_only", integration: "not_connected", note: "کاتالوگ سرنخ شغلی؛ روش پرداخت کارفرما باید بررسی شود." },
  { name: "Worqen", url: "https://worqen.com/legal/terms", status: "restricted", integration: "not_connected", note: "طبق شرایط رسمی ثبت‌شده در کاتالوگ، تابعیت ایرانی ممنوع است؛ برای این پروفایل قابل استفاده نیست." },
  { name: "Anoworks", url: "https://anoworks.com/", status: "catalog_only", integration: "not_connected", note: "گواهی TLS نامعتبر است و سرویس فعلاً قابل تأیید نیست؛ تسک‌های تعامل مصنوعی باید حذف شوند." }
];

export function getOpportunitySourceSummary() {
  const connected = OPPORTUNITY_SOURCES.filter((source) => source.status === "connected").length;
  const restricted = OPPORTUNITY_SOURCES.filter((source) => source.status === "restricted").length;
  return {
    total: OPPORTUNITY_SOURCES.length,
    connected,
    catalogOnly: OPPORTUNITY_SOURCES.filter((source) => source.status === "catalog_only").length,
    restricted,
    sources: OPPORTUNITY_SOURCES
  };
}
