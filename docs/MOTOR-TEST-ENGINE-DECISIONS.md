# Motor Test Engine — تصمیم‌ها و وضعیت مرجع
آخرین بازبینی: 2026-12-27

## تصمیم قطعی ابزار تست
- ابزار تست اختصاصی پروژه، **Motor Test Engine** است.
- Maestro از مسیر اصلی ابزار تست خارج است و نباید معیار تکمیل یا مانع پذیرش Motor Test Engine باشد.
- کاربر خواسته ابزار تست در خود پروژه Motor ثبت و مستند شود؛ این سند مرجع تصمیم‌ها و وضعیت فعلی است.
- اجرای تست‌ها باید خودکار از GitHub Actions/CI و ابزارهای پروژه انجام شود؛ کاربر نباید برای تست کلیدها یا ورود دستی به اپ فراخوانده شود.
- ابزار اصلی باید مستقل، قابل تکرار، دارای گزارش و لاگ باشد و شکست هر مرحله را با exit code غیرصفر اعلام کند.

## پیاده‌سازی موجود
- فایل اجرا: `scripts/motor-test-engine.mjs`
- Workflow: `.github/workflows/motor-test-engine.yml`
- فرمان‌ها: `npm run motor:test` و `npm run motor:test:ci`
- گزارش‌ها در `motor-test-results/report.json` و `motor-test-results/report.md` تولید می‌شوند.
- مراحل تعریف‌شده در نسخه فعلی:
  1. Changed-file test map
  2. TypeScript
  3. Unit and assistant tests
  4. Production build
  5. Browser end-to-end (Playwright)
- Workflow برای push به main، pull request و اجرای دستی پیکربندی شده است و artifact گزارش‌ها را بارگذاری می‌کند.
- timeout پیش‌فرض هر فرمان ۲۰ دقیقه است؛ timeout کل workflow برابر ۹۰ دقیقه است.

## شواهد آخرین اجرا
- مخزن: `ebrahimi1366alireza-tech/AICreativeEarnings`
- شاخه: `main`
- commit بررسی‌شده: `7ce3a4899f1ea57379bcd6e2814d0687b1bf7497`
- اجرای Motor Test Engine: [Run 52016750569](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/actions/runs/52016750569)
- نتیجه ثبت‌شده: **completed / success**
- در همان commit، App quality checks، Opportunity triage tests و Build Android APK نیز success بوده‌اند.
- این شواهد موفقیت اجرای Motor Test Engine را ثابت می‌کند، نه لزوماً صحت تمام قابلیت‌های محصول یا اعلان‌های واقعی Android.

## تفکیک تست Android و Maestro
- اجرای جداگانه Android emulator smoke با شناسه `52016987875` شکست خورده است؛ علت گزارش‌شده پیدا نشدن متن «متوجه شدم» در flow مربوط به پنل پیام‌هاست.
- این شکست، شکست Motor Test Engine نیست و نباید به‌عنوان شکست یا شرط تکمیل ابزار اصلی تلقی شود.
- شواهد فعلی برای اثبات نمایش اعلان واقعی در Android notification shade کافی نیست.
- تا زمانی که تست مستقل معتبر برای اعلان‌ها اضافه و موفق نشده، نباید ادعا شود اعلان واقعی end-to-end تأیید شده است.
- از این پس Maestro را دوباره به مسیر اصلی تست برنگردانید مگر کاربر صریحاً تصمیمش را تغییر دهد.

## قواعد گزارش‌دهی و توسعه
- موفقیت فقط بر اساس run و شواهد واقعی اعلام شود؛ از تعمیم موفقیت یک workflow به تمام قابلیت‌ها خودداری شود.
- در ادامه، Motor Test Engine به‌عنوان ابزار اصلی حفظ و توسعه داده شود؛ تست‌های مستقل Android فقط در صورت نیاز و بدون وابستگی به Maestro انجام شوند.
- پیش از هر تغییر، main و آخرین workflow runs بررسی شوند.
- پس از تغییر، فایل‌ها و tree مخزن بررسی و CI اجرا شود؛ گزارش‌ها و artifactها ملاک پذیرش‌اند.
- کاربر نباید برای تست دستی اپ، زدن دکمه‌ها یا گزارش نتیجه فراخوانده شود.
- اولویت پروژه پس از تثبیت ابزار تست، تکمیل پنج دستیار به‌صورت یکی‌یکی و همراه با تست واقعی است.
- Trello تا تکمیل و تست هر پنج دستیار وارد معماری/گردش‌کار موتور نشود.
- TinyFish فقط با سهمیه رایگان TinySearch و TinyFetch مجاز است؛ TinyBrowser و TinyAgent پولی و هرگونه پرداخت/شارژ/مصرف اعتبار پولی بدون اجازه صریح کاربر ممنوع است.

## معیار پذیرش تکمیل Motor Test Engine
- اجرای تکرارپذیر CI روی commit جاری با نتیجه success.
- تولید و بارگذاری گزارش JSON/Markdown و لاگ مراحل.
- پوشش تست‌های مرتبط با تغییرات و شکست صریح در صورت خطا یا timeout.
- جداسازی روشن تست ابزار اصلی از تست‌های جانبی Android.
- مستندسازی شواهد run موفق و محدودیت‌هایی که هنوز اثبات نشده‌اند.
