import { generateLocalTextDraft } from "./local-runtime.mjs";
import { generateLocalImage, readLocalImageOutput } from "./comfyui-runtime.mjs";
import { generateLocalVideo, readLocalVideoOutput } from "./comfyui-video-runtime.mjs";
import { generateLocalAudio, readLocalAudioOutput } from "./comfyui-audio-runtime.mjs";
import { saveCreativeAsset, deleteCreativeAsset } from "./asset-store.mjs";
import { runCreativeQualityChecks } from "./quality.mjs";

const MEDIA = Object.freeze({
  image: { generate: generateLocalImage, read: readLocalImageOutput, maxBytes: 20 * 1024 * 1024 },
  video: { generate: generateLocalVideo, read: readLocalVideoOutput, maxBytes: 150 * 1024 * 1024 },
  audio: { generate: generateLocalAudio, read: readLocalAudioOutput, maxBytes: 120 * 1024 * 1024 }
});

function publicAsset(asset) {
  return {
    assetId: asset.assetId,
    mimeType: asset.mimeType,
    byteLength: asset.byteLength,
    sha256: asset.sha256,
    createdAt: asset.createdAt,
    status: asset.status
  };
}

export async function executeCreativeJob(job = {}, options = {}) {
  const ownerId = String(job.ownerId || "").trim();
  const capability = String(job.capability || "").trim();
  if (!ownerId || !job.payload || typeof job.payload !== "object") {
    throw Object.assign(new Error("invalid_job"), { code: "creative_job_invalid" });
  }

  if (capability === "text" || capability === "translation") {
    const generated = await generateLocalTextDraft({
      ...job.payload,
      kind: capability === "translation" ? "translation" : (job.payload.kind || "text")
    }, { ...(options.textRuntime || options), signal: options.signal });
    if (!generated.ok) throw Object.assign(new Error("local_text_generation_failed"), { code: generated.reason || "local_text_generation_failed" });
    const qualityReport = runCreativeQualityChecks({
      output: generated.draft,
      maxLength: Number.isSafeInteger(job.payload.maxLength) ? job.payload.maxLength : 100_000
    });
    if (!qualityReport.ok) {
      throw Object.assign(new Error("creative_text_quality_rejected"), {
        code: "creative_text_quality_rejected"
      });
    }
    return {
      capability,
      outputType: "text",
      draft: generated.draft,
      model: generated.model,
      generatedAt: generated.generatedAt,
      qualityReport,
      humanReviewRequired: true
    };
  }

  if (capability === "quality") {
    const checked = runCreativeQualityChecks(job.payload);
    return { capability, outputType: "quality_report", ...checked, humanReviewRequired: true };
  }

  const media = MEDIA[capability];
  if (!media) throw Object.assign(new Error("unsupported_capability"), { code: "creative_capability_unsupported" });
  const runtimeOptions = { ...(options[capability + "Runtime"] || options), signal: options.signal };
  const generated = await media.generate(job.payload, runtimeOptions);
  if (!generated.ok) throw Object.assign(new Error("local_media_generation_failed"), { code: generated.reason || "local_media_generation_failed" });
  if (!Array.isArray(generated.outputs) || generated.outputs.length < 1 || generated.outputs.length > 8) {
    throw Object.assign(new Error("media_output_count_invalid"), { code: "creative_media_output_invalid" });
  }

  const assets = [];
  const assetStoreOptions = {
    ...(options.assetStore || {}),
    root: options.assetStore?.root || options.assetRoot || process.env.CREATIVE_ASSET_ROOT,
    maxBytes: options.assetStore?.maxBytes || media.maxBytes
  };
  try {
    for (const output of generated.outputs) {
      const read = await media.read(output, runtimeOptions);
      if (!read.ok) throw Object.assign(new Error("local_media_output_read_failed"), { code: read.reason || "local_media_output_read_failed" });
      const saved = await saveCreativeAsset({
        ownerId,
        bytes: read.bytes,
        mimeType: read.mimeType
      }, assetStoreOptions);
      if (!saved.ok) throw Object.assign(new Error("creative_asset_save_failed"), { code: saved.reason || "creative_asset_save_failed" });
      assets.push(publicAsset(saved.asset));
    }
  } catch (error) {
    await Promise.allSettled(assets.map((asset) => deleteCreativeAsset({
      ownerId,
      assetId: asset.assetId
    }, assetStoreOptions)));
    throw error;
  }

  return {
    capability,
    outputType: "media_assets",
    assets,
    promptId: generated.promptId,
    runtime: generated.runtime,
    generatedAt: generated.generatedAt,
    humanReviewRequired: true
  };
}
