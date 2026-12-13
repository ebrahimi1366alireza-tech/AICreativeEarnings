import test from "node:test";
import assert from "node:assert/strict";
import { extractSupportedTextAsset, TEXT_ASSET_EXTRACTION_LIMIT_BYTES } from "../supabase/functions/assistant-jobs-worker/text-asset-extractor.mjs";

const encode = value => new TextEncoder().encode(value);

test("extracts bounded UTF-8 markdown, CSV, JSON, and plain text", () => {
  for (const [fileName, mimeType, source] of [
    ["brief.md", "text/markdown", "# سلام\r\nمتن"],
    ["rows.csv", "text/csv", "name,value\nA,1"],
    ["data.json", "application/json", '{"ok":true}'],
    ["notes.txt", "text/plain", "hello"]
  ]) {
    const result = extractSupportedTextAsset({ fileName, mimeType, bytes: encode(source) });
    assert.equal(result.ok, true);
    assert.equal(result.metadata.encoding, "utf-8");
    assert.equal(result.metadata.binaryContentParsed, false);
  }
});

test("normalizes BOM and line endings without altering Persian text", () => {
  const bytes = encode("\uFEFFسلام\r\nدنیا");
  const result = extractSupportedTextAsset({ fileName: "fa.txt", mimeType: "text/plain", bytes });
  assert.equal(result.ok, true);
  assert.equal(result.text, "سلام\nدنیا");
});

test("rejects unsupported formats, mismatched MIME, and binary content", () => {
  assert.equal(extractSupportedTextAsset({ fileName: "scan.pdf", mimeType: "application/pdf", bytes: encode("x") }).reason, "unsupported_text_asset_extension");
  assert.equal(extractSupportedTextAsset({ fileName: "brief.md", mimeType: "application/pdf", bytes: encode("x") }).reason, "asset_mime_extension_mismatch");
  assert.equal(extractSupportedTextAsset({ fileName: "data.txt", mimeType: "text/plain", bytes: Uint8Array.from([65, 0, 66]) }).reason, "binary_content_not_supported");
  assert.equal(extractSupportedTextAsset({ fileName: "bad.txt", mimeType: "text/plain", bytes: Uint8Array.from([0xc3, 0x28]) }).reason, "asset_is_not_valid_utf8");
});

test("rejects empty and oversized attachments before decoding", () => {
  assert.equal(extractSupportedTextAsset({ fileName: "empty.txt", mimeType: "text/plain", bytes: new Uint8Array() }).reason, "asset_empty");
  const large = new Uint8Array(TEXT_ASSET_EXTRACTION_LIMIT_BYTES + 1);
  assert.equal(extractSupportedTextAsset({ fileName: "large.txt", mimeType: "text/plain", bytes: large }).reason, "asset_exceeds_text_limit");
});
