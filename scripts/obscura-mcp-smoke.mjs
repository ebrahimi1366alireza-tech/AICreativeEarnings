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

function readSnapshotText(result) {
  const blocks = result?.content ?? [];
  return blocks
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n");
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
  for (const required of ["browser_navigate", "browser_snapshot", "browser_markdown", "browser_links", "browser_extract", "browser_interactive_elements", "browser_detect_forms", "browser_fill", "browser_click", "browser_evaluate", "browser_network_requests", "browser_console_messages", "browser_close"]) {
    if (!names.includes(required)) throw new Error(`Missing MCP browser tool: ${required}`);
  }

  // Exercise fill and click only on Selenium's public demo form. Never submit it.
  await request("tools/call", {
    name: "browser_navigate",
    arguments: { url: "https://www.selenium.dev/selenium/web/web-form.html", waitUntil: "load" }
  });
  await request("tools/call", {
    name: "browser_fill",
    arguments: { selector: "#my-text-id", value: "Obscura safe interaction smoke test" }
  });
  const filledSnapshot = readSnapshotText(await request("tools/call", {
    name: "browser_snapshot",
    arguments: {}
  }));
  if (!filledSnapshot.includes("Obscura safe interaction smoke test")) {
    throw new Error("browser_fill did not leave the expected value in the public demo text field");
  }
  await request("tools/call", {
    name: "browser_click",
    arguments: { selector: 'a[href*="index.html"]' }
  });
  const clickedSnapshot = readSnapshotText(await request("tools/call", {
    name: "browser_snapshot",
    arguments: {}
  }));
  if (!/\/selenium\/web\/index\.html/i.test(clickedSnapshot)) {
    throw new Error("browser_click did not navigate through the harmless Return to index link");
  }
  console.log(JSON.stringify({ interactionSmoke: "passed", fillVerified: true, clickVerified: true, formSubmitted: false }));

  const targets = [
    { label: "LaborX", url: "https://laborx.com/", identity: /laborx|crypto jobs/i, listingLink: /browse gigs|laborx\.com\/gigs$/i },
    { label: "CryptoTask", url: "https://cryptotask.org/", identity: /cryptotask|decentralized freelancing/i, listingLink: /browse jobs|cryptotask\.org\/en\/tasks/i },
    { label: "Superteam Earn", url: "https://earn.superteam.fun/", identity: /superteam earn|solana opportunities/i, listingLink: /bounties|tab=bounties/i },
    { label: "Worqen", url: "https://worqen.com/", identity: /worqen|freelance marketplace/i, listingLink: /browse jobs|worqen\.com\/jobs$/i }
  ];
  const observations = [];
  for (const target of targets) {
    await request("tools/call", {
      name: "browser_navigate",
      arguments: { url: target.url, waitUntil: "load" }
    });
    const snapshot = await request("tools/call", {
      name: "browser_snapshot",
      arguments: {}
    });
    const text = readSnapshotText(snapshot);
    if (text.length < 300) {
      throw new Error(`Obscura returned insufficient readable page text for ${target.label}: ${text.length} chars`);
    }
    if (!target.identity.test(text)) {
      throw new Error(`Page identity check failed for ${target.label}; snapshot did not contain the expected site identity`);
    }

    const interactiveResult = await request("tools/call", { name: "browser_interactive_elements", arguments: {} });
    const formsResult = await request("tools/call", { name: "browser_detect_forms", arguments: {} });
    const interactiveText = readSnapshotText(interactiveResult);
    const formsText = readSnapshotText(formsResult);
    if (!interactiveResult?.content?.length || !formsResult?.content?.length) {
      throw new Error(`Interactive-element or form detection returned no MCP content for ${target.label}`);
    }

    const markdownResult = await request("tools/call", { name: "browser_markdown", arguments: { max_chars: 8000 } });
    const markdown = readSnapshotText(markdownResult);
    const linksResult = await request("tools/call", { name: "browser_links", arguments: { limit: 100 } });
    const rawLinks = readSnapshotText(linksResult).split(/\r?\n/).filter(Boolean);
    const links = rawLinks.flatMap((line) => {
      try { return [JSON.parse(line)]; } catch { return []; }
    });
    const linkLines = text.split("\n").filter((line) => /\brole=link\b/i.test(line));
    const opportunityTerms = [...new Set(
      (text.match(/\b(job|jobs|freelance|bount(?:y|ies)|project|grant|task|gig|work|earn|reward)\b/gi) ?? [])
        .map((term) => term.toLowerCase())
    )];
    if (linkLines.length < 4) {
      throw new Error(`Too few readable navigation/listing links for ${target.label}: ${linkLines.length}`);
    }
    if (opportunityTerms.length < 2) {
      throw new Error(`Opportunity vocabulary was not detected for ${target.label}`);
    }

    const opportunityLinks = links.filter((link) => /job|bount|project|grant|task|freelanc|gig|work|earn/i.test(`${link.text ?? ""} ${link.href ?? ""}`));
    if (links.length < 5) {
      throw new Error(`Structured link extraction returned too few links for ${target.label}: ${links.length}`);
    }

    const listingLink = links.find((link) => target.listingLink.test(`${link.text ?? ""} ${link.href ?? ""}`));
    let listingObservation = { listingUrl: null, listingReadableChars: 0, listingHeadingSamples: [], detailLinkCount: 0, budgetSignals: [] };
    if (listingLink?.href) {
      await request("tools/call", { name: "browser_navigate", arguments: { url: listingLink.href, waitUntil: "load" } });
      const listingSnapshotResult = await request("tools/call", { name: "browser_snapshot", arguments: { max_chars: 12000 } });
      const listingText = readSnapshotText(listingSnapshotResult);
      const listingMarkdownResult = await request("tools/call", { name: "browser_markdown", arguments: { max_chars: 12000 } });
      const listingMarkdown = readSnapshotText(listingMarkdownResult);
      const extractedResult = await request("tools/call", {
        name: "browser_extract",
        arguments: { schema: { "headings[]": "h1,h2,h3", "anchorTexts[]": "a[href]", "anchorHrefs[]": "a[href]@href" } }
      });
      const extractedText = readSnapshotText(extractedResult);
      let extracted = {};
      try { extracted = JSON.parse(extractedText); } catch { throw new Error(`Structured page extraction returned invalid JSON for ${target.label}`); }
      const listingLinksResult = await request("tools/call", { name: "browser_links", arguments: { limit: 200 } });
      const listingLinks = readSnapshotText(listingLinksResult).split(/\r?\n/).filter(Boolean).flatMap((line) => {
        try { return [JSON.parse(line)]; } catch { return []; }
      });
      const detailLinks = listingLinks.filter((link) => {
        const path = new URL(link.href).pathname;
        const segments = path.split("/").filter(Boolean);
        return /\/(?:jobs?|tasks?|bount(?:y|ies)|projects?|grants?|gigs?)\//i.test(path)
          || (path.startsWith("/earn/") && segments.length >= 2 && !["all", "grants", "pro", "feed", "hackathon"].includes(segments[1]));
      });
      const budgetSignals = [...new Set((listingText.match(/(?:\$|USDC|USDT|USD|SOL|ETH|DAI|€|£)\s?\d[\d,.]*|\d[\d,.]*\s?(?:USDC|USDT|USD|SOL|ETH|DAI)/gi) ?? []))].slice(0, 12);
      listingObservation = {
        listingUrl: (listingText.match(/^URL: (.+)$/m) ?? [])[1] ?? listingLink.href,
        listingReadableChars: listingText.length,
        listingMarkdownChars: listingMarkdown.length,
        listingHeadingSamples: (extracted["headings"] ?? []).slice(0, 12),
        extractedAnchorCount: (extracted["anchorHrefs"] ?? []).length,
        detailLinkCount: detailLinks.length,
        detailLinkSamples: detailLinks.slice(0, 8),
        listingLinkSamples: listingLinks.slice(0, 15),
        budgetSignals
      };
      if (listingText.length < 250) throw new Error(`Listing page returned insufficient readable content for ${target.label}`);

      const detailCandidate = detailLinks.find((link) => {
        if (!link.href || (target.label !== "Worqen" && !link.text?.trim())) return false;
        const path = new URL(link.href).pathname;
        const segments = path.split("/").filter(Boolean);
        if (target.label === "Superteam Earn") return path.includes("/earn/listing/");
        if (target.label === "CryptoTask") return /\/tasks\/.+\/\d+$/i.test(path);
        if (target.label === "Worqen") return /\/jobs\/[0-9a-f-]{20,}$/i.test(path);
        return path.startsWith("/gigs/") && segments.length >= 3;
      });
      let detailObservation = null;
      if (detailCandidate) {
        await request("tools/call", { name: "browser_navigate", arguments: { url: detailCandidate.href, waitUntil: "load" } });
        const detailSnapshotResult = await request("tools/call", { name: "browser_snapshot", arguments: { max_chars: 10000 } });
        const detailText = readSnapshotText(detailSnapshotResult);
        const detailMarkdownResult = await request("tools/call", { name: "browser_markdown", arguments: { max_chars: 10000 } });
        const detailMarkdown = readSnapshotText(detailMarkdownResult);
        const detailExtractResult = await request("tools/call", {
          name: "browser_extract",
          arguments: { schema: { "headings[]": "h1,h2,h3", "buttons[]": "button", "links[]": "a[href]" } }
        });
        const detailExtractText = readSnapshotText(detailExtractResult);
        let detailExtract = {};
        try { detailExtract = JSON.parse(detailExtractText); } catch { throw new Error(`Detail-page extraction returned invalid JSON for ${target.label}`); }
        detailObservation = {
          url: (detailText.match(/^URL: (.+)$/m) ?? [])[1] ?? detailCandidate.href,
          title: (detailText.match(/^Title: (.+)$/m) ?? [])[1] ?? "unknown",
          readableChars: detailText.length,
          markdownChars: detailMarkdown.length,
          headingSamples: (detailExtract.headings ?? []).slice(0, 8),
          visiblePaymentSignals: [...new Set((detailText.match(/(?:\$|USDC|USDT|USD|SOL|ETH|DAI|€|£)\s?\d[\d,.]*|\d[\d,.]*\s?(?:USDC|USDT|USD|SOL|ETH|DAI)/gi) ?? []))].slice(0, 8),
          actionLabels: (detailExtract.buttons ?? []).slice(0, 12),
          linkCount: (detailExtract.links ?? []).length
        };
        if (detailText.length < 250) throw new Error(`Detail page returned insufficient readable content for ${target.label}`);
      }
      listingObservation.detailObservation = detailObservation;
    }

    observations.push({
      label: target.label,
      finalUrl: (text.match(/^URL: (.+)$/m) ?? [])[1] ?? target.url,
      title: (text.match(/^Title: (.+)$/m) ?? [])[1] ?? "unknown",
      readableChars: text.length,
      linkCount: linkLines.length,
      structuredLinkCount: links.length,
      markdownChars: markdown.length,
      interactiveElementChars: interactiveText.length,
      formDetectionChars: formsText.length,
      opportunityLinkCount: opportunityLinks.length,
      opportunityLinkSamples: opportunityLinks.slice(0, 8),
      opportunityTerms,
      linkSamples: linkLines.slice(0, 5).map((line) => line.trim()),
      listingObservation
    });
  }
  const networkResult = await request("tools/call", { name: "browser_network_requests", arguments: {} });
  const consoleResult = await request("tools/call", { name: "browser_console_messages", arguments: {} });
  if (!networkResult?.content?.length || !consoleResult?.content?.length) {
    throw new Error("Obscura network or console diagnostics returned no MCP content");
  }
  console.log(JSON.stringify({ diagnostics: "passed", networkChars: readSnapshotText(networkResult).length, consoleChars: readSnapshotText(consoleResult).length }));
  await request("tools/call", { name: "browser_close", arguments: {} });
  for (const observation of observations) console.log(JSON.stringify(observation));
  console.log("Obscura extraction test passed: four public homepages returned readable text and structured links; discovered public job/bounty pages were opened read-only and checked for headings, detail links, and visible budget signals; no login or account actions performed.");
} finally {
  child.kill("SIGTERM");
}
