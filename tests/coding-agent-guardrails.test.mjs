import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");

test("shared coding-agent instructions preserve project scope and production safeguards", () => {
  const instructions = read("AGENTS.md");
  for (const required of [
    "OpenHands Agent Canvas",
    "Keep opportunity discovery and opportunity-task routing paused",
    "task intake",
    "human review",
    "manual delivery record",
    "earnings/payment record",
    "No paid subscription",
    "Supabase service-role keys",
    "Never merge directly to main",
    "Do not add Trello",
    "Do not connect Indeed"
  ]) {
    assert.ok(instructions.includes(required), `AGENTS.md is missing: ${required}`);
  }
});

for (const name of ["reviewer", "test-auditor"]) {
  test(`OpenCode ${name} subagent is read-only and cannot launch nested agents`, () => {
    const source = read(`.opencode/agents/${name}.md`);
    const frontmatter = source.split("---")[1] || "";
    assert.match(frontmatter, /mode:\s*subagent/);
    assert.match(frontmatter, /action:\s*edit[\s\S]*?effect:\s*deny/);
    assert.match(frontmatter, /action:\s*shell[\s\S]*?effect:\s*deny/);
    assert.match(frontmatter, /action:\s*subagent[\s\S]*?effect:\s*deny/);
    assert.doesNotMatch(frontmatter, /model:/);
    assert.match(source, /Do not edit files/);
  });
}

test("OpenHands setup guide does not claim runtime installation or connection", () => {
  const guide = read("docs/openhands-agent-canvas-safe-integration.md");
  assert.match(guide, /OpenHands Agent Canvas installed \| Not verified/);
  assert.match(guide, /OpenHands workspace authenticated to GitHub \\| Not configured\\/verified/);
  assert.match(guide, /not a claim that OpenHands has been installed or connected/);
});
