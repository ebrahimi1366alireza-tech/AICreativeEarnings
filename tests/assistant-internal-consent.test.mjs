import test from "node:test";
import assert from "node:assert/strict";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

const evidenceFields=["country","citizenship","kyc","payout","asset","network","minimum","fee","entryCost"];
const brief = {
  id:"consent-independent-1",
  title:"Sample paid creative order",
  taskType:"opportunity",
  sourceUrl:"https://example.test/order",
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
  platform:"Client marketplace",
  product:"Product",
  audience:"Customers",
  message:"Create a product image",
  specifications:"Square image",
  rights:"unknown",
  budget:"0"
};

test("runs deterministic order stages only after explicit approval when external model consent is absent", async () => {
  let externalCalls=0;
  const modelClient={
    enabled:true,
    status:"ready",
    async complete(){externalCalls++;return {ok:true,content:"should not be called"};}
  };
  const result=await runAssistantPipeline({...brief,allowExternalProcessing:false},{modelClient});
  assert.equal(result.ok,true);
  assert.deepEqual(result.stages.map(stage=>stage.id),[
    "opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"
  ]);
  assert.equal(result.modelExecution.status,"consent_required");
  assert.equal(result.modelExecution.externalCalls,0);
  assert.equal(externalCalls,0);
  assert.ok(result.stages.every(stage=>stage.output!==null));
  assert.equal(result.project.externalActionsPerformed,false);
});

test("marks external model reviews as skipped when consent is absent after order approval", async () => {
  const result=await runAssistantPipeline(
    {...brief,allowExternalProcessing:false},
    {modelClient:{enabled:true,status:"ready",async complete(){throw new Error("External model call must not happen");}}}
  );
  assert.ok(result.stages.every(stage=>stage.modelReview?.status==="skipped_consent"));
  assert.equal(result.modelExecution.externalCalls,0);
});
