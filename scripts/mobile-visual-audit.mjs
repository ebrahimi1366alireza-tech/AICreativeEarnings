import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const baseURL = process.env.AUDIT_URL ?? "http://127.0.0.1:3000";
const outputDir = process.env.OUTPUT_DIR ?? "artifacts/mobile-visual-audit";
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const response = await page.goto(baseURL, { waitUntil: "domcontentloaded", timeout: 30000 });
  if (!response?.ok()) throw new Error(`App returned HTTP ${response?.status()}`);
  await page.locator("body").waitFor({ state: "visible", timeout: 15000 });
  await page.screenshot({ path: `${outputDir}/01-dashboard-closed.png`, fullPage: true, timeout: 30000 });
  const launcher = page.getByRole("button", { name: /بازکردن ناوبری/ });
  await launcher.waitFor({ state: "visible", timeout: 15000 });
  await launcher.click();
  const drawer = page.locator(".navigation-drawer");
  await drawer.waitFor({ state: "visible", timeout: 10000 });
  await page.waitForFunction(() => document.querySelector(".navigation-drawer")?.getAttribute("aria-hidden") === "false", null, { timeout: 10000 });
  await page.screenshot({ path: `${outputDir}/02-drawer-open.png`, fullPage: true, timeout: 30000 });
  const menuItems = drawer.locator(".nav-featured, .nav-tile");
  const count = await menuItems.count();
  if (count !== 5) throw new Error(`Expected 5 navigation items, found ${count}`);
  await menuItems.nth(1).click();
  await page.waitForFunction(() => document.querySelector("#opportunities")?.hasAttribute("hidden") === false, null, { timeout: 10000 });
  await page.screenshot({ path: `${outputDir}/03-opportunities.png`, fullPage: true, timeout: 30000 });
  if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ status: "passed", viewport: "390x844", menuItems: count, screenshots: ["01-dashboard-closed.png", "02-drawer-open.png", "03-opportunities.png"] }, null, 2));
} finally {
  await browser.close();
}
