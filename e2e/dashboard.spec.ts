import { test, expect } from "@playwright/test";

test("income dashboard renders its main workspace", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /مرکز درآمد چندگانه|AI Income Hub/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "فرصت‌های درآمدی" })).toBeVisible();
});

test("opportunity workspace exposes the manual lead form", async ({ page }) => {
  await page.goto("/#opportunities");
  await expect(page.getByRole("heading", { name: "فرصت‌های درآمدی" })).toBeVisible();
  await expect(page.locator("#opportunities form")).toBeVisible();
});
