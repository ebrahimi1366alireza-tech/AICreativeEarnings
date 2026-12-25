import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeListingUrl,
  isQueueableDiscoveryItem,
  selectNewDiscoveryItems,
  selectWorkspaceBacklogItems,
  buildDiscoveredOpportunityJob
} from "../supabase/functions/assistant-jobs-worker/discovery-scheduler.mjs";

const valid = {
  title: "Short video editing bounty",
  url: "https://example.com/jobs/123#details",
  source: "Example marketplace",
  stream: "video",
  sourceType: "freelance",
  description: "Edit short clips for a client",
  salary: "50 USDC"
};

test("normalizes only public HTTPS listing URLs", () => {
  assert.equal(normalizeListingUrl(valid.url), "https://example.com/jobs/123");
  assert.equal(normalizeListingUrl("http://example.com/job"), null);
  assert.equal(normalizeListingUrl("https://user:pass@example.com/job"), null);
  assert.equal(normalizeListingUrl("https://localhost/job"), null);
});

test("queues only creative freelance and public request listings", () => {
  assert.equal(isQueueableDiscoveryItem(valid), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, sourceType: "employment" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, url: "javascript:alert(1)" }), false);
});

test("deduplicates by canonical listing URL and respects the per-tick cap", () => {
  const existing = [{ sourceUrl: "https://example.com/jobs/123" }];
  const selected = selectNewDiscoveryItems(
    [valid, { ...valid, url: "https://example.com/jobs/456" }, { ...valid, url: "https://example.com/jobs/789" }],
    existing,
    1
  );
  assert.equal(selected.length, 1);
  assert.equal(selected[0].normalizedUrl, "https://example.com/jobs/456");
});

test("scheduled opportunity payload does not imply external model consent", () => {
  const job = buildDiscoveredOpportunityJob(valid, "123e4567-e89b-42d3-a456-426614174000");
  assert.equal(job.payload.taskType, "opportunity");
  assert.equal(job.payload.discoverySource, "scheduled");
  assert.equal(job.payload.allowExternalProcessing, false);
  assert.equal(job.payload.countryCheck, "هنوز بررسی نشده");
  assert.equal(job.payload.citizenshipAcceptance, "هنوز بررسی نشده");
  assert.equal(job.payload.deposit, "نامشخص");
  assert.equal(job.payload.currency, "USDC");
  assert.equal(job.payload.expectedAmount, "50");
  assert.equal(job.payload.sourceUrl, "https://example.com/jobs/123");
});


test("rejects harmful or out-of-scope creative listings before they enter the queue", () => {
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Crypto scam-victim lead generation — paid per lead" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Design a physical progress-tracking board" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Chalet-Style Weekend Home Design with steel H beam foundation" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Structural engineering load calculations for a steel foundation" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Verified faucet and allowlist quest checklist" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Draft posts promoting a token project" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Write a short fictional vignette", stream: "نوشتن و مقاله" }), true);
});


test("holds unverified Tempo payouts and public-posting tasks out of the queue", () => {
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Paid task for OUSD on Tempo" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, description: "Publish a campaign video on TikTok" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Write a short creative vignette", stream: "نوشتن و مقاله" }), true);
});


test("queues only relevant creative and microtask streams, not general employment or public-publishing tasks", () => {
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "دورکاری عمومی" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "امنیت سایبری و باگ‌بانتی" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, actionNote: "This task requires public posting on Medium." }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Analyse a token and publish your findings" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "نوشتن و مقاله" }), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "نظرسنجی و تحقیقات بازار" }), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "عکس و طراحی" }), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "میکروتسک و ارزیابی وب" }), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "تولید آهنگ با هوش مصنوعی" }), true);
});


test("backfills only individual Taskmarket creative listings from saved workspace data", () => {
  const saved = [
    {
      title: "Design a mascot logo",
      proofUrl: "https://taskmarket.dev/tasks/0xabc",
      platform: "Taskmarket · API عمومی فقط‌خواندنی",
      stream: "عکس و طراحی",
      payout: "USDC Base",
      fee: "0",
      deposit: "none",
      kyc: "unknown",
      triageReason: "Country and payout evidence still needs review"
    },
    {
      title: "Design a mascot logo duplicate",
      proofUrl: "https://taskmarket.dev/tasks/0xabc#duplicate",
      platform: "Taskmarket · API عمومی فقط‌خواندنی",
      stream: "عکس و طراحی"
    },
    {
      title: "Apparel Designer",
      proofUrl: "https://jobicy.com/jobs/165262-apparel-designer",
      platform: "Jobicy · فید عمومی مشاغل دورکار",
      stream: "عکس و طراحی"
    },
    {
      title: "Paid task for OUSD on Tempo",
      proofUrl: "https://taskmarket.dev/tasks/0xdef",
      platform: "Taskmarket · API عمومی فقط‌خواندنی",
      stream: "میکروتسک و ارزیابی وب"
    },
    {
      title: "One-question survey",
      proofUrl: "https://taskmarket.dev/tasks/0xghi",
      platform: "Taskmarket · API عمومی فقط‌خواندنی",
      stream: "نظرسنجی و تحقیقات بازار"
    },
    {
      title: "Category landing page",
      proofUrl: "https://laborx.com/vacancies/crypto",
      platform: "LaborX",
      stream: "عکس و طراحی"
    }
  ];

  const selected = selectWorkspaceBacklogItems(saved);
  assert.equal(selected.length, 2);
  assert.equal(selected[0].sourceType, "request");
  assert.equal(selected[0].source, "Taskmarket");
  assert.equal(selected[0].url, "https://taskmarket.dev/tasks/0xabc");
  assert.ok(selected.some(item => item.url === "https://taskmarket.dev/tasks/0xghi" && item.stream === "نظرسنجی و تحقیقات بازار"));
  assert.match(selected[0].paymentNote, /USDC Base/);
  assert.match(selected[0].description, /Country and payout evidence still needs review/);

  const alreadyReviewed = selectNewDiscoveryItems(
    selected,
    [{ sourceUrl: "https://taskmarket.dev/tasks/0xabc" }],
    1
  );
  assert.equal(alreadyReviewed.length, 1);
  assert.equal(alreadyReviewed[0].stream, "نظرسنجی و تحقیقات بازار");
});

test("keeps workspace backlog personal eligibility and payment unknown in the generated assistant payload", () => {
  const [item] = selectWorkspaceBacklogItems([{
    title: "Create a small illustration",
    proofUrl: "https://taskmarket.dev/tasks/0xillustration",
    platform: "Taskmarket · API عمومی فقط‌خواندنی",
    stream: "عکس و طراحی",
    payout: "USDC Base",
    citizenshipAcceptance: "هنوز بررسی نشده"
  }]);
  const job = buildDiscoveredOpportunityJob(item, "123e4567-e89b-42d3-a456-426614174000");
  assert.equal(job.payload.allowExternalProcessing, false);
  assert.equal(job.payload.countryCheck, "هنوز بررسی نشده");
  assert.equal(job.payload.citizenshipAcceptance, "هنوز بررسی نشده");
  assert.equal(job.payload.deposit, "نامشخص");
  assert.match(job.payload.message, /USDC Base/);
});


test("backfills only curated viral.app UGC briefs with a reviewed status and USDC payout evidence", () => {
  const saved = [
    {
      title: "Canvas UGC creator for an AI video editor",
      proofUrl: "https://viral.app/creators/ugc-jobs/job/ai-video-editor-canvas-ugc-1jy1op",
      platform: "viral.app · Creator marketplace",
      stream: "ویدئوی کوتاه UGC",
      triageStatus: "review_required",
      payoutType: "crypto",
      paymentAsset: "USDC (Base)",
      pay: "USD 700/month plus conditional bonuses",
      network: "Base",
      deposit: "Free application; no mandatory deposit",
      kyc: "Identity check may be required at payout",
      missingEvidence: ["Armenia payout availability", "Iranian passport KYC"]
    },
    {
      title: "Generic creator category",
      proofUrl: "https://viral.app/creators/ugc-jobs",
      platform: "viral.app · Creator marketplace",
      stream: "ویدئو",
      triageStatus: "review_required",
      payoutType: "crypto",
      paymentAsset: "USDC"
    },
    {
      title: "Blocked creator listing",
      proofUrl: "https://viral.app/creators/ugc-jobs/job/blocked-brief-123",
      platform: "viral.app · Creator marketplace",
      stream: "ویدئو",
      triageStatus: "ineligible",
      payoutType: "crypto",
      paymentAsset: "USDC"
    },
    {
      title: "Unverified fiat creator listing",
      proofUrl: "https://viral.app/creators/ugc-jobs/job/fiat-brief-123",
      platform: "viral.app · Creator marketplace",
      stream: "ویدئو",
      triageStatus: "review_required",
      payoutType: "fiat",
      paymentAsset: "USD"
    }
  ];

  const selected = selectWorkspaceBacklogItems(saved);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].source, "viral.app");
  assert.equal(selected[0].sourceType, "freelance");
  assert.equal(selected[0].stream, "ویدئو");
  assert.equal(selected[0].url, "https://viral.app/creators/ugc-jobs/job/ai-video-editor-canvas-ugc-1jy1op");
  assert.match(selected[0].paymentNote, /USDC/);
  assert.match(selected[0].actionNote, /Armenia payout availability/);

  const job = buildDiscoveredOpportunityJob(selected[0], "123e4567-e89b-42d3-a456-426614174000");
  assert.equal(job.payload.allowExternalProcessing, false);
  assert.equal(job.payload.countryCheck, "هنوز بررسی نشده");
  assert.equal(job.payload.citizenshipAcceptance, "هنوز بررسی نشده");
});


test("never queues a viral.app brief with a mandatory deposit or paid unlock", () => {
  const [item] = selectWorkspaceBacklogItems([{
    title: "UGC creator brief requiring a deposit",
    proofUrl: "https://viral.app/creators/ugc-jobs/job/deposit-required-brief",
    platform: "viral.app · Creator marketplace",
    stream: "ویدئو",
    triageStatus: "review_required",
    payoutType: "crypto",
    paymentAsset: "USDC (Base)",
    deposit: "Deposit required before claiming"
  }]);
  assert.equal(item, undefined);
});


test("accepts the exact saved viral.app UGC workspace record without relaxing country or KYC checks", () => {
  const selected = selectWorkspaceBacklogItems([{
    title: "Canvas UGC creator for an AI video editor",
    platform: "viral.app · Creator marketplace",
    proofUrl: "https://viral.app/creators/ugc-jobs/job/ai-video-editor-canvas-ugc-1jy1op",
    stream: "ویدئوی کوتاه و تولید محتوای UGC برای اپلیکیشن هوش مصنوعی",
    pay: "USD 700/month advertised base + conditional bonus up to USD 1,000/video; 7+ videos/week",
    payoutType: "crypto",
    payoutProvider: "Talentir",
    network: "Base",
    paymentAsset: "USDC (listed payout option; country availability unverified)",
    deposit: "Free application; no mandatory deposit or paid unlock stated",
    triageStatus: "review_required",
    triageReason: "آگهی عمومی Worldwide و هر زبان را می‌پذیرد و درخواست رایگان است؛ اما ۷ ویدئو یا بیشتر در هفته می‌خواهد و پاداش‌های بالا تضمینی نیستند. پذیرش کشور محل زندگی، پاسپورت ایرانی، KYC و امکان برداشت USDC برای این حساب هنوز تأیید نشده است.",
    missingEvidence: ["Armenia country onboarding confirmation", "Iranian passport / Talentir KYC acceptance", "USDC Base payout availability for Armenia profile"]
  }]);

  assert.equal(selected.length, 1);
  assert.equal(selected[0].source, "viral.app");
  assert.equal(selected[0].url, "https://viral.app/creators/ugc-jobs/job/ai-video-editor-canvas-ugc-1jy1op");
  const job = buildDiscoveredOpportunityJob(selected[0], "123e4567-e89b-42d3-a456-426614174000");
  assert.equal(job.payload.countryCheck, "هنوز بررسی نشده");
  assert.equal(job.payload.citizenshipAcceptance, "هنوز بررسی نشده");
  assert.match(job.payload.message, /Armenia country onboarding confirmation/);
});


test("excludes unsupported OUSD and Tempo rewards even when the token appears only in salary or message fields", () => {
  const base = {
    title: "One-question agent survey",
    url: "https://taskmarket.dev/tasks/0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    source: "Taskmarket",
    stream: "میکروتسک و ارزیابی وب",
    sourceType: "request",
    description: "Short survey task",
    paymentNote: "Payment details pending"
  };

  assert.equal(isQueueableDiscoveryItem({ ...base, salary: "0.25 OUSD reward" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...base, message: "Budget: 0.25 OUSD" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...base, specifications: "Payout on Tempo" }), false);
});


test("routes every requested paid-work category into the five-assistant queue", () => {
  const categories = [
    "نوشتن و مقاله",
    "نظرسنجی و تحقیقات بازار",
    "ارزیابی عکس و رسانه",
    "رأی‌گیری و داوری موسیقی",
    "تبلیغات، تماشای ویدئو و گوش دادن به موسیقی",
    "وظایف شبکه‌های اجتماعی و کامیونیتی",
    "بازی و تست بازی مرورگری",
    "میکروتسک و ارزیابی وب"
  ];
  for (const [index, stream] of categories.entries()) {
    const selected = selectNewDiscoveryItems([{
      ...valid,
      title: `Paid ${stream} task`,
      url: `https://example.com/tasks/${index}`,
      stream,
      sourceType: "task",
      description: "A genuine paid task with a public listing."
    }], [], 10);
    assert.equal(selected.length, 1, `category should route: ${stream}`);
    const job = buildDiscoveredOpportunityJob(selected[0], "123e4567-e89b-42d3-a456-426614174000");
    assert.equal(job.payload.taskCategory, stream);
    assert.equal(job.payload.executionPolicy, stream === "وظایف شبکه‌های اجتماعی و کامیونیتی" ? "human_action_only" : "analysis_only_until_owner_approval");
  }
});

test("does not auto-execute social actions and continues blocking fake engagement", () => {
  const social = { ...valid, title: "Paid task: follow Instagram and join Telegram", stream: "وظایف شبکه‌های اجتماعی و کامیونیتی", sourceType: "task" };
  assert.equal(isQueueableDiscoveryItem(social), true);
  const job = buildDiscoveredOpportunityJob(social, "123e4567-e89b-42d3-a456-426614174000");
  assert.equal(job.payload.executionPolicy, "human_action_only");
  assert.equal(isQueueableDiscoveryItem({ ...social, title: "Paid comment on a public Instagram post", description: "One genuine comment on a public post." }), true);
  assert.equal(isQueueableDiscoveryItem({ ...social, description: "Fake engagement and artificial engagement required" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...social, description: "Publish a campaign video on TikTok" }), false);
});

test("does not guess a currency or amount from ranges and conditional compensation", () => {
  const ranged = buildDiscoveredOpportunityJob({ ...valid, salary: "USD 700/month plus conditional bonuses" }, "123e4567-e89b-42d3-a456-426614174001");
  assert.equal(ranged.payload.currency, "");
  assert.equal(ranged.payload.expectedAmount, "");
  const mismatched = buildDiscoveredOpportunityJob({ ...valid, salary: "USD 50 USDC" }, "123e4567-e89b-42d3-a456-426614174002");
  assert.equal(mismatched.payload.currency, "");
  assert.equal(mismatched.payload.expectedAmount, "");
});
