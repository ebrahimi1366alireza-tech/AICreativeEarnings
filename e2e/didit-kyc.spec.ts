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

  await expect(card.getByRole("status")).toContainText("ابتدا وارد حساب کاربری شو");
  await expect(action).toBeEnabled();
});


test("authenticated Didit action keeps a visible HTTP error in the status region", async ({ page }) => {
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
