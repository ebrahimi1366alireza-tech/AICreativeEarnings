import { expect, test } from "@playwright/test";

test("Didit KYC button is clickable and surfaces the sign-in requirement without starting a provider session", async ({ page, request }) => {
  const getStatus = await request.get("/api/kyc/didit/session");
  expect(getStatus.status()).toBe(401);
  expect((await getStatus.json()).error).toContain("ابتدا وارد حساب کاربری شو");

  const createSession = await request.post("/api/kyc/didit/session");
  expect(createSession.status()).toBe(401);
  expect((await createSession.json()).error).toContain("ابتدا وارد حساب کاربری شو");

  await page.goto("/");
  const card = page.locator("#didit-sandbox-kyc");
  await expect(card).toBeVisible();

  const action = card.getByRole("button", { name: "بررسی تنظیمات و تلاش مجدد" });
  await expect(action).toBeEnabled();
  await action.click();

  await expect(card.getByRole("status")).toContainText("نشست ورود معتبر نیست");
  await expect(action).toBeEnabled();
});


test("authenticated Didit action keeps a visible HTTP error in the status region", async ({ page }) => {
  await page.route("**/api/auth/status", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ connected: true }) });
  });
  await page.route("**/api/kyc/didit/session", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        verification: null,
        configurationReady: true,
        checks: { safeEnvironment: true, apiKeyPresent: true, apiKeyTestPrefix: true, workflowIdPresent: true, workflowIdValid: true },
      }) });
      return;
    }
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({
      error: "اتصال آزمایشی کامل نیست؛ تنظیمات Sandbox بررسی شود.",
    }) });
  });

  await page.goto("/");
  const card = page.locator("#didit-sandbox-kyc");
  const status = card.getByTestId("didit-status");
  const action = card.getByRole("button", { name: "شروع آزمایش احراز هویت" });
  await expect(action).toBeEnabled();
  await action.click();
  await expect(status).toContainText("اتصال آزمایشی کامل نیست");
  await expect(status).toContainText("HTTP 503");
  await expect(status).toBeVisible();
  await expect(action).toBeEnabled();
});


test("email login cookie is retained and forwarded to the authenticated Didit session request", async ({ page }) => {
  let diditPostCookie = "";
  let authenticated = false;
  await page.route("**/api/auth/email/login", async route => {
    authenticated = true;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Set-Cookie": "creativeops_supabase_access=test-access-token; Path=/; HttpOnly; SameSite=Lax" },
      body: JSON.stringify({ ok: true, message: "ورود موفق" }),
    });
  });
  await page.route("**/api/auth/status", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        connected: authenticated,
        profile: authenticated ? { email: "tester@example.test" } : null,
        emailAuthConfigured: true
      }),
    });
  });
  await page.route("**/api/kyc/didit/session", async route => {
    const requestCookie = (await route.request().allHeaders()).cookie || "";
    if (route.request().method() === "GET") {
      if (!requestCookie.includes("creativeops_supabase_access=test-access-token")) {
        await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "ابتدا وارد حساب کاربری شو." }) });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ verification: null, configurationReady: true, checks: {
          safeEnvironment: true, apiKeyPresent: true, apiKeyTestPrefix: true, workflowIdPresent: true, workflowIdValid: true
        } }),
      });
      return;
    }
    diditPostCookie = requestCookie;
    await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "تست نشست انجام شد." }) });
  });

  await page.goto("/");
  await page.getByRole("button", { name: /حساب‌ها و اتصال‌ها/ }).click();
  const accounts = page.locator("section#accounts.connections-panel");
  await expect(accounts).toBeVisible();
  const loginCard = accounts.locator(".connection-card").filter({ hasText: "ورود با ایمیل و رمز عبور" });
  const loginForm = loginCard.locator("form").first();
  const emailInput = accounts.locator('input[type="email"][placeholder="ایمیل"]');
  const passwordInput = accounts.locator('input[type="password"][autocomplete="current-password"]');
  await expect(emailInput).toBeVisible();
  await expect(passwordInput).toBeVisible();
  await emailInput.fill("tester@example.test");
  await passwordInput.fill("fixture-password-not-real");
  await loginForm.getByRole("button", { name: "ورود" }).click();
  await expect(accounts).toContainText("وارد شده‌ای");
  const card = page.locator("#didit-sandbox-kyc");
  const action = card.getByRole("button", { name: "شروع آزمایش احراز هویت" });
  await expect(action).toBeEnabled();
  await action.click();
  await expect(card.getByTestId("didit-status")).toContainText("تست نشست انجام شد");
  expect(diditPostCookie).toContain("creativeops_supabase_access=test-access-token");
});


test("expired access cookie is rotated by auth status before the Didit request and both cookies are forwarded", async ({ page, context }) => {
  await context.addCookies([
    { name: "creativeops_supabase_access", value: "expired-access-fixture", domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" },
    { name: "creativeops_supabase_refresh", value: "valid-refresh-fixture", domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" },
  ]);

  let authRefreshCalls = 0;
  let diditPostCookie = "";
  await page.route("**/api/auth/status", async route => {
    authRefreshCalls += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "Set-Cookie": "creativeops_supabase_access=rotated-access-fixture; Path=/; HttpOnly; SameSite=Lax",
      },
      body: JSON.stringify({ connected: true, profile: { email: "tester@example.test" }, emailAuthConfigured: true }),
    });
  });

  await page.route("**/api/kyc/didit/session", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verification: null,
          configurationReady: true,
          checks: { safeEnvironment: true, apiKeyPresent: true, apiKeyTestPrefix: true, workflowIdPresent: true, workflowIdValid: true },
        }),
      });
      return;
    }
    diditPostCookie = (await route.request().allHeaders()).cookie || "";
    await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "rotation-fixture-confirmed" }) });
  });

  await page.goto("/");
  const card = page.locator("#didit-sandbox-kyc");
  const action = card.getByRole("button", { name: "شروع آزمایش احراز هویت" });
  await expect(action).toBeEnabled();
  await action.click();

  await expect(card.getByTestId("didit-status")).toContainText("rotation-fixture-confirmed");
  expect(authRefreshCalls).toBeGreaterThan(0);
  expect(diditPostCookie).toContain("creativeops_supabase_access=rotated-access-fixture");
  expect(diditPostCookie).toContain("creativeops_supabase_refresh=valid-refresh-fixture");
  expect(diditPostCookie).not.toContain("expired-access-fixture");
});


test("KYC API independently refreshes an expired access cookie and persists both rotated cookies", async ({ request }) => {
  const response = await request.get("/api/kyc/didit/session", {
    headers: {
      cookie: "creativeops_supabase_access=expired-access-fixture; creativeops_supabase_refresh=valid-refresh-fixture",
    },
  });

  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.verification).toBeNull();

  const setCookies = (await response.headersArray())
    .filter(header => header.name.toLowerCase() === "set-cookie")
    .map(header => header.value)
    .join("; ");
  expect(setCookies).toContain("creativeops_supabase_access=rotated-access-fixture");
  expect(setCookies).toContain("creativeops_supabase_refresh=rotated-refresh-fixture");
  expect(setCookies).toContain("HttpOnly");
});
