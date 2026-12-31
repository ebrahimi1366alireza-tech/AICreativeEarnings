import test from "node:test";
import assert from "node:assert/strict";
import { executeCreativeJob } from "../lib/creative-engine/executor.mjs";
import {
  enqueueCreativeJob, getCreativeQueuedJob
} from "../lib/creative-engine/job-queue.mjs";
import { runCreativeEngineWorkerOnce } from "../lib/creative-engine/index.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const KEY = "c".repeat(64);
process.env.CREATIVE_ASSET_ENCRYPTION_KEY = "e".repeat(64);
const textRuntime = {
  config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "test-local-model", timeoutMs: 5000 },
  fetchImpl: async (_url, init) => {
    assert.equal(init.redirect, "error");
    const request = JSON.parse(init.body);
    assert.equal(request.model, "test-local-model");
    return new Response(JSON.stringify({ message: { content: "A private local draft." } }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  }
};

test("local job executor runs text generation through the configured loopback runtime", async () => {
  const result = await executeCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { brief: "Write a short intro." }
  }, { textRuntime });
  assert.equal(result.outputType, "text");
  assert.equal(result.draft, "A private local draft.");
  assert.equal(result.qualityReport.status, "review_required");
  assert.equal(result.qualityReport.ok, true);
  assert.equal(result.humanReviewRequired, true);
});

test("worker cancellation signal reaches the local text runtime", async () => {
  const controller = new AbortController();
  let receivedSignal;
  const runtime = {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "test-local-model", timeoutMs: 5000 },
    fetchImpl: async (_url, init) => {
      receivedSignal = init.signal;
      return new Promise((_resolve, reject) => {
        if (init.signal.aborted) {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        } else {
          init.signal.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          }, { once: true });
        }
      });
    }
  };
  controller.abort();
  await assert.rejects(
    executeCreativeJob({
      ownerId: "owner-a", capability: "text", payload: { brief: "Cancel this generation." }
    }, { textRuntime: runtime, signal: controller.signal }),
    (error) => error.code === "local_runtime_timeout"
  );
  assert.equal(receivedSignal.aborted, true);
});

test("quality jobs return deterministic review reports", async () => {
  const result = await executeCreativeJob({
    ownerId: "owner-a", capability: "quality", payload: { output: "A clean original draft." }
  });
  assert.equal(result.outputType, "quality_report");
  assert.equal(result.status, "review_required");
  assert.equal(result.humanReviewRequired, true);
});

test("engine worker connects encrypted queue claims to local text executor", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-engine-executor-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { root, encryptionKey: KEY, textRuntime };
  const created = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { brief: "Write a short intro." }
  }, options);
  assert.equal(created.ok, true);
  const completed = await runCreativeEngineWorkerOnce({ ownerId: "owner-a" }, options);
  assert.equal(completed.ok, true);
  assert.equal(completed.job.state, "review_required");
  assert.equal(completed.job.result.draft, "A private local draft.");
  const stored = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, options);
  assert.equal(stored.job.state, "review_required");
});

test("local executor fails closed when runtime is unavailable or capability is unsupported", async () => {
  await assert.rejects(
    executeCreativeJob({
      ownerId: "owner-a", capability: "text", payload: { brief: "Draft" }
    }, { textRuntime: { config: { ready: false, reason: "local_model_not_configured" } } }),
    (error) => error.code === "local_model_not_configured"
  );
  await assert.rejects(
    executeCreativeJob({ ownerId: "owner-a", capability: "unknown", payload: {} }),
    (error) => error.code === "creative_capability_unsupported"
  );
});

test("ComfyUI image job stores verified bytes in the private owner asset library", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-media-executor-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const imageBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const imageRuntime = {
    config: {
      ready: true,
      baseUrl: "http://127.0.0.1:8188",
      workflow: { "1": { inputs: { text: "" } } },
      promptNodeId: "1",
      promptInput: "text",
      timeoutMs: 5000
    },
    fetchImpl: async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "0123456789abcdef" }), {
        status: 200, headers: { "content-type": "application/json" }
      });
      if (target.includes("/history/")) return new Response(JSON.stringify({
        "0123456789abcdef": { outputs: { "2": { images: [{ filename: "draft.png", subfolder: "", type: "output" }] } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
      if (target.includes("/view")) return new Response(imageBytes, {
        status: 200, headers: { "content-type": "image/png" }
      });
      throw new Error("unexpected_local_runtime_request");
    }
  };
  const result = await executeCreativeJob({
    ownerId: "owner-image", capability: "image", payload: { prompt: "A simple abstract shape" }
  }, { imageRuntime, assetRoot: root });
  assert.equal(result.outputType, "media_assets");
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0].mimeType, "image/png");
  const { readCreativeAsset } = await import("../lib/creative-engine/asset-store.mjs");
  const saved = await readCreativeAsset({
    ownerId: "owner-image", assetId: result.assets[0].assetId
  }, { root });
  assert.equal(saved.ok, true);
  assert.deepEqual(Buffer.from(saved.bytes), imageBytes);
});

function mockedComfyRuntime(bytes, mimeType, outputCollection, filename) {
  return {
    config: {
      ready: true, baseUrl: "http://127.0.0.1:8188",
      workflow: { "1": { inputs: { text: "" } } },
      promptNodeId: "1", promptInput: "text", timeoutMs: 5000
    },
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "abcdef0123456789" }), {
        status: 200, headers: { "content-type": "application/json" }
      });
      if (target.includes("/history/")) return new Response(JSON.stringify({
        "abcdef0123456789": { outputs: { "3": { [outputCollection]: [{ filename, subfolder: "", type: "output" }] } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
      if (target.includes("/view")) return new Response(bytes, {
        status: 200, headers: { "content-type": mimeType }
      });
      throw new Error("unexpected_local_runtime_request");
    }
  };
}

test("ComfyUI video job persists a verified MP4 in private asset storage", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-video-executor-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bytes = Buffer.alloc(16);
  bytes.write("ftyp", 4, "ascii");
  const result = await executeCreativeJob({
    ownerId: "owner-video", capability: "video", payload: { prompt: "A short abstract animation" }
  }, { videoRuntime: mockedComfyRuntime(bytes, "video/mp4", "videos", "draft.mp4"), assetRoot: root });
  assert.equal(result.assets[0].mimeType, "video/mp4");
  const { readCreativeAsset } = await import("../lib/creative-engine/asset-store.mjs");
  const saved = await readCreativeAsset({ ownerId: "owner-video", assetId: result.assets[0].assetId }, { root });
  assert.equal(saved.ok, true);
  assert.deepEqual(Buffer.from(saved.bytes), bytes);
});

test("ComfyUI audio job persists a verified WAV in private asset storage", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-audio-executor-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bytes = Buffer.alloc(16);
  bytes.write("RIFF", 0, "ascii");
  bytes.write("WAVE", 8, "ascii");
  const result = await executeCreativeJob({
    ownerId: "owner-audio", capability: "audio", payload: { prompt: "A soft ambient sound" }
  }, { audioRuntime: mockedComfyRuntime(bytes, "audio/wav", "audio", "draft.wav"), assetRoot: root });
  assert.equal(result.assets[0].mimeType, "audio/wav");
  const { readCreativeAsset } = await import("../lib/creative-engine/asset-store.mjs");
  const saved = await readCreativeAsset({ ownerId: "owner-audio", assetId: result.assets[0].assetId }, { root });
  assert.equal(saved.ok, true);
  assert.deepEqual(Buffer.from(saved.bytes), bytes);
});


test("local text executor blocks drafts that appear to contain leaked credentials", async () => {
  const unsafeRuntime = {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "test-local-model", timeoutMs: 5000 },
    fetchImpl: async () => new Response(JSON.stringify({ message: { content: "Draft token=ghp_123456789012345678901234567890123456" } }), {
      status: 200, headers: { "content-type": "application/json" }
    })
  };
  await assert.rejects(
    executeCreativeJob({ ownerId: "owner-a", capability: "text", payload: { brief: "Write a draft." } }, { textRuntime: unsafeRuntime }),
    (error) => error.code === "creative_text_quality_rejected"
  );
});


test("rolls back earlier media assets when a later output fails validation", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-media-rollback-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const validPng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]);
  const invalidPng = Buffer.from("not-a-png");
  const imageRuntime = {
    config: {
      ready: true, baseUrl: "http://127.0.0.1:8188",
      workflow: { "1": { inputs: { text: "" } } },
      promptNodeId: "1", promptInput: "text", timeoutMs: 5000
    },
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "0123456789abcdef" }), {
        status: 200, headers: { "content-type": "application/json" }
      });
      if (target.includes("/history/")) return new Response(JSON.stringify({
        "0123456789abcdef": { outputs: { "2": { images: [
          { filename: "first.png", subfolder: "", type: "output" },
          { filename: "second.png", subfolder: "", type: "output" }
        ] } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
      if (target.includes("/view")) {
        const filename = new URL(target).searchParams.get("filename");
        return new Response(filename === "first.png" ? validPng : invalidPng, {
          status: 200, headers: { "content-type": "image/png" }
        });
      }
      throw new Error("unexpected_local_runtime_request");
    }
  };

  await assert.rejects(
    executeCreativeJob({
      ownerId: "owner-rollback", capability: "image", payload: { prompt: "Two images" }
    }, { imageRuntime, assetRoot: root }),
    (error) => error.code === "local_image_output_size_or_signature_invalid"
  );
  const { listCreativeAssets } = await import("../lib/creative-engine/asset-store.mjs");
  const listed = await listCreativeAssets({ ownerId: "owner-rollback" }, { root });
  assert.equal(listed.ok, true);
  assert.equal(listed.total, 0);
});


test("engine worker carries an image job from encrypted queue through private asset storage and review metadata", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-image-worker-e2e-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const imageBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3]);
  const imageRuntime = {
    config: {
      ready: true, baseUrl: "http://127.0.0.1:8188",
      workflow: { "1": { inputs: { text: "" } } },
      promptNodeId: "1", promptInput: "text", timeoutMs: 5000
    },
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "fedcba9876543210" }), {
        status: 200, headers: { "content-type": "application/json" }
      });
      if (target.includes("/history/")) return new Response(JSON.stringify({
        "fedcba9876543210": { outputs: { "2": { images: [{ filename: "worker-output.png", subfolder: "", type: "output" }] } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
      if (target.includes("/view")) return new Response(imageBytes, {
        status: 200, headers: { "content-type": "image/png" }
      });
      throw new Error("unexpected_local_runtime_request");
    }
  };
  const options = {
    root: path.join(root, "queue"),
    encryptionKey: KEY,
    imageRuntime,
    assetStore: { root: path.join(root, "assets"), encryptionKey: process.env.CREATIVE_ASSET_ENCRYPTION_KEY }
  };
  const created = await enqueueCreativeJob({
    ownerId: "owner-image-worker", capability: "image", payload: { prompt: "A private test image" }
  }, options);
  assert.equal(created.ok, true);

  const completed = await runCreativeEngineWorkerOnce({ ownerId: "owner-image-worker" }, options);
  assert.equal(completed.ok, true);
  assert.equal(completed.job.state, "review_required");
  assert.equal(completed.job.humanReviewRequired, true);
  assert.equal(completed.job.result.outputType, "media_assets");
  assert.equal(completed.job.result.assets.length, 1);
  assert.equal(completed.job.result.assets[0].mimeType, "image/png");

  const { readCreativeAsset } = await import("../lib/creative-engine/asset-store.mjs");
  const stored = await readCreativeAsset({
    ownerId: "owner-image-worker", assetId: completed.job.result.assets[0].assetId
  }, options.assetStore);
  assert.equal(stored.ok, true);
  assert.deepEqual(Buffer.from(stored.bytes), imageBytes);

  const wrongOwner = await readCreativeAsset({
    ownerId: "different-owner", assetId: completed.job.result.assets[0].assetId
  }, options.assetStore);
  assert.equal(wrongOwner.ok, false);
});
