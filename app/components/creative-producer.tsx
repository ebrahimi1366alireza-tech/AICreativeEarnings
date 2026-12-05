"use client";

import { useState } from "react";
import { buildCreativeProductionPlan } from "../../lib/creative-producer.mjs";

export default function CreativeProducer() {
  const [contentType, setContentType] = useState("image");
  const [platform, setPlatform] = useState("");
  const [product, setProduct] = useState("");
  const [audience, setAudience] = useState("");
  const [message, setMessage] = useState("");
  const [specifications, setSpecifications] = useState("");
  const [existingAssets, setExistingAssets] = useState("");
  const [rights, setRights] = useState("unknown");
  const [budget, setBudget] = useState("0");
  const [plan, setPlan] = useState<ReturnType<typeof buildCreativeProductionPlan> | null>(null);
  const [externalConsent, setExternalConsent] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiDraft, setAiDraft] = useState("");
  const [aiError, setAiError] = useState("");

  function createPlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPlan(buildCreativeProductionPlan({ contentType, platform, product, audience, message, specifications, existingAssets, rights, budget }));
    setAiDraft("");
    setAiError("");
  }

  async function createAiDraft() {
    if (!externalConsent) {
      setAiError("برای ارسال بریف به سرویس هوش مصنوعی، رضایت صریح همین درخواست لازم است.");
      return;
    }
    if (!product.trim() || (!message.trim() && !specifications.trim())) {
      setAiError("ابتدا محصول یا خدمت و شرح سفارش را کامل کن.");
      return;
    }
    setAiBusy(true);
    setAiError("");
    setAiDraft("");
    try {
      const response = await fetch("/api/assistants/advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowExternalProcessing: true,
          brief: {
            title: product.trim(),
            contentType,
            platform,
            product,
            audience,
            message,
            specifications
          }
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true || typeof data.advice !== "string") {
        throw new Error(data.error || "ساخت پیش‌نویس هوشمند انجام نشد.");
      }
      setAiDraft(data.advice);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "ارتباط با دستیار برقرار نشد.");
    } finally {
      setAiBusy(false);
    }
  }

  function downloadProductionPack() {
    if (!aiDraft) return;
    const typeLabel = typeNames[contentType] || contentType;
    const pack = [
      "# بسته تولید محتوای خلاق",
      "",
      "## مشخصات سفارش",
      `- نوع محتوا: ${typeLabel}`,
      `- پلتفرم: ${platform || "تعیین نشده"}`,
      `- محصول یا خدمت: ${product || "تعیین نشده"}`,
      `- مخاطب هدف: ${audience || "تعیین نشده"}`,
      `- پیام اصلی: ${message || "تعیین نشده"}`,
      `- مشخصات فنی: ${specifications || "تعیین نشده"}`,
      `- دارایی‌های موجود: ${existingAssets || "تعیین نشده"}`,
      `- وضعیت حقوق دارایی‌ها: ${rights}`,
      `- سقف بودجه ابزار: ${budget || "0"}`,
      "",
      "## پیش‌نویس دستیار هوش مصنوعی",
      "",
      aiDraft,
      "",
      "## کنترل پیش از تولید و تحویل",
      "- هزینه و سهمیه ابزار تولید بررسی و در صورت نیاز جداگانه تأیید شود.",
      "- مالکیت و مجوز تجاری همه دارایی‌ها بررسی شود.",
      "- ابعاد، مدت، فرمت و محدودیت پلتفرم کنترل شود.",
      "- فایل نهایی بازبینی انسانی شود.",
      "",
      "> این بسته شامل بریف و متن پیشنهادی است؛ فایل رسانه‌ای تولید یا ارسال نشده است."
    ].join("\n");
    const blob = new Blob([pack], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "creative-production-pack.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const typeNames: Record<string, string> = { image: "تصویر و طراحی", video: "ویدئو", audio: "صوت و موسیقی", text: "متن و کپی‌رایتینگ" };
  return (
    <section className="panel creative-producer">
      <div className="panel-head"><div><span className="eyebrow">CREATIVE PRODUCER · FREE-FIRST WORKFLOW</span><h2>دستیار تولید محتوا</h2></div><span className="free-tag">برنامه‌ریزی رایگان · تولید با تأیید</span></div>
      <p className="hub-intro">بریف را یک‌بار وارد کن. برنامه اجرایی و چک‌لیست کیفیت داخل برنامه ساخته می‌شود؛ سپس می‌توانی با رضایت جداگانه، نسخه تخصصی‌تر شامل ایده، سناریو، متن و دستورهای تولید را از مدل هوش مصنوعی بگیری.</p>
      <form className="opportunity-form" onSubmit={createPlan}>
        <select value={contentType} onChange={e => setContentType(e.target.value)} aria-label="نوع محتوا"><option value="image">تصویر و طراحی</option><option value="video">ویدئو</option><option value="audio">صوت و موسیقی</option><option value="text">متن و کپی‌رایتینگ</option></select>
        <input required value={platform} onChange={e => setPlatform(e.target.value)} placeholder="پلتفرم مقصد، مثلاً Instagram یا YouTube" aria-label="پلتفرم مقصد"/>
        <input required value={product} onChange={e => setProduct(e.target.value)} placeholder="محصول یا خدمت" aria-label="محصول یا خدمت"/>
        <input required value={audience} onChange={e => setAudience(e.target.value)} placeholder="مخاطب هدف" aria-label="مخاطب هدف"/>
        <textarea required rows={3} value={message} onChange={e => setMessage(e.target.value)} placeholder="شرح سفارش، پیام اصلی و هدف محتوا" aria-label="پیام اصلی"/>
        <textarea rows={2} value={specifications} onChange={e => setSpecifications(e.target.value)} placeholder="ابعاد، مدت، زبان، فرمت و محدودیت‌ها" aria-label="مشخصات محتوا"/>
        <textarea rows={2} value={existingAssets} onChange={e => setExistingAssets(e.target.value)} placeholder="دارایی‌های موجود: لوگو، عکس محصول، متن، موسیقی و ..." aria-label="دارایی‌های موجود"/>
        <select value={rights} onChange={e => setRights(e.target.value)} aria-label="وضعیت حقوق دارایی‌ها"><option value="unknown">حقوق و مجوز نامشخص</option><option value="owned">دارایی متعلق به سفارش‌دهنده است</option><option value="licensed">دارای مجوز معتبر</option><option value="client_supplied">توسط مشتری ارائه شده، مجوز باید تأیید شود</option></select>
        <input value={budget} onChange={e => setBudget(e.target.value)} placeholder="سقف بودجه ابزار، صفر یعنی بدون هزینه" aria-label="بودجه ابزار"/>
        <button type="submit">ساخت برنامه تولید</button>
      </form>
      {plan && <div className="discovery-assessment" role="status">
        <strong>{plan.summary}</strong>
        <p>نوع خروجی: {typeNames[plan.contentType] || "نامشخص"} · بودجه: {plan.budget} · {plan.budgetApprovalRequired ? "هزینه نیازمند تأیید صریح کاربر است" : "برنامه با فرض بودجه صفر تنظیم شده است"}</p>
        <p>{plan.toolPolicy}</p><p>{plan.rightsWarning}</p>
        {plan.missing.length > 0 && <p>اطلاعات ناقص: {plan.missing.join("، ")}</p>}
        <strong>مراحل تولید</strong><ol>{plan.stages.map(item => <li key={item}>{item}</li>)}</ol>
        <strong>چک‌لیست کیفیت و تحویل</strong><ul>{plan.quality.map(item => <li key={item}>{item}</li>)}</ul>
        <small>مشخصات ثبت‌شده: {specifications || "هنوز تعیین نشده"} · دارایی‌های موجود: {existingAssets || "هنوز تعیین نشده"}</small>
      </div>}
      <div className="discovery-assessment" style={{ marginTop: 14 }}>
        <strong>تولید پیش‌نویس تخصصی با دستیار هوش مصنوعی</strong>
        <p>این مرحله بریف متنی بالا را به سرویس مدل متصل‌شده می‌فرستد و می‌تواند از سهمیه آن استفاده کند. هیچ تصویر، ویدئو یا فایل نهایی در این مرحله ساخته نمی‌شود و هیچ هزینه‌ای برای ابزارهای تولید رسانه مجاز نیست.</p>
        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "12px 0" }}>
          <input type="checkbox" checked={externalConsent} onChange={e => setExternalConsent(e.target.checked)} disabled={aiBusy} style={{ width: 22, height: 22, minWidth: 22 }} />
          <span>رضایت می‌دهم فقط بریف همین سفارش برای دریافت پیشنهاد تولید محتوا به سرویس مدل خارجی ارسال شود.</span>
        </label>
        <button type="button" onClick={createAiDraft} disabled={aiBusy || !externalConsent || !product.trim() || (!message.trim() && !specifications.trim())}>
          {aiBusy ? "در حال ساخت پیش‌نویس..." : "ساخت ایده، سناریو و دستور تولید"}
        </button>
        {aiError && <p role="alert">{aiError}</p>}
        {aiDraft && <div style={{ whiteSpace: "pre-wrap", marginTop: 14 }}><strong>پیش‌نویس پیشنهادی دستیار</strong><p>{aiDraft}</p><button type="button" onClick={downloadProductionPack}>دریافت بسته تولید به‌صورت فایل Markdown</button></div>}
      </div>
    </section>
  );
}
