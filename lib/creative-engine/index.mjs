import { getCreativeCapability, listCreativeCapabilities, CREATIVE_CAPABILITIES } from "./capabilities.mjs";
import { buildCreativeMessages, generateLocalTextDraft, resolveLocalRuntimeConfig } from "./local-runtime.mjs";
import { generateLocalImage, readLocalImageOutput, resolveLocalImageRuntimeConfig } from "./comfyui-runtime.mjs";
import { saveCreativeAsset, readCreativeAsset, listCreativeAssets, deleteCreativeAsset } from "./asset-store.mjs";
import { generateLocalVideo, readLocalVideoOutput, resolveLocalVideoRuntimeConfig } from "./comfyui-video-runtime.mjs";
import { generateLocalAudio, readLocalAudioOutput, resolveLocalAudioRuntimeConfig } from "./comfyui-audio-runtime.mjs";

export {
  CREATIVE_CAPABILITIES,
  getCreativeCapability,
  listCreativeCapabilities,
  buildCreativeMessages,
  generateLocalTextDraft,
  resolveLocalRuntimeConfig,
  generateLocalImage,
  readLocalImageOutput,
  resolveLocalImageRuntimeConfig,
  saveCreativeAsset,
  readCreativeAsset,
  listCreativeAssets,
  deleteCreativeAsset,
  generateLocalVideo,
  readLocalVideoOutput,
  resolveLocalVideoRuntimeConfig,
  generateLocalAudio,
  readLocalAudioOutput,
  resolveLocalAudioRuntimeConfig
};

export async function createCreativeDraft(input = {}, options = {}) {
  const capability = String(input.capability || "text").trim();
  const definition = getCreativeCapability(capability);
  if (!definition) return { ok: false, status: "unsupported_capability", reason: "unknown_capability" };

  if (capability === "text" || capability === "translation") {
    return generateLocalTextDraft({
      ...input,
      kind: capability === "translation" ? "translation" : (input.kind || "text")
    }, options);
  }

  if (capability === "image") return generateLocalImage(input, options);

  if (capability === "video") return generateLocalVideo(input, options);

  if (capability === "audio") return generateLocalAudio(input, options);

  if (capability === "quality") {
    const text = String(input.output || "").trim();
    const checks = [
      { id: "non_empty", passed: Boolean(text), message: "خروجی خالی نباشد." },
      { id: "reasonable_length", passed: text.length <= 100_000, message: "حجم خروجی از حد مجاز بیشتر نباشد." },
      { id: "human_review", passed: true, message: "بازبینی انسانی پیش از تحویل الزامی است." }
    ];
    return {
      ok: true,
      status: checks.every((item) => item.passed) ? "review_required" : "rejected",
      checks,
      humanReviewRequired: true,
      externalProcessing: false
    };
  }

  return {
    ok: false,
    status: "executor_not_implemented",
    reason: `${capability}_local_executor_not_ready`,
    capability: definition.id
  };
}
