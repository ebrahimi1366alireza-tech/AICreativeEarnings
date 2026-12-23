import test from "node:test";
import assert from "node:assert/strict";
import { runAssistantPipeline } from "../lib/assistant-pipeline.mjs";

const brief = {
  id: "pipe-1", title: "Product campaign", sourceUrl: "https://market.example/job",
  countryCheck: "needs review", citizenshipAcceptance: "needs review", payout: "unknown", deposit: "unknown",
  paymentAsset: "USDC", network: "Base", minimum: "unknown", fee: "unknown", kyc: "unknown",
  contentType: "image", platform: "Shopify", product: "coffee", audience: "buyers", message: "Show premium coffee",
  specifications: "Square image, English", existingAssets: "logo.png", rights: "unknown", budget: "0",
  currency: "USD", expectedAmount: "100"
};

test("runs five assistants in order and transfers outputs into downstream stages", () => {
  const result = runAssistantPipeline(brief);
  assert.equal(result.ok, true);
  assert.deepEqual(result.stages.map((stage) => stage.id), ["opportunity_triage", "creative_production", "quality_review", "delivery_preparation", "earnings_audit"]);
  assert.match(result.stages[2].output.reason, /حقوق|مجوز/);
  assert.equal(result.stages[3].output.qcStatus, result.stages[2].output.status);
  assert.equal(result.stages[3].output.orderId, "Product campaign");
  assert.equal(result.stages[4].output.paymentStatus, "pending");
  assert.equal(result.project.externalActionsPerformed, false);
});

test("keeps unknown rights, incomplete QC, and delivery assets blocked from approval", () => {
  const result = runAssistantPipeline(brief);
  assert.equal(result.stages[2].output.status, "revision_required");
  assert.equal(result.stages[3].output.status, "revision_required");
  assert.equal(result.stages[3].output.sendPerformed, false);
  assert.equal(result.stages[3].output.uploadPerformed, false);
});

test("rejects empty project titles", () => {
  assert.deepEqual(runAssistantPipeline({ title: " " }), { ok: false, error: "عنوان پروژه الزامی است." });
});

test("does not claim received income or perform external actions", () => {
  const result = runAssistantPipeline({ ...brief, rights: "licensed", rightsEvidenceReference: "https://example.test/license" });
  assert.equal(result.stages[4].output.status, "pending_payment");
  assert.equal(result.stages[4].output.paymentClaimAcceptedAsVerified, false);
  assert.equal(result.stages[4].output.walletAccessPerformed, false);
  assert.equal(result.stages[4].output.externalMessageSent, false);
  assert.equal(result.stages[3].output.rightsEvidenceReference, "https://example.test/license");
  assert.equal(result.stages[3].output.rightsEvidenceVerification, "reference_recorded_not_verified");
});

test("preserves fiat payout details as a valid route requiring human verification", () => {
  const fields = ["country","citizenship","kyc","phoneVerification","payout","provider","withdrawalRoute","minimum","fee","entryCost"];
  const evidenceText = fields.map((field) => `${field}=https://official.example/${field}`).join("\n");
  const result = runAssistantPipeline({
    ...brief,
    countryCheck: "مجاز بودن کشور تأیید شده",
    citizenshipAcceptance: "تابعیت ایرانی پذیرفته می‌شود",
    phoneVerification: "شماره تلفن لازم نیست",
    kyc: "پاسپورت و احراز زنده",
    deposit: "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    minimum: "بدون حداقل برداشت",
    fee: "بدون کارمزد",
    payout: "PayPal / bank transfer",
    payoutProvider: "PayPal",
    withdrawalRoute: "withdraw to supported personal account",
    paymentAsset: "نامشخص",
    network: "نامشخص",
    evidenceText
  });
  const triage = result.stages[0].output;
  assert.equal(triage.payoutType, "fiat");
  assert.equal(triage.status, "review_required");
  assert.ok(!triage.missingEvidence.includes("asset"));
  assert.ok(!triage.missingEvidence.includes("network"));
  assert.match(triage.reason, /محتوای صفحات|مستقل/);
});

test("opportunity intake surfaces missing audit fields and delivery rights evidence before handoff", async () => {
  const result = await runAssistantPipeline({
    taskType: "opportunity",
    id: "intake-missing-1",
    title: "Short video editing request",
    sourceUrl: "https://market.example/jobs/1",
    payout: "USDC",
    deposit: "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    currency: "",
    expectedAmount: "",
    rights: "unknown"
  }, { opportunityWorkflowEnabled: true });
  assert.equal(result.ok, true);
  assert.equal(result.intakeValidation.status, "needs_input");
  assert.deepEqual(result.intakeValidation.missingBeforeAudit, ["currency", "expectedAmount"]);
  assert.deepEqual(result.intakeValidation.deliveryPrerequisites, ["rightsEvidenceReference", "rights_evidence_human_review"]);
  assert.equal(result.intakeValidation.rightsEvidenceVerification, "not_provided");
  assert.equal(result.stages[4].output.paymentClaimAcceptedAsVerified, false);
  assert.equal(result.stages[3].output.sendPerformed, false);
  assert.equal(result.stages[3].output.uploadPerformed, false);
});

test("opportunity intake accepts structured amount and currency without claiming rights verification", async () => {
  const result = await runAssistantPipeline({
    taskType: "opportunity",
    id: "intake-complete-1",
    title: "Short video editing request",
    sourceUrl: "https://market.example/jobs/2",
    payout: "USDC",
    deposit: "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    currency: "USDC",
    expectedAmount: "25",
    rights: "unknown",
    rightsEvidenceReference: "https://client.example/license-note"
  }, { opportunityWorkflowEnabled: true });
  assert.equal(result.ok, true);
  assert.equal(result.intakeValidation.status, "intake_complete_for_audit");
  assert.deepEqual(result.intakeValidation.missingBeforeAudit, []);
  assert.equal(result.intakeValidation.rightsEvidenceVerification, "reference_recorded_not_verified");
  assert.equal(result.stages[4].output.currency, "USDC");
  assert.equal(result.stages[4].output.expectedAmount, "25");
  assert.equal(result.stages[4].output.paymentClaimAcceptedAsVerified, false);
  assert.equal(result.stages[3].output.sendPerformed, false);
  assert.equal(result.stages[3].output.uploadPerformed, false);
});
