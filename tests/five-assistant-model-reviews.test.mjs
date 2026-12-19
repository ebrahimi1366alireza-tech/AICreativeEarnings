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
  assert.equal(result.reviews.every(review => review.verified === false), true);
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
  const combined = calls.join("\\n");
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

test("task quality review receives the original source, target language, labeling rules, and research references", async () => {
  const calls = [];
  const result = await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      contentType: "translation",
      message: "Translate the supplied text into Persian.",
      taskInstructions: "Translate the source accurately without omissions.",
      sourceText: "The service opens at nine and closes at five.",
      targetLanguage: "Persian",
      datasetRows: "row_id,text\n1,Excellent service.",
      labelingRules: "Use positive, neutral, or negative.",
      testCases: "Preserve names and all numeric values.",
      researchSources: [{ title: "Reference title", url: "https://example.org/reference", snippet: "A short public reference excerpt." }]
    },
    production: {},
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: "پیش‌نویس آزمایشی" };
      }
    }
  });

  assert.equal(result.externalCalls, 5);
  const qualityRequest = calls[2];
  const payload = JSON.parse(qualityRequest.user.slice(qualityRequest.user.indexOf("\n\n") + 2));
  assert.equal(payload.taskExecutionContext.sourceText, "The service opens at nine and closes at five.");
  assert.equal(payload.taskExecutionContext.targetLanguage, "Persian");
  assert.equal(payload.taskExecutionContext.labelingRules, "Use positive, neutral, or negative.");
  assert.equal(payload.taskExecutionContext.testCases, "Preserve names and all numeric values.");
  assert.deepEqual(payload.taskExecutionContext.researchSources, [{
    title: "Reference title",
    url: "https://example.org/reference",
    snippet: "A short public reference excerpt."
  }]);
});

test("long source text is not silently truncated before producer and quality review model calls", async () => {
  const sourceText = "Source paragraph. ".repeat(250);
  const calls = [];
  await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      contentType: "translation",
      message: "Translate all supplied source text.",
      taskInstructions: "Translate the complete source without omissions.",
      sourceText,
      targetLanguage: "Persian"
    },
    production: {},
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: "پیش‌نویس آزمایشی" };
      }
    }
  });

  const producerPayload = JSON.parse(calls[1].user.slice(calls[1].user.indexOf("\n\n") + 2));
  const qualityPayload = JSON.parse(calls[2].user.slice(calls[2].user.indexOf("\n\n") + 2));
  assert.equal(producerPayload.taskExecution.sourceText.length, sourceText.trim().length);
  assert.equal(qualityPayload.taskExecutionContext.sourceText.length, sourceText.trim().length);
});

test("quality review receives the complete producer draft beyond the default short-field limit", async () => {
  const longDraft = "ترجمه کامل جمله و توضیح تکمیلی. ".repeat(140);
  const calls = [];
  await runFiveAssistantReviews({
    input: {
      ...input,
      taskType: "task_execution",
      contentType: "translation",
      message: "Translate all supplied text.",
      taskInstructions: "Translate the complete source.",
      sourceText: "A short source.",
      targetLanguage: "Persian"
    },
    production: {},
    modelClient: {
      enabled: true,
      async complete(request) {
        calls.push(request);
        return { ok: true, content: calls.length === 2 ? longDraft : "پیش‌نویس آزمایشی" };
      }
    }
  });

  const qualityPayload = JSON.parse(calls[2].user.slice(calls[2].user.indexOf("\n\n") + 2));
  assert.equal(qualityPayload.draftForReview.length, longDraft.trim().length);
  assert.equal(qualityPayload.draftForReview, longDraft.trim());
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
  assert.doesNotMatch(calls.join("\\n"), /private-user|private-pass|private-token|owner%40example|private-fragment|secret-evidence|internal-note/);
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
