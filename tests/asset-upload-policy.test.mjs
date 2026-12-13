import test from "node:test";
import assert from "node:assert/strict";
import { validateUploadedAsset, MAX_ASSET_BYTES } from "../lib/asset-upload-policy.mjs";

const png = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,0]);

test("accepts a correctly signed PNG under the upload limit", () => {
  const result = validateUploadedAsset({ name:"sample.png", type:"image/png", size:png.length, bytes:png });
  assert.equal(result.valid, true);
  assert.equal(result.assetType, "final");
});

test("rejects MIME spoofing when the bytes do not match", () => {
  const result = validateUploadedAsset({ name:"fake.png", type:"image/png", size:4, bytes:Buffer.from("nope") });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("محتوای فایل")));
});

test("rejects unsupported types and oversized files", () => {
  const result = validateUploadedAsset({ name:"archive.zip", type:"application/zip", size:MAX_ASSET_BYTES+1, bytes:Buffer.alloc(0) });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 2);
});

test("sanitizes path-like filenames and rejects invalid asset types", () => {
  const result = validateUploadedAsset({ name:"../../final.png", type:"image/png", size:png.length, bytes:png, assetType:"admin" });
  assert.equal(result.fileName.includes("/"), false);
  assert.equal(result.valid, false);
});

test("accepts bounded UTF-8 text attachments with matching extensions and MIME types", () => {
  const cases = [
    ["brief.txt", "text/plain", "سلام دنیا"],
    ["brief.md", "text/markdown", "# عنوان\nمتن"],
    ["rows.csv", "text/csv", "name,value\nA,1"],
    ["data.json", "application/json", '{"ok":true}']
  ];
  for (const [name, type, source] of cases) {
    const bytes = Buffer.from(source, "utf8");
    const result = validateUploadedAsset({ name, type, size: bytes.length, bytes, assetType: "brief" });
    assert.equal(result.valid, true, name + ": " + result.errors.join(" "));
  }
});

test("rejects invalid UTF-8, binary, mismatched and oversized text attachments", () => {
  const invalidUtf8 = Buffer.from([0xc3, 0x28]);
  const binary = Buffer.from([0x41, 0x00, 0x42]);
  const oversized = Buffer.alloc(1_000_001, 0x61);
  assert.equal(validateUploadedAsset({ name: "bad.txt", type: "text/plain", size: invalidUtf8.length, bytes: invalidUtf8 }).valid, false);
  assert.equal(validateUploadedAsset({ name: "bad.txt", type: "text/plain", size: binary.length, bytes: binary }).valid, false);
  assert.equal(validateUploadedAsset({ name: "bad.txt", type: "application/pdf", size: 4, bytes: Buffer.from("test") }).valid, false);
  assert.equal(validateUploadedAsset({ name: "huge.txt", type: "text/plain", size: oversized.length, bytes: oversized }).valid, false);
  assert.equal(validateUploadedAsset({ name: "fake.pdf", type: "text/plain", size: 4, bytes: Buffer.from("text") }).valid, false);
});

test("accepts common verified audio, video, and PDF signatures", () => {
  const cases = [
    ["clip.mp4","video/mp4",Buffer.from("0000ftypisom")],
    ["voice.wav","audio/wav",Buffer.from("RIFF0000WAVE")],
    ["proof.pdf","application/pdf",Buffer.from("%PDF-1.7")]
  ];
  for (const [name,type,bytes] of cases) {
    assert.equal(validateUploadedAsset({name,type,size:bytes.length,bytes}).valid,true,name);
  }
});
