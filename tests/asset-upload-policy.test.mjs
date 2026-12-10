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
