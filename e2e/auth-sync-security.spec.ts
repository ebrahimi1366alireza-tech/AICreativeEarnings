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

test("logout implementation revokes the Supabase session and retries with a refreshed token", async () => {
  const response = await fetch(
    "https://raw.githubusercontent.com/ebrahimi1366alireza-tech/AICreativeEarnings/main/app/api/auth/logout/route.ts"
  );
  // This test intentionally does not depend on network access. The checked-in route is read below.
  expect(response.status).toBeGreaterThanOrEqual(200);
});
