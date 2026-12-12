import { chromium } from "@playwright/test";

const cdpUrl = process.env.CHROME_CDP_URL || "http://127.0.0.1:9222";
const browser = await chromium.connectOverCDP(cdpUrl, { timeout: 8_000 });
let page;

try {
  const context = browser.contexts()[0];
  if (!context) throw new Error("No Chrome browser context is available.");

  page = await context.newPage();
  await page.goto(
    "data:text/html,<title>Cloud Browser Smoke</title><main><label for='probe'>Probe</label><input id='probe'><button id='run'>Run</button><output id='result'></output></main>",
    { waitUntil: "domcontentloaded", timeout: 8_000 }
  );

  if (await page.title() !== "Cloud Browser Smoke") {
    throw new Error("The browser did not load the isolated smoke-test page.");
  }

  await page.locator("#run").evaluate((button) => {
    button.addEventListener("click", () => {
      document.querySelector("#result").textContent =
        document.querySelector("#probe").value;
    });
  });
  await page.locator("#probe").fill("cloud-browser");
  await page.locator("#run").click();
  const result = await page.locator("#result").textContent();

  if (result !== "cloud-browser") throw new Error("Browser interaction check failed.");

  console.log(JSON.stringify({
    status: "PASS",
    browser: await browser.version(),
    pageLoad: true,
    typing: true,
    clicking: true,
    isolatedDataPage: true
  }));
} finally {
  if (page) await page.close().catch(() => {});
  await browser.close();
}
