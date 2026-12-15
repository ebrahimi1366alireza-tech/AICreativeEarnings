const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-image";
const MAX_IMAGE_BYTES = 24 * 1024 * 1024;

function validImageBytes(mimeType, bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16 || bytes.length > MAX_IMAGE_BYTES) return false;
  if (mimeType === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

function decodeBase64(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) return null;
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

export function createGeminiImageExecutor(config = {}, fetchImpl = fetch) {
  const enabled = config.enabled === true;
  const apiKey = String(config.apiKey || "").trim();
  const model = String(config.model || DEFAULT_IMAGE_MODEL).trim();
  const timeoutMs = Math.min(180_000, Math.max(10_000, Number(config.timeoutMs) || 120_000));
  const ready = enabled && Boolean(apiKey) && /^gemini-[a-z0-9.-]+$/i.test(model);
  const modelName = model.replace(/^models\\//i, "");
  let connectionVerified = false;

  return {
    enabled,
    status: !enabled ? "disabled" : ready ? "ready" : "not_configured",
    model,
    get connectionVerified() { return connectionVerified; },
    async verifyConnection() {
      if (!ready) {
        connectionVerified = false;
        return { ok: false, skipped: true, reason: !enabled ? "disabled" : "image_provider_not_configured" };
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Math.min(timeoutMs, 10_000));
      try {
        const response = await fetchImpl(
          "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName),
          {
            method: "GET",
            headers: { "x-goog-api-key": apiKey },
            redirect: "error",
            signal: controller.signal
          }
        );
        if (!response.ok) {
          connectionVerified = false;
          return { ok: false, reason: "image_provider_probe_http_error", status: response.status };
        }
        const payload = await response.json();
        const returnedName = String(payload?.name || "").replace(/^models\\//i, "");
        if (returnedName !== modelName) {
          connectionVerified = false;
          return { ok: false, reason: "image_provider_model_mismatch", status: response.status };
        }
        connectionVerified = true;
        return { ok: true, status: response.status, modelAvailable: true };
      } catch (error) {
        connectionVerified = false;
        return { ok: false, reason: error?.name === "AbortError" ? "image_provider_probe_timeout" : "image_provider_probe_failed" };
      } finally {
        clearTimeout(timeout);
      }
    },
    async generate({ prompt, aspectRatio = "1:1" } = {}) {
      if (!ready) return { ok: false, reason: "image_provider_not_ready" };
      if (!connectionVerified) return { ok: false, reason: "image_provider_not_verified" };
      const safePrompt = String(prompt || "").trim().slice(0, 7000);
      if (!safePrompt) return { ok: false, reason: "image_prompt_empty" };
      if (!["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "4:5", "5:4"].includes(aspectRatio)) {
        aspectRatio = "1:1";
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(
          "https://generativelanguage.googleapis.com/v1beta/interactions",
          {
            method: "POST",
            headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
              model,
              input: [{ type: "text", text: "Create one original image that fulfills this task. Return an actual image, not only a description.\\n\\n" + safePrompt }],
              response_format: { type: "image", mime_type: "image/png", aspect_ratio: aspectRatio },
              store: false
            }),
            signal: controller.signal
          }
        );
        if (!response.ok) return { ok: false, reason: "image_provider_http_error", status: response.status };
        const payload = await response.json();
        const imageParts = [];
        if (payload?.output_image?.data) imageParts.push(payload.output_image);
        for (const step of Array.isArray(payload?.steps) ? payload.steps : []) {
          if (step?.type !== "model_output") continue;
          for (const part of Array.isArray(step.content) ? step.content : []) {
            if (part?.type === "image" && part?.data) imageParts.push(part);
          }
        }
        for (const part of imageParts) {
          const mimeType = String(part.mime_type || part.mimeType || "image/png").toLowerCase();
          const bytes = decodeBase64(part.data);
          if (!bytes || !validImageBytes(mimeType, bytes)) continue;
          return { ok: true, bytes, mimeType, model, aspectRatio };
        }
        return { ok: false, reason: "image_provider_returned_no_valid_image" };
      } catch (error) {
        return { ok: false, reason: error?.name === "AbortError" ? "image_provider_timeout" : "image_provider_request_failed" };
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}
