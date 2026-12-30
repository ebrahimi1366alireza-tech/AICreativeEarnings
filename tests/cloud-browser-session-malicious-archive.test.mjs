import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { restoreBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";

const key = Buffer.alloc(32, 11);
const ownerId = "owner-archive-test";
const provider = "chrome";
const accountId = "primary";
const context = { ownerId, provider, accountId };

function sealArchive(archive) {
  const iv = randomBytes(12);
  const keyVersion = 1;
  const header = Buffer.from(JSON.stringify({
    version: 1, algorithm: "aes-256-gcm", keyVersion, ...context,
    iv: iv.toString("base64")
  }));
  const prefix = Buffer.alloc(Buffer.byteLength("ACESESS1") + 4 + header.length);
  prefix.write("ACESESS1", 0, "ascii");
  prefix.writeUInt32BE(header.length, 8);
  header.copy(prefix, 12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from([
    "ai-creative-browser-session", "v1", String(keyVersion),
    ownerId, provider, accountId
  ].join(":"), "utf8"));
  const ciphertext = Buffer.concat([cipher.update(archive), cipher.final()]);
  return Buffer.concat([prefix, ciphertext, cipher.getAuthTag()]);
}

function makeArchive(kind, name) {
  const script = String.raw`import io, sys, tarfile
name = sys.argv[1]
output = sys.stdout.buffer
with tarfile.open(fileobj=output, mode="w:gz") as archive:
    def add_file(path, payload=b"test"):
        info = tarfile.TarInfo(path)
        info.size = len(payload)
        archive.addfile(info, io.BytesIO(payload))
    if sys.argv[2] == "duplicate":
        add_file(name, b"first")
        add_file(name, b"second")
    elif sys.argv[2] == "symlink":
        info = tarfile.TarInfo(name)
        info.type = tarfile.SYMTYPE
        info.linkname = "../../outside"
        archive.addfile(info)
    elif sys.argv[2] == "hardlink":
        info = tarfile.TarInfo(name)
        info.type = tarfile.LNKTYPE
        info.linkname = "safe-target"
        archive.addfile(info)
    elif sys.argv[2] == "fifo":
        info = tarfile.TarInfo(name)
        info.type = tarfile.FIFOTYPE
        archive.addfile(info)
    elif sys.argv[2] == "file-child-conflict":
        add_file("parent", b"not-a-directory")
        add_file("parent/child", b"must-not-extract")
    else:
        add_file(name)`;
  return execFileSync("python3", ["-c", script, name, kind], { maxBuffer: 1024 * 1024 });
}

test("browser session restore rejects traversal, absolute, duplicate, and special archive members", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-malicious-"));
  const cases = [
    ["file", "../escaped"],
    ["file", "/tmp/escaped"],
    ["duplicate", "profile/Preferences"],
    ["symlink", "profile/link"],
    ["hardlink", "profile/hardlink"],
    ["fifo", "profile/pipe"],
    ["file-child-conflict", "unused"]
  ];
  try {
    for (let index = 0; index < cases.length; index += 1) {
      const [kind, name] = cases[index];
      const vault = path.join(root, `case-${index}.enc`);
      const archive = makeArchive(kind, name);
      await import("node:fs/promises").then(({ writeFile }) =>
        writeFile(vault, sealArchive(archive), { mode: 0o600 })
      );
      await assert.rejects(
        restoreBrowserProfile({
          vaultFile: vault,
          profileDir: path.join(root, `restored-${index}`),
          ...context,
          env: { CLOUD_BROWSER_SESSION_KEY: key.toString("base64") }
        }),
        kind === "duplicate" ? /duplicate_archive_path/ :
          kind === "file" ? /unsafe_archive_path/ :
            kind === "file-child-conflict" ? /archive_path_type_conflict/ :
              /archive_link_or_special_file_denied/
      );
      await assert.rejects(stat(path.join(root, `restored-${index}`)), { code: "ENOENT" });
    }
    await assert.rejects(stat(path.join(root, "escaped")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
