const baseUrl = process.env.CHROME_CDP_URL || "http://127.0.0.1:9222";
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 5_000);

try {
  const versionResponse = await fetch(new URL("/json/version", baseUrl), {
    headers: { Accept: "application/json" },
    signal: controller.signal
  });
  if (!versionResponse.ok) throw new Error(`CDP version endpoint returned HTTP ${versionResponse.status}`);

  const version = await versionResponse.json();
  const browser = typeof version.Browser === "string" ? version.Browser : "";
  const wsUrl = typeof version.webSocketDebuggerUrl === "string"
    ? new URL(version.webSocketDebuggerUrl)
    : null;

  if (!/^Chrome\//.test(browser)) throw new Error("The CDP endpoint did not identify a Chrome browser.");
  if (!wsUrl || !["127.0.0.1", "localhost", "::1"].includes(wsUrl.hostname)) {
    throw new Error("The CDP WebSocket endpoint is not loopback-only.");
  }

  const pagesResponse = await fetch(new URL("/json/list", baseUrl), {
    headers: { Accept: "application/json" },
    signal: controller.signal
  });
  if (!pagesResponse.ok) throw new Error(`CDP page-list endpoint returned HTTP ${pagesResponse.status}`);
  const pages = await pagesResponse.json();
  if (!Array.isArray(pages)) throw new Error("The CDP page list is invalid.");

  console.log(JSON.stringify({
    status: "PASS",
    browser,
    protocolVersion: version["Protocol-Version"] || null,
    loopbackOnly: true,
    pageTargets: pages.filter((target) => target.type === "page").length
  }));
} catch (error) {
  console.error(JSON.stringify({
    status: "FAIL",
    reason: error instanceof Error ? error.message : "Unknown browser health error"
  }));
  process.exitCode = 1;
} finally {
  clearTimeout(timeout);
}
