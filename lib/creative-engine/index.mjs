import { runCreativeRuntimePreflight } from "./runtime-preflight.mjs";
import { planCreativeAssetRetention } from "./asset-retention.mjs";
import { createCreativeAssetBackupManifest, verifyCreativeAssetBackup } from "./asset-backup.mjs";
import { restoreCreativeAssetBackup } from "./asset-restore.mjs";
import { exportCreativeAssetBackup } from "./asset-backup-export.mjs";
import { getCreativeCapability, listCreativeCapabilities, CREATIVE_CAPABILITIES } from "./capabilities.mjs";
import { buildCreativeMessages, generateLocalTextDraft, resolveLocalRuntimeConfig } from "./local-runtime.mjs";
import { generateLocalImage, readLocalImageOutput, resolveLocalImageRuntimeConfig } from "./comfyui-runtime.mjs";
import { saveCreativeAsset, readCreativeAsset, listCreativeAssets, deleteCreativeAsset, getCreativeAssetUsage } from "./asset-store.mjs";
import { generateLocalVideo, readLocalVideoOutput, resolveLocalVideoRuntimeConfig } from "./comfyui-video-runtime.mjs";
import { generateLocalAudio, readLocalAudioOutput, resolveLocalAudioRuntimeConfig } from "./comfyui-audio-runtime.mjs";
import { runCreativeQualityChecks } from "./quality.mjs";
import { createCreativeJob, transitionCreativeJob, getCreativeJobPublicView } from "./job-contract.mjs";
import { enqueueCreativeJob, claimCreativeJob, heartbeatCreativeJob, recoverExpiredCreativeJobs, getCreativeQueuedJob, listCreativeQueuedJobs, finishCreativeJob } from "./job-queue.mjs";
import { runCreativeWorkerOnce, runCreativeWorkerLoop } from "./worker-runner.mjs";
import { executeCreativeJob } from "./executor.mjs";
import { createCreativeWorkerApiServer } from "./worker-api.mjs";
import { signCreativeWorkerRequest } from "./worker-auth.mjs";
import { callCreativeWorkerApi, resolveCreativeWorkerApiConfig, openCreativeWorkerAssetStream } from "./worker-client.mjs";

export {
  CREATIVE_CAPABILITIES,
  runCreativeRuntimePreflight,
  planCreativeAssetRetention,
  createCreativeAssetBackupManifest,
  verifyCreativeAssetBackup,
  restoreCreativeAssetBackup,
  exportCreativeAssetBackup,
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
  getCreativeAssetUsage,
  generateLocalVideo,
  readLocalVideoOutput,
  resolveLocalVideoRuntimeConfig,
  generateLocalAudio,
  readLocalAudioOutput,
  resolveLocalAudioRuntimeConfig,
  runCreativeQualityChecks,
  createCreativeJob,
  transitionCreativeJob,
  getCreativeJobPublicView,
  enqueueCreativeJob,
  claimCreativeJob,
  heartbeatCreativeJob,
  recoverExpiredCreativeJobs,
  getCreativeQueuedJob,
  listCreativeQueuedJobs,
  finishCreativeJob,
  runCreativeWorkerOnce,
  runCreativeWorkerLoop,
  executeCreativeJob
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
  if (capability === "quality") return runCreativeQualityChecks(input);

  return {
    ok: false,
    status: "executor_not_implemented",
    reason: `${capability}_local_executor_not_ready`,
    capability: definition.id
  };
}

export async function runCreativeEngineWorkerOnce(input = {}, options = {}) {
  const execute = input.execute || ((job) => executeCreativeJob(job, options));
  return runCreativeWorkerOnce({ ...input, execute }, options);
}

export async function runCreativeEngineWorkerLoop(input = {}, options = {}) {
  const execute = input.execute || ((job) => executeCreativeJob(job, options));
  return runCreativeWorkerLoop({ ...input, execute }, options);
}
