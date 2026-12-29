import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { chmod, lstat, mkdir, open, readFile, rename, rm, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import path from "node:path";

const MAGIC = Buffer.from("ACESESS1");
const KEY_BYTES = 32;
const TAG_BYTES = 16;
const MAX_HEADER_BYTES = 4096;

function contextValue(value, field) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value)) {
    throw new Error(`invalid_${field}`);
  }
  return value;
}

function sessionKey(env = process.env) {
  const encoded = env.CLOUD_BROWSER_SESSION_KEY;
  if (typeof encoded !== "string") throw new Error("session_key_not_configured");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== KEY_BYTES || key.toString("base64") !== encoded) throw new Error("invalid_session_key");
  return key;
}

function aad(context, keyVersion) {
  return Buffer.from([
    "ai-creative-browser-session",
    "v1",
    String(keyVersion),
    context.ownerId,
    context.provider,
    context.accountId
  ].join(":"), "utf8");
}

function waitForChild(child, label) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      child.removeListener("error", fail);
      if (code === 0) resolve();
      else reject(new Error(`${label}_failed`));
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      reject(new Error(`${label}_failed`));
    };
    child.once("error", fail);
    child.once("close", (code) => finish(code));
    if (child.exitCode !== null || child.signalCode !== null) finish(child.exitCode === 0 ? 0 : child.exitCode ?? -1);
  });
}

async function readExact(handle, buffer, position) {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, position + offset);
    if (!bytesRead) throw new Error("truncated_vault");
    offset += bytesRead;
  }
}

async function writeAll(handle, buffer) {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesWritten } = await handle.write(buffer, offset, buffer.length - offset);
    if (!bytesWritten) throw new Error("vault_write_failed");
    offset += bytesWritten;
  }
}

export async function encryptBrowserProfile({ profileDir, vaultFile, ownerId, provider, accountId, env = process.env }) {
  const context = {
    ownerId: contextValue(ownerId, "owner"),
    provider: contextValue(provider, "provider"),
    accountId: contextValue(accountId, "account")
  };
  const key = sessionKey(env);
  const source = path.resolve(profileDir);
  const destination = path.resolve(vaultFile);
  const sourceInfo = await lstat(source);
  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) throw new Error("invalid_profile_directory");
  await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
  await chmod(path.dirname(destination), 0o700);
  const iv = randomBytes(12);
  const keyVersion = 1;
  const header = Buffer.from(JSON.stringify({ version: 1, algorithm: "aes-256-gcm", keyVersion, ...context, iv: iv.toString("base64") }), "utf8");
  if (header.length > MAX_HEADER_BYTES) throw new Error("invalid_vault_header");
  const prefix = Buffer.alloc(MAGIC.length + 4 + header.length);
  MAGIC.copy(prefix, 0);
  prefix.writeUInt32BE(header.length, MAGIC.length);
  header.copy(prefix, MAGIC.length + 4);
  const tempFile = `${destination}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`;
  const file = await open(tempFile, "wx", 0o600);
  const output = file.createWriteStream({ autoClose: false });
  let tar;
  try {
    await writeAll(file, prefix);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(aad(context, keyVersion));
    tar = spawn("tar", ["-czf", "-", "-C", source, "."], { stdio: ["ignore", "pipe", "ignore"] });
    const tarClosed = waitForChild(tar, "profile_archive");
    await pipeline(tar.stdout, cipher, output);
    await tarClosed;
    await writeAll(file, cipher.getAuthTag());
    await file.sync();
    await file.close();
    await chmod(tempFile, 0o600);
    await rename(tempFile, destination);
    return { saved: true, keyVersion, encrypted: true };
  } catch (error) {
    tar?.kill("SIGKILL");
    await file.close().catch(() => {});
    await rm(tempFile, { force: true }).catch(() => {});
    throw error;
  }
}

async function readHeader(vaultFile) {
  const handle = await open(vaultFile, "r");
  try {
    const prefix = Buffer.alloc(MAGIC.length + 4);
    await readExact(handle, prefix, 0);
    if (!prefix.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("invalid_vault_format");
    const length = prefix.readUInt32BE(MAGIC.length);
    if (!length || length > MAX_HEADER_BYTES) throw new Error("invalid_vault_header");
    const headerBuffer = Buffer.alloc(length);
    await readExact(handle, headerBuffer, MAGIC.length + 4);
    const header = JSON.parse(headerBuffer.toString("utf8"));
    return { handle, header, dataOffset: MAGIC.length + 4 + length };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

export async function restoreBrowserProfile({ vaultFile, profileDir, ownerId, provider, accountId, env = process.env }) {
  const context = {
    ownerId: contextValue(ownerId, "owner"),
    provider: contextValue(provider, "provider"),
    accountId: contextValue(accountId, "account")
  };
  const key = sessionKey(env);
  const vault = path.resolve(vaultFile);
  const target = path.resolve(profileDir);
  const { handle, header, dataOffset } = await readHeader(vault);
  const tempDir = `${target}.restore.${process.pid}.${randomBytes(6).toString("hex")}`;
  let tar;
  try {
    if (header.version !== 1 || header.algorithm !== "aes-256-gcm" || header.keyVersion !== 1 ||
        header.ownerId !== context.ownerId || header.provider !== context.provider || header.accountId !== context.accountId) {
      throw new Error("session_context_mismatch");
    }
    const iv = Buffer.from(header.iv || "", "base64");
    if (iv.length !== 12) throw new Error("invalid_vault_iv");
    const info = await stat(vault);
    if (info.size <= dataOffset + TAG_BYTES) throw new Error("invalid_vault_size");
    const tagBuffer = Buffer.alloc(TAG_BYTES);
    await readExact(handle, tagBuffer, info.size - TAG_BYTES);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(aad(context, header.keyVersion));
    decipher.setAuthTag(tagBuffer);
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await mkdir(tempDir, { mode: 0o700 });
    tar = spawn("tar", ["-xzf", "-", "-C", tempDir, "--no-same-owner", "--no-same-permissions"], { stdio: ["pipe", "ignore", "ignore"] });
    const tarClosed = waitForChild(tar, "profile_restore");
    await pipeline(createReadStream(vault, { start: dataOffset, end: info.size - TAG_BYTES - 1 }), decipher, tar.stdin);
    await tarClosed;
    await rename(tempDir, target);
    await chmod(target, 0o700);
    return { restored: true, encrypted: true, keyVersion: header.keyVersion };
  } catch (error) {
    tar?.kill("SIGKILL");
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw error;
  } finally {
    await handle.close();
  }
}

export async function removeBrowserProfile(profileDir) {
  await rm(path.resolve(profileDir), { recursive: true, force: true });
}
