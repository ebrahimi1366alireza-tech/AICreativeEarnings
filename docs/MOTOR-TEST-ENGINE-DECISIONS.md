# Motor Test Engine — تصمیم‌ها و وضعیت مرجع
آخرین بازبینی: 2026-12-28

## تصمیم قطعی ابزار تست
- ابزار تست اختصاصی پروژه، **Motor Test Engine** است.
- Maestro از مسیر اصلی ابزار تست خارج است و نباید معیار تکمیل یا مانع پذیرش Motor Test Engine باشد.
- اجرای تست‌ها باید خودکار از GitHub Actions/CI و ابزارهای پروژه انجام شود؛ کاربر نباید برای تست کلیدها یا ورود دستی به اپ فراخوانده شود.
- ابزار اصلی مستقل، تکرارپذیر، دارای گزارش و لاگ است و شکست هر مرحله را با exit code غیرصفر اعلام می‌کند.

## پیاده‌سازی و مراحل
- فایل اجرا: `scripts/motor-test-engine.mjs`
- Workflow: `.github/workflows/motor-test-engine.yml`
- فرمان‌ها: `npm run motor:test` و `npm run motor:test:ci`
- گزارش‌ها: `motor-test-results/report.json` و `motor-test-results/report.md`
- مراحل:
  1. Changed-file test map
  2. TypeScript
  3. Unit and assistant tests
  4. Production build
  5. Browser end-to-end (Playwright)
- هر اجرای CI باید تاریخچه کامل Git را دریافت کند و base/head را صریح به تست‌مپ بدهد. اجرای دستی یا رویدادی با base ناموجود باید از والد commit جاری استفاده کند؛ اگر والد قابل تشخیص نباشد، مرحله باید fail شود، نه اینکه بی‌صدا skip شود.
- timeout پیش‌فرض هر فرمان ۲۰ دقیقه و timeout کل workflow برابر ۹۰ دقیقه است.
- artifact شامل گزارش JSON/Markdown، لاگ هر مرحله و گزارش Playwright است.

## تفکیک Android
- Android APK build و تست‌های بومی Android خارج از Motor Test Engine هستند.
- Maestro در مسیر اصلی Motor Test Engine استفاده نمی‌شود و نباید معیار پذیرش آن باشد.
- موفقیت build APK یا تست محلی Android به‌تنهایی اثبات اعلان راه‌دور، احراز هویت واقعی یا پرداخت نیست.

## شواهد آخرین اجرای بازبینی
- مخزن: `ebrahimi1366alireza-tech/AICreativeEarnings`
- commit: `b90a63ec193a17a814ec56635ade32ddc36bad41`
- اجرای قبلی Motor Test Engine موفق بود، اما artifact نشان داد مرحلهٔ Changed-file test map به علت تنظیم نبودن base SHA، به‌جای بررسی واقعی، skip شده است.
- نقص در PR اصلاحی با تست رگرسیون مستقل برطرف می‌شود؛ تا زمان موفقیت CI همان PR، تست‌مپ را نباید تأییدشده تلقی کرد.

## معیار پذیرش تکمیل Motor Test Engine
- اجرای تکرارپذیر CI روی commit جاری با نتیجه success.
- اجرای واقعی changed-file mapping بدون skip و fail صریح برای فایل اجرایی بدون نگاشت.
- تولید و بارگذاری گزارش JSON/Markdown و لاگ مراحل.
- پوشش تغییرات مرتبط و fail صریح در صورت خطا یا timeout.
- جداسازی روشن تست ابزار اصلی از تست‌های جانبی Android.
- مستندسازی شواهد run موفق و محدودیت‌هایی که هنوز اثبات نشده‌اند.

## قواعد توسعه و ایمنی
- پیش از تغییر، main و آخرین workflow runs بررسی شوند.
- پس از تغییر، diff و exact-head CI بررسی شوند؛ گزارش‌ها و artifactها ملاک پذیرش‌اند.
- فرصت‌یابی و مسیردهی فرصت‌ها تا تکمیل و تأیید بستهٔ کامل اجرای درآمد متوقف می‌مانند.
- Trello تا تکمیل و تست هر پنج دستیار وارد معماری/گردش‌کار موتور نمی‌شود.
- TinyFish فقط سهمیهٔ رایگان TinySearch و TinyFetch مجاز است؛ TinyBrowser و TinyAgent و هر پرداخت/شارژ/مصرف پولی بدون اجازهٔ صریح ممنوع‌اند.
