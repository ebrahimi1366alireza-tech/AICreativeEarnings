import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { runAssistantPipeline } from "./assistant-pipeline.mjs";
import { normalizeHumanCheckpoint } from "./task-execution-router.mjs";
import { createAssistantCheckpoint, validateAssistantCheckpoint } from "./job-checkpoint.mjs";
import { createAssistantModelClient } from "./ai-model-adapter.mjs";
import { createGeminiImageExecutor } from "./gemini-image-executor.mjs";
import { REQUIRED_ASSISTANT_CONSENTS, shouldAllowExternalProcessing } from "./assistant-consent.mjs";
import { buildDiscoveredOpportunityJob, selectNewDiscoveryItems, selectWorkspaceBacklogItems } from "./discovery-scheduler.mjs";
import { loadOwnedTextAssetContent } from "./owned-text-asset-loader.mjs";
import { combineTaskSourceText } from "./task-source-text.mjs";
import { buildAssistantWorkerDiagnostics } from "./assistant-worker-diagnostics.mjs";
import { persistPrivateTaskArtifact } from "./task-artifact-storage.mjs";
import { resolveAssistantUsagePolicy } from "./assistant-usage-policy.mjs";
import { pinnedDenoHttpsFetch } from "./deno-pinned-https-fetch.mjs";
import { createSelfHostedBrowserRelayClient } from "./self-hosted-browser-relay-adapter.mjs";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const assistantUsagePolicy = resolveAssistantUsagePolicy(Deno.env);
// TinyFish Search/Fetch remains disconnected while the account wallet is blocked.
const tinyFishResearchClient = null;
// TinyFish Browser/Agent are hard-disabled; no client is constructed.
const tinyFishBrowserClient = null;
const selfHostedBrowserClient = createSelfHostedBrowserRelayClient(Deno.env);

const modelClient = createAssistantModelClient({
  enabled: Deno.env.get("AI_ASSISTANTS_ENABLED") === "true" && assistantUsagePolicy.textModel.authorized,
  apiKey: Deno.env.get("AI_MODEL_API_KEY") || Deno.env.get("AI_ASSISTANT_API_KEY") || "",
  model: Deno.env.get("AI_MODEL_NAME") || Deno.env.get("AI_ASSISTANT_MODEL") || "",
  baseUrl: Deno.env.get("AI_MODEL_BASE_URL") || Deno.env.get("AI_ASSISTANT_BASE_URL") || "",
  timeoutMs: 12_000
});

// Isolated, opt-in Ergo probe. It never replaces Gemini or enters scheduled jobs.
const ergoModelClient = createAssistantModelClient({
  enabled: Deno.env.get("ERGO_ASSISTANT_ENABLED") === "true" && assistantUsagePolicy.ergoModel.authorized,
  apiKey: Deno.env.get("ERGO_MODEL_API_KEY") || "",
  model: Deno.env.get("ERGO_MODEL_NAME") || "amazon/ergo-1.0",
  baseUrl: Deno.env.get("ERGO_MODEL_BASE_URL") || "https://ai-gateway.vercel.sh/v1",
  gatewayProviderOnly: ["bedrock"],
  timeoutMs: 30_000
});

const imageExecutor = createGeminiImageExecutor({
  enabled: Deno.env.get("AI_IMAGE_GENERATION_ENABLED") === "true" && assistantUsagePolicy.imageModel.authorized,
  apiKey: Deno.env.get("AI_IMAGE_MODEL_API_KEY") || Deno.env.get("AI_MODEL_API_KEY") || "",
  model: Deno.env.get("AI_IMAGE_MODEL_NAME") || "gemini-3.1-flash-image",
  timeoutMs: 120_000
});

async function persistGeneratedMedia(input: {
  ownerId?: string;
  title: string;
  orderId?: string;
  brief: string;
  mimeType: string;
  bytes: Uint8Array;
  model: string;
  capability: string;
}) {
  const { ownerId, title, orderId, brief, mimeType, bytes, model, capability } = input;
  if (!ownerId || !(bytes instanceof Uint8Array) || bytes.length < 16 || bytes.length > 24 * 1024 * 1024) {
    return { ok: false, reason: "generated_media_payload_invalid" };
  }
  const extensions: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
  const extension = extensions[mimeType];
  if (!extension) return { ok: false, reason: "generated_media_type_unsupported" };

  let resolvedOrderId = "";
  if (typeof orderId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    const { data: existingOrder, error } = await admin.from("production_orders")
      .select("id").eq("id", orderId).eq("owner_id", ownerId).maybeSingle();
    if (error) return { ok: false, reason: "production_order_lookup_failed" };
    if (existingOrder?.id) resolvedOrderId = existingOrder.id;
  }
  let createdOrder = false;
  if (!resolvedOrderId) {
    const { data: order, error } = await admin.from("production_orders").insert({
      owner_id: ownerId,
      title: String(title || "AI generated image").slice(0, 180),
      brief: String(brief || "").slice(0, 4000),
      content_type: "image",
      status: "draft",
      currency: "USD",
      notes: "Created by the opt-in five-assistant task executor. No external client delivery was performed."
    }).select("id").single();
    if (error || !order?.id) return { ok: false, reason: "production_order_create_failed" };
    resolvedOrderId = order.id;
    createdOrder = true;
  }

  const safeTitle = String(title || "generated-image").normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "generated-image";
  const fileName = safeTitle + "." + extension;
  const storagePath = ownerId + "/" + resolvedOrderId + "/" + crypto.randomUUID() + "-" + fileName;
  const { error: uploadError } = await admin.storage.from("client-deliverables").upload(storagePath, bytes, {
    contentType: mimeType,
    upsert: false
  });
  if (uploadError) {
    if (createdOrder) await admin.from("production_orders").delete().eq("id", resolvedOrderId).eq("owner_id", ownerId);
    return { ok: false, reason: "generated_media_storage_failed" };
  }

  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  const generatedAt = new Date().toISOString();
  const { data: asset, error: assetError } = await admin.from("assets").insert({
    owner_id: ownerId,
    order_id: resolvedOrderId,
    asset_type: "draft",
    file_name: fileName,
    storage_path: storagePath,
    mime_type: mimeType,
    file_size_bytes: bytes.byteLength,
    metadata: {
      sha256,
      source: "assistant_generated",
      signature_checked: true,
      model,
      capability,
      generated_at: generatedAt,
      human_visual_review_required: true
    }
  }).select("id").single();
  if (assetError || !asset?.id) {
    await admin.storage.from("client-deliverables").remove([storagePath]);
    if (createdOrder) await admin.from("production_orders").delete().eq("id", resolvedOrderId).eq("owner_id", ownerId);
    return { ok: false, reason: "generated_media_asset_record_failed" };
  }
  return { ok: true, assetId: asset.id, orderId: resolvedOrderId, fileName, sha256, generatedAt };
}

async function persistGeneratedTextArtifact(input: { ownerId: string; jobId: string; leaseToken: string; content: string; metadata: Record<string, unknown> }) {
  return persistPrivateTaskArtifact({ admin, ...input });
}

const DISCOVERY_ENDPOINT = "https://ai-creative-earnings.vercel.app/api/opportunities/discover";

function constantTimeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function enqueueNewOpportunities() {
  const { data: consentRows, error: consentError } = await admin
    .from("assistant_consents")
    .select("user_id, assistant_id")
    .eq("granted", true);
  if (consentError) return { queued: 0, warning: "Could not read assistant discovery permissions." };

  const grantsByUser = new Map<string, Set<string>>();
  for (const row of consentRows || []) {
    if (!row?.user_id || !row?.assistant_id) continue;
    const grants = grantsByUser.get(row.user_id) || new Set<string>();
    grants.add(row.assistant_id);
    grantsByUser.set(row.user_id, grants);
  }
  const owners = [...grantsByUser.entries()]
    .filter(([, grants]) => REQUIRED_ASSISTANT_CONSENTS.every((id) => grants.has(id)))
    .map(([ownerId]) => ownerId);
  if (!owners.length) return { queued: 0, warning: null };

  let discovery: any = null;
  let discoveryWarning: string | null = null;
  try {
    const endpoint = new URL(DISCOVERY_ENDPOINT);
    // A minute bucket bypasses the CDN response cache; source feeds remain cached
    // by their own conservative revalidation windows in the Next.js route.
    endpoint.searchParams.set("scheduler_tick", String(Math.floor(Date.now() / 60_000)));
    const response = await fetch(endpoint, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7_500)
    });
    if (!response.ok) throw new Error(`Discovery endpoint returned HTTP ${response.status}`);
    discovery = await response.json();
  } catch (error) {
    discoveryWarning = error instanceof Error ? error.message.slice(0, 240) : "Discovery endpoint unavailable.";
  }

  const liveItems = Array.isArray(discovery?.jobs) ? discovery.jobs : [];
  let queued = 0;
  const warnings: string[] = [];
  if (discoveryWarning) warnings.push(discoveryWarning);

  for (const ownerId of owners) {
    // The worker handles one queued item per invocation. The production cron runs
    // every 15 minutes, 24 hours a day (UTC; same all-day coverage in Armenia), keeping each invocation bounded.
    const { data: existingRows, error: existingError } = await admin
      .from("assistant_jobs")
      .select("payload")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (existingError) {
      warnings.push("Could not read recent jobs for deduplication.");
      continue;
    }

    // Backfill only individual Taskmarket creative/request listings already saved
    // in the owner's workspace. General employment, category pages, and monetization
    // programs are intentionally excluded from this queue.
    const { data: workspaceRow, error: workspaceError } = await admin
      .from("workspace_state")
      .select("data")
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (workspaceError) warnings.push("Could not read saved workspace opportunities.");
    const workspaceItems = selectWorkspaceBacklogItems(workspaceRow?.data?.opportunities);

    // Existing workspace backlog is prioritized before newly discovered feed items.
    // URL deduplication prevents previously reviewed tasks from being re-enqueued.
    const selected = selectNewDiscoveryItems(
      [...workspaceItems, ...liveItems],
      (existingRows || []).map((row) => row.payload),
      1
    );
    if (!selected.length) continue;

    const id = crypto.randomUUID();
    let job;
    try {
      job = buildDiscoveredOpportunityJob(selected[0], id);
    } catch {
      warnings.push("A discovered listing failed payload validation.");
      continue;
    }

    const { error: insertError } = await admin.from("assistant_jobs").insert({
      id,
      owner_id: ownerId,
      title: job.title,
      payload: job.payload,
      status: "queued"
    });
    if (insertError) {
      // Concurrent worker invocations can select the same feed item. The database
      // unique index on owner_id + discovery_key makes scheduled inserts race-safe.
      // Treat a duplicate as an already-enqueued listing, not a worker failure.
      if (insertError.code !== "23505") {
        warnings.push("A discovered listing could not be added to the queue.");
      }
      continue;
    }
    queued++;
    // The worker claims at most one job per invocation. Keep discovery at the same
    // rate so multiple opted-in owners cannot create an unbounded backlog.
    break;
  }

  if (!liveItems.length && !discoveryWarning) {
    warnings.push("No new public creative freelance/request listings returned.");
  }
  return { queued, warning: warnings.length ? warnings.join(" ") : null };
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
    const diagnostics = await buildAssistantWorkerDiagnostics({
      env: Deno.env,
      modelClient,
      imageExecutor,
      ergoModelClient,
      tinyFishResearchClient,
      tinyFishBrowserClient,
      selfHostedBrowserClient,
      requestBody
    });
    return Response.json({ ok: true, diagnostics });
  }

  // Opportunity discovery is intentionally hard-disabled until the owner explicitly resumes it.
  // The action field is ignored even if supplied by a caller or a scheduled invocation.
  const OPPORTUNITY_DISCOVERY_ENABLED = false;
  const discoveryResult = OPPORTUNITY_DISCOVERY_ENABLED && requestBody?.action === "discover_and_process"
    ? await enqueueNewOpportunities()
    : { queued: 0, warning: "Opportunity discovery is paused; existing task jobs only." };
  const { data: jobs, error: claimError } = await admin.rpc("claim_assistant_jobs_with_lease", { p_limit: 1 });
  if (claimError) {
    return Response.json({
      error: "Could not claim assistant jobs",
      discoveryQueued: discoveryResult.queued,
      discoveryWarning: discoveryResult.warning
    }, { status: 500 });
  }

  let completed = 0;
  let pausedForHuman = 0;
  let failed = 0;
  for (const job of jobs || []) {
    const leaseToken = typeof job.lease_token === "string" ? job.lease_token : null;
    if (!leaseToken) {
      console.error("Claimed assistant job has no lease token; leaving it for safe recovery.", job.id);
      failed++;
      continue;
    }
    let latestCheckpoint: any = job.checkpoint || null;
    let resumeCheckpoint: any = null;
    if (latestCheckpoint) {
      const validation = validateAssistantCheckpoint(latestCheckpoint, {
        jobId: job.id, ownerId: job.owner_id, checkpointKey: job.checkpoint_key
      });
      if (!validation.ok) {
        await admin.rpc("quarantine_assistant_job_checkpoint", {
          p_job_id: job.id, p_owner_id: job.owner_id, p_lease_token: leaseToken,
          p_error: "Persisted assistant checkpoint failed validation: " + validation.reason
        });
        failed++;
        continue;
      }
      resumeCheckpoint = validation.checkpoint;
    }
    const onCheckpoint = async ({ stage, completedStages, resumeData }: any) => {
      const checkpoint = createAssistantCheckpoint({
        jobId: job.id, ownerId: job.owner_id, checkpointKey: crypto.randomUUID(),
        stage, completedStages, resumeData
      });
      const { data, error } = await admin.rpc("save_assistant_job_checkpoint", {
        p_job_id: job.id, p_owner_id: job.owner_id,
        p_lease_token: leaseToken, p_checkpoint: checkpoint
      });
      if (error || data !== true) throw error || new Error("Checkpoint save lost its lease.");
      latestCheckpoint = checkpoint;
      resumeCheckpoint = checkpoint;
    };
    const onBrowserPreview = async ({ url: previewUrl, runId: browserRunId }: { url: string | null; runId: string | null }) => {
      await onCheckpoint({
        stage: "task_execution_prepare",
        completedStages: [],
        resumeData: previewUrl ? {
          browserPreviewUrl: previewUrl,
          browserRunId: browserRunId || null,
          browserPreviewExpiresAt: new Date(Date.now() + 75_000).toISOString()
        } : { browserPreviewUrl: null, browserRunId: null, browserPreviewExpiresAt: null }
      });
    };
    try {
      const { data: consentRows, error: consentError } = await admin
        .from("assistant_consents")
        .select("assistant_id, granted")
        .eq("user_id", job.owner_id);

      if (consentError) throw new Error("Could not verify saved assistant consents.");

      const payload = {
        ...(job.payload || {}),
        // Scheduled discovery only queues for owners with all five saved assistant opt-ins.
        // Re-check every grant at execution time so revoked consent immediately blocks model calls.
        allowExternalProcessing: shouldAllowExternalProcessing(job.payload, consentRows, assistantUsagePolicy.textModel)
      };

      // Re-check every attached asset against the job owner in the service-side worker.
      // Storage paths and signed URLs are never accepted from the queued client payload.
      const requestedAssetRefs = Array.isArray(payload.assetRefs) ? payload.assetRefs : [];
      if (requestedAssetRefs.length) {
        if (requestedAssetRefs.length > 10 || requestedAssetRefs.some((asset: any) =>
          typeof asset?.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(asset.id)
        )) throw new Error("Attached asset reference validation failed.");
        const assetIds = requestedAssetRefs.map((asset: any) => asset.id);
        const { data: ownedAssets, error: assetError } = await admin
          .from("assets")
          .select("id,owner_id,order_id,asset_type,file_name,storage_path,mime_type,file_size_bytes,metadata")
          .eq("owner_id", job.owner_id)
          .in("id", assetIds);
        if (assetError || !Array.isArray(ownedAssets) || ownedAssets.length !== assetIds.length) {
          throw new Error("One or more attached assets are unavailable to this owner.");
        }
        const requestedOrderId = typeof payload.orderId === "string" ? payload.orderId : "";
        if (requestedOrderId && ownedAssets.some((asset: any) => asset.order_id !== requestedOrderId)) {
          throw new Error("Attached assets do not belong to the requested production order.");
        }
        payload.assetRefs = ownedAssets.map((asset: any) => ({
          id: asset.id,
          orderId: asset.order_id,
          assetType: asset.asset_type,
          fileName: asset.file_name,
          mimeType: asset.mime_type,
          sizeBytes: asset.file_size_bytes,
          sha256: typeof asset.metadata?.sha256 === "string" ? asset.metadata.sha256 : null,
          signatureChecked: asset.metadata?.signature_checked === true
        }));
        const extractedAttachments = await loadOwnedTextAssetContent({
          ownerId: job.owner_id,
          assets: ownedAssets,
          download: async (storagePath: string) => {
            const { data, error } = await admin.storage.from("client-deliverables").download(storagePath);
            if (error || !data) throw new Error("Attached text asset download failed.");
            return data;
          }
        });
        payload.assetTextExtraction = {
          extractedCount: extractedAttachments.extractedCount || 0,
          skippedCount: extractedAttachments.skippedCount || 0,
          attachments: extractedAttachments.attachments || []
        };
        if (extractedAttachments.ok && extractedAttachments.sourceText) {
          payload.sourceText = combineTaskSourceText(payload.sourceText, extractedAttachments.sourceText);
        }
      }

      const checkpoint = normalizeHumanCheckpoint(payload.humanCheckpoint);
      if (payload.humanCheckpoint && !checkpoint) {
        throw new Error("The requested human checkpoint failed validation.");
      }
      if (checkpoint) {
        const pauseCheckpoint = createAssistantCheckpoint({
          jobId: job.id, ownerId: job.owner_id, checkpointKey: crypto.randomUUID(),
          stage: "task_execution_prepare", completedStages: [],
          resumeData: { humanActionRequired: true, actionType: checkpoint.actionType }
        });
        const paused = await admin.rpc("pause_assistant_job_for_human", {
          p_job_id: job.id, p_owner_id: job.owner_id,
          p_lease_token: leaseToken, p_checkpoint: pauseCheckpoint
        });
        if (paused.error || paused.data !== true) {
          throw paused.error || new Error("Could not atomically pause the job for human action.");
        }
        latestCheckpoint = pauseCheckpoint;
        const { data: handoffId, error: handoffError } = await admin.rpc("create_assistant_human_handoff", {
          p_job_id: job.id, p_action_type: checkpoint.actionType,
          p_title: checkpoint.title, p_description: checkpoint.description,
          p_provider_url: checkpoint.providerUrl, p_platform: checkpoint.platform || null,
          p_opportunity_id: checkpoint.opportunityId || null, p_expires_at: checkpoint.expiresAt || null
        });
        if (handoffError || typeof handoffId !== "string") {
          throw new Error("Job was paused, but its human handoff could not be persisted.");
        }
        pausedForHuman++;
        continue;
      }

      // The Vercel API already enforces the owner email + production feature flag.
      // Also bind the worker-side test path to the database owner UUID so it can
      // run without duplicating a Supabase Edge Function secret.
      const opportunityTriageJob =
        ["opportunity", "client_opportunity", "opportunity_scan"].includes(payload?.taskType);
      const result = await runAssistantPipeline(payload, {
        opportunityWorkflowEnabled: opportunityTriageJob,
        modelClient,
        // Search/Fetch is held off while the TinyFish wallet is negative;
        // never probe the provider or rely on a quota response as a fallback trigger.
        tinyFishClient: null,
        nativeEvidenceFetchImpl: pinnedDenoHttpsFetch,
        tinyFishBrowserClient,
        selfHostedBrowserClient,
        imageExecutor,
        persistMedia: persistGeneratedMedia,
        persistTextArtifact: (artifact) => persistGeneratedTextArtifact({
          ...artifact,
          ownerId: job.owner_id,
          jobId: job.id,
          leaseToken
        }),
        requireDurableArtifactPersistence: true,
        ownerId: job.owner_id,
        jobId: job.id,
        resumeCheckpoint,
        onCheckpoint,
        onBrowserPreview
      });
      if (!result?.ok) throw new Error(result?.error || "Assistant pipeline returned an invalid result");
      const { error } = await admin.rpc("finish_assistant_job_with_lease", {
        p_job_id: job.id, p_lease_token: leaseToken,
        p_status: "review_required", p_result: result, p_error: null
      });
      if (error) throw error;
      completed++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown assistant worker error";
      if ((error as any)?.checkpointPauseRequired === true) {
        let safelyPaused = false;
        if (latestCheckpoint) {
          const paused = await admin.rpc("pause_assistant_job_for_human", {
            p_job_id: job.id, p_owner_id: job.owner_id,
            p_lease_token: leaseToken, p_checkpoint: latestCheckpoint
          });
          safelyPaused = !paused.error && paused.data === true;
        }
        if (safelyPaused) {
          // The job is now durably paused for human review, not failed.
          pausedForHuman++;
        } else {
          await admin.rpc("quarantine_assistant_job_checkpoint", {
            p_job_id: job.id, p_owner_id: job.owner_id, p_lease_token: leaseToken,
            p_error: message.slice(0, 1000)
          });
          failed++;
        }
        continue;
      }
      const { error: finishError } = await admin.rpc("finish_assistant_job_with_lease", {
        p_job_id: job.id, p_lease_token: leaseToken,
        p_status: "failed", p_result: null, p_error: message.slice(0, 1800)
      });
      if (finishError) console.warn("Job failure was not recorded because the lease was no longer current.", job.id);
      failed++;
    }
  }

  return Response.json({
    ok: true,
    discoveryQueued: discoveryResult.queued,
    discoveryWarning: discoveryResult.warning,
    claimed: (jobs || []).length,
    completed,
    pausedForHuman,
    failed,
    modelProviderStatus: modelClient.status
  });
});
