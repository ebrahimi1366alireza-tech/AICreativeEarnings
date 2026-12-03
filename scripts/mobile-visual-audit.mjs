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
  const nav = page.getByRole("navigation", { name: "ناوبری اصلی" });
  await nav.waitFor({ state: "visible", timeout: 15000 });
  const menuItems = nav.locator("[data-nav-target]");
  const count = await menuItems.count();
  if (count !== 5) throw new Error(`Expected 5 workspace destinations, found ${count}`);
  await page.waitForFunction(() => document.querySelectorAll(".workspace-nav .menu-3d-icon canvas").length === 5, null, { timeout: 15000 });
  await page.screenshot({ path: `${outputDir}/02-workspace-navigation.png`, fullPage: true, timeout: 30000 });
  await menuItems.nth(1).click();
  await page.waitForFunction(() => document.querySelector("#opportunities")?.hasAttribute("hidden") === false, null, { timeout: 10000 });
  await page.screenshot({ path: `${outputDir}/03-opportunities.png`, fullPage: true, timeout: 30000 });
  if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ status: "passed", viewport: "390x844", menuItems: count, screenshots: ["01-dashboard-closed.png", "02-workspace-navigation.png", "03-opportunities.png"] }, null, 2));
} finally {
  await browser.close();
}
