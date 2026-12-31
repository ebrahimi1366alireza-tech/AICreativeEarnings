"use client";

import { useEffect, useState } from "react";
import { buildCreativeProductionPlan } from "../../lib/creative-producer.mjs";
import CreativeMediaGeneration from "./creative-media-generation";
import LocalCreativeEngine from "./local-creative-engine";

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
  const [draftOrderId, setDraftOrderId] = useState("");
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [assetType, setAssetType] = useState("final");
  const [assetUploadBusy, setAssetUploadBusy] = useState(false);
  const [assetUploadError, setAssetUploadError] = useState("");
  const [uploadedAssets, setUploadedAssets] = useState<Array<{ id: string; file_name: string; mime_type: string; file_size_bytes: number; signedUrl: string | null; sha256: string | null }>>([]);
  const [recentOrders, setRecentOrders] = useState<Array<{ id: string; title: string; brief: string; content_type: string; status: string; created_at: string }>>([]);
  const [ordersLoadError, setOrdersLoadError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/production-orders", { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "خواندن سفارش‌های قبلی انجام نشد.");
        if (active) setRecentOrders(Array.isArray(data.orders) ? data.orders : []);
      })
      .catch(error => {
        if (active && error instanceof Error && !error.message.includes("ابتدا وارد حساب شو")) setOrdersLoadError(error.message);
      });
    return () => { active = false; };
  }, []);

  async function resumeProductionOrder(orderId: string) {
    setOrderError("");
    setAssetUploadError("");
    try {
      const response = await fetch(`/api/production-orders/${orderId}/assets`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) throw new Error(data.error || "بازیابی فایل‌های سفارش انجام نشد.");
      setDraftOrderId(orderId);
      setUploadedAssets(Array.isArray(data.assets) ? data.assets : []);
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : "بازیابی سفارش انجام نشد.");
    }
  }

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

  async function createProductionOrder() {
    if (!plan?.ready || !product.trim() || !message.trim()) {
      setOrderError("ابتدا بریف کامل و برنامه تولید را آماده کن.");
      return;
    }
    setOrderBusy(true);
    setOrderError("");
    try {
      const response = await fetch("/api/production-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: product.trim(),
          brief: [message.trim(), specifications.trim()].filter(Boolean).join("\n\n"),
          contentType: contentType === "image" ? "image" : contentType === "video" ? "video" : "other"
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true || !data.order?.id) throw new Error(data.error || "ساخت سفارش انجام نشد.");
      setDraftOrderId(data.order.id);
      setRecentOrders(current => [data.order, ...current.filter(order => order.id !== data.order.id)]);
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : "ساخت سفارش انجام نشد.");
    } finally {
      setOrderBusy(false);
    }
  }

  async function uploadDeliverables(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    if (!draftOrderId) {
      setAssetUploadError("ابتدا یک سفارش پیش‌نویس بساز.");
      event.target.value = "";
      return;
    }
    setAssetUploadBusy(true);
    setAssetUploadError("");
    try {
      for (const file of files) {
        const form = new FormData();
        form.set("file", file);
        form.set("assetType", assetType);
        const response = await fetch(`/api/production-orders/${draftOrderId}/assets`, { method: "POST", body: form });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok !== true || !data.asset?.id) {
          throw new Error(data.error || `بارگذاری فایل ${file.name} ناموفق بود.`);
        }
        setUploadedAssets(current => [...current, { ...data.asset, sha256: data.asset.sha256 || null }]);
      }
    } catch (error) {
      setAssetUploadError(error instanceof Error ? error.message : "بارگذاری فایل انجام نشد.");
    } finally {
      setAssetUploadBusy(false);
      event.target.value = "";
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
      <div className="discovery-assessment" style={{ marginTop: 14 }}>
        <strong>سفارش‌های ذخیره‌شده</strong>
        {ordersLoadError && <p role="alert">{ordersLoadError}</p>}
        {recentOrders.length > 0 ? <ul>{recentOrders.map(order => <li key={order.id}>
          <span>{order.title} · {order.status} · {new Date(order.created_at).toLocaleDateString("fa-IR")}</span>
          <button type="button" onClick={() => resumeProductionOrder(order.id)}>بازکردن سفارش و فایل‌ها</button>
        </li>)}</ul> : <small>اگر وارد حساب شده باشی، سفارش‌های قبلی اینجا نمایش داده می‌شوند.</small>}
        <strong>ثبت سفارش و نگهداری فایل واقعی</strong>
        <p>پس از آماده‌شدن بریف، یک سفارش پیش‌نویس خصوصی بساز و فایل خروجی تولیدشده را در فضای امن همان سفارش بارگذاری کن. این بخش فایل را واقعاً ذخیره و نوع آن را از روی امضای باینری بررسی می‌کند؛ خودش فایل رسانه‌ای تولید نمی‌کند.</p>
        <button type="button" onClick={createProductionOrder} disabled={!plan?.ready || orderBusy || Boolean(draftOrderId)}>
          {orderBusy ? "در حال ساخت سفارش..." : draftOrderId ? "سفارش پیش‌نویس ساخته شد" : "ساخت سفارش برای فایل‌های خروجی"}
        </button>
        {orderError && <p role="alert">{orderError}</p>}
        {draftOrderId && <p>شناسه سفارش: <code>{draftOrderId}</code></p>}
        {draftOrderId && <>
          <label htmlFor="creative-asset-type">نوع فایل</label>
          <select id="creative-asset-type" value={assetType} onChange={e => setAssetType(e.target.value)}>
            <option value="final">خروجی نهایی</option><option value="draft">پیش‌نویس</option><option value="reference">فایل مرجع</option><option value="thumbnail">تصویر بندانگشتی</option><option value="other">سایر</option>
          </select>
          <label htmlFor="creative-assets-upload">انتخاب فایل‌های عکس، ویدئو، صوت، PDF یا متن (TXT، MD، CSV، JSON؛ متن حداکثر ۱ مگابایت)</label>
          <input id="creative-assets-upload" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/mpeg,audio/wav,audio/ogg,audio/flac,application/pdf,text/plain,text/markdown,text/csv,application/json" onChange={uploadDeliverables} disabled={assetUploadBusy} />
          {assetUploadBusy && <p>در حال بررسی و بارگذاری فایل‌ها...</p>}
          {assetUploadError && <p role="alert">{assetUploadError}</p>}
          {uploadedAssets.length > 0 && <ul>{uploadedAssets.map(asset => <li key={asset.id}>
            {asset.file_name} · {asset.mime_type} · {(asset.file_size_bytes / 1024 / 1024).toFixed(2)} MB · {asset.sha256 ? "SHA-256 ثبت شد" : "هش در دسترس نیست"}
            {asset.signedUrl && <> · <a href={asset.signedUrl} target="_blank" rel="noreferrer">بازکردن فایل خصوصی</a></>}
          </li>)}</ul>}
        </>}
        <small>فایل‌ها خصوصی‌اند. بارگذاری، امضای فایل و مشخصات آن ثبت می‌شود؛ تحلیل محتوای رسانه، تولید AI و تحویل به مشتری در این مرحله انجام نمی‌شود.</small>
      </div>
      {plan && <div className="discovery-assessment" role="status">
        <strong>{plan.summary}</strong>
        <p>نوع خروجی: {typeNames[plan.contentType] || "نامشخص"} · بودجه: {plan.budget} · {plan.budgetApprovalRequired ? "هزینه نیازمند تأیید صریح کاربر است" : "برنامه با فرض بودجه صفر تنظیم شده است"}</p>
        <p>{plan.toolPolicy}</p><p>{plan.budgetWarning}</p><p>{plan.rightsWarning}</p><small>این مرحله فقط برنامه‌ریزی می‌کند؛ نه مدل را فراخوانی می‌کند و نه فایل رسانه‌ای تولید می‌کند.</small>
        {plan.missing.length > 0 && <p>اطلاعات ناقص: {plan.missing.join("، ")}</p>}
        <strong>مراحل تولید</strong><ol>{plan.stages.map(item => <li key={item}>{item}</li>)}</ol>
        <strong>چک‌لیست کیفیت و تحویل</strong><ul>{plan.quality.map(item => <li key={item}>{item}</li>)}</ul>
        <small>مشخصات ثبت‌شده: {specifications || "هنوز تعیین نشده"} · دارایی‌های موجود: {existingAssets || "هنوز تعیین نشده"}</small>
      </div>}
      <LocalCreativeEngine />
      <CreativeMediaGeneration />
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
