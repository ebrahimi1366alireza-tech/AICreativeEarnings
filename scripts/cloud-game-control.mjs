#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";

const endpoint = "http://127.0.0.1:9222";
const allowedKeys = new Map([
  ["ArrowUp", { keyCode: 38 }], ["ArrowDown", { keyCode: 40 }],
  ["ArrowLeft", { keyCode: 37 }], ["ArrowRight", { keyCode: 39 }],
  ["Space", { key: " ", code: "Space", keyCode: 32 }],
  ["Enter", { keyCode: 13 }], ["Escape", { keyCode: 27 }],
  ["Tab", { keyCode: 9 }], ["W", { key: "w", code: "KeyW", keyCode: 87 }],
  ["A", { key: "a", code: "KeyA", keyCode: 65 }], ["S", { key: "s", code: "KeyS", keyCode: 83 }],
  ["D", { key: "d", code: "KeyD", keyCode: 68 }]
]);

function usage() {
  console.log(`Supervised cloud browser game controller

Commands:
  node scripts/cloud-game-control.mjs status
  node scripts/cloud-game-control.mjs open https://public-game.example/
  node scripts/cloud-game-control.mjs press ArrowUp
  node scripts/cloud-game-control.mjs click 640 420
  node scripts/cloud-game-control.mjs screenshot game.png

Only public HTTPS games that permit automation. This is a local, supervised controller,
not an autonomous game-playing AI. Do not use accounts, payments, wallets, CAPTCHA,
anti-cheat bypasses, or games that prohibit automation.`);
}

async function getPageTarget() {
  const response = await fetch(`${endpoint}/json/list`);
  if (!response.ok) throw new Error("Chrome DevTools endpoint is unavailable. Start the cloud desktop first.");
  const targets = await response.json();
  const pages = targets.filter((target) => target.type === "page" && target.webSocketDebuggerUrl);
  if (!pages.length) throw new Error("No Chrome page target is available.");
  return pages[0];
}

async function connect(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", () => reject(new Error("Could not connect to Chrome.")), { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject, timer } = pending.get(message.id);
    clearTimeout(timer);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message || "Chrome command failed."));
    else resolve(message.result || {});
  });
  return {
    send(method, params = {}) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Chrome command timed out: ${method}`));
        }, 10000);
        pending.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close() { socket.close(); }
  };
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "help" || command === "--help") return usage();

  const target = await getPageTarget();
  if (command === "status") {
    console.log(JSON.stringify({ title: target.title, url: target.url, control: "localhost-only", supervised: true }, null, 2));
    return;
  }

  const client = await connect(target);
  try {
    await client.send("Page.enable");
    await client.send("Page.bringToFront");

    if (command === "open") {
      let url;
      try { url = new URL(args[0]); } catch { throw new Error("Provide a valid public HTTPS game URL."); }
      if (url.protocol !== "https:" || url.username || url.password || !url.hostname || url.hostname === "localhost" || url.hostname.endsWith(".local")) {
        throw new Error("Only public HTTPS URLs without embedded credentials are allowed.");
      }
      if (/^\d+(?:\.\d+){3}$/.test(url.hostname) || url.hostname.includes(":")) {
        throw new Error("IP-literal destinations are not allowed; use a public game hostname.");
      }
      await client.send("Page.navigate", { url: url.toString() });
      console.log(`Navigation requested: ${url.origin}`);
      return;
    }

    if (command === "press") {
      const name = args[0];
      const key = allowedKeys.get(name);
      if (!key) throw new Error(`Unsupported key. Allowed: ${[...allowedKeys.keys()].join(", ")}`);
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", ...key });
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
      console.log(`Pressed ${name}`);
      return;
    }

    if (command === "click") {
      const x = Number(args[0]);
      const y = Number(args[1]);
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > 1440 || y > 900) {
        throw new Error("Click coordinates must be whole numbers inside the 1440x900 desktop.");
      }
      await client.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
      console.log(`Clicked at ${x},${y}`);
      return;
    }

    if (command === "screenshot") {
      const destination = path.resolve(args[0] || "game.png");
      const result = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      await fs.writeFile(destination, Buffer.from(result.data, "base64"), { mode: 0o600 });
      console.log(`Screenshot saved: ${destination}`);
      return;
    }

    throw new Error(`Unknown command: ${command}`);
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error(error.message || String(error));
  process.exitCode = 1;
});
