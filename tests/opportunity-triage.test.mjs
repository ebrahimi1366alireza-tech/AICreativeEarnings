import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity, parseOpportunityEvidence } from "../lib/opportunity-triage.mjs";
import { assessOpportunity as assessWorkerOpportunity } from "../supabase/functions/assistant-jobs-worker/opportunity-triage.mjs";
import { verifyOfficialSanctionsEvidence } from "../supabase/functions/assistant-jobs-worker/official-evidence-verifier.mjs";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";
const evidence = Object.fromEntries(["country","citizenship","sanctions","kyc","phoneVerification","payout","asset","network","minimum","fee","entryCost","provider","withdrawalRoute"].map(field => [field,field === "sanctions" ? "https://ofac.treasury.gov/sanctions-programs-and-country-information" : `https://official.example/${field}`]));
const eligibleForReview = {sourceUrl:"https://taskmarket.dev/listing/123",countryCheck:"مجاز بودن کشور تأیید شده",citizenshipAcceptance:"تابعیت ایرانی پذیرفته می‌شود",sanctionsStatus:"no applicable sanctions restriction",sanctionsScope:"iranian_nationality",sanctionsEvidenceOfficial:true,sanctionsEvidenceQuote:"No applicable sanctions restriction for Iranian nationals",payout:"کیف پول مستقیم رمزارز",deposit:"بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",paymentAsset:"USDC",network:"Base",minimum:"بدون حداقل برداشت",fee:"۷.۵٪",kyc:"بدون KYC",phoneVerification:"شماره تلفن لازم است؛ شماره ارمنستان پذیرفته می‌شود",evidenceByField:evidence};

test("complete crypto evidence remains subject to human verification", () => {
 const r=assessOpportunity(eligibleForReview); const worker=assessWorkerOpportunity(eligibleForReview); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"crypto"); assert.equal(r.decision,"نیازمند بررسی مستند"); assert.equal(r.score,79); assert.ok(r.missingEvidence.includes("sanctions")); assert.equal(r.evidenceVerification,"not_verified"); assert.equal(r.scoreBasis,"intake_completeness_only"); assert.deepEqual(r.unverifiedEvidenceFields,worker.unverifiedEvidenceFields); assert.deepEqual(r.unverifiedEvidenceFields.sort(),["asset","citizenship","country","entryCost","fee","kyc","minimum","network","payout","phoneVerification"]); assert.equal(worker.scoreBasis,"intake_completeness_only");
});
test("fiat payout is accepted as a reviewable route, not rejected by policy", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"PayPal / bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"PayPal",withdrawalRoute:"برداشت به حساب یا کارت پشتیبانی‌شده",evidenceByField:evidence});
 assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"fiat");
});
test("fiat payout with incomplete provider evidence remains review-required", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"Bank transfer",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Bank transfer",withdrawalRoute:"برداشت به حساب بانکی",evidenceByField:{...evidence,provider:""}});
 assert.equal(r.status,"review_required");
});
test("other declared payout routes remain reviewable instead of being rejected by asset type", () => { const r=assessOpportunity({...eligibleForReview,payout:"کارت هدیه",paymentAsset:"نامشخص",network:"نامشخص",payoutProvider:"Gift card issuer",withdrawalRoute:"redeemable balance",evidenceByField:evidence}); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"fiat"); });
test("unknown payout remains unresolved", () => {
 const r=assessOpportunity({...eligibleForReview,payout:"نامشخص"}); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"unknown"); assert.ok(r.missingEvidence.includes("payout"));
});
test("citizenship acceptance remains review-required until official evidence exists", () => {
 const r=assessOpportunity({...eligibleForReview,citizenshipAcceptance:"نامشخص",evidenceByField:{...evidence,citizenship:""}}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("citizenship"));
});
test("unknown sanctions screening remains review-required", () => {
 const r=assessOpportunity({...eligibleForReview,sanctionsStatus:"unknown",evidenceByField:{...evidence,sanctions:""}});
 assert.equal(r.status,"review_required");
 assert.ok(r.missingEvidence.includes("sanctions"));
});
test("even allowlisted sanctions URLs and caller quotes cannot auto-reject without independent verification", () => {
 const r=assessOpportunity({...eligibleForReview,sanctionsStatus:"applicable sanctions prohibition confirmed",sanctionsScope:"iranian_nationality",sanctionsEvidenceOfficial:true,sanctionsEvidenceQuote:"Iranian nationals are prohibited by sanctions"});
 assert.equal(r.status,"review_required");
 assert.ok(r.missingEvidence.includes("sanctions"));
 assert.equal(r.evidenceVerification,"not_verified");
});

test("untrusted lookalike domains cannot trigger an automatic sanctions rejection", async () => {
 const input = {...eligibleForReview,sanctionsStatus:"applicable sanctions prohibition confirmed",sanctionsScope:"iranian_nationality",sanctionsEvidenceOfficial:true,sanctionsEvidenceQuote:"Iranian nationals are prohibited by sanctions",evidenceByField:{...evidence,sanctions:"https://ofac.treasury.gov.attacker.example/fake"}};
 for (const assess of [assessOpportunity, assessWorkerOpportunity]) {
  const result = assess(input);
  assert.equal(result.status,"review_required");
  assert.ok(result.missingEvidence.includes("sanctions"));
 }
});

test("a deposit is an automatic rejection", () => { const r=assessOpportunity({...eligibleForReview,deposit:"سپرده یا خرید اجباری دارد"}); assert.equal(r.status,"ineligible"); assert.equal(r.score,0); });
test("passport KYC remains reviewable, not auto-approved", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"مدرک هویتی/پاسپورت"}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("sanctions")); assert.equal(r.evidenceVerification,"not_verified");
});
test("proof of address or tax information alone is not treated as an Iranian passport ban", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"proof of address / utility bill / tax information"});
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
});
test("a local residence permit requirement does not disqualify or filter the opportunity", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"A local residence permit is required"});
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
});
test("a local bank statement requirement remains a KYC detail, not an Armenia-based hard rejection", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"Local bank statement required"});
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
});
test("an explicit Iranian passport rejection is a hard stop", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"Iranian passports are not accepted"});
 assert.equal(r.status,"ineligible");
 assert.match(r.reason,/پاسپورت یا مدرک هویتی ایرانی/);
});
test("a generic foreign passport request does not imply Iranian passport rejection", () => {
 const r=assessOpportunity({...eligibleForReview,kyc:"Foreign passport required"});
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
});
test("unknown KYC requirements remain unresolved", () => { const r=assessOpportunity({...eligibleForReview,kyc:"نامشخص"}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("kyc")); });
test("non-HTTPS evidence cannot satisfy a requirement", () => {
 const r=assessOpportunity({...eligibleForReview,evidenceByField:{...evidence,payout:"http://insecure.example/payout"}}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("payout"));
});
test("evidence parser accepts only known fields and HTTPS URLs", () => {
 const p=parseOpportunityEvidence(["provider=https://official.example/provider","sanctions=https://official.example/sanctions","withdrawalRoute=https://official.example/withdrawal","entryCost=https://official.example/entry-cost","payout=http://insecure.example/payout","unknown=https://official.example/unknown","kyc=https://official.example/kyc"].join("\n"));
 assert.deepEqual(Object.keys(p).sort(),["entryCost","kyc","provider","sanctions","withdrawalRoute"]);
});
test("missing source URL cannot be treated as verified", () => { const r=assessOpportunity({...eligibleForReview,sourceUrl:""}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("source")); });
test("evidence URLs reject embedded credentials and local-only hosts", () => {
 const p=parseOpportunityEvidence(["country=https://user:secret@official.example/country","kyc=https://localhost/kyc","payout=https://127.0.0.1/payout","private=https://192.168.1.2/payout","internal=https://metadata.google.internal/latest","asset=https://official.example/asset"].join("\n")); assert.deepEqual(Object.keys(p),["asset"]);
});
test("source URL with embedded credentials is not accepted", () => {
 const r=assessOpportunity({...eligibleForReview,sourceUrl:"https://user:secret@market.example/listing/123"}); assert.equal(r.status,"review_required"); assert.ok(r.missingEvidence.includes("source"));
});

test("unknown KYC, citizenship, and payout facts stay visible for human review", () => {
 const r=assessOpportunity({
  ...eligibleForReview,
  citizenshipAcceptance:"نامشخص",
  kyc:"نامشخص",
  payout:"نامشخص",
  evidenceByField:{...evidence,citizenship:"",kyc:"",payout:""}
 });
 assert.equal(r.status,"review_required");
 assert.notEqual(r.status,"ineligible");
 assert.ok(r.missingEvidence.includes("citizenship"));
 assert.ok(r.missingEvidence.includes("kyc"));
 assert.ok(r.missingEvidence.includes("payout"));
});

test("discovery placeholder payout is treated as unknown, never as a rejection", () => { const r=assessOpportunity({...eligibleForReview,payout:"روش پرداخت و مسیر برداشت هنوز برای این حساب تأیید نشده"}); assert.equal(r.status,"review_required"); assert.equal(r.payoutType,"unknown"); });

test("Armenian phone acceptance is checked separately from passport and KYC", () => {
 const missing = assessOpportunity({...eligibleForReview,phoneVerification:"نامشخص",evidenceByField:{...evidence,phoneVerification:""}});
 assert.equal(missing.status,"review_required");
 assert.ok(missing.missingEvidence.includes("phoneVerification"));
 const accepted = assessOpportunity({...eligibleForReview});
 assert.equal(accepted.status,"review_required");
 assert.ok(accepted.missingEvidence.includes("sanctions"));
 const notAccepted = assessOpportunity({...eligibleForReview,phoneVerification:"شماره تلفن لازم است؛ شماره ارمنستان پذیرفته نمی‌شود"});
 assert.equal(notAccepted.status,"review_required");
 assert.ok(notAccepted.missingEvidence.includes("phoneVerification"));
});


test("production worker rejects an explicitly documented Iranian passport ban", () => {
 const r = assessWorkerOpportunity({...eligibleForReview, kyc:"Iranian passports are not accepted"});
 assert.equal(r.status,"ineligible");
 assert.match(r.reason,/پاسپورت یا مدرک هویتی ایرانی/);
});

test("production worker does not reject a generic foreign passport or Armenian residence requirement", () => {
 const foreignPassport = assessWorkerOpportunity({...eligibleForReview, kyc:"Foreign passport required"});
 const residence = assessWorkerOpportunity({...eligibleForReview, kyc:"A local residence permit is required"});
 assert.equal(foreignPassport.status,"review_required");
 assert.equal(residence.status,"review_required");
});


test("server verifier fetches the exact allowlisted OFAC page and matches its content, without making an eligibility decision", async () => {
 const quote = "Iranian nationals are prohibited from participating in this program";
 let requested = "";
 const result = await verifyOfficialSanctionsEvidence({
  url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
  quote
 }, {
  fetchImpl: async (url, options) => {
   requested = String(url);
   assert.equal(options.redirect, "manual");
   return {
    status: 200, redirected: false,
    url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
    headers: new Headers({ "content-type": "text/html; charset=utf-8", "content-length": "150" }),
    body: new Blob(['<html><body><p>' + quote + '</p></body></html>']).stream()
   };
  }
 });
 assert.equal(requested, "https://ofac.treasury.gov/sanctions-programs-and-country-information");
 assert.equal(result.status, "official_page_quote_matched");
 assert.equal(result.independentlyFetched, true);
 assert.equal(result.quoteMatched, true);
 assert.equal(result.externalCalls, 1);
 assert.equal(result.sourceHost, "ofac.treasury.gov");
});

test("server verifier rejects lookalike hosts, redirects, and caller-invented quotes", async () => {
 let calls = 0;
 const fetchImpl = async () => {
  calls++;
  return {
   status: 302, redirected: true, url: "https://attacker.example/redirect",
   headers: new Headers({ "content-type": "text/html" }),
   body: new Blob(["redirect"]).stream()
  };
 };
 const lookalike = await verifyOfficialSanctionsEvidence({
  url: "https://ofac.treasury.gov.attacker.example/sanctions-programs-and-country-information",
  quote: "Iranian nationals are prohibited from participating in this program"
 }, { fetchImpl });
 assert.equal(lookalike.status, "rejected_source");
 assert.equal(lookalike.externalCalls, 0);
 assert.equal(calls, 0);
 const redirect = await verifyOfficialSanctionsEvidence({
  url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
  quote: "Iranian nationals are prohibited from participating in this program"
 }, { fetchImpl });
 assert.equal(redirect.status, "fetch_rejected");
 assert.equal(redirect.independentlyFetched, false);
 assert.equal(redirect.externalCalls, 1);
 const shortQuote = await verifyOfficialSanctionsEvidence({
  url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
  quote: "Iran"
 }, { fetchImpl });
 assert.equal(shortQuote.status, "insufficient_quote");
 assert.equal(shortQuote.externalCalls, 0);
 assert.equal(calls, 1);
});

test("server verifier never marks a fetched page as matched when the caller quote is absent", async () => {
 const result = await verifyOfficialSanctionsEvidence({
  url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
  quote: "Iranian nationals are prohibited from participating in this program"
 }, {
  fetchImpl: async () => ({
   status: 200, redirected: false,
   url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
   headers: new Headers({ "content-type": "text/html" }),
   body: new Blob(["<html><body>General sanctions information only.</body></html>"]).stream()
  })
 });
 assert.equal(result.status, "official_page_quote_not_found");
 assert.equal(result.independentlyFetched, true);
 assert.equal(result.quoteMatched, false);
 assert.equal(result.externalCalls, 1);
});


test("official sanctions verifier cancels oversized and failed response streams", async () => {
 const url = "https://ofac.treasury.gov/sanctions-programs-and-country-information";
 const quote = "Iranian nationals are prohibited from participating in this program";
 let oversizedCancelled = false;
 const oversized = await verifyOfficialSanctionsEvidence({ url, quote }, {
  fetchImpl: async () => ({
   status: 200, redirected: false, url,
   headers: new Headers({ "content-type": "text/html", "content-length": "1000001" }),
   body: { cancel: async () => { oversizedCancelled = true; } }
  })
 });
 assert.equal(oversized.status, "fetch_rejected");
 assert.equal(oversized.externalCalls, 1);
 assert.equal(oversizedCancelled, true);

 let failedReadCancelled = false;
 let released = false;
 const failedRead = await verifyOfficialSanctionsEvidence({ url, quote }, {
  fetchImpl: async () => ({
   status: 200, redirected: false, url,
   headers: new Headers({ "content-type": "text/html" }),
   body: {
    getReader: () => ({
     read: async () => { throw new Error("synthetic stream failure"); },
     cancel: async () => { failedReadCancelled = true; },
     releaseLock: () => { released = true; }
    })
   }
  })
 });
 assert.equal(failedRead.status, "fetch_unavailable");
 assert.equal(failedRead.externalCalls, 1);
 assert.equal(failedReadCancelled, true);
 assert.equal(released, true);
});

test("official sanctions verifier rejects MIME lookalikes instead of accepting prefix matches", async () => {
 const url = "https://ofac.treasury.gov/sanctions-programs-and-country-information";
 let cancelled = false;
 const result = await verifyOfficialSanctionsEvidence({
  url,
  quote: "Iranian nationals are prohibited from participating in this program"
 }, {
  fetchImpl: async () => ({
   status: 200, redirected: false, url,
   headers: new Headers({ "content-type": "text/htmlx; charset=utf-8" }),
   body: { cancel: async () => { cancelled = true; } }
  })
 });
 assert.equal(result.status, "fetch_rejected");
 assert.equal(result.externalCalls, 1);
 assert.equal(result.reason, "unsupported_content_type");
 assert.equal(cancelled, true);
});

test("OFAC source matching is not misreported as independent verification of general web research", async () => {
 const previousFetch = globalThis.fetch;
 const quote = "Iranian nationals are prohibited from participating in this program";
 globalThis.fetch = async () => ({
  status: 200,
  redirected: false,
  url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
  headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
  body: new Blob(["<html><body>" + quote + "</body></html>"]).stream()
 });
 try {
  const result = await runAssistantPipeline({
   taskType: "opportunity",
   title: "Synthetic opportunity provenance test",
   sourceUrl: "https://taskmarket.dev/listing/1",
   allowExternalProcessing: false,
   allowFreeWebResearch: true,
   evidenceByField: { sanctions: "https://ofac.treasury.gov/sanctions-programs-and-country-information" },
   sanctionsEvidenceQuote: quote,
   platform: "Synthetic",
   currency: "USD",
   expectedAmount: "10"
  }, {
   modelClient: null,
   tinyFishClient: {
    configured: true,
    status: "ready",
    searchAndFetch: async () => ({
     ok: true,
     status: "completed",
     sources: [{ url: "https://research.example/result" }],
     context: "Unverified public research context."
    })
   },
   nativeEvidenceFetchImpl: globalThis.fetch,
   opportunityWorkflowEnabled: true
  });
  assert.equal(result.ok, true);
  assert.equal(result.officialEvidenceVerification.quoteMatched, true);
  assert.equal(result.officialEvidenceVerification.independentlyFetched, true);
  assert.equal(result.webResearch.status, "completed");
  assert.equal(result.webResearch.independentVerificationPerformed, false);
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(result.project.externalActionsPerformed, false);
 } finally {
  globalThis.fetch = previousFetch;
 }
});


test("Opportunity Triage runs alone and does not start downstream assistants", async () => {
 let tinyFishCalls = 0;
 let modelCalls = 0;
 const result = await runAssistantPipeline({
  taskType: "opportunity",
  id: "triage-only-no-consent",
  title: "Synthetic public creative listing",
  sourceUrl: "https://taskmarket.dev/listing/triage-only",
  allowExternalProcessing: false,
  syntheticTest: false,
  payout: "USDC",
  deposit: "نامشخص"
 }, {
  modelClient: { status: "ready", complete: async () => { modelCalls++; return { ok: true, text: "unexpected" }; } },
  tinyFishClient: { status: "ready", searchAndFetch: async () => { tinyFishCalls++; return { ok: true, status: "completed", sources: [], context: "" }; } },
  opportunityWorkflowEnabled: true
 });
 assert.equal(result.ok, true);
 assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
 assert.equal(result.stages[0].output.triageOnly, true);
 assert.equal(result.stages[0].output.officialEvidenceVerification.status, "consent_required");
 assert.equal(result.webResearch.status, "consent_required");
 assert.equal(result.modelExecution.externalCalls, 0);
 assert.equal(tinyFishCalls, 0);
 assert.equal(modelCalls, 0);
 assert.equal(result.project.externalActionsPerformed, false);
});

test("native evidence fetch never runs without separate free-web consent even when URLs are supplied", async () => {
 const previousFetch = globalThis.fetch;
 let networkCalls = 0;
 globalThis.fetch = async () => {
  networkCalls++;
  throw new Error("native fetch must not run without consent");
 };
 try {
  const result = await runAssistantPipeline({
   taskType: "opportunity",
   id: "triage-native-no-consent",
   title: "Synthetic public creative listing",
   sourceUrl: "https://taskmarket.dev/listing/no-consent",
   allowExternalProcessing: false,
   allowFreeWebResearch: false,
   syntheticTest: false,
   evidenceByField: { payout: "https://taskmarket.dev/help/payout" }
  }, {
   modelClient: null,
   tinyFishClient: { status: "unavailable" },
   opportunityWorkflowEnabled: true
  });
  assert.equal(result.ok, true);
  assert.equal(result.webResearch.status, "consent_required");
  assert.equal(result.stages[0].output.officialEvidenceVerification.status, "consent_required");
  assert.equal(networkCalls, 0);
  assert.equal(result.modelExecution.externalCalls, 0);
 } finally {
  globalThis.fetch = previousFetch;
 }
});

test("consented Opportunity Triage uses TinyFish evidence audit but still runs no other assistant", async () => {
 let tinyFishCalls = 0;
 const result = await runAssistantPipeline({
  taskType: "opportunity",
  id: "triage-only-consented",
  title: "Synthetic public creative listing",
  sourceUrl: "https://taskmarket.dev/listing/triage-only",
  allowExternalProcessing: false,
  allowFreeWebResearch: true,
  syntheticTest: false,
  payout: "USDC",
  deposit: "نامشخص"
 }, {
  modelClient: null,
  tinyFishClient: {
   configured: true,
   status: "ready",
   searchAndFetch: async () => {
    tinyFishCalls++;
    return {
     ok: true,
     status: "completed",
     sources: [{
      title: "Official payment policy",
      url: "https://taskmarket.dev/help/payments",
      fetchStatus: "fetched",
      content: "Withdrawals are processed in USDC to an external wallet."
     }],
     context: "bounded public context"
    };
   }
  },
  opportunityWorkflowEnabled: true
 });
 assert.equal(result.ok, true);
 assert.equal(tinyFishCalls, 1);
 assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
 assert.equal(result.stages[0].output.triageOnly, true);
 assert.equal(result.webResearch.evidenceAudit.independentlyVerified, false);
 assert.equal(result.webResearch.evidenceAudit.fields.find(field => field.field === "payout").status, "excerpt_found_needs_human_review");
 assert.equal(result.modelExecution.externalCalls, 0);
 assert.equal(result.project.externalActionsPerformed, false);
});


test("consented Opportunity Triage falls back to native HTTPS when free search is unavailable", async () => {
 const previousFetch = globalThis.fetch;
 let fetchCalls = 0;
 let modelCalls = 0;
 globalThis.fetch = async (url, options) => {
  fetchCalls++;
  assert.equal(options.redirect, "manual");
  return new Response("<html><p>USDC withdrawals are supported.</p></html>", {
   status: 200, headers: { "content-type": "text/html; charset=utf-8" }
  });
 };
 try {
  const result = await runAssistantPipeline({
   taskType: "opportunity",
   id: "triage-native-fallback",
   title: "Synthetic public creative listing",
   sourceUrl: "https://taskmarket.dev/listing/native-fallback",
   allowExternalProcessing: false,
   allowFreeWebResearch: true,
   syntheticTest: false,
   payout: "USDC",
   evidenceByField: { payout: "https://taskmarket.dev/help/payout" }
  }, {
   modelClient: { status: "ready", complete: async () => { modelCalls++; return { ok: true, text: "{}" }; } },
   tinyFishClient: { status: "unavailable", reason: "free_provider_unavailable" },
   nativeEvidenceFetchImpl: globalThis.fetch,
   opportunityWorkflowEnabled: true
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
  assert.equal(result.stages[0].output.triageOnly, true);
  assert.equal(result.webResearch.provider, "native_https");
  assert.equal(result.webResearch.status, "completed");
  assert.equal(result.webResearch.externalCalls, 1);
  assert.equal(result.webResearch.independentVerificationPerformed, false);
  assert.equal(result.webResearch.sources[0].fetchStatus, "fetched");
  assert.equal(result.webResearch.sources[0].url, "https://taskmarket.dev/help/payout");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(modelCalls, 0);
  assert.equal(fetchCalls, 1);
  assert.equal(result.project.externalActionsPerformed, false);
 } finally {
  globalThis.fetch = previousFetch;
 }
});

test("consented Opportunity Triage falls back to native HTTPS after a free-provider quota response", async () => {
 const previousFetch = globalThis.fetch;
 let fetchCalls = 0;
 let tinyFishCalls = 0;
 globalThis.fetch = async () => {
  fetchCalls++;
  return new Response("<p>USDC withdrawal policy.</p>", {
   status: 200, headers: { "content-type": "text/plain" }
  });
 };
 try {
  const result = await runAssistantPipeline({
   taskType: "opportunity",
   id: "triage-quota-fallback",
   title: "Synthetic public creative listing",
   sourceUrl: "https://taskmarket.dev/listing/quota-fallback",
   allowExternalProcessing: false,
   allowFreeWebResearch: true,
   syntheticTest: false,
   payout: "USDC",
   evidenceByField: { payout: "https://taskmarket.dev/help/payout" }
  }, {
   modelClient: null,
   tinyFishClient: {
    configured: true,
    status: "ready",
    searchAndFetch: async () => {
     tinyFishCalls++;
     return { ok: false, status: "http_402_free_provider_unavailable" };
    }
   },
   nativeEvidenceFetchImpl: globalThis.fetch,
   opportunityWorkflowEnabled: true
  });
  assert.equal(result.ok, true);
  assert.equal(tinyFishCalls, 1);
  assert.equal(fetchCalls, 1);
  assert.equal(result.webResearch.provider, "native_https");
  assert.equal(result.webResearch.status, "completed");
  assert.equal(result.webResearch.providerFallbackReason, "http_402_free_provider_unavailable");
  assert.equal(result.webResearch.externalCalls, 1);
  assert.equal(result.webResearch.independentVerificationPerformed, false);
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(result.project.externalActionsPerformed, false);
 } finally {
  globalThis.fetch = previousFetch;
 }
});

test("unknown KYC and residence evidence are retained for human review, not discarded", () => {
 const input={...eligibleForReview,kyc:"نامشخص",countryCheck:"هنوز بررسی نشده"};
 const r=assessOpportunity(input); const worker=assessWorkerOpportunity(input);
 assert.equal(r.status,"review_required");
 assert.equal(worker.status,"review_required");
 assert.equal(worker.catalogDisposition,"retain_for_review");
 assert.equal(r.catalogDisposition,"retain_for_review");
 assert.equal(r.visibilityLabel,"احراز هویت یا صلاحیت نامشخص؛ نیازمند بررسی");
 assert.ok(r.missingEvidence.includes("country"));
 assert.ok(r.missingEvidence.includes("kyc"));
});

test("human eligibility attestation unlocks only the separate order-approval state", () => {
 const r=assessOpportunity({...eligibleForReview,humanVerifiedEligibility:true});
 assert.equal(r.status,"ready_for_user_approval");
 assert.equal(r.evidenceVerification,"user_confirmed_not_independently_verified");
 assert.equal(r.catalogDisposition,"retain_for_review");
 assert.deepEqual(r.missingEvidence,[]);
});

test("worker keeps unconfirmed opportunity at triage and waits for separate order acceptance", async () => {
 const input={...eligibleForReview,taskType:"opportunity",title:"Verified sample opportunity",platform:"Sample",contentType:"text",product:"sample",audience:"sample",message:"sample brief",humanVerifiedEligibility:true,userAcceptedOrder:false};
 const result=await runAssistantPipeline(input,{opportunityWorkflowEnabled:true});
 assert.equal(result.project.status,"ready_for_user_approval");
 assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
});

test("worker starts downstream stages only after both human confirmations", async () => {
 const input={...eligibleForReview,taskType:"opportunity",title:"Verified sample opportunity",platform:"Sample",contentType:"text",product:"sample",audience:"sample",message:"sample brief",humanVerifiedEligibility:true,userAcceptedOrder:true};
 const result=await runAssistantPipeline(input,{opportunityWorkflowEnabled:true});
 assert.equal(result.project.status,"production_plan_ready");
 assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"]);
});

test("opportunity discovery scans remain triage-only even if both confirmations are present", async () => {
 const input={...eligibleForReview,taskType:"opportunity_scan",title:"Discovery scan",humanVerifiedEligibility:true,userAcceptedOrder:true};
 const result=await runAssistantPipeline(input,{opportunityWorkflowEnabled:true});
 assert.deepEqual(result.stages.map(stage=>stage.id),["opportunity_triage"]);
});


test("free-form residence text cannot satisfy the explicit country eligibility requirement", () => {
 const r=assessOpportunity({...eligibleForReview,countryCheck:"not sure whether Armenia is accepted",humanVerifiedEligibility:true});
 assert.equal(r.status,"review_required");
 assert.ok(r.missingEvidence.includes("country"));
 assert.notEqual(r.status,"ready_for_user_approval");
});


test("free official evidence fetch is used when TinyFish is unavailable, only with separate web consent", async () => {
 const previousFetch = globalThis.fetch;
 let requests = 0;
 let tinyFishCalls = 0;
 try {
  globalThis.fetch = async (url, options) => {
   requests++;
   assert.equal(options.redirect, "manual");
   assert.equal(String(url), "https://taskmarket.dev/help/payments");
   return new Response("<html><p>Withdrawals are processed in USDC to an external wallet.</p></html>", {
    status: 200,
    headers: { "content-type": "text/html", "content-length": "90" }
   });
  };
  const result = await runAssistantPipeline({
   taskType: "opportunity",
   id: "triage-native-free-fetch",
   title: "Public creative listing",
   platform: "Market",
   sourceUrl: "https://taskmarket.dev/listing/123",
   allowFreeWebResearch: true,
   allowExternalProcessing: false,
   syntheticTest: false,
   payout: "USDC",
   deposit: "نامشخص",
   evidenceByField: { payout: "https://taskmarket.dev/help/payments" }
  }, {
   tinyFishClient: {
    configured: false,
    status: "authorization_required",
    searchAndFetch: async () => { tinyFishCalls++; throw new Error("TinyFish must not be called"); }
   },
   modelClient: { enabled: true, status: "ready", complete: async () => { throw new Error("model consent was not granted"); } },
   nativeEvidenceFetchImpl: globalThis.fetch,
   opportunityWorkflowEnabled: true
  });
  assert.equal(result.webResearch.provider, "native_https");
  assert.equal(result.webResearch.status, "completed");
  assert.equal(result.webResearch.externalCalls, 1);
  assert.equal(result.webResearch.evidenceAudit.independentlyVerified, false);
  assert.equal(result.webResearch.evidenceAudit.fields.find(field => field.field === "payout").status, "excerpt_found_needs_human_review");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(result.stages.length, 1);
  assert.equal(result.project.externalActionsPerformed, false);
  assert.equal(requests, 1);
  assert.equal(tinyFishCalls, 0);
 } finally {
  globalThis.fetch = previousFetch;
 }
});


test("native HTTPS evidence fallback performs zero requests without separate free-web consent", async () => {
 const previousFetch = globalThis.fetch;
 let fetchCalls = 0;
 try {
  globalThis.fetch = async () => { fetchCalls += 1; throw new Error("network access must remain disabled without consent"); };
  const result = await runAssistantPipeline({
   taskType: "opportunity",
   id: "triage-no-web-consent-native-fallback",
   title: "Synthetic public listing without web consent",
   sourceUrl: "https://taskmarket.dev/listing/consent-check",
   allowFreeWebResearch: false,
   allowExternalProcessing: false,
   syntheticTest: false,
   evidenceByField: { payout: "https://taskmarket.dev/help/payout" }
  }, {
   tinyFishClient: { configured: false, status: "authorization_required", searchAndFetch: async () => { throw new Error("TinyFish must not run"); } },
   modelClient: null,
   opportunityWorkflowEnabled: true
  });
  assert.equal(result.ok, true);
  assert.equal(result.webResearch.status, "consent_required");
  assert.equal(result.officialEvidenceVerification.status, "consent_required");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(fetchCalls, 0);
  assert.equal(result.project.externalActionsPerformed, false);
 } finally {
  globalThis.fetch = previousFetch;
 }
});


test("official sanctions verifier fails closed without an injected DNS-pinned transport", async () => {
 const previousFetch = globalThis.fetch;
 let ambientFetchCalls = 0;
 globalThis.fetch = async () => {
  ambientFetchCalls++;
  throw new Error("ambient Edge fetch must never be used");
 };
 try {
  const result = await verifyOfficialSanctionsEvidence({
   url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
   quote: "Iranian nationals are prohibited from participating in this program"
  });
  assert.equal(result.status, "native_transport_unavailable");
  assert.equal(result.independentlyFetched, false);
  assert.equal(result.quoteMatched, false);
  assert.equal(result.externalCalls, 0);
  assert.equal(result.reason, "connection_level_dns_pinning_transport_required");
  assert.equal(ambientFetchCalls, 0);
 } finally {
  globalThis.fetch = previousFetch;
 }
});


test("official verifier accepts a successful response from the pinned transport without ambient fetch metadata", async () => {
 const quote = "Iranian nationals are prohibited from participating in this program";
 const result = await verifyOfficialSanctionsEvidence({
  url: "https://ofac.treasury.gov/sanctions-programs-and-country-information",
  quote
 }, {
  fetchImpl: async () => new Response("<html><body>" + quote + "</body></html>", {
   status: 200,
   headers: { "content-type": "text/html; charset=utf-8" }
  })
 });
 assert.equal(result.status, "official_page_quote_matched");
 assert.equal(result.independentlyFetched, true);
 assert.equal(result.quoteMatched, true);
 assert.equal(result.externalCalls, 1);
});
