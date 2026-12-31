import { readBoundedResponseBytes, readBoundedResponseJson } from "./bounded-response.mjs";
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const MAX_WORKFLOW_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const IMAGE_MIMES = Object.freeze({
  "image/png": (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/jpeg": (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP"
});

function isLoopback(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname.toLowerCase()) &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}

export function resolveLocalImageRuntimeConfig(env = process.env) {
  let baseUrl = String(env.CREATIVE_LOCAL_IMAGE_URL || "http://127.0.0.1:8188").trim();
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
  const workflowRaw = String(env.CREATIVE_LOCAL_IMAGE_WORKFLOW_JSON || "");
  const promptNodeId = String(env.CREATIVE_LOCAL_IMAGE_PROMPT_NODE_ID || "").trim();
  const promptInput = String(env.CREATIVE_LOCAL_IMAGE_PROMPT_INPUT || "text").trim();
  const timeoutMs = Number(env.CREATIVE_LOCAL_IMAGE_TIMEOUT_MS || 180_000);
  if (!isLoopback(baseUrl)) return { ready: false, reason: "image_runtime_must_be_loopback_only" };
  if (!workflowRaw || workflowRaw.length > MAX_WORKFLOW_BYTES) return { ready: false, reason: "local_image_workflow_missing_or_too_large" };
  if (!promptNodeId || !promptInput) return { ready: false, reason: "image_prompt_node_not_configured" };
  if (!Number.isFinite(timeoutMs) || timeoutMs < 5_000 || timeoutMs > 600_000) return { ready: false, reason: "invalid_image_timeout" };
  let workflow;
  try { workflow = JSON.parse(workflowRaw); } catch { return { ready: false, reason: "invalid_image_workflow_json" }; }
  if (!workflow || typeof workflow !== "object" || Array.isArray(workflow) || !workflow[promptNodeId] ||
      !workflow[promptNodeId].inputs || typeof workflow[promptNodeId].inputs !== "object" ||
      !(promptInput in workflow[promptNodeId].inputs)) {
    return { ready: false, reason: "image_prompt_node_not_found" };
  }
  return { ready: true, baseUrl, workflow, promptNodeId, promptInput, timeoutMs };
}

function collectImageOutputs(historyEntry) {
  const outputs = [];
  for (const [nodeId, node] of Object.entries(historyEntry?.outputs || {})) {
    for (const item of Array.isArray(node?.images) ? node.images : []) {
      if (!item || typeof item.filename !== "string" || !item.filename || item.filename.length > 240 || item.filename.includes("/") || item.filename.includes(String.fromCharCode(92)) || item.filename.includes("..")) continue;
      const subfolder = typeof item.subfolder === "string" ? item.subfolder : "";
      const type = typeof item.type === "string" ? item.type : "output";
      if (subfolder.includes("..") || subfolder.includes(String.fromCharCode(92)) || subfolder.startsWith("/") || !["output", "temp"].includes(type)) continue;
      outputs.push({ nodeId, filename: item.filename, subfolder, type });
    }
  }
  return outputs;
}

export async function generateLocalImage(brief = {}, options = {}) {
  const config = options.config || resolveLocalImageRuntimeConfig(options.env || process.env);
  if (!config.ready) return { ok: false, status: "runtime_unavailable", reason: config.reason };
  const prompt = String(brief.sourceText || brief.brief || brief.prompt || "").trim();
  if (!prompt) return { ok: false, status: "invalid_brief", reason: "creative_brief_required" };
  if (prompt.length > 12_000) return { ok: false, status: "invalid_brief", reason: "creative_brief_too_long" };
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") return { ok: false, status: "runtime_unavailable", reason: "fetch_unavailable" };

  const workflow = structuredClone(config.workflow);
  workflow[config.promptNodeId].inputs[config.promptInput] = prompt;
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(options.signal?.reason);
  if (options.signal?.aborted) abortFromCaller();
  else options.signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const queued = await fetchImpl(config.baseUrl + "/prompt", {
      method: "POST", redirect: "error",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ prompt: workflow })
    });
    if (!queued.ok) return { ok: false, status: "runtime_error", reason: "local_image_queue_rejected" };
    const queuedResult = await readBoundedResponseJson(queued);
    if (!queuedResult.ok) return { ok: false, status: "runtime_error", reason: queuedResult.reason === "response_too_large" ? "response_too_large" : "local_image_queue_response_invalid" };
    const promptId = queuedResult.data?.prompt_id;
    if (typeof promptId !== "string" || !/^[a-f0-9-]{16,64}$/i.test(promptId)) {
      return { ok: false, status: "runtime_error", reason: "local_image_queue_response_invalid" };
    }

    const deadline = Date.now() + config.timeoutMs;
    let outputs = [];
    while (Date.now() < deadline) {
      const response = await fetchImpl(config.baseUrl + "/history/" + encodeURIComponent(promptId), {
        method: "GET", redirect: "error", signal: controller.signal, headers: { accept: "application/json" }
      });
      if (!response.ok) return { ok: false, status: "runtime_error", reason: "local_image_history_unavailable" };
      const historyResult = await readBoundedResponseJson(response);
      if (!historyResult.ok) return { ok: false, status: "runtime_error", reason: historyResult.reason === "response_too_large" ? "response_too_large" : "local_image_history_unavailable" };
      const entry = historyResult.data?.[promptId];
      if (entry?.status?.status_str === "error") return { ok: false, status: "runtime_error", reason: "local_image_generation_failed" };
      outputs = collectImageOutputs(entry);
      if (outputs.length) {
        return {
          ok: true, status: "review_required", promptId, outputs,
          runtime: "comfyui_loopback", generatedAt: new Date().toISOString(),
          humanReviewRequired: true, externalProcessing: false, paidProviderUsed: false
        };
      }
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
    return { ok: false, status: "runtime_error", reason: "local_image_generation_timeout", promptId };
  } catch (error) {
    return { ok: false, status: "runtime_error", reason: error?.name === "AbortError" ? "local_image_generation_timeout" : "local_image_runtime_unreachable" };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abortFromCaller);
  }
}

export async function readLocalImageOutput(output, options = {}) {
  const config = options.config || resolveLocalImageRuntimeConfig(options.env || process.env);
  if (!config.ready) return { ok: false, reason: config.reason };
  const subfolder = output?.subfolder ?? "";
  const outputType = output?.type ?? "output";
  if (!output || typeof output.filename !== "string" || !output.filename || output.filename.includes("/") ||
      output.filename.includes(String.fromCharCode(92)) || output.filename.includes("..") ||
      typeof subfolder !== "string" || typeof outputType !== "string" || !["output", "temp"].includes(outputType) ||
      (subfolder && (subfolder.includes(String.fromCharCode(92)) || subfolder.startsWith("/") || subfolder.split("/").some(part => !part || part === "." || part === "..")))) {
    return { ok: false, reason: "invalid_image_output_reference" };
  }
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const url = new URL(config.baseUrl + "/view");
  url.searchParams.set("filename", output.filename);
  url.searchParams.set("subfolder", subfolder);
  url.searchParams.set("type", outputType);
  try {
    const response = await fetchImpl(url, { method: "GET", redirect: "error", signal: options.signal, headers: { accept: "image/png,image/jpeg,image/webp" } });
    if (!response.ok) return { ok: false, reason: "local_image_output_unavailable" };
    const mimeType = String(response.headers?.get?.("content-type") || "").split(";")[0].toLowerCase();
    if (!IMAGE_MIMES[mimeType]) return { ok: false, reason: "local_image_output_type_unsupported" };
    const bounded = await readBoundedResponseBytes(response, MAX_IMAGE_BYTES);
    if (!bounded.ok) return { ok: false, reason: bounded.reason === "response_too_large" ? bounded.reason : "local_image_output_read_failed" };
    const bytes = bounded.bytes;
    if (!bytes.length || !IMAGE_MIMES[mimeType](Buffer.from(bytes))) return { ok: false, reason: "local_image_output_size_or_signature_invalid" };
    return { ok: true, mimeType, bytes, byteLength: bytes.length };
  } catch {
    return { ok: false, reason: "local_image_output_read_failed" };
  }
}
