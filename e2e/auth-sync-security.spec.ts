import { expect, test } from "@playwright/test";

test("cloud workspace sync rejects unauthenticated reads and writes", async ({ request }) => {
  const read = await request.get("/api/workspace/sync");
  expect(read.status()).toBe(401);
  expect(read.headers()["cache-control"] || "").not.toContain("public");

  const write = await request.put("/api/workspace/sync", {
    data: {
      opportunities: [],
      deliveries: [],
      income: [],
      wallet: { address: "", network: "test" }
    }
  });
  expect(write.status()).toBe(401);
});

test("logout clears both HttpOnly Supabase session cookies even without a session", async ({ request }) => {
  const response = await request.post("/api/auth/logout");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ ok: true, sessionRevoked: false });

  const setCookie = response.headers()["set-cookie"] || "";
  expect(setCookie).toContain("creativeops_supabase_access=");
  expect(setCookie).toContain("creativeops_supabase_refresh=");
  expect(setCookie.match(/Max-Age=0/gi)?.length || 0).toBeGreaterThanOrEqual(2);
  expect(setCookie).toContain("HttpOnly");
});

test("switching accounts backs up and removes the previous account's local workspace before restoring the new account", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("__account_switch_fixture_seeded")) return;
    localStorage.setItem("__account_switch_fixture_seeded", "1");
    localStorage.setItem("creativeops-cloud-owner-v1", "previous@example.test");
    localStorage.setItem("creativeops-opportunities-v1", JSON.stringify([{
      id: "previous-account-fixture",
      title: "Previous account private opportunity",
      platform: "Fixture",
      budget: "1",
      currency: "USDC",
      status: "saved"
    }]));
    localStorage.setItem("creativeops-deliveries-v1", "[]");
    localStorage.setItem("creativeops-income-v1", "[]");
    localStorage.setItem("creativeops-wallet-v1", JSON.stringify({ address: "previous-wallet-fixture", network: "test" }));
  });
  await page.route("**/api/auth/status", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ connected: true, profile: { email: "next@example.test", name: "Next Account" } })
    });
  });
  await page.route("**/api/workspace/sync", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          updatedAt: "2026-12-13T00:00:00.000Z",
          data: {
            opportunities: [{ id: "next-account-fixture", title: "Next account workspace", platform: "Fixture", budget: "2", currency: "USDC", status: "saved" }],
            deliveries: [],
            income: [],
            wallet: { address: "", network: "test" }
          }
        })
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ saved: true, updatedAt: "2026-12-13T00:00:00.000Z" }) });
  });

  await page.goto("/");
  const readOwner = async () => {
    try {
      return await page.evaluate(() => localStorage.getItem("creativeops-cloud-owner-v1"));
    } catch {
      // Account switching may trigger a full-page reload; retry after navigation settles.
      return null;
    }
  };
  const readWorkspaceState = async () => {
    try {
      return await page.evaluate(() => {
        const raw = localStorage.getItem("creativeops-opportunities-v1") || "[]";
        return raw.includes("next-account-fixture") && !raw.includes("previous-account-fixture");
      });
    } catch {
      return false;
    }
  };
  await expect.poll(readOwner, { timeout: 20_000, intervals: [100, 250, 500, 1000] }).toBe("next@example.test");
  await expect.poll(readWorkspaceState, { timeout: 20_000, intervals: [100, 250, 500, 1000] }).toBe(true);

  const backup = await page.evaluate(() => {
    const entries = JSON.parse(localStorage.getItem("creativeops-cloud-restore-backups-v1") || "[]");
    if (!entries.length) return null;
    const raw = localStorage.getItem(entries[0].key);
    return raw ? JSON.parse(raw) : null;
  });
  expect(backup?.account).toBe("previous@example.test");
  expect(backup?.opportunities?.[0]?.id).toBe("previous-account-fixture");
});
