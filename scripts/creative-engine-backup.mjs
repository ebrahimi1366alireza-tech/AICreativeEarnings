import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  exportCreativeAssetBackup,
  restoreCreativeAssetBackup
} from "../lib/creative-engine/index.mjs";

const HELP = `Creative Engine encrypted asset backup

Usage:
  npm run creative:backup:export -- --bundle-dir <new-directory>
  npm run creative:backup:verify -- --bundle-dir <existing-directory>
  npm run creative:backup:restore -- --bundle-dir <existing-directory> --confirm-restore

Required environment:
  CREATIVE_ENGINE_OWNER_ID       Supabase owner UUID
  CREATIVE_ASSET_ENCRYPTION_KEY  32-byte hex or base64 key

Export and restore also require CREATIVE_ASSET_ROOT.
The key is read only from the environment and is never printed or included in a bundle.
Restore refuses to overwrite an existing owner directory.
`;

function parseArgs(argv) {
  const result = { flags: new Set(), values: new Map() };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--help" || token === "-h") {
      result.flags.add("help");
      continue;
    }
    if (token === "--confirm-restore") {
      if (result.flags.has("confirm-restore")) throw new Error("duplicate_argument");
      result.flags.add("confirm-restore");
      continue;
    }
    if (token !== "--bundle-dir" || result.values.has("bundle-dir")) {
      throw new Error("invalid_argument");
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error("bundle_directory_required");
    result.values.set("bundle-dir", value);
    index += 1;
  }
  return result;
}

function requiredEnvironment() {
  const ownerId = String(process.env.CREATIVE_ENGINE_OWNER_ID || "").trim();
  const encryptionKey = String(process.env.CREATIVE_ASSET_ENCRYPTION_KEY || "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) {
    throw new Error("CREATIVE_ENGINE_OWNER_ID_must_be_a_Supabase_user_UUID");
  }
  if (!/^(?:[0-9a-f]{64}|[A-Za-z0-9+/]{43}=)$/i.test(encryptionKey)) {
    throw new Error("CREATIVE_ASSET_ENCRYPTION_KEY_must_be_32_bytes_hex_or_base64");
  }
  return { ownerId, encryptionKey };
}

function printResult(result) {
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}

async function main() {
  const action = process.argv[2];
  if (!["export", "verify", "restore"].includes(action)) {
    process.stderr.write(HELP);
    process.exitCode = 2;
    return;
  }
  const args = parseArgs(process.argv.slice(3));
  if (args.flags.has("help")) {
    process.stdout.write(HELP);
    return;
  }
  const bundleValue = args.values.get("bundle-dir");
  if (!bundleValue) throw new Error("bundle_directory_required");
  if (action === "restore" && !args.flags.has("confirm-restore")) {
    throw new Error("restore_requires_explicit_--confirm-restore");
  }
  if (action !== "restore" && args.flags.has("confirm-restore")) {
    throw new Error("confirm_restore_only_valid_for_restore");
  }

  const { ownerId, encryptionKey } = requiredEnvironment();
  const bundleDir = path.resolve(bundleValue);
  if (action === "export" || action === "restore") {
    const root = String(process.env.CREATIVE_ASSET_ROOT || "").trim();
    if (!root) throw new Error("CREATIVE_ASSET_ROOT_required");
    const result = action === "export"
      ? await exportCreativeAssetBackup({ ownerId, bundleDir }, { root, encryptionKey })
      : await restoreCreativeAssetBackup({ ownerId, bundleDir }, { root, encryptionKey });
    if (!result.ok) throw new Error(result.reason || "backup_operation_failed");
    printResult({
      ok: true,
      action,
      ...(action === "export"
        ? { assetCount: result.assetCount, byteLength: result.byteLength }
        : { restoredAssetCount: result.restoredAssetCount })
    });
    return;
  }

  // Verify in an isolated temporary asset root. This authenticates every encrypted
  // asset without publishing anything into the configured live asset directory.
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "creative-backup-verify-"));
  try {
    const result = await restoreCreativeAssetBackup({ ownerId, bundleDir }, { root: tempRoot, encryptionKey });
    if (!result.ok) throw new Error(result.reason || "backup_verification_failed");
    printResult({ ok: true, action: "verify", verifiedAssetCount: result.restoredAssetCount });
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (error) {
  // Deliberately emit only stable error codes, never environment values or key material.
  process.stderr.write(`creative_backup_error: ${String(error?.message || "unknown").replace(/[^A-Za-z0-9_:-]/g, "_")}\n`);
  process.exitCode = 1;
}
