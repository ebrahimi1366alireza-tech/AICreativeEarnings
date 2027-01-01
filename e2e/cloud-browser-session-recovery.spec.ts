import { createServer } from "node:http";
import { mkdtemp, mkdir, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test, expect, chromium } from "@playwright/test";
import { encryptBrowserProfile, restoreBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";

const sessionKey = Buffer.alloc(32, 19).toString("base64");

test("synthetic authenticated browser session survives encrypted save, browser restart, and restore", async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(os.tmpdir(), "cloud-browser-recovery-"));
  const profile = path.join(root, "chrome-profile");
  const restored = path.join(root, "restored-profile");
  const vault = path.join(root, "persistent", "synthetic.session.enc");
  await mkdir(profile, { recursive: true });

  const server = createServer((request, response) => {
    if (request.url === "/login") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(`<!doctype html><html><body><script>
        document.cookie = "session=synthetic-authenticated; path=/; Max-Age=3600; SameSite=Lax";
        localStorage.setItem("synthetic-auth", "persisted");
        document.body.textContent = "SIGNED_IN";
      </script></body></html>`);
      return;
    }
    if (request.url === "/protected") {
      if (!String(request.headers.cookie || "").includes("session=synthetic-authenticated")) {
        response.writeHead(401, { "content-type": "text/plain" });
        response.end("UNAUTHENTICATED");
        return;
      }
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(`<!doctype html><html><body><script>
        document.body.textContent = localStorage.getItem("synthetic-auth") === "persisted"
          ? "AUTHENTICATED"
          : "LOCAL_STORAGE_MISSING";
      </script></body></html>`);
      return;
    }
    response.writeHead(404);
    response.end("not found");
  });

  let context;
  let restoredContext;
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("synthetic_test_server_failed_to_bind");
    const origin = `http://127.0.0.1:${address.port}`;

    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--restore-last-session"]
    });
    let page = await context.newPage();
    await page.goto(`${origin}/login`);
    await expect(page.locator("body")).toHaveText("SIGNED_IN");
    await page.goto(`${origin}/protected`);
    await expect(page.locator("body")).toHaveText("AUTHENTICATED");
    await context.close();
    context = undefined;

    await encryptBrowserProfile({
      profileDir: profile,
      vaultFile: vault,
      ownerId: "synthetic-owner",
      provider: "chrome",
      accountId: "synthetic-account",
      env: { ...process.env, CLOUD_BROWSER_SESSION_KEY: sessionKey }
    });
    const encrypted = await readFile(vault);
    expect(encrypted.includes(Buffer.from("synthetic-authenticated"))).toBe(false);
    await rm(profile, { recursive: true, force: true });

    await restoreBrowserProfile({
      vaultFile: vault,
      profileDir: restored,
      ownerId: "synthetic-owner",
      provider: "chrome",
      accountId: "synthetic-account",
      env: { ...process.env, CLOUD_BROWSER_SESSION_KEY: sessionKey }
    });

    restoredContext = await chromium.launchPersistentContext(restored, {
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--restore-last-session"]
    });
    page = await restoredContext.newPage();
    await page.goto(`${origin}/protected`);
    await expect(page.locator("body")).toHaveText("AUTHENTICATED");
  } finally {
    await context?.close().catch(() => {});
    await restoredContext?.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
