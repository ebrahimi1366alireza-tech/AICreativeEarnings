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
