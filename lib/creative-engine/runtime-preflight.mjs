import { resolveLocalRuntimeConfig } from "./local-runtime.mjs";
import { resolveLocalImageRuntimeConfig } from "./comfyui-runtime.mjs";
import { resolveLocalVideoRuntimeConfig } from "./comfyui-video-runtime.mjs";
import { resolveLocalAudioRuntimeConfig } from "./comfyui-audio-runtime.mjs";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const PREFLIGHT_TIMEOUT_MS = 8_000;
const MAX_PREFLIGHT_BYTES = 2 * 1024 * 1024;

function safeLoopbackBase(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" || !LOOPBACK_HOSTS.has(url.hostname.toLowerCase()) ||
        url.username || url.password || url.search || url.hash) return null;
    return url.toString().replace(/\/$/, "");
  } catch { return null; }
}

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || PREFLIGHT_TIMEOUT_MS);
  try {
    const response = await (options.fetchImpl || globalThis.fetch)(url, {
      method: "GET", redirect: "error", signal: controller.signal,
      headers: { accept: "application/json" }
    });
    if (!response.ok) return { ok: false, reason: `http_${response.status}` };
    const length = Number(response.headers?.get?.("content-length") || 0);
    if (Number.isFinite(length) && length > MAX_PREFLIGHT_BYTES) {
      try { await response.body?.cancel?.(); } catch {}
      return { ok: false, reason: "response_too_large" };
    }
    if (!response.body?.getReader) return { ok: false, reason: "invalid_response_body" };
    const reader = response.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_PREFLIGHT_BYTES) {
          try { await reader.cancel(); } catch {}
          return { ok: false, reason: "response_too_large" };
        }
        chunks.push(Buffer.from(value));
      }
    } finally {
      try { reader.releaseLock(); } catch {}
    }
    let data;
    try {
      data = JSON.parse(Buffer.concat(chunks, totalBytes).toString("utf8"));
    } catch {
      return { ok: false, reason: "invalid_json" };
    }
    return { ok: true, data };
  } catch (error) {
    return { ok: false, reason: error?.name === "AbortError" ? "timeout" : "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

function summarizeDeviceStats(stats) {
  const devices = Array.isArray(stats?.devices) ? stats.devices.slice(0, 8) : [];
  return devices.map((device) => ({
    name: typeof device?.name === "string" ? device.name.slice(0, 120) : "unknown",
    type: typeof device?.type === "string" ? device.type.slice(0, 40) : "unknown",
    vramTotal: Number.isFinite(device?.vram_total) ? device.vram_total : null,
    vramFree: Number.isFinite(device?.vram_free) ? device.vram_free : null
  }));
}

async function checkOllama(env, options) {
  const config = resolveLocalRuntimeConfig(env);
  if (!config.ready) return { status: "not_configured", reason: config.reason };
  const result = await requestJson(`${config.baseUrl}/api/tags`, options);
  if (!result.ok) return { status: "unreachable", reason: result.reason, endpoint: config.baseUrl };
  const models = Array.isArray(result.data?.models) ? result.data.models : [];
  const installed = models.map((item) => String(item?.name || item?.model || "")).filter(Boolean);
  const found = installed.includes(config.model) || installed.includes(`${config.model}:latest`);
  return {
    status: found ? "ready" : "model_missing",
    configuredModel: config.model,
    installedModelCount: installed.length,
    ...(found ? {} : { reason: "configured_model_not_installed" }),
    endpoint: config.baseUrl
  };
}

async function checkComfyRuntime(config, options) {
  if (!config.ready) return { status: "not_configured", reason: config.reason };
  const baseUrl = safeLoopbackBase(config.baseUrl);
  if (!baseUrl) return { status: "blocked", reason: "runtime_must_be_http_loopback_only" };
  const stats = await requestJson(`${baseUrl}/system_stats`, options);
  if (!stats.ok) return { status: "unreachable", reason: stats.reason, endpoint: baseUrl };
  const workflowNodes = Object.values(config.workflow || {});
  const nodeTypes = [...new Set(workflowNodes.map((node) => String(node?.class_type || "")).filter(Boolean))];
  if (!nodeTypes.length || nodeTypes.length > 64) {
    return { status: "invalid_workflow", reason: "workflow_node_count_invalid", endpoint: baseUrl };
  }
  const nodeChecks = await Promise.all(nodeTypes.map(async (nodeType) => {
    const info = await requestJson(`${baseUrl}/object_info/${encodeURIComponent(nodeType)}`, options);
    if (!info.ok) return { nodeType, ok: false, reason: info.reason };
    return { nodeType, ok: Boolean(info.data?.[nodeType]), info: info.data?.[nodeType], reason: info.data?.[nodeType] ? undefined : "node_type_missing" };
  }));
  const missingNodes = nodeChecks.filter((item) => !item.ok).map((item) => item.nodeType);
  const nodeInfo = new Map(nodeChecks.filter((item) => item.ok).map((item) => [item.nodeType, item.info]));
  const missingModelSelections = [];
  for (const [nodeId, node] of Object.entries(config.workflow || {})) {
    const definition = nodeInfo.get(String(node?.class_type || ""));
    const inputDefinitions = definition?.input || {};
    const inputValues = node?.inputs || {};
    for (const [inputName, configuredValue] of Object.entries(inputValues)) {
      const schema = inputDefinitions.required?.[inputName] ?? inputDefinitions.optional?.[inputName];
      const choices = Array.isArray(schema) && Array.isArray(schema[0]) ? schema[0] : null;
      if (choices && (typeof configuredValue === "string" || typeof configuredValue === "number") &&
          !choices.some((choice) => String(choice) === String(configuredValue))) {
        missingModelSelections.push({
          nodeId: String(nodeId).slice(0, 64),
          nodeType: String(node.class_type || "").slice(0, 120),
          input: String(inputName).slice(0, 120),
          configuredValue: String(configuredValue).slice(0, 180)
        });
      }
    }
  }
  return {
    status: missingNodes.length ? "workflow_nodes_missing" : missingModelSelections.length ? "models_missing" : "ready",
    endpoint: baseUrl,
    workflowNodeCount: workflowNodes.length,
    checkedNodeTypeCount: nodeTypes.length,
    missingNodeTypes: missingNodes,
    missingModelSelections,
    devices: summarizeDeviceStats(stats.data)
  };
}

export async function runCreativeRuntimePreflight(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const requestOptions = { fetchImpl, timeoutMs: options.timeoutMs || PREFLIGHT_TIMEOUT_MS };
  const imageConfig = resolveLocalImageRuntimeConfig(env);
  const videoConfig = resolveLocalVideoRuntimeConfig(env);
  const audioConfig = resolveLocalAudioRuntimeConfig(env);
  const [text, image, video, audio] = await Promise.all([
    checkOllama(env, requestOptions),
    checkComfyRuntime(imageConfig, requestOptions),
    checkComfyRuntime(videoConfig, requestOptions),
    checkComfyRuntime(audioConfig, requestOptions)
  ]);
  const checks = { text, image, video, audio };
  const statuses = Object.values(checks).map((item) => item.status);
  const readyCount = statuses.filter((status) => status === "ready").length;
  return {
    ok: readyCount > 0 && statuses.every((status) => ["ready", "not_configured"].includes(status)),
    status: statuses.some((status) => status === "unreachable" || status === "blocked") ? "runtime_unavailable" :
      statuses.some((status) => !["ready", "not_configured"].includes(status)) || readyCount === 0 ? "configuration_incomplete" : "ready",
    readyCount,
    checkedAt: new Date().toISOString(),
    checks,
    paidProviderUsed: false,
    modelDownloadsAttempted: false
  };
}
