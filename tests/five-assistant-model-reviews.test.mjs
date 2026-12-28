import test from "node:test";
import assert from "node:assert/strict";
import { runFiveAssistantReviews } from "../supabase/functions/assistant-jobs-worker/five-assistant-model-reviews.mjs";

const input = {
  allowExternalProcessing: true,
  platform: "LaborX",
  sourceUrl: "https://laborx.com/vacancies",
  payout: "crypto and PayPal",
  deposit: "no forced deposit",
  minimum: "unknown",
  fee: "unknown",
  payoutProvider: "unknown",
  withdrawalRoute: "ARMENIA_ROUTE_PRIVATE_SENTINEL",
  countryCheck: "IRANIAN_PASSPORT_ARMENIA_RESIDENT_PRIVATE_SENTINEL",
  citizenshipAcceptance: "IRANIAN_PASSPORT_PRIVATE_SENTINEL",
  kyc: "PASSPORT_NUMBER_PRIVATE_SENTINEL",
  message: "Create a promotional image for an international retailer.",
  product: "Retail product campaign",
  audience: "International shoppers",
  contentType: "image",
  specifications: "Square PNG",
  existingAssets: "PRIVATE_ASSET_FILENAME_SENTINEL",
  rights: "unknown",
  budget: "0",
  orderId: "PRIVATE_ORDER_ID_SENTINEL",
  clientName: "PRIVATE_CLIENT_NAME_SENTINEL",
  currency: "USDT",
  expectedAmount: "987654.32",
  feeAmount: "123.45",
  walletAddress: "PRIVATE_WALLET_SENTINEL",
  transactionReference: "PRIVATE_TX_SENTINEL"
};

test("all five assistant roles receive separate privacy-filtered model calls", async () => {
  const calls = [];
  const modelClient = {
    enabled: true,
    async complete(request) {
      calls.push(request);
      return { ok: true, content: "تحلیل کمکی آزمایشی", model: "test-model" };
    }
  };
  const result = await runFiveAssistantReviews({
    input,
    production: { stages: ["plan"], productionPrompt: { prompt: "Create a campaign" } },
    quality: { status: "revision_required" },
    delivery: { status: "revision_required" },
    earnings: { status: "pending_payment" },
    opportunity: { missingEvidence: ["country"] },
    modelClient
  });
  assert.equal(result.status, "all_advisories_generated");
  assert.equal(result.externalCalls, 5);
  assert.equal(result.reviews.length, 5);
  assert.equal(calls.length, 5);
  for (const request of calls) {
    assert.match(request.system, /untrusted data/);
    assert.doesNotMatch(request.user, /IRANIAN_PASSPORT|ARMENIA_RESIDENT|ARMENIA_ROUTE|PASSPORT_NUMBER|PRIVATE_ORDER_ID|PRIVATE_CLIENT_NAME|PRIVATE_WALLET|PRIVATE_TX|PRIVATE_ASSET_FILENAME|987654\.32|123\.45/);
  }
  assert.match(calls[1].system, /never invent material grade, capacity, dimensions, insulation, temperature retention/);
  assert.match(calls[2].system, /only authority for product\/service facts/);
  assert.match(calls[2].system, /Never infer typical features from a product category/);
  assert.equal(result.reviews.every(review => review.verified === false), true);
});


test("Creative Producer honors the requested language for standalone text tasks", async () => {
  const calls = [];
  const result = await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      assistantMode: "creative_producer",
      contentType: "text",
      product: "plain paper notebook",
      audience: "general readers",
      message: "Write a short promotional text in English. Only facts: this is a notebook made of paper."
    },
    roleIds: ["creative_production"],
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: "A simple notebook for your notes." };
      }
    }
  });
  assert.equal(result.status, "selected_assistants_completed");
  assert.equal(result.externalCalls, 1);
  assert.equal(calls.length, 1);
  assert.match(calls[0].system, /follow the language explicitly requested in the customer brief/);
  assert.match(calls[0].system, /return only the requested deliverable/);
  assert.match(calls[0].user, /Write a short promotional text in English/);
});


test("redacts common personal contact, identity, and wallet patterns from free-text briefs", async () => {
  const calls = [];
  const privateText = "Contact owner@example.test or +374 91 123 456. Wallet 0x0123456789abcdef0123456789abcdef01234567. Passport number AB1234567.";
  await runFiveAssistantReviews({
    input: { ...input, message: privateText, specifications: privateText, payout: "PayPal contact owner@example.test", deposit: "no bank account 123456789012" },
    production: { stages: [{ title: "Prepare", description: privateText, clientName: "PRIVATE_CLIENT_NAME_SENTINEL", status: "planned" }] },
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request.user);
        return { ok: true, content: "تحلیل" };
      }
    }
  });
  assert.equal(calls.length, 5);
  for (const payload of calls) {
    assert.doesNotMatch(payload, /owner@example\.test|\+374 91 123 456|0x0123456789abcdef0123456789abcdef01234567|AB1234567|PRIVATE_CLIENT_NAME_SENTINEL/);
  }
  const combined = calls.join("\n");
  assert.match(combined, /\[email omitted\]/);
  assert.match(combined, /\[phone omitted\]/);
  assert.match(combined, /\[wallet address omitted\]/);
  assert.match(combined, /\[sensitive detail omitted\]/);
});

test("does not call the provider without explicit per-job consent", async () => {
  let calls = 0;
  const result = await runFiveAssistantReviews({
    input: { ...input, allowExternalProcessing: false },
    modelClient: {
      enabled: true,
      async complete() { calls++; return { ok: true, content: "should not run" }; }
    }
  });
  assert.equal(result.status, "consent_required");
  assert.equal(result.externalCalls, 0);
  assert.equal(calls, 0);
  assert.equal(result.reviews.every(review => review.status === "skipped_consent"), true);
});

test("model-disabled pipeline does not make calls and returns explicit disabled statuses", async () => {
  const result = await runFiveAssistantReviews({ input, modelClient: { enabled: false } });
  assert.equal(result.status, "disabled");
  assert.equal(result.externalCalls, 0);
  assert.equal(result.reviews.length, 5);
  assert.equal(result.reviews.every(review => review.status === "model_disabled"), true);
});

test("does not duplicate retries already handled by the model adapter", async () => {
  let count = 0;
  const result = await runFiveAssistantReviews({
    input,
    modelClient: {
      enabled: true,
      async complete() {
        count++;
        if (count === 3) return { ok: false, skipped: false, reason: "provider_http_error", status: 503 };
        return { ok: true, content: "پیشنهاد", model: "test-model" };
      }
    }
  });
  assert.equal(result.status, "partially_generated");
  assert.equal(result.reviews.length, 5);
  assert.equal(result.reviews[2].status, "model_error");
  assert.equal(result.reviews[2].attempts, 1);
  assert.equal(result.externalCalls, 5);
  assert.equal(count, 5);
});

test("non-retryable provider failures are recorded without repeated calls", async () => {
  let count = 0;
  const result = await runFiveAssistantReviews({
    input,
    modelClient: {
      enabled: true,
      async complete() {
        count++;
        if (count === 3) return { ok: false, skipped: false, reason: "provider_http_error", status: 402 };
        return { ok: true, content: "پیشنهاد", model: "test-model" };
      }
    }
  });
  assert.equal(result.status, "partially_generated");
  assert.equal(result.reviews[2].status, "model_error");
  assert.equal(result.reviews[2].providerStatus, 402);
  assert.equal(result.reviews[2].attempts, 1);
  assert.equal(result.externalCalls, 5);
});


test("all five advisers receive the official platform-specific eligibility note", async () => {
  const calls = [];
  const result = await runFiveAssistantReviews({
    input: { ...input, platform: "Toloka", taskCategory: "نظرسنجی و تحقیقات بازار" },
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: "بررسی شد" };
      }
    }
  });
  assert.equal(result.externalCalls, 5);
  assert.equal(calls.length, 5);
  assert.ok(calls.every(call => call.user.includes("Iran is a restricted jurisdiction")));
  assert.ok(calls.every(call => call.user.includes("does not explicitly say Iranian citizenship alone")));
  assert.ok(calls.every(call => call.user.includes("نظرسنجی و تحقیقات بازار")));
});

test("pending earnings audit always includes a concrete evidence and reconciliation checklist", async () => {
  const result = await runFiveAssistantReviews({
    input,
    earnings: { status: "pending_payment" },
    modelClient: {
      enabled: true,
      async complete() { return { ok: true, content: "تحلیل کمکی آزمایشی", model: "test-model" }; }
    }
  });
  const audit = result.reviews.find(review => review.id === "earnings_audit");
  assert.equal(audit.status, "advisory_generated");
  assert.match(audit.output, /مدارک لازم/);
  assert.match(audit.output, /رسید|شواهد|تراکنش/);
  assert.match(audit.output, /تطبیق/);
  assert.match(audit.output, /در انتظار|معلق|تأیید نشده/);
  assert.doesNotMatch(audit.output, /پرداخت دریافت شد|مبلغ تأیید شد/);
});

test("redacts credentials, query parameters, and fragments from URLs sent to assistant models", async () => {
  const calls = [];
  await runFiveAssistantReviews({
    input: {
      ...input,
      sourceUrl: "https://private-user:private-pass@market.example/opportunity?token=private-token&email=owner%40example.test#private-fragment",
      evidenceByField: { sanctions: "https://official.example/policy?access_token=secret-evidence#internal-note" }
    },
    opportunity: { missingEvidence: ["source"], evidenceByField: { sanctions: "https://official.example/policy?access_token=secret-evidence#internal-note" } },
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request.user);
        return { ok: true, content: "بررسی آزمایشی" };
      }
    }
  });
  const triagePayload = JSON.parse(calls[0].slice(calls[0].indexOf("\n\n") + 2));
  assert.equal(triagePayload.publicOpportunityUrl, "https://market.example/opportunity");
  assert.equal(triagePayload.sanctionsEvidenceUrl, "https://official.example/policy");
  assert.doesNotMatch(calls.join("\n"), /private-user|private-pass|private-token|owner%40example|private-fragment|secret-evidence|internal-note/);
});

test("omits non-web and malformed source URLs from assistant payloads", async () => {
  const calls = [];
  await runFiveAssistantReviews({
    input: { ...input, sourceUrl: "javascript:alert(1)", evidenceByField: { sanctions: "not a url" } },
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request.user);
        return { ok: true, content: "بررسی آزمایشی" };
      }
    }
  });
  const triagePayload = JSON.parse(calls[0].slice(calls[0].indexOf("\n\n") + 2));
  assert.equal(triagePayload.publicOpportunityUrl, "[URL omitted]");
  assert.equal(triagePayload.sanctionsEvidenceUrl, "[URL omitted]");
});


test("checkpoint preserves a complete text-task draft for quality review after interruption", async () => {
  const longDraft = "متن خروجی آزمایشی ".repeat(220);
  let savedCheckpoint = null;
  let callCount = 0;
  const interruption = new Error("simulated checkpoint pause");
  interruption.checkpointPauseRequired = true;
  await assert.rejects(
    runFiveAssistantReviews({
      input: { ...input, taskType: "task_execution", contentType: "text" },
      modelClient: {
        enabled: true,
        async complete() {
          callCount++;
          if (callCount === 1) return { ok: true, content: "بررسی فرصت", model: "test-model" };
          if (callCount === 2) return { ok: true, content: longDraft, model: "test-model" };
          throw new Error("unexpected provider request");
        }
      },
      onCheckpoint: async checkpoint => {
        if (checkpoint.stage === "quality_review") {
          savedCheckpoint = checkpoint;
          throw interruption;
        }
      }
    }),
    error => error === interruption
  );
  const producer = savedCheckpoint?.resumeData?.modelReviews?.find(review => review.id === "creative_production");
  assert.ok(producer);
  assert.equal(producer.output, longDraft.trimEnd());
  assert.ok(producer.output.length > 1_400);
  assert.equal(savedCheckpoint.resumeData.pendingAssistantId, "quality_review");
});


test("checkpoint preserves a complete quality-reviewed draft larger than the producer limit", async () => {
  const longQualityOutput = "نسخه بازبینی‌شده کامل ".repeat(360);
  let savedCheckpoint = null;
  let calls = 0;
  const interruption = new Error("pause after quality checkpoint");
  interruption.checkpointPauseRequired = true;
  await assert.rejects(
    runFiveAssistantReviews({
      input: { ...input, taskType: "task_execution", contentType: "text", rights: "owned" },
      modelClient: {
        enabled: true,
        async complete() {
          calls++;
          if (calls === 1) return { ok: true, content: "بررسی فرصت", model: "test-model" };
          if (calls === 2) return { ok: true, content: "پیش‌نویس تولید", model: "test-model" };
          if (calls === 3) return { ok: true, content: longQualityOutput, model: "test-model" };
          throw new Error("unexpected provider request");
        }
      },
      onCheckpoint: async checkpoint => {
        if (checkpoint.stage === "quality_review" && checkpoint.resumeData.pendingAssistantId === null) {
          savedCheckpoint = checkpoint;
          throw interruption;
        }
      }
    }),
    error => error === interruption
  );
  const quality = savedCheckpoint?.resumeData?.modelReviews?.find(review => review.id === "quality_review");
  assert.ok(quality);
  assert.equal(quality.output, longQualityOutput.trimEnd());
  assert.ok(quality.output.length > 7_000);
});


test("passes complete long producer and quality drafts into the next assistant reviews", async () => {
  const producerDraft = "پیش‌نویس کامل برای بررسی کیفیت. ".repeat(190);
  const qualityDraft = "نسخه کامل بازبینی‌شده برای آماده‌سازی تحویل. ".repeat(180);
  const requests = [];
  let call = 0;
  await runFiveAssistantReviews({
    input: { ...input, taskType: "task_execution", contentType: "text", rights: "owned" },
    production: { stages: [] },
    quality: { status: "awaiting_assistant_review" },
    delivery: { status: "awaiting_delivery_pack" },
    earnings: { status: "pending_payment" },
    modelClient: {
      enabled: true,
      async complete(request) {
        requests.push(request);
        call++;
        if (call === 2) return { ok: true, content: producerDraft, model: "test-model" };
        if (call === 3) return { ok: true, content: qualityDraft, model: "test-model" };
        return { ok: true, content: "مرحله آزمایشی", model: "test-model" };
      }
    }
  });
  const parsePayload = request => JSON.parse(request.user.slice(request.user.indexOf("\n\n") + 2));
  const qualityPayload = parsePayload(requests[2]);
  const deliveryPayload = parsePayload(requests[3]);
  assert.equal(qualityPayload.draftForReview, producerDraft.trimEnd());
  assert.ok(qualityPayload.draftForReview.length > 1_800);
  assert.equal(deliveryPayload.reviewedDraft, qualityDraft.trimEnd().slice(0, 7_000));
  assert.equal(deliveryPayload.qualityReviewOutput, qualityDraft.trimEnd());
  assert.ok(deliveryPayload.reviewedDraft.length > 1_800);
});


test("creative producer returns a graphic-design generation prompt for design tasks", async () => {
  const requests = [];
  await runFiveAssistantReviews({
    input: { ...input, taskType: "task_execution", contentType: "design", message: "Create a graphic poster with clear typography." },
    modelClient: {
      enabled: true,
      async complete(request) {
        requests.push(request);
        return { ok: true, content: "Graphic design prompt", model: "test-model" };
      }
    }
  });
  const producer = requests.find(request => request.system?.includes("graphic-design generation prompt"));
  assert.ok(producer);
  assert.match(producer.system, /visual hierarchy, layout, typography treatment, assets, palette/);
  assert.doesNotMatch(producer.system, /For video, audio, design, browser/);
});


test("quality reviewer receives the complete producer draft and a severity-ranked acceptance rubric", async () => {
  const draft = "پیش‌نویس مقاله برای کنترل کیفیت. ".repeat(80);
  const requests = [];
  let call = 0;
  await runFiveAssistantReviews({
    input: { ...input, taskType: "task_execution", contentType: "text", rights: "owned" },
    production: { stages: [] },
    modelClient: {
      enabled: true,
      async complete(request) {
        requests.push(request);
        call++;
        return { ok: true, content: call === 2 ? draft : "پاسخ آزمایشی", model: "test-model" };
      }
    }
  });
  const qualityRequest = requests[2];
  assert.match(qualityRequest.system, /severity-ranked findings/);
  assert.match(qualityRequest.system, /unsupported/);
  assert.match(qualityRequest.user, /گزارش QA با رأی pass\/revise\/block/);
  const payload = JSON.parse(qualityRequest.user.slice(qualityRequest.user.indexOf("\n\n") + 2));
  assert.equal(payload.draftForReview, draft.trimEnd());
  assert.match(payload.reviewBoundary, /No external fact-check or media-file inspection/);
});


test("delivery assistant model review enforces a supervised manifest and final QC approval", async () => {
  const requests = [];
  await runFiveAssistantReviews({
    input: { ...input, taskType: "task_execution", contentType: "text" },
    production: { stages: [], draftForDelivery: "A completed text artifact" },
    quality: { status: "ready_for_human_review", assistantReview: "Human review required" },
    delivery: { status: "revision_required" },
    modelClient: {
      enabled: true,
      async complete(request) {
        requests.push(request);
        return { ok: true, content: "تحلیل آزمایشی", model: "test-model" };
      }
    }
  });
  const deliveryRequest = requests[3];
  assert.match(deliveryRequest.system, /exact recipient or destination reference/);
  assert.match(deliveryRequest.system, /ready_for_human_review is NOT final approval/);
  assert.match(deliveryRequest.system, /path traversal/);
  assert.match(deliveryRequest.system, /no upload or message was sent/i);
});


test("a null model client guarantees zero external calls even when job consent is true", async () => {
  const result = await runFiveAssistantReviews({
    input: { ...input, allowExternalProcessing: true },
    production: { stages: ["plan"] },
    quality: { status: "review_required" },
    delivery: { status: "preview_only" },
    earnings: { status: "pending_payment" },
    opportunity: { status: "review_required" },
    modelClient: null
  });
  assert.equal(result.status, "disabled");
  assert.equal(result.externalCalls, 0);
  assert.equal(result.providerConfigured, false);
  assert.ok(result.reviews.every(review => review.status === "model_disabled"));
});


test("roleIds executes only the selected assistant and preserves the one-role checkpoint", async () => {
  const requests = [];
  const checkpoints = [];
  const result = await runFiveAssistantReviews({
    input: { ...input, taskType: "task_execution", contentType: "text", allowExternalProcessing: true },
    production: { stages: [] },
    quality: { status: "not_started" },
    delivery: { status: "not_started" },
    earnings: { status: "not_started" },
    opportunity: null,
    roleIds: ["creative_production"],
    onCheckpoint: async checkpoint => checkpoints.push(checkpoint),
    modelClient: {
      enabled: true,
      async complete(request) {
        requests.push(request);
        return { ok: true, content: "Draft", model: "test-model" };
      }
    }
  });
  assert.equal(requests.length, 1);
  assert.equal(result.externalCalls, 1);
  assert.equal(result.reviews.length, 1);
  assert.equal(result.reviews[0].id, "creative_production");
  assert.equal(result.status, "selected_assistants_completed");
  assert.equal(checkpoints.length, 2);
  assert.deepEqual(checkpoints[0].completedStages, []);
  assert.equal(checkpoints[1].resumeData.pendingAssistantId, null);
  assert.equal(checkpoints[1].resumeData.modelReviews.length, 1);
});


test("standalone Quality Reviewer receives the exact draft and requested language", async () => {
  const calls = [];
  const result = await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      assistantMode: "quality_reviewer",
      contentType: "text",
      message: "Review this short product description against the brief.",
      targetLanguage: "English",
      allowExternalProcessing: true
    },
    production: { stages: [], draftForReview: "A paper notebook." },
    quality: { status: "awaiting_standalone_review" },
    delivery: { status: "not_started" },
    earnings: { status: "not_started" },
    opportunity: null,
    roleIds: ["quality_review"],
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: "Corrected draft: A notebook made of paper.\n\nQA verdict: pass.", model: "free-test-model" };
      }
    }
  });
  assert.equal(result.status, "selected_assistants_completed");
  assert.equal(result.reviews.length, 1);
  assert.equal(result.reviews[0].id, "quality_review");
  assert.equal(calls.length, 1);
  assert.match(calls[0].system, /follow the requested target language/);
  assert.match(calls[0].user, /A paper notebook/);
  assert.match(calls[0].user, /English/);
});


test("Quality Reviewer keeps the rights notice in the requested English output language", async () => {
  const result = await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      contentType: "text",
      targetLanguage: "English",
      rights: "unknown",
      allowExternalProcessing: true
    },
    production: { stages: [], draftForReview: "A paper notebook." },
    quality: { status: "awaiting_standalone_review" },
    delivery: { status: "not_started" },
    earnings: { status: "not_started" },
    opportunity: null,
    roleIds: ["quality_review"],
    modelClient: {
      enabled: true,
      async complete() { return { ok: true, content: "Corrected draft: A notebook made of paper.\n\nحقوق و مجوز: نامشخص و نیازمند تأیید انسانی.", model: "free-test-model" }; }
    }
  });
  assert.match(result.reviews[0].output, /Rights and licensing: unknown; human confirmation required\./);
  assert.doesNotMatch(result.reviews[0].output, /حقوق و مجوز/);
});


test("standalone Delivery Assistant receives the draft, QC status, and asset checklist", async () => {
  const calls = [];
  const result = await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      contentType: "document",
      message: "Prepare the delivery package for this brief.",
      requiredAssets: "final-description.md\npreview.png",
      includedAssets: "final-description.md",
      deliveryChannel: "",
      version: "v1",
      allowExternalProcessing: true
    },
    production: { stages: [], draftForDelivery: "A notebook made of paper." },
    quality: { status: "review_required", assistantReview: "QA verdict: revise. Human approval is missing." },
    delivery: { status: "awaiting_delivery_pack" },
    earnings: { status: "not_started" },
    opportunity: null,
    roleIds: ["delivery_preparation"],
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: "وضعیت بسته: revision_required. یک قلم لازم هنوز موجود نیست. هیچ فایلی ارسال نشده است.", model: "free-test-model" };
      }
    }
  });
  assert.equal(result.status, "selected_assistants_completed");
  assert.equal(result.reviews.length, 1);
  assert.equal(result.reviews[0].id, "delivery_preparation");
  assert.equal(result.reviews[0].status, "delivery_pack_prepared");
  assert.equal(calls.length, 1);
  assert.match(calls[0].user, /A notebook made of paper/);
  assert.doesNotMatch(calls[0].user, /preview\.png|final-description\.md/);
  assert.match(calls[0].user, /"requiredAssetCount":2/);
  assert.match(calls[0].user, /"includedAssetCount":1/);
  assert.match(calls[0].user, /QA verdict: revise/);
});


test("standalone Earnings Auditor receives evidence-presence flags without raw payment details", async () => {
  const calls = [];
  const result = await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      contentType: "document",
      message: "Audit this task and claimed payment.",
      draftForAudit: "Work completed; acceptance pending.",
      customerAcceptanceEvidence: "",
      paymentEvidence: "Receipt says paid; private transaction reference 0xabc123.",
      paymentStatus: "claimed_paid",
      amount: "250",
      currency: "USD",
      payout: "crypto",
      taskExecutionStatus: "delivery_review_required",
      allowExternalProcessing: true
    },
    production: { stages: [] },
    quality: { status: "not_provided" },
    delivery: { status: "delivery_evidence_provided_unverified" },
    earnings: { status: "pending_payment" },
    opportunity: null,
    roleIds: ["earnings_audit"],
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: "وضعیت: پرداخت ادعاشده است اما تأیید مستقل نشده است.", model: "free-test-model" };
      }
    }
  });
  assert.equal(result.status, "selected_assistants_completed");
  assert.equal(result.reviews.length, 1);
  assert.equal(result.reviews[0].id, "earnings_audit");
  assert.equal(result.reviews[0].status, "advisory_generated");
  assert.equal(calls.length, 1);
  assert.match(calls[0].user, /paymentEvidenceProvided/);
  assert.match(calls[0].user, /acceptanceEvidenceProvided/);
  assert.match(calls[0].user, /paymentStatusClaimed/);
  assert.doesNotMatch(calls[0].user, /250|0xabc123|Receipt says paid/);
});
