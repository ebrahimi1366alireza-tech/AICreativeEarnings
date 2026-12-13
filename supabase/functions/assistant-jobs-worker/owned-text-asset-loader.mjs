import { extractSupportedTextAsset, TEXT_ASSET_EXTRACTION_LIMIT_BYTES } from "./text-asset-extractor.mjs";

const SUPPORTED_MIME_TYPES = new Map([
  [".txt", new Set(["text/plain", "application/octet-stream"])],
  [".md", new Set(["text/markdown", "text/plain", "application/octet-stream"])],
  [".markdown", new Set(["text/markdown", "text/plain", "application/octet-stream"])],
  [".csv", new Set(["text/csv", "application/csv", "text/plain", "application/octet-stream"])],
  [".json", new Set(["application/json", "text/json", "text/plain", "application/octet-stream"])]
]);
const MAX_ASSETS = 10;
const MAX_TOTAL_BYTES = 2_000_000;
const DEFAULT_MAX_CHARACTERS = 12_000;

function extensionOf(name) {
  return String(name || "").toLowerCase().match(/\.[a-z0-9]+$/)?.[0] || "";
}

/**
 * Loads only owner-scoped, small UTF-8 text assets from private storage.
 * Unsupported binaries are deliberately skipped, never passed through as text.
 */
export async function loadOwnedTextAssetContent({
  ownerId,
  assets,
  download,
  maxCharacters = DEFAULT_MAX_CHARACTERS
} = {}) {
  if (typeof ownerId !== "string" || !ownerId.trim()) {
    return { ok: false, reason: "owner_id_required", sourceText: "", attachments: [] };
  }
  if (!Array.isArray(assets) || assets.length > MAX_ASSETS || typeof download !== "function") {
    return { ok: false, reason: "asset_loader_input_invalid", sourceText: "", attachments: [] };
  }

  const limit = Number.isFinite(maxCharacters)
    ? Math.max(0, Math.min(DEFAULT_MAX_CHARACTERS, Math.floor(maxCharacters)))
    : DEFAULT_MAX_CHARACTERS;
  let totalBytes = 0;
  let remainingCharacters = limit;
  const chunks = [];
  const attachments = [];

  for (const asset of assets) {
    const fileName = String(asset?.file_name || "");
    const storagePath = String(asset?.storage_path || "");
    const sizeBytes = Number(asset?.file_size_bytes);
    const extension = extensionOf(fileName);
    const base = {
      id: asset?.id || null,
      fileName: fileName.slice(0, 180),
      mimeType: String(asset?.mime_type || "").slice(0, 120)
    };

    if (!storagePath.startsWith(ownerId + "/") || storagePath.includes("\\") ||
        storagePath.split("/").some(segment => !segment || segment === "." || segment === "..")) {
      attachments.push({ ...base, status: "rejected_storage_path" });
      continue;
    }
    const acceptedMimeTypes = SUPPORTED_MIME_TYPES.get(extension);
    if (!acceptedMimeTypes) {
      attachments.push({ ...base, status: "unsupported_binary_or_file_type" });
      continue;
    }
    const normalizedMime = String(asset?.mime_type || "").split(";")[0].trim().toLowerCase();
    if (!acceptedMimeTypes.has(normalizedMime)) {
      attachments.push({ ...base, status: "asset_mime_extension_mismatch" });
      continue;
    }
    if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > TEXT_ASSET_EXTRACTION_LIMIT_BYTES) {
      attachments.push({ ...base, status: "size_limit_exceeded_or_unknown" });
      continue;
    }
    if (totalBytes + sizeBytes > MAX_TOTAL_BYTES) {
      attachments.push({ ...base, status: "aggregate_size_limit_exceeded" });
      continue;
    }
    if (remainingCharacters <= 0) {
      attachments.push({ ...base, status: "character_limit_reached" });
      continue;
    }

    let bytes;
    try {
      const downloaded = await download(storagePath);
      if (downloaded instanceof Uint8Array) {
        bytes = downloaded;
      } else if (downloaded && typeof downloaded.arrayBuffer === "function") {
        bytes = new Uint8Array(await downloaded.arrayBuffer());
      } else {
        attachments.push({ ...base, status: "download_failed" });
        continue;
      }
    } catch {
      attachments.push({ ...base, status: "download_failed" });
      continue;
    }

    if (bytes.byteLength > TEXT_ASSET_EXTRACTION_LIMIT_BYTES || totalBytes + bytes.byteLength > MAX_TOTAL_BYTES) {
      attachments.push({ ...base, status: "actual_size_limit_exceeded" });
      continue;
    }
    if (bytes.byteLength !== sizeBytes) {
      attachments.push({ ...base, status: "asset_size_metadata_mismatch" });
      continue;
    }
    totalBytes += bytes.byteLength;
    const extracted = extractSupportedTextAsset({ fileName, mimeType: asset.mime_type, bytes });
    if (!extracted.ok) {
      attachments.push({ ...base, status: extracted.reason });
      continue;
    }

    const text = extracted.text.slice(0, remainingCharacters);
    if (text) {
      chunks.push("[Attachment: " + fileName.slice(0, 180) + "]\n" + text);
      remainingCharacters -= text.length;
    }
    attachments.push({
      ...base,
      status: text.length < extracted.text.length ? "extracted_truncated" : "extracted",
      characterCount: text.length,
      byteSize: bytes.byteLength
    });
  }

  return {
    ok: true,
    sourceText: chunks.join("\n\n"),
    attachments,
    extractedCount: attachments.filter(item => item.status === "extracted" || item.status === "extracted_truncated").length,
    skippedCount: attachments.filter(item => item.status !== "extracted" && item.status !== "extracted_truncated").length,
    totalBytes
  };
}
