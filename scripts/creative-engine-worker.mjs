import { runCreativeEngineWorkerLoop, recoverExpiredCreativeJobs, createCreativeWorkerApiServer } from "../lib/creative-engine/index.mjs";

const ownerId = String(process.env.CREATIVE_ENGINE_OWNER_ID || "").trim();
const root = String(process.env.CREATIVE_JOB_QUEUE_ROOT || "").trim();
const encryptionKey = String(process.env.CREATIVE_QUEUE_ENCRYPTION_KEY || "").trim();
const assetRoot = String(process.env.CREATIVE_ASSET_ROOT || "").trim();
const apiSecret = String(process.env.CREATIVE_WORKER_API_SECRET || "");
const bind = String(process.env.CREATIVE_WORKER_API_BIND || "127.0.0.1");
const port = Number(process.env.CREATIVE_WORKER_API_PORT || 8787);
const pollIntervalMs = Number(process.env.CREATIVE_WORKER_POLL_INTERVAL_MS || 1500);
const recoveryIntervalMs = Number(process.env.CREATIVE_WORKER_RECOVERY_INTERVAL_MS || 30_000);
const workerId = String(process.env.CREATIVE_WORKER_ID || `creative-worker-${process.pid}`).replace(/[^A-Za-z0-9._:-]/g, "_").slice(0, 128);

if (!/^[0-9a-f-]{36}$/i.test(ownerId)) throw new Error("CREATIVE_ENGINE_OWNER_ID_must_be_a_Supabase_user_UUID");
if (!root || !assetRoot) throw new Error("CREATIVE_JOB_QUEUE_ROOT_and_CREATIVE_ASSET_ROOT_required");
const decodedEncryptionKey = Buffer.from(encryptionKey, "base64");
const validEncryptionKey = /^[0-9a-f]{64}$/i.test(encryptionKey) ||
  (decodedEncryptionKey.length === 32 &&
    decodedEncryptionKey.toString("base64").replace(/=+$/, "") === encryptionKey.replace(/=+$/, ""));
if (!validEncryptionKey) throw new Error("CREATIVE_QUEUE_ENCRYPTION_KEY_must_be_32_bytes_hex_or_base64");
const assetEncryptionKey = String(process.env.CREATIVE_ASSET_ENCRYPTION_KEY || "").trim();
const decodedAssetKey = Buffer.from(assetEncryptionKey, "base64");
const validAssetEncryptionKey = /^[0-9a-f]{64}$/i.test(assetEncryptionKey) ||
  (decodedAssetKey.length === 32 &&
    decodedAssetKey.toString("base64").replace(/=+$/, "") === assetEncryptionKey.replace(/=+$/, ""));
if (!validAssetEncryptionKey) throw new Error("CREATIVE_ASSET_ENCRYPTION_KEY_must_be_32_bytes_hex_or_base64");
if (Buffer.byteLength(apiSecret, "utf8") < 32) throw new Error("CREATIVE_WORKER_API_SECRET_must_be_at_least_32_bytes");
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) throw new Error("CREATIVE_WORKER_API_PORT_invalid");

const queueOptions = { root, encryptionKey };
const runtimeOptions = {
  ...queueOptions,
  assetRoot,
  pollIntervalMs,
  recoveryIntervalMs
};
const recovery = await recoverExpiredCreativeJobs({ ownerId }, queueOptions);
if (!recovery.ok) throw new Error(recovery.reason);

const server = createCreativeWorkerApiServer({
  secret: apiSecret,
  bind,
  ownerId,
  queueOptions,
  assetOptions: { root: assetRoot, encryptionKey: assetEncryptionKey, maxBytes: 150 * 1024 * 1024 }
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(port, bind, resolve);
});

const controller = new AbortController();
const stop = () => controller.abort();
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

console.log(JSON.stringify({
  event: "creative_worker_started",
  workerId,
  bind,
  port,
  recoveredExpiredJobs: recovery.recovered
}));

let result;
try {
  result = await runCreativeEngineWorkerLoop({
    ownerId,
    workerId,
    signal: controller.signal
  }, runtimeOptions);
} finally {
  await new Promise((resolve) => server.close(resolve));
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
}

console.log(JSON.stringify({
  event: "creative_worker_stopped",
  workerId,
  completed: result?.completed || 0,
  failed: result?.failed || 0,
  idlePolls: result?.idlePolls || 0,
  stopped: result?.stopped === true
}));
if (!result?.ok) {
  console.error(JSON.stringify({ event: "creative_worker_error", reason: result?.reason || "unknown" }));
  process.exitCode = 1;
}
