import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmod, lstat, mkdir, open, rename, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import path from "node:path";

const MAGIC = Buffer.from("ACESESS1");
const KEY_BYTES = 32;
const TAG_BYTES = 16;
const MAX_HEADER_BYTES = 4096;
const MAX_ARCHIVE_BYTES = 256 * 1024 * 1024;

function contextValue(value, field) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value)) {
    throw new Error(`invalid_${field}`);
  }
  return value;
}

async function assertSafeDirectory(directory) {
  const resolved = path.resolve(directory);
  const parsed = path.parse(resolved);
  const segments = resolved.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let current = parsed.root;
  for (const segment of segments) {
    current = path.join(current, segment);
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw new Error("unsafe_session_directory_ancestry");
    }
  }
}

async function ensureSafeDirectory(directory) {
  const resolved = path.resolve(directory);
  const parsed = path.parse(resolved);
  const segments = resolved.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let current = parsed.root;
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) {
        throw new Error("unsafe_session_directory_ancestry");
      }
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      try {
        await mkdir(current, { mode: 0o700 });
      } catch (createError) {
        if (createError?.code !== "EEXIST") throw createError;
      }
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) {
        throw new Error("unsafe_session_directory_ancestry");
      }
    }
  }
  await chmod(resolved, 0o700);
}

function configuredKeyVersion(env = process.env) {
  const raw = env.CLOUD_BROWSER_SESSION_KEY_VERSION ?? "1";
  if (typeof raw !== "string" || !/^[1-9][0-9]{0,2}$/.test(raw)) {
    throw new Error("invalid_session_key_version");
  }
  const version = Number(raw);
  if (!Number.isSafeInteger(version) || version > 999) throw new Error("invalid_session_key_version");
  return version;
}

async function sessionKey(env = process.env, version = 1) {
  let encoded = version === 1
    ? (env.CLOUD_BROWSER_SESSION_KEY_V1 ?? env.CLOUD_BROWSER_SESSION_KEY)
    : env[`CLOUD_BROWSER_SESSION_KEY_V${version}`];
  if (typeof encoded !== "string" || !encoded.trim()) {
    const fileName = version === 1
      ? (env.CLOUD_BROWSER_SESSION_KEY_V1_FILE || env.CLOUD_BROWSER_SESSION_KEY_FILE)
      : env[`CLOUD_BROWSER_SESSION_KEY_V${version}_FILE`];
    if (typeof fileName === "string" && fileName.trim()) {
      let handle;
      try {
        handle = await open(fileName, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
        const info = await handle.stat();
        const mode = info.mode & 0o777;
        const readableGroups = new Set([process.getgid(), ...process.getgroups()]);
        if (!info.isFile() ||
            (mode & 0o133) !== 0 ||
            (mode & 0o007) !== 0 ||
            ((mode & 0o040) !== 0 && !readableGroups.has(info.gid)) ||
            info.size > 4096) {
          throw new Error("unsafe_session_key_file");
        }
        encoded = await handle.readFile("utf8");
      } catch (error) {
        if (error?.code === "ELOOP") throw new Error("unsafe_session_key_file");
        throw error;
      } finally {
        await handle?.close();
      }
    }
  }
  if (typeof encoded !== "string") throw new Error("session_key_not_configured");
  const normalized = encoded.trim();
  const key = Buffer.from(normalized, "base64");
  if (key.length !== KEY_BYTES || key.toString("base64") !== normalized) {
    key.fill(0);
    throw new Error("invalid_session_key");
  }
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

function encodeHeader(context, iv, keyVersion) {
  const header = Buffer.from(JSON.stringify({
    version: 1,
    algorithm: "aes-256-gcm",
    keyVersion,
    ...context,
    iv: iv.toString("base64")
  }), "utf8");
  if (!header.length || header.length > MAX_HEADER_BYTES) throw new Error("invalid_vault_header");
  const prefix = Buffer.alloc(MAGIC.length + 4 + header.length);
  MAGIC.copy(prefix, 0);
  prefix.writeUInt32BE(header.length, MAGIC.length);
  header.copy(prefix, MAGIC.length + 4);
  return prefix;
}

function decodeHeader(data) {
  if (data.length < MAGIC.length + 4 || !data.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("invalid_vault_format");
  }
  const length = data.readUInt32BE(MAGIC.length);
  if (!length || length > MAX_HEADER_BYTES || data.length < MAGIC.length + 4 + length + TAG_BYTES + 1) {
    throw new Error("invalid_vault_header");
  }
  const headerStart = MAGIC.length + 4;
  const header = JSON.parse(data.subarray(headerStart, headerStart + length).toString("utf8"));
  return { header, dataOffset: headerStart + length };
}

export async function encryptBrowserProfile({ profileDir, vaultFile, ownerId, provider, accountId, env = process.env }) {
  const context = {
    ownerId: contextValue(ownerId, "owner"),
    provider: contextValue(provider, "provider"),
    accountId: contextValue(accountId, "account")
  };
  const source = path.resolve(profileDir);
  const destination = path.resolve(vaultFile);
  await assertSafeDirectory(path.dirname(source));
  const sourceInfo = await lstat(source);
  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) throw new Error("invalid_profile_directory");
  await ensureSafeDirectory(path.dirname(destination));

  const archive = execFileSync("tar", ["-czf", "-", "--exclude=./SingletonLock", "--exclude=./SingletonSocket", "--exclude=./SingletonCookie", "--exclude=./DevToolsActivePort", "-C", source, "."], {
    maxBuffer: MAX_ARCHIVE_BYTES,
    stdio: ["ignore", "pipe", "ignore"]
  });
  if (!archive.length || archive.length > MAX_ARCHIVE_BYTES) {
    archive.fill(0);
    throw new Error("profile_archive_too_large");
  }

  let key;
  let ciphertext;
  let payload;
  const iv = randomBytes(12);
  let keyVersion;
  try {
    keyVersion = configuredKeyVersion(env);
    key = await sessionKey(env, keyVersion);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(aad(context, keyVersion));
    ciphertext = Buffer.concat([cipher.update(archive), cipher.final()]);
    payload = Buffer.concat([encodeHeader(context, iv, keyVersion), ciphertext, cipher.getAuthTag()]);
  } finally {
    key?.fill(0);
    archive.fill(0);
    ciphertext?.fill(0);
  }

  const tempFile = `${destination}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`;
  let fileHandle;
  try {
    fileHandle = await open(tempFile, "wx", 0o600);
    await fileHandle.writeFile(payload);
    await fileHandle.sync();
    await fileHandle.close();
    fileHandle = undefined;
    await chmod(tempFile, 0o600);
    await rename(tempFile, destination);
    const directoryHandle = await open(path.dirname(destination), "r");
    try {
      await directoryHandle.sync();
    } finally {
      await directoryHandle.close();
    }
    return { saved: true, keyVersion, encrypted: true };
  } catch (error) {
    await fileHandle?.close().catch(() => {});
    await rm(tempFile, { force: true }).catch(() => {});
    throw error;
  } finally {
    payload?.fill(0);
  }
}

export async function restoreBrowserProfile({ vaultFile, profileDir, ownerId, provider, accountId, env = process.env }) {
  const context = {
    ownerId: contextValue(ownerId, "owner"),
    provider: contextValue(provider, "provider"),
    accountId: contextValue(accountId, "account")
  };
  const vault = path.resolve(vaultFile);
  const target = path.resolve(profileDir);
  try {
    await lstat(target);
    throw new Error("restore_target_already_exists");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  // Validate every parent component as well as the final file. O_NOFOLLOW
  // protects only the final path component, not a symlinked ancestor.
  await ensureSafeDirectory(path.dirname(vault));
  // Open without following symlinks, then validate the opened inode itself.
  // This closes the lstat/readFile race on a replaceable vault path.
  let vaultHandle;
  let data;
  try {
    vaultHandle = await open(vault, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
    const vaultInfo = await vaultHandle.stat();
    if (!vaultInfo.isFile()) throw new Error("invalid_vault_file");
    if (vaultInfo.size > MAX_ARCHIVE_BYTES + MAX_HEADER_BYTES + MAGIC.length + 4 + TAG_BYTES) {
      throw new Error("profile_archive_too_large");
    }
    data = await vaultHandle.readFile();
  } catch (error) {
    if (error?.code === "ELOOP") throw new Error("invalid_vault_file");
    throw error;
  } finally {
    await vaultHandle?.close();
  }
  let header;
  let dataOffset;
  let plaintext;
  let key;
  const tempDir = `${target}.restore.${process.pid}.${randomBytes(6).toString("hex")}`;

  try {
    ({ header, dataOffset } = decodeHeader(data));
    if (!Number.isSafeInteger(header.keyVersion) || header.keyVersion < 1 || header.keyVersion > 999) {
      throw new Error("invalid_session_key_version");
    }
    key = await sessionKey(env, header.keyVersion);
    if (header.version !== 1 || header.algorithm !== "aes-256-gcm" ||
        header.ownerId !== context.ownerId || header.provider !== context.provider || header.accountId !== context.accountId) {
      throw new Error("session_context_mismatch");
    }
    const iv = Buffer.from(header.iv || "", "base64");
    if (iv.length !== 12) throw new Error("invalid_vault_iv");
    if (data.length > MAX_ARCHIVE_BYTES + MAX_HEADER_BYTES + MAGIC.length + 4 + TAG_BYTES) {
      throw new Error("profile_archive_too_large");
    }
    const tag = data.subarray(data.length - TAG_BYTES);
    const ciphertext = data.subarray(dataOffset, data.length - TAG_BYTES);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(aad(context, header.keyVersion));
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

    await ensureSafeDirectory(path.dirname(target));
    await mkdir(tempDir, { mode: 0o700 });
    // Validate every archive member before writing. Reject links and special
    // files so a crafted Chrome archive cannot escape the fresh restore root.
    const safeExtract = String.raw`import io, os, sys, tarfile
root = os.path.realpath(sys.argv[1])
raw = sys.stdin.buffer.read()
MAX_TOTAL = 256 * 1024 * 1024
MAX_FILES = 50000
total = 0
seen = set()
file_paths = set()
with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
    validated = []
    for index, member in enumerate(archive):
        if index >= MAX_FILES:
            raise SystemExit("archive_member_limit")
        name = member.name
        if not isinstance(name, str) or name.startswith("/") or "\\" in name:
            raise SystemExit("unsafe_archive_path")
        parts = [part for part in name.split("/") if part not in ("", ".")]
        if not parts:
            if name in (".", "./"):
                continue
            raise SystemExit("unsafe_archive_path")
        if len(parts) > 64 or any(part == ".." or len(part.encode("utf-8")) > 255 for part in parts):
            raise SystemExit("unsafe_archive_path")
        normalized = "/".join(parts)
        if len(normalized.encode("utf-8")) > 4096:
            raise SystemExit("unsafe_archive_path")
        if normalized in seen:
            raise SystemExit("duplicate_archive_path")
        if any("/".join(parts[:depth]) in file_paths for depth in range(1, len(parts))):
            raise SystemExit("archive_path_type_conflict")
        if member.isdir():
            pass
        elif member.isfile():
            if any(existing.startswith(normalized + "/") for existing in seen):
                raise SystemExit("archive_path_type_conflict")
            if member.size < 0:
                raise SystemExit("invalid_archive_size")
            total += member.size
            if total > MAX_TOTAL:
                raise SystemExit("archive_expansion_limit")
            file_paths.add(normalized)
        else:
            raise SystemExit("archive_link_or_special_file_denied")
        seen.add(normalized)
        validated.append((member, parts))
    for member, parts in validated:
        target = os.path.join(root, *parts)
        if os.path.commonpath((root, os.path.abspath(target))) != root:
            raise SystemExit("unsafe_archive_path")
        if member.isdir():
            os.makedirs(target, mode=0o700, exist_ok=True)
            if os.path.islink(target):
                raise SystemExit("archive_symlink_denied")
            continue
        parent = os.path.dirname(target)
        os.makedirs(parent, mode=0o700, exist_ok=True)
        current = parent
        while current != root:
            if os.path.islink(current):
                raise SystemExit("archive_symlink_denied")
            current = os.path.dirname(current)
        source = archive.extractfile(member)
        if source is None:
            raise SystemExit("archive_file_missing")
        fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
        with os.fdopen(fd, "wb") as output:
            while True:
                chunk = source.read(1024 * 1024)
                if not chunk:
                    break
                output.write(chunk)
`;
    try {
      execFileSync("python3", ["-c", safeExtract, tempDir], {
        input: plaintext,
        maxBuffer: MAX_ARCHIVE_BYTES,
        stdio: ["pipe", "ignore", "pipe"]
      });
    } catch (error) {
      const detail = Buffer.isBuffer(error?.stderr) ? error.stderr.toString("utf8").trim() : "";
      const reason = /^[a-z][a-z0-9_]{0,80}$/.test(detail) ? detail : "archive_extraction_failed";
      throw new Error(reason);
    }
    await rename(tempDir, target);
    await chmod(target, 0o700);
    return { restored: true, encrypted: true, keyVersion: header.keyVersion };
  } catch (error) {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw error;
  } finally {
    key?.fill(0);
    plaintext?.fill(0);
    data.fill(0);
  }
}

export async function removeBrowserProfile(profileDir) {
  await rm(path.resolve(profileDir), { recursive: true, force: true });
}
