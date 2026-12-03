import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const baseURL = process.env.AUDIT_URL ?? "http://127.0.0.1:3000";
const outputDir = process.env.OUTPUT_DIR ?? "artifacts/mobile-visual-audit";
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const response = await page.goto(baseURL, { waitUntil: "domcontentloaded", timeout: 30000 });
  if (!response?.ok()) throw new Error(`App returned HTTP ${response?.status()}`);
  await page.locator("body").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => {
    const hero = document.querySelector(".dashboard-3d-scene canvas");
    return Boolean(hero && hero.dataset.fallback !== "true");
  }, null, { timeout: 20000 });
  await page.screenshot({ path: `${outputDir}/01-dashboard-closed.png`, fullPage: false, timeout: 15000 });

  const toggle = page.getByRole("button", { name: "باز کردن منوی اصلی" });
  await toggle.waitFor({ state: "visible", timeout: 15000 });
  if (await page.locator("#workspace-drawer").getAttribute("aria-hidden") !== "true") throw new Error("Drawer must start closed");
  await toggle.click();
  const drawer = page.locator("#workspace-drawer");
  await drawer.waitFor({ state: "visible", timeout: 10000 });
  await page.waitForFunction(() => {
    const icons = [...document.querySelectorAll("#workspace-drawer .menu-3d-icon canvas")];
    const webglReady = (canvas) => {
      if (canvas.dataset.fallback === "true") return false;
      const context = canvas.getContext("webgl2") || canvas.getContext("webgl");
      return Boolean(context && context.drawingBufferWidth > 0 && context.drawingBufferHeight > 0);
    };
    return icons.length === 5 && icons.every(webglReady);
  }, null, { timeout: 20000 });
  const menuItems = drawer.locator("[data-drawer-target]");
  const count = await menuItems.count();
  if (count !== 5) throw new Error(`Expected 5 primary drawer destinations, found ${count}`);
  const shortcutCount = await drawer.locator("[data-drawer-shortcut]").count();
  if (shortcutCount !== 5) throw new Error(`Expected 5 secondary drawer shortcuts, found ${shortcutCount}`);
  await drawer.getByRole("button", { name: /خروج/ }).waitFor({ state: "visible", timeout: 10000 });
  await page.screenshot({ path: `${outputDir}/02-workspace-navigation.png`, fullPage: false, timeout: 15000 });
  await menuItems.nth(1).click();
  await page.waitForFunction(() => document.querySelector("#opportunities")?.hasAttribute("hidden") === false, null, { timeout: 10000 });
  if (await drawer.getAttribute("aria-hidden") !== "true") throw new Error("Drawer did not close after selecting a destination");
  await page.screenshot({ path: `${outputDir}/03-opportunities.png`, fullPage: false, timeout: 15000 });
  if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ status: "passed", viewport: "390x844", drawerItems: count, secondaryShortcuts: shortcutCount, webglIcons: 5, screenshots: ["01-dashboard-closed.png", "02-workspace-navigation.png", "03-opportunities.png"] }, null, 2));
} finally {
  await browser.close();
}
