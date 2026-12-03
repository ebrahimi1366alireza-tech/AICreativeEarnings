import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity as assessLocal } from "../lib/opportunity-triage.mjs";
import { assessOpportunity as assessWorker } from "../supabase/functions/assistant-jobs-worker/opportunity-triage.mjs";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

const fields=["country","citizenship","kyc","payout","asset","network","minimum","fee","entryCost"];
const evidenceText=fields.map(field=>`${field}=https://official.example/${field}`).join("\n");
const complete={
  id:"worker-safety-1",
  title:"Worker safety test",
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
  specifications:"Square image",
  rights:"unknown",
  budget:"0",
  humanVerifiedEligibility:true,
  userAcceptedOrder:true,
  allowExternalProcessing:true
};

test("worker and local opportunity triage implementations stay identical", () => {
  const cases=[
    complete,
    {...complete,humanVerifiedEligibility:false},
    {...complete,kyc:"We do not accept Iranian passports"},
    {...complete,payout:"PayPal",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"PayPal",withdrawalRoute:"bank withdrawal",evidenceText:fields.filter(f=>!["asset","network"].includes(f)).concat(["provider","withdrawalRoute"]).map(field=>`${field}=https://official.example/${field}`).join("\n")}
  ];
  for(const input of cases) assert.deepEqual(assessWorker(input),assessLocal(input));
});

test("worker keeps review_required jobs in triage and never calls the model", async () => {
  let calls=0;
  const modelClient={status:"ready",complete:async()=>{calls++;return {ok:true,text:"OK"};}};
  const result=await runAssistantPipeline({...complete,humanVerifiedEligibility:false}, {modelClient});
  assert.equal(result.project.status,"review_required");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
  assert.equal(result.stages.some(stage=>stage.id==="earnings_audit"),false);
  assert.equal(result.modelExecution.externalCalls,0);
  assert.equal(calls,0);
});

test("worker waits for separate user acceptance after eligibility verification", async () => {
  let calls=0;
  const modelClient={status:"ready",complete:async()=>{calls++;return {ok:true,text:"OK"};}};
  const result=await runAssistantPipeline({...complete,userAcceptedOrder:false}, {modelClient});
  assert.equal(result.project.status,"ready_for_user_approval");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
  assert.equal(result.modelExecution.externalCalls,0);
  assert.equal(calls,0);
});

test("worker rejects Iranian-passport-excluded opportunities before downstream stages", async () => {
  let calls=0;
  const modelClient={status:"ready",complete:async()=>{calls++;return {ok:true,text:"OK"};}};
  const result=await runAssistantPipeline({...complete,kyc:"We do not accept Iranian passports"}, {modelClient});
  assert.equal(result.project.status,"ineligible");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
  assert.equal(result.modelExecution.externalCalls,0);
  assert.equal(calls,0);
});

test("worker runs downstream stages only after complete human verification and explicit order acceptance", async () => {
  const result=await runAssistantPipeline({...complete,allowExternalProcessing:false});
  assert.equal(result.project.status,"production_plan_ready");
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"]);
  assert.equal(result.project.externalActionsPerformed,false);
  assert.equal(result.stages[4].output.paymentClaimAcceptedAsVerified,false);
});

test("automatically discovered opportunities always remain triage-only", async () => {
  const result=await runAssistantPipeline({...complete,taskType:"opportunity_scan"});
  assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
});
