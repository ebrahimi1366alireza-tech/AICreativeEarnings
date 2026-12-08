import test from "node:test";
import assert from "node:assert/strict";
import { inferOpportunityStream, OPPORTUNITY_SEARCH_TAGS } from "../lib/opportunity-streams.mjs";

test("classifies requested income streams in English", () => {
  const examples = [
    ["Short-form video editor", "ویدئو"],
    ["Product photography and graphic design", "عکس و طراحی"],
    ["modelXare sticker design", "عکس و طراحی"],
    ["Avatar design for a product brand", "عکس و طراحی"],
    ["Technical article writing", "نوشتن و مقاله"],
    ["Write an Article on Fundraising Opportunities", "نوشتن و مقاله"],
    ["AI music production and soundtrack", "تولید آهنگ با هوش مصنوعی"],
    ["Paid music voting panel", "رأی‌گیری و داوری موسیقی"],
    ["Paid survey and market research study", "نظرسنجی و تحقیقات بازار"],
    ["Website usability testing microtask", "میکروتسک و ارزیابی وب"],
    ["Get paid to watch ads and videos", "تبلیغات، تماشای ویدئو و گوش دادن به موسیقی"],
    ["Paid to listen to music rewards", "تبلیغات، تماشای ویدئو و گوش دادن به موسیقی"],
    ["PTC ads and paid to click", "تبلیغات، تماشای ویدئو و گوش دادن به موسیقی"],
    ["Follow Instagram and join Telegram community task", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["Discord community engagement and ambassador program", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["Paid social media promotion marketing bounty", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["Remote customer support specialist", "دورکاری عمومی"],
    ["Virtual assistant and data entry", "دورکاری عمومی"],
    ["QA tester for a web product", "دورکاری عمومی"],
    ["Web3 security researcher for a crypto bug bounty", "امنیت سایبری و باگ‌بانتی"],
    ["Smart contract audit and DeFi vulnerability disclosure", "امنیت سایبری و باگ‌بانتی"]
  ];
  for (const [brief, expected] of examples) assert.equal(inferOpportunityStream(brief), expected);
});

test("classifies Persian listings across the seven income streams", () => {
  const examples = [
    ["سفارش تدوین ویدئو و ساخت کلیپ تبلیغاتی", "ویدئو"],
    ["طراحی گرافیک و بنر برای محصول", "عکس و طراحی"],
    ["نگارش مقاله و تولید محتوا", "نوشتن و مقاله"],
    ["ساخت آهنگ و تولید موسیقی", "تولید آهنگ با هوش مصنوعی"],
    ["داوری موسیقی و امتیازدهی آهنگ", "رأی‌گیری و داوری موسیقی"],
    ["شرکت در نظرسنجی پولی و تحقیقات بازار", "نظرسنجی و تحقیقات بازار"],
    ["تست وب‌سایت و برچسب‌گذاری داده", "میکروتسک و ارزیابی وب"],
    ["تماشای تبلیغات و گوش دادن به موسیقی با درآمد", "تبلیغات، تماشای ویدئو و گوش دادن به موسیقی"],
    ["عضویت در تلگرام و کمپین سفیر برند", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["باگ‌بانتی و ممیزی قرارداد هوشمند", "امنیت سایبری و باگ‌بانتی"]
  ];
  for (const [brief, expected] of examples) assert.equal(inferOpportunityStream(brief), expected);
});

test("returns null for unrelated tasks", () => {
  assert.equal(inferOpportunityStream("Install this mobile game"), null);
  assert.equal(inferOpportunityStream("نصب اجباری بازی موبایل"), null);
  assert.equal(inferOpportunityStream("Mobile game installer"), null);
});

test("includes discovery keywords for the newly added streams", () => {
  for (const tag of ["paid surveys", "music evaluation", "website testing", "paid to watch ads", "paid to listen to music", "social media tasks", "ambassador program", "crypto bug bounty", "smart contract audit", "تدوین ویدئو", "نظرسنجی پولی", "تماشای تبلیغات"]) {
    assert.ok(OPPORTUNITY_SEARCH_TAGS.includes(tag));
  }
});


test("classifies image/media evaluation and browser game testing separately from production", () => {
  const examples = [
    ["Rate images and label photos", "ارزیابی عکس و رسانه"],
    ["Image evaluation task", "ارزیابی عکس و رسانه"],
    ["تست بازی مرورگری و گزارش باگ", "بازی و تست بازی مرورگری"]
  ];
  for (const [brief, expected] of examples) assert.equal(inferOpportunityStream(brief), expected);
});

test("classifies individual social micro-actions requested by the owner", () => {
  const examples = [
    ["Paid like Instagram post", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["Comment on a YouTube post for a reward", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["Subscribe to a channel and join Telegram", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["Follow Instagram account", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["Repost and share a community announcement", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["لایک و کامنت در شبکه اجتماعی", "وظایف شبکه‌های اجتماعی و کامیونیتی"],
    ["سابسکرایب کانال و عضویت در دیسکورد", "وظایف شبکه‌های اجتماعی و کامیونیتی"]
  ];
  for (const [brief, expected] of examples) assert.equal(inferOpportunityStream(brief), expected);
});


test("excludes software development, sales outreach, legal filings, and licensed engineering from the creative feed", () => {
  for (const brief of [
    "Restaurant Ordering Platform Development",
    "Build AI-Powered CRM SaaS Platform",
    "Update Wordpress Site",
    "Marketplace Seller Outreach Assistant",
    "Client Outreach Chat Support",
    "Submit Virginia FOIA Request",
    "Kentucky Licensed Civil Engineer Needed"
  ]) {
    assert.equal(inferOpportunityStream(brief), null, brief);
  }
  assert.equal(inferOpportunityStream("3D Halloween Video Loop"), "ویدئو");
  assert.equal(inferOpportunityStream("Graphic Designer – Lived Experience Storytelling Guide"), "عکس و طراحی");
});
