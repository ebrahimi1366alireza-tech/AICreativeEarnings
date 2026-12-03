import test from "node:test";
import assert from "node:assert/strict";
import { runAssistantPipeline } from "../lib/assistant-pipeline.mjs";

const evidenceFields = ["country","citizenship","kyc","payout","asset","network","minimum","fee","entryCost"];
const evidenceText = evidenceFields.map(field => `${field}=https://official.example/${field}`).join("\n");
const brief = {
  id:"pipe-1",
  title:"Product campaign",
  taskType:"opportunity",
  sourceUrl:"https://market.example/job",
  countryCheck:"مجاز بودن کشور تأیید شده",
  citizenshipAcceptance:"تابعیت ایرانی پذیرفته می‌شود",
  payout:"کیف پول مستقیم رمزارز",
  deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
  paymentAsset:"USDC",
  network:"Base",
  minimum:"بدون حداقل برداشت",
  fee:"۷.۵٪",
  kyc:"پاسپورت ایرانی و احراز زنده پذیرفته می‌شود",
  evidenceText,
  contentType:"image",
  platform:"Shopify",
  product:"coffee",
  audience:"buyers",
  message:"Show premium coffee",
  specifications:"Square image, English",
  existingAssets:"logo.png",
  rights:"unknown",
  budget:"0",
  currency:"USD",
  expectedAmount:"100",
  humanVerifiedEligibility:true,
  userAcceptedOrder:true
};

test("review_required opportunity never reaches production, delivery, or earnings", () => {
  const result=runAssistantPipeline({...brief,humanVerifiedEligibility:false,userAcceptedOrder:true});
  assert.equal(result.ok,true);
  assert.equal(result.project.status,"review_required");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
  assert.equal(result.stages.some(stage=>stage.id==="earnings_audit"),false);
});

test("verified eligibility waits for separate order acceptance", () => {
  const result=runAssistantPipeline({...brief,userAcceptedOrder:false});
  assert.equal(result.project.status,"ready_for_user_approval");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
});

test("discovery scans always stop after opportunity triage", () => {
  const result=runAssistantPipeline({...brief,taskType:"opportunity_scan",userAcceptedOrder:true});
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
});

test("only a fully documented, human-verified and explicitly accepted order enters the five stages", () => {
  const result=runAssistantPipeline(brief);
  assert.equal(result.ok,true);
  assert.equal(result.project.status,"production_plan_ready");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"]);
  assert.match(result.stages[2].output.reason,/حقوق|مجوز/);
  assert.equal(result.stages[3].output.qcStatus,result.stages[2].output.status);
  assert.equal(result.stages[3].output.orderId,"Product campaign");
  assert.equal(result.stages[4].output.paymentStatus,"pending");
  assert.equal(result.project.externalActionsPerformed,false);
});

test("hard-rejected Iranian passport never reaches downstream stages", () => {
  const result=runAssistantPipeline({...brief,kyc:"We do not accept Iranian passports"});
  assert.equal(result.project.status,"ineligible");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
});

test("unknown rights, incomplete QC, and delivery assets remain blocked from approval", () => {
  const result=runAssistantPipeline(brief);
  assert.equal(result.stages[2].output.status,"revision_required");
  assert.equal(result.stages[3].output.status,"revision_required");
  assert.equal(result.stages[3].output.sendPerformed,false);
  assert.equal(result.stages[3].output.uploadPerformed,false);
});

test("rejects empty project titles", () => {
  assert.deepEqual(runAssistantPipeline({title:" "}),{ok:false,error:"عنوان پروژه الزامی است."});
});

test("does not claim received income or perform external actions", () => {
  const result=runAssistantPipeline({...brief,rights:"licensed",rightsEvidenceReference:"https://example.test/license"});
  assert.equal(result.stages[4].output.status,"pending_payment");
  assert.equal(result.stages[4].output.paymentClaimAcceptedAsVerified,false);
  assert.equal(result.stages[4].output.walletAccessPerformed,false);
  assert.equal(result.stages[4].output.externalMessageSent,false);
});

test("fiat provider and withdrawal evidence do not require crypto fields", () => {
  const fields=["country","citizenship","kyc","payout","provider","withdrawalRoute","minimum","fee","entryCost"];
  const result=runAssistantPipeline({
    ...brief,
    payout:"PayPal / bank transfer",
    payoutProvider:"PayPal",
    withdrawalRoute:"withdraw to supported personal account",
    paymentAsset:"نامشخص",
    network:"نامشخص",
    evidenceText:fields.map(field=>`${field}=https://official.example/${field}`).join("\n")
  });
  assert.equal(result.stages[0].output.payoutType,"fiat");
  assert.equal(result.stages[0].output.status,"ready_for_user_approval");
});
