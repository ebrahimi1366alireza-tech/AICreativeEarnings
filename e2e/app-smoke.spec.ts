import { expect, test } from "@playwright/test";

test("homepage renders the main income workflow", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "استودیوی درآمد خلاق" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "مراحل اجرای سفارش" })).toBeVisible();
  await expect(page.getByText("شروع بدون سرمایه")).toBeVisible();
});

test("main navigation opens the opportunities workspace", async ({ page }) => {
  await page.goto("/");
  await page.locator("button.nav-item").filter({ hasText: "فرصت‌ها" }).click();
  const workspace = page.locator("#opportunities");
  await expect(workspace).toBeVisible();
  await expect(workspace.getByRole("heading", { name: "فرصت‌های درآمدی" })).toBeVisible();
  await expect(workspace.getByRole("textbox", { name: "عنوان فرصت" })).toBeVisible();
  await expect(workspace.getByRole("textbox", { name: "پلتفرم" })).toBeVisible();
});
