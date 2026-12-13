import test from "node:test";
import assert from "node:assert/strict";
import { loadOwnedTextAssetContent } from "../supabase/functions/assistant-jobs-worker/owned-text-asset-loader.mjs";

const bytes = value => new TextEncoder().encode(value);
const owner = "11111111-1111-4111-8111-111111111111";

test("loads only owner-scoped supported text assets and returns extracted content", async () => {
  const downloads = [];
  const result = await loadOwnedTextAssetContent({
    ownerId: owner,
    assets: [
      { id: "a", file_name: "notes.txt", storage_path: owner + "/order/notes.txt", mime_type: "text/plain", file_size_bytes: 11 },
      { id: "b", file_name: "data.json", storage_path: owner + "/order/data.json", mime_type: "application/json", file_size_bytes: 11 }
    ],
    download: async path => {
      downloads.push(path);
      return path.endsWith("notes.txt") ? bytes("Hello notes") : bytes('{"ok":true}');
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.extractedCount, 2);
  assert.match(result.sourceText, /Hello notes/);
  assert.match(result.sourceText, /"ok":true/);
  assert.equal(downloads.length, 2);
});

test("rejects paths outside the owner prefix and never downloads unsupported binaries", async () => {
  let calls = 0;
  const result = await loadOwnedTextAssetContent({
    ownerId: owner,
    assets: [
      { file_name: "private.txt", storage_path: "other-owner/private.txt", mime_type: "text/plain", file_size_bytes: 10 },
      { file_name: "scan.pdf", storage_path: owner + "/order/scan.pdf", mime_type: "application/pdf", file_size_bytes: 100 }
    ],
    download: async () => { calls++; return bytes("must not read"); }
  });
  assert.equal(calls, 0);
  assert.equal(result.extractedCount, 0);
  assert.deepEqual(result.attachments.map(item => item.status), ["rejected_storage_path", "unsupported_binary_or_file_type"]);
});

test("rejects traversal, MIME mismatch, and oversized files safely", async () => {
  let calls = 0;
  const result = await loadOwnedTextAssetContent({
    ownerId: owner,
    assets: [
      { file_name: "notes.txt", storage_path: owner + "/../other/notes.txt", mime_type: "text/plain", file_size_bytes: 5 },
      { file_name: "notes.txt", storage_path: owner + "/order/notes.txt", mime_type: "application/pdf", file_size_bytes: 5 },
      { file_name: "huge.txt", storage_path: owner + "/order/huge.txt", mime_type: "text/plain", file_size_bytes: 1_000_001 }
    ],
    download: async () => { calls++; return bytes("hello"); }
  });
  assert.equal(calls, 0);
  assert.deepEqual(result.attachments.map(item => item.status), [
    "rejected_storage_path", "asset_mime_extension_mismatch", "size_limit_exceeded_or_unknown"
  ]);
});

test("enforces aggregate character limit and reports truncation", async () => {
  const result = await loadOwnedTextAssetContent({
    ownerId: owner,
    maxCharacters: 7,
    assets: [
      { file_name: "one.txt", storage_path: owner + "/one.txt", mime_type: "text/plain", file_size_bytes: 6 },
      { file_name: "two.txt", storage_path: owner + "/two.txt", mime_type: "text/plain", file_size_bytes: 6 }
    ],
    download: async path => bytes(path.endsWith("one.txt") ? "abcdef" : "ghijkl")
  });
  assert.equal(result.extractedCount, 2);
  assert.equal(result.attachments[0].status, "extracted");
  assert.equal(result.attachments[1].status, "extracted_truncated");
  assert.match(result.sourceText, /abcdef/);
  assert.match(result.sourceText, /g/);
  assert.doesNotMatch(result.sourceText, /ghijkl/);
});

test("rejects downloaded bytes when they differ from stored size metadata", async () => {
  const result = await loadOwnedTextAssetContent({
    ownerId: owner,
    assets: [{ file_name: "notes.txt", storage_path: owner + "/notes.txt", mime_type: "text/plain", file_size_bytes: 99 }],
    download: async () => bytes("short")
  });
  assert.equal(result.extractedCount, 0);
  assert.equal(result.attachments[0].status, "asset_size_metadata_mismatch");
});

test("handles storage download failures without failing the whole task", async () => {
  const result = await loadOwnedTextAssetContent({
    ownerId: owner,
    assets: [{ file_name: "notes.txt", storage_path: owner + "/notes.txt", mime_type: "text/plain", file_size_bytes: 5 }],
    download: async () => { throw new Error("private storage failure"); }
  });
  assert.equal(result.ok, true);
  assert.equal(result.extractedCount, 0);
  assert.equal(result.attachments[0].status, "download_failed");
  assert.equal(result.sourceText, "");
});
