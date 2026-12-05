# اتصال رسمی OpenAI به دستیارهای اپلیکیشن

این پروژه از قبل یک آداپتور سروری OpenAI-compatible دارد. برای استفاده از API رسمی OpenAI، تنظیمات زیر را فقط در **Supabase Edge Function Secrets** مربوط به `assistant-jobs-worker` قرار بده؛ کلید نباید وارد GitHub، مرورگر یا APK شود.

## تنظیمات

در Supabase Dashboard → Edge Functions → Secrets:

- `AI_ASSISTANTS_ENABLED` = `false` تا وقتی کلید، بودجه و تست اتصال تأیید نشده‌اند.
- `AI_MODEL_BASE_URL` = `https://api.openai.com/v1`
- `AI_MODEL_API_KEY` = کلید پروژه OpenAI API
- `AI_MODEL_NAME` = شناسه مدلی که در API project فعال است و از Chat Completions پشتیبانی می‌کند.

آداپتور فعلی درخواست‌ها را از مسیر `/chat/completions` می‌فرستد؛ بنابراین قبل از فعال‌سازی باید مدل انتخابی این endpoint را پشتیبانی کند. رمز حساب ChatGPT یا کوکی ورود لازم نیست.

## ساخت کلید

1. در [OpenAI API Keys](https://platform.openai.com/api-keys) وارد API Platform شو.
2. برای این اپلیکیشن یک Project API key جدا بساز.
3. کلید را فقط همان لحظه ایجاد در محل امن خودت ذخیره کن؛ آن را در چت یا GitHub ننویس.
4. در [API Billing](https://platform.openai.com/settings/organization/billing/overview) وضعیت اعتبار و پرداخت را بررسی کن. صورتحساب API از اشتراک ChatGPT جداست.
5. برای کنترل هزینه، در تنظیمات Project/API key سقف مصرف ماهانه و هشدار هزینه تعیین کن. Auto-recharge را فعال نکن مگر اینکه آگاهانه بخواهی.

## تست و فعال‌سازی

- ابتدا کلید و مدل را در Supabase Secrets ذخیره کن، اما `AI_ASSISTANTS_ENABLED` را `false` نگه دار.
- پس از تعیین سقف هزینه و تأیید صریح بودجه، می‌توان `AI_ASSISTANTS_ENABLED=true` کرد.
- تست واقعی اتصال یک درخواست خارجی و احتمالاً مصرف‌کننده اعتبار است؛ بدون تأیید بودجه اجرا نشود.
- worker diagnostics با `action=diagnostics` و `testProvider=true` فقط وضعیت پیکربندی و نتیجه اتصال را گزارش می‌کند و خودِ این تست یک درخواست واقعی به مدل می‌فرستد.

## محدودیت‌های رضایت و حریم خصوصی

حتی پس از فعال‌سازی کلید، پردازش خارجی فقط وقتی انجام می‌شود که پنج رضایت ذخیره‌شده دستیارها و رضایت همان job هر دو برقرار باشند. داده‌های حساس هویتی، پاسپورت، اقامت، KYC، کیف پول، شناسه حساب و جزئیات دقیق پرداخت از ورودی مدل حذف می‌شوند. خروجی مدل صرفاً پیشنهاد است و هیچ فرصت، KYC، حق تجاری، تحویل یا درآمدی را تأیید نمی‌کند.

این اتصال، ChatGPT Plus/اشتراک چت را به اپ وصل نمی‌کند؛ اپ از **OpenAI API** استفاده می‌کند و هزینه آن جداگانه محاسبه می‌شود.
