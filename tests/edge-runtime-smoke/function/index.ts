declare const Deno: any;

import { pinnedDenoHttpsFetch } from "../../../supabase/functions/assistant-jobs-worker/deno-pinned-https-fetch.mjs";
import { fetchOfficialEvidence } from "../../../supabase/functions/assistant-jobs-worker/official-evidence-fetcher.mjs";
import { runAssistantPipeline } from "../../../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

function normalizeText(value: unknown) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

Deno.serve(async () => {
  const ofacUrl = "https://ofac.treasury.gov/sanctions-programs-and-country-information";
  const fetchedEvidence: any = await fetchOfficialEvidence({
    sourceUrl: ofacUrl,
    evidenceByField: { sanctions: ofacUrl }
  }, {
    fetchImpl: pinnedDenoHttpsFetch,
    allowedRootHosts: new Set(["ofac.treasury.gov"])
  } as any);
  if (fetchedEvidence.status !== "completed" || fetchedEvidence.externalCalls !== 1 ||
      fetchedEvidence.sources?.[0]?.fetchStatus !== "fetched") {
    throw new Error("OFAC official-evidence fetcher smoke failed: " + String(fetchedEvidence.status));
  }
  const pageText = normalizeText(fetchedEvidence.sources[0].content);
  const iranIndex = pageText.indexOf("iran");
  if (iranIndex < 0) throw new Error("OFAC page did not contain the Iran program entry");
  const quote = pageText.slice(Math.max(0, iranIndex - 40), Math.min(pageText.length, iranIndex + 60)).trim();
  if (quote.length < 24) throw new Error("Could not construct a sufficiently long official quote");

  const runPipeline: any = runAssistantPipeline;
  const result: any = await runPipeline({
    taskType: "opportunity",
    id: "edge-runtime-pinned-evidence-smoke",
    title: "Synthetic public opportunity for transport smoke",
    platform: "Upwork",
    sourceUrl: "https://upwork.com/listing/edge-runtime-smoke",
    currency: "USD",
    expectedAmount: "1",
    allowFreeWebResearch: true,
    allowExternalProcessing: false,
    syntheticTest: false,
    evidenceByField: { sanctions: ofacUrl },
    sanctionsEvidenceQuote: quote
  }, {
    nativeEvidenceFetchImpl: pinnedDenoHttpsFetch,
    tinyFishClient: null,
    opportunityWorkflowEnabled: true
  });

  const verification = result.officialEvidenceVerification || {};
  const passed = result.ok === true &&
    result.stages?.some((stage: any) => stage.id === "opportunity_triage") &&
    verification.status === "official_page_quote_matched" &&
    verification.independentlyFetched === true &&
    verification.quoteMatched === true &&
    verification.externalCalls === 1 &&
    result.modelExecution?.externalCalls === 0 &&
    result.project?.externalActionsPerformed === false;

  return Response.json({
    passed,
    evidenceFetchStatus: fetchedEvidence.status || null,
    evidenceFetchExternalCalls: fetchedEvidence.externalCalls || 0,
    evidenceFetchSourceStatus: fetchedEvidence.sources?.[0]?.fetchStatus || null,
    triageStage: result.stages?.[0]?.id || null,
    verificationStatus: verification.status || null,
    independentlyFetched: verification.independentlyFetched === true,
    quoteMatched: verification.quoteMatched === true,
    verificationExternalCalls: verification.externalCalls || 0,
    modelExternalCalls: result.modelExecution?.externalCalls ?? null,
    externalActionsPerformed: result.project?.externalActionsPerformed ?? null
  });
});
