const MAX_TEXT_ASSET_BYTES = 1_000_000;
const SUPPORTED_TEXT_TYPES = new Map([
  [".txt", new Set(["text/plain", "application/octet-stream"])],
  [".md", new Set(["text/markdown", "text/plain", "application/octet-stream"])],
  [".markdown", new Set(["text/markdown", "text/plain", "application/octet-stream"])],
  [".csv", new Set(["text/csv", "application/csv", "text/plain", "application/octet-stream"])],
  [".json", new Set(["application/json", "text/json", "text/plain", "application/octet-stream"])]
]);

function extensionOf(name) {
  const match = String(name || "").toLowerCase().match(/\.[a-z0-9]+$/);
  return match?.[0] || "";
}

/**
 * Extracts only bounded, UTF-8 text formats. This deliberately does not
 * pretend to parse PDF, Office, HTML, images, audio, or video binaries.
 */
export function extractSupportedTextAsset({ fileName, mimeType, bytes } = {}) {
  if (!(bytes instanceof Uint8Array)) return { ok: false, reason: "asset_bytes_required" };
  if (bytes.byteLength === 0) return { ok: false, reason: "asset_empty" };
  if (bytes.byteLength > MAX_TEXT_ASSET_BYTES) return { ok: false, reason: "asset_exceeds_text_limit" };

  const extension = extensionOf(fileName);
  const acceptedTypes = SUPPORTED_TEXT_TYPES.get(extension);
  if (!acceptedTypes) return { ok: false, reason: "unsupported_text_asset_extension" };

  const normalizedMime = String(mimeType || "").split(";")[0].trim().toLowerCase();
  if (!acceptedTypes.has(normalizedMime)) return { ok: false, reason: "asset_mime_extension_mismatch" };
  if (bytes.includes(0)) return { ok: false, reason: "binary_content_not_supported" };

  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, reason: "asset_is_not_valid_utf8" };
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) {
    return { ok: false, reason: "asset_contains_unsupported_control_characters" };
  }

  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return { ok: false, reason: "asset_text_empty" };
  return {
    ok: true,
    text: normalized,
    metadata: {
      fileName: String(fileName).slice(0, 180),
      mimeType: normalizedMime,
      encoding: "utf-8",
      byteSize: bytes.byteLength,
      characterCount: normalized.length,
      extraction: "bounded_utf8_text",
      binaryContentParsed: false
    }
  };
}

export const TEXT_ASSET_EXTRACTION_LIMIT_BYTES = MAX_TEXT_ASSET_BYTES;
