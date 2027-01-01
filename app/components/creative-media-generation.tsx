"use client";

/**
 * External image-generation providers are intentionally unavailable in this
 * build. The previous form submitted a fixed non-zero API budget and could
 * invoke a metered provider after a checkbox click. All media work must use
 * the self-hosted Creative Engine until a separately reviewed free/authorized
 * provider is deliberately enabled.
 */
export default function CreativeMediaGeneration() {
  return (
    <section className="discovery-assessment" style={{ marginTop: 16 }} aria-live="polite">
      <strong>تولید تصویر با سرویس خارجی غیرفعال است</strong>
      <p>
        برای جلوگیری از هزینه ناخواسته، این مسیر هیچ درخواست خارجی ارسال نمی‌کند،
        هیچ اعتبار یا سهمیه‌ای مصرف نمی‌کند و هیچ پرداختی انجام نمی‌دهد.
        تولید رسانه فقط از مسیر موتور خودمیزبان و پس از اتصال امن Worker،
        نصب مدل محلی و تأیید کنترل کیفیت قابل استفاده خواهد بود.
      </p>
      <small>
        تا زمان اثبات تولید واقعی و ذخیره خصوصی فایل، این بخش تولید تصویر زنده را ادعا نمی‌کند.
        ویدئو و صدا نیز تا اتصال و آزمون مدل‌های محلی، در وضعیت برنامه‌ریزی باقی می‌مانند.
      </small>
    </section>
  );
}
