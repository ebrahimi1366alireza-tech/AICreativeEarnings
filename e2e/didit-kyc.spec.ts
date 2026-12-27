import { expect, test } from "@playwright/test";

test("platform KYC checkpoint saves only a user-reported requirement and official links", async ({ page }) => {
  let submitted: { actionType?: string; title?: string; providerUrl?: string; platform?: string; description?: string } | null = null;
  await page.route("**/api/verification-handoffs", async route => {
    if (route.request().method() === "POST") {
      submitted = route.request().postDataJSON() as { actionType?: string; title?: string; providerUrl?: string; platform?: string; description?: string };
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({
        handoff: { id: "fixture-handoff", status: "pending_user", ...submitted }
      }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ handoffs: [] }) });
  });

  await page.goto("/");
  const panel = page.locator("#platform-kyc-checkpoint");
  await expect(panel).toBeVisible();
  await panel.getByLabel("نام پلتفرم").fill("Example Work Platform");
  await panel.getByLabel("نوع مرحله").selectOption("passport identity document");
  await panel.getByLabel("پیوند رسمی صفحه احراز هویت").fill("https://example.com/verify");
  await panel.getByLabel("پیوند رسمی شرایط تابعیت و اقامت").fill("https://example.com/eligibility");
  await panel.getByLabel("یادداشت بررسی (بدون اطلاعات حساس)").fill("پذیرش تابعیت باید از منبع رسمی بررسی شود.");
  await panel.getByLabel("من منبع رسمی پذیرش تابعیت، مدرک و کشور محل اقامت را بررسی کرده‌ام.").check();
  await panel.getByRole("button", { name: "ثبت مرحله KYC" }).click();

  await expect(panel.getByRole("status")).toContainText("ثبت شد");
  expect(submitted).toMatchObject({
    actionType: "passport_upload_or_scan",
    title: "بررسی KYC · Example Work Platform",
    providerUrl: "https://example.com/verify",
    platform: "Example Work Platform"
  });
  expect(JSON.stringify(submitted)).toContain("منبع رسمی شرایط پذیرش");
  expect(submitted).toMatchObject({ eligibilityReviewed: true, eligibilityEvidenceUrl: "https://example.com/eligibility" });
  expect(JSON.stringify(submitted)).not.toMatch(/base64|passportImage|faceImage|biometricData/i);
  expect(JSON.stringify(submitted)).toContain("زدن «انجام شد» فقط اعلام کاربر است و تأیید رسمی پلتفرم محسوب نمی‌شود.");
});

test("platform KYC checkpoint rejects missing or non-HTTPS official links before sending", async ({ page }) => {
  let postCount = 0;
  await page.route("**/api/verification-handoffs", async route => {
    if (route.request().method() === "POST") postCount += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ handoffs: [] }) });
  });

  await page.goto("/");
  const panel = page.locator("#platform-kyc-checkpoint");
  await expect(panel).toBeVisible();
  await panel.getByLabel("نام پلتفرم").fill("Example");
  await panel.getByLabel("پیوند رسمی صفحه احراز هویت").fill("http://example.com/verify");
  await panel.getByLabel("پیوند رسمی شرایط تابعیت و اقامت").fill("https://example.com/terms");
  await panel.getByRole("button", { name: "ثبت مرحله KYC" }).click();
  await expect(panel.getByRole("status")).toContainText("منبع رسمی پذیرش");
  expect(postCount).toBe(0);

  await panel.getByLabel("من منبع رسمی پذیرش تابعیت، مدرک و کشور محل اقامت را بررسی کرده‌ام.").check();
  await panel.getByRole("button", { name: "ثبت مرحله KYC" }).click();
  await expect(panel.getByRole("status")).toContainText("HTTPS معتبر");
  expect(postCount).toBe(0);

  await panel.getByLabel("پیوند رسمی صفحه احراز هویت").fill("https://example.com/verify");
  await panel.getByLabel("پیوند رسمی شرایط تابعیت و اقامت").fill("");
  await panel.getByRole("button", { name: "ثبت مرحله KYC" }).click();
  await expect(panel.getByRole("status")).toContainText("HTTPS");
  expect(postCount).toBe(0);

  await panel.getByLabel("پیوند رسمی صفحه احراز هویت").fill("https://example.com/verify");
  await panel.getByLabel("پیوند رسمی شرایط تابعیت و اقامت").fill("https://example.com/terms");
  await panel.getByLabel("من منبع رسمی پذیرش تابعیت، مدرک و کشور محل اقامت را بررسی کرده‌ام.").uncheck();
  await panel.getByRole("button", { name: "ثبت مرحله KYC" }).click();
  await expect(panel.getByRole("status")).toContainText("منبع رسمی پذیرش");
  expect(postCount).toBe(0);
});

test("verification handoffs API requires an authenticated session", async ({ request }) => {
  const response = await request.post("/api/verification-handoffs", {
    data: {
      actionType: "kyc_identity_details",
      title: "KYC checkpoint",
      description: "A user-reported checkpoint only.",
      providerUrl: "https://example.com/verify",
      platform: "Example"
    }
  });
  expect(response.status()).toBe(401);
  expect((await response.json()).error).toContain("ابتدا وارد حساب کاربری شو");
});
