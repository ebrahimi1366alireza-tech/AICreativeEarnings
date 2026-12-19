import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("opportunity scouting stays paused until the app execution package is complete", () => {
  const scout = read("../docs/ai-team/opportunity-scout.md");
  assert.match(scout, /کشف و پژوهش فرصت‌ها تا تکمیل و آزمون کامل اپ متوقف است/);
  assert.doesNotMatch(scout, /کشف و پژوهش فرصت‌ها از همین حالا فعال است/);
});

test("eligibility and payout research stays paused with opportunity discovery", () => {
  const eligibility = read("../docs/ai-team/eligibility-payout.md");
  assert.match(eligibility, /هرگونه کشف، جست‌وجو یا پژوهش درباره فرصت‌های درآمدی.*تا تکمیل و آزمون کامل اپ متوقف است/);
});

test("client acquisition and team-level scope retain the same release gate", () => {
  const client = read("../docs/ai-team/client-acquisition.md");
  const team = read("../docs/ai-team/README.md");
  const instructions = read("../.github/copilot-instructions.md");
  assert.match(client, /جذب مشتری و پذیرش سفارش متوقف است تا تکمیل اپ/);
  assert.match(team, /کشف فرصت‌های درآمدی و پذیرش تسک واقعی تا تکمیل/);
  assert.match(instructions, /Do not search for, register for, apply to, accept, or start a paid opportunity until the in-app package is complete/);
});
