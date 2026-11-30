import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const child = spawn("./obscura", ["mcp"], { stdio: ["pipe", "pipe", "inherit"] });
const pending = new Map();
let nextId = 1;

const lines = createInterface({ input: child.stdout });
lines.on("line", (line) => {
  try {
    const message = JSON.parse(line);
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) entry.reject(new Error(JSON.stringify(message.error)));
      else entry.resolve(message.result);
    }
  } catch {
    // Ignore non-JSON diagnostic lines; MCP responses are JSON-RPC messages.
  }
});

function request(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timed out waiting for MCP method: ${method}`));
    }, 20000);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

function notify(method, params = {}) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

try {
  await request("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "ai-creative-earnings-ci", version: "1.0.0" }
  });
  notify("notifications/initialized");
  const listed = await request("tools/list");
  const names = (listed.tools ?? []).map((tool) => tool.name);
  for (const required of ["browser_navigate", "browser_snapshot", "browser_fill", "browser_click", "browser_evaluate", "browser_close"]) {
    if (!names.includes(required)) throw new Error(`Missing MCP browser tool: ${required}`);
  }

  const targets = [
    ["LaborX", "https://laborx.com/"],
    ["CryptoTask", "https://cryptotask.org/"],
    ["Superteam Earn", "https://earn.superteam.fun/"],
    ["Worqen", "https://worqen.com/"]
  ];
  const observations = [];
  for (const [label, url] of targets) {
    await request("tools/call", {
      name: "browser_navigate",
      arguments: { url, waitUntil: "load" }
    });
    const snapshot = await request("tools/call", {
      name: "browser_snapshot",
      arguments: {}
    });
    const snapshotText = JSON.stringify(snapshot);
    if (snapshotText.length < 80) {
      throw new Error(`Obscura returned an empty or unusually short snapshot for ${label}`);
    }
    observations.push({ label, url, snapshotLength: snapshotText.length, sample: snapshotText.slice(0, 500) });
  }
  await request("tools/call", { name: "browser_close", arguments: {} });
  for (const observation of observations) console.log(JSON.stringify(observation));
  console.log("Obscura real-site public-page test passed: four public opportunity platforms navigated and snapshots captured; no login or account actions performed.");
} finally {
  child.kill("SIGTERM");
}
