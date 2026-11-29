import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { runAssistantPipeline } from "./assistant-pipeline.mjs";
import { createAssistantModelClient } from "./ai-model-adapter.mjs";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const modelClient = createAssistantModelClient({
  enabled: Deno.env.get("AI_ASSISTANTS_ENABLED") === "true",
  apiKey: Deno.env.get("AI_MODEL_API_KEY") || "",
  model: Deno.env.get("AI_MODEL_NAME") || "",
  baseUrl: Deno.env.get("AI_MODEL_BASE_URL") || "",
  timeoutMs: 20_000
});

function constantTimeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const supplied = req.headers.get("x-assistant-worker-secret") || "";
  const { data: expected, error: secretError } = await admin.rpc("get_assistant_worker_secret");
  if (secretError || typeof expected !== "string" || !constantTimeEqual(supplied, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const requestBody = await req.json().catch(() => ({}));
  if (requestBody?.action === "diagnostics") {
    const enabledConfigured = Deno.env.get("AI_ASSISTANTS_ENABLED") === "true";
    const apiKeyConfigured = Boolean(Deno.env.get("AI_MODEL_API_KEY")?.trim());
    const modelConfigured = Boolean(Deno.env.get("AI_MODEL_NAME")?.trim());
    const baseUrlConfigured = Boolean(Deno.env.get("AI_MODEL_BASE_URL")?.trim());
    const providerReady = enabledConfigured && apiKeyConfigured && modelConfigured && baseUrlConfigured && modelClient.status === "ready";
    let providerConnectivity = "not_tested";
    let providerHttpStatus: number | null = null;

    if (requestBody?.testProvider === true && providerReady) {
      const probe = await modelClient.complete({
        system: "Reply with exactly OK. This is a connectivity check. Do not include any other text.",
        user: "Connectivity check. Reply with exactly OK.",
        maxTokens: 100
      });
      providerConnectivity = probe.ok ? "connected" : probe.reason || "connection_failed";
      providerHttpStatus = typeof probe.status === "number" ? probe.status : null;
    } else if (requestBody?.testProvider === true && !providerReady) {
      providerConnectivity = "not_ready";
    }

    return Response.json({
      ok: true,
      diagnostics: {
        AI_ASSISTANTS_ENABLED: enabledConfigured,
        AI_MODEL_API_KEY: apiKeyConfigured,
        AI_MODEL_NAME: modelConfigured,
        AI_MODEL_BASE_URL: baseUrlConfigured,
        providerReady,
        providerConnectivity,
        providerHttpStatus
      }
    });
  }

  const { data: jobs, error: claimError } = await admin.rpc("claim_assistant_jobs", { p_limit: 1 });
  if (claimError) return Response.json({ error: "Could not claim assistant jobs" }, { status: 500 });

  let completed = 0;
  let failed = 0;
  const requiredAssistantConsents = [
    "opportunity_triage",
    "creative_production",
    "quality_review",
    "delivery_preparation",
    "earnings_audit"
  ];

  for (const job of jobs || []) {
    try {
      // The five in-app consent switches are persisted per user and assistant.
      // Use them as the source of truth instead of looking only for a transient
      // allowExternalProcessing flag in the queued payload.
      const { data: consentRows, error: consentError } = await admin
        .from("assistant_consents")
        .select("assistant_id, granted")
        .eq("user_id", job.owner_id);

      if (consentError) throw new Error("Could not verify saved assistant consents.");

      const grants = new Map((consentRows || []).map((row: { assistant_id: string; granted: boolean }) => [row.assistant_id, row.granted]));
      const allFiveConsentsGranted = requiredAssistantConsents.every(id => grants.get(id) === true);
      const payload = {
        ...(job.payload || {}),
        // An explicit per-job denial always wins; otherwise all five saved
        // assistant consents authorize only the privacy-filtered advisory briefs.
        allowExternalProcessing: job.payload?.allowExternalProcessing === false
          ? false
          : allFiveConsentsGranted
      };

      const result = await runAssistantPipeline(payload, { modelClient });
      if (!result?.ok) throw new Error(result?.error || "Assistant pipeline returned an invalid result");
      const { error } = await admin.rpc("finish_assistant_job", {
        p_job_id: job.id,
        p_status: "review_required",
        p_result: result,
        p_error: null
      });
      if (error) throw error;
      completed++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown assistant worker error";
      await admin.rpc("finish_assistant_job", {
        p_job_id: job.id,
        p_status: "failed",
        p_result: null,
        p_error: message.slice(0, 1800)
      });
      failed++;
    }
  }

  return Response.json({
    ok: true, claimed: (jobs || []).length, completed, failed,
    modelProviderStatus: modelClient.status
  });
});
