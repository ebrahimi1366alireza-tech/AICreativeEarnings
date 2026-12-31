import { readBoundedResponseBytes, readBoundedResponseJson } from "./bounded-response.mjs";
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const MAX_WORKFLOW_BYTES = 2 * 1024 * 1024;
const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
const VIDEO_MIMES = Object.freeze({
  "video/mp4": (b) => b.length >= 12 && b.toString("ascii", 4, 8) === "ftyp",
  "video/webm": (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3,
  "image/gif": (b) => b.length >= 6 && ["GIF87a", "GIF89a"].includes(b.toString("ascii", 0, 6))
});

function isLoopback(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname.toLowerCase()) &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}

function safeOutput(item) {
  if (!item || typeof item.filename !== "string" || !item.filename || item.filename.length > 240 ||
      item.filename.includes("/") || item.filename.includes(String.fromCharCode(92)) || item.filename.includes("..")) return false;
  const subfolder = typeof item.subfolder === "string" ? item.subfolder : "";
  return !subfolder.includes("..") && !subfolder.includes(String.fromCharCode(92)) && !subfolder.startsWith("/") &&
    ["output", "temp"].includes(typeof item.type === "string" ? item.type : "output") &&
    /\.(mp4|webm|gif)$/i.test(item.filename);
}

export function resolveLocalVideoRuntimeConfig(env = process.env) {
  let baseUrl = String(env.CREATIVE_LOCAL_VIDEO_URL || "http://127.0.0.1:8188").trim();
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
  const workflowRaw = String(env.CREATIVE_LOCAL_VIDEO_WORKFLOW_JSON || "");
  const promptNodeId = String(env.CREATIVE_LOCAL_VIDEO_PROMPT_NODE_ID || "").trim();
  const promptInput = String(env.CREATIVE_LOCAL_VIDEO_PROMPT_INPUT || "text").trim();
  const timeoutMs = Number(env.CREATIVE_LOCAL_VIDEO_TIMEOUT_MS || 600_000);
  if (!isLoopback(baseUrl)) return { ready: false, reason: "video_runtime_must_be_loopback_only" };
  if (!workflowRaw || workflowRaw.length > MAX_WORKFLOW_BYTES) return { ready: false, reason: "local_video_workflow_missing_or_too_large" };
  if (!promptNodeId || !promptInput) return { ready: false, reason: "video_prompt_node_not_configured" };
  if (!Number.isFinite(timeoutMs) || timeoutMs < 5_000 || timeoutMs > 1_800_000) return { ready: false, reason: "invalid_video_timeout" };
  let workflow;
  try { workflow = JSON.parse(workflowRaw); } catch { return { ready: false, reason: "invalid_video_workflow_json" }; }
  if (!workflow || typeof workflow !== "object" || Array.isArray(workflow) || !workflow[promptNodeId] ||
      !workflow[promptNodeId].inputs || typeof workflow[promptNodeId].inputs !== "object" ||
      !(promptInput in workflow[promptNodeId].inputs)) {
    return { ready: false, reason: "video_prompt_node_not_found" };
  }
  return { ready: true, baseUrl, workflow, promptNodeId, promptInput, timeoutMs };
}

function collectVideoOutputs(entry) {
  const outputs = [];
  for (const [nodeId, node] of Object.entries(entry?.outputs || {})) {
    const candidates = [
      ...(Array.isArray(node?.videos) ? node.videos : []),
      ...(Array.isArray(node?.gifs) ? node.gifs : [])
    ];
    for (const item of candidates) {
      if (!safeOutput(item)) continue;
      outputs.push({
        nodeId,
        filename: item.filename,
        subfolder: typeof item.subfolder === "string" ? item.subfolder : "",
        type: typeof item.type === "string" ? item.type : "output"
      });
    }
  }
  return outputs;
}

export async function generateLocalVideo(brief = {}, options = {}) {
  const config = options.config || resolveLocalVideoRuntimeConfig(options.env || process.env);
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
      method: "POST", redirect: "error", headers: { "content-type": "application/json" },
      signal: controller.signal, body: JSON.stringify({ prompt: workflow })
    });
    if (!queued.ok) return { ok: false, status: "runtime_error", reason: "local_video_queue_rejected" };
    const queuedResult = await readBoundedResponseJson(queued);
    if (!queuedResult.ok) return { ok: false, status: "runtime_error", reason: queuedResult.reason === "response_too_large" ? "response_too_large" : "local_video_queue_response_invalid" };
    const promptId = queuedResult.data?.prompt_id;
    if (typeof promptId !== "string" || !/^[a-f0-9-]{16,64}$/i.test(promptId)) {
      return { ok: false, status: "runtime_error", reason: "local_video_queue_response_invalid" };
    }
    const deadline = Date.now() + config.timeoutMs;
    while (Date.now() < deadline) {
      const response = await fetchImpl(config.baseUrl + "/history/" + encodeURIComponent(promptId), {
        method: "GET", redirect: "error", signal: controller.signal, headers: { accept: "application/json" }
      });
      if (!response.ok) return { ok: false, status: "runtime_error", reason: "local_video_history_unavailable" };
      const historyResult = await readBoundedResponseJson(response);
      if (!historyResult.ok) return { ok: false, status: "runtime_error", reason: historyResult.reason === "response_too_large" ? "response_too_large" : "local_video_history_unavailable" };
      const entry = historyResult.data?.[promptId];
      if (entry?.status?.status_str === "error") return { ok: false, status: "runtime_error", reason: "local_video_generation_failed" };
      const outputs = collectVideoOutputs(entry);
      if (outputs.length) {
        return {
          ok: true, status: "review_required", promptId, outputs,
          runtime: "comfyui_loopback", generatedAt: new Date().toISOString(),
          humanReviewRequired: true, externalProcessing: false, paidProviderUsed: false
        };
      }
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
    return { ok: false, status: "runtime_error", reason: "local_video_generation_timeout", promptId };
  } catch (error) {
    return { ok: false, status: "runtime_error", reason: error?.name === "AbortError" ? "local_video_generation_timeout" : "local_video_runtime_unreachable" };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abortFromCaller);
  }
}

export async function readLocalVideoOutput(output, options = {}) {
  const config = options.config || resolveLocalVideoRuntimeConfig(options.env || process.env);
  if (!config.ready) return { ok: false, reason: config.reason };
  const subfolder = output?.subfolder ?? "";
  const outputType = output?.type ?? "output";
  if (!output || typeof subfolder !== "string" || typeof outputType !== "string" || !safeOutput({ ...output, subfolder, type: outputType }) ||
      (subfolder && subfolder.split("/").some(part => !part || part === "." || part === ".."))) {
    return { ok: false, reason: "invalid_video_output_reference" };
  }
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const url = new URL(config.baseUrl + "/view");
  url.searchParams.set("filename", output.filename);
  url.searchParams.set("subfolder", subfolder);
  url.searchParams.set("type", outputType);
  try {
    const response = await fetchImpl(url, { method: "GET", redirect: "error", signal: options.signal, headers: { accept: "video/mp4,video/webm,image/gif" } });
    if (!response.ok) return { ok: false, reason: "local_video_output_unavailable" };
    const mimeType = String(response.headers?.get?.("content-type") || "").split(";")[0].toLowerCase();
    if (!VIDEO_MIMES[mimeType]) return { ok: false, reason: "local_video_output_type_unsupported" };
    const bounded = await readBoundedResponseBytes(response, MAX_VIDEO_BYTES);
    if (!bounded.ok) return { ok: false, reason: bounded.reason === "response_too_large" ? bounded.reason : "local_video_output_read_failed" };
    const bytes = bounded.bytes;
    if (!bytes.length || !VIDEO_MIMES[mimeType](Buffer.from(bytes))) {
      return { ok: false, reason: "local_video_output_size_or_signature_invalid" };
    }
    return { ok: true, mimeType, bytes, byteLength: bytes.length };
  } catch {
    return { ok: false, reason: "local_video_output_read_failed" };
  }
}
