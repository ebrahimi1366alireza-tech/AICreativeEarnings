import test from "node:test";
import assert from "node:assert/strict";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

const opportunityBrief = {
  id:"opportunity-1",
  title:"AI product image request",
  taskType:"opportunity_scan",
  sourceUrl:"https://market.example/listing/1",
  countryCheck:"هنوز بررسی نشده",
  citizenshipAcceptance:"هنوز بررسی نشده",
  payout:"نامشخص",
  deposit:"هنوز بررسی نشده",
  paymentAsset:"نامشخص",
  network:"نامشخص",
  minimum:"نامشخص",
  fee:"نامشخص",
  kyc:"نامشخص"
};

test("opportunity jobs stop after eligibility triage and never run order assistants", async () => {
  let externalCalls=0;
  const result=await runAssistantPipeline({...opportunityBrief,allowExternalProcessing:true},{
    modelClient:{enabled:true,status:"ready",async complete(){externalCalls++;throw new Error("opportunity triage must not call an external model");}}
  });
  assert.equal(result.ok,true);
  assert.equal(result.taskType,"opportunity_scan");
  assert.equal(result.project.status,"review_required");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
  assert.equal(result.stages[0].status,"review_required");
  assert.equal(result.modelExecution.status,"not_applicable");
  assert.equal(result.modelExecution.externalCalls,0);
  assert.equal(result.project.externalActionsPerformed,false);
  assert.equal(externalCalls,0);
});

test("opportunity with a mandatory deposit is marked ineligible without production stages", async () => {
  const result=await runAssistantPipeline({...opportunityBrief,deposit:"سپرده یا خرید اجباری دارد"});
  assert.equal(result.ok,true);
  assert.equal(result.project.status,"ineligible");
  assert.equal(result.stages.length,1);
  assert.equal(result.stages[0].status,"ineligible");
  assert.deepEqual(result.stages[0].output.missingEvidence,[]);
});

test("accepted-order task types retain five stages only after human verification and explicit acceptance", async () => {
  const evidenceFields=["country","citizenship","kyc","payout","asset","network","minimum","fee","entryCost"];
  const result=await runAssistantPipeline({
    ...opportunityBrief,
    taskType:"opportunity",
    countryCheck:"مجاز بودن کشور تأیید شده",
    citizenshipAcceptance:"تابعیت ایرانی پذیرفته می‌شود",
    payout:"کیف پول مستقیم رمزارز",
    deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    paymentAsset:"USDC",
    network:"Base",
    minimum:"بدون حداقل برداشت",
    fee:"۷.۵٪",
    kyc:"پاسپورت ایرانی و احراز زنده پذیرفته می‌شود",
    evidenceText:evidenceFields.map(field=>`${field}=https://official.example/${field}`).join("\n"),
    humanVerifiedEligibility:true,
    userAcceptedOrder:true,
    contentType:"image",
    platform:"Client order",
    product:"Coffee",
    audience:"Online shoppers",
    message:"Create a product image",
    specifications:"Square image",
    existingAssets:"logo.png",
    rights:"unknown",
    budget:"0"
  });
  assert.equal(result.ok,true);
  assert.deepEqual(result.stages.map(stage=>stage.id),[
    "opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"
  ]);
});
