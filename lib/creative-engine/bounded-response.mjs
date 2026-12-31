export async function readBoundedResponseBytes(response, maxBytes) {
  if (!response?.ok) return { ok: false, reason: "response_unavailable" };
  const limit = Number(maxBytes);
  if (!Number.isSafeInteger(limit) || limit < 1) return { ok: false, reason: "invalid_byte_limit" };
  const declared = Number(response.headers?.get?.("content-length") || 0);
  if (Number.isFinite(declared) && declared > limit) {
    try { await response.body?.cancel?.(); } catch {}
    return { ok: false, reason: "response_too_large" };
  }
  if (!response.body?.getReader) return { ok: false, reason: "invalid_response_body" };
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        try { await reader.cancel(); } catch {}
        return { ok: false, reason: "response_too_large" };
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return { ok: false, reason: "response_read_failed" };
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  return { ok: true, bytes: new Uint8Array(Buffer.concat(chunks, total)) };
}

export async function readBoundedResponseJson(response, maxBytes = 2 * 1024 * 1024) {
  const bounded = await readBoundedResponseBytes(response, maxBytes);
  if (!bounded.ok) return bounded;
  try {
    return { ok: true, data: JSON.parse(Buffer.from(bounded.bytes).toString("utf8")) };
  } catch {
    return { ok: false, reason: "invalid_json" };
  }
}
