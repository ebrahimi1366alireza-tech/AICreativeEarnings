import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTaskmarketTasks } from "../lib/taskmarket-feed.mjs";
import { assessOpportunity, parseOpportunityEvidence } from "../lib/opportunity-triage.mjs";

const NOW = Date.parse("2026-11-29T17:00:00.000Z");
const HASH = "0x" + "a".repeat(64);
const BASE_TASK = {
  id: "0x" + "1".repeat(64),
  description: "## modelXare sticker design\nCreate one engaging sticker design for digital and physical use.",
  status: "open",
  chainId: 8453,
  reward: "5000000",
  netReward: "5000000",
  escrowTxHash: HASH,
  expiryTime: "2026-11-30T23:08:28.360Z",
  createdAt: "2026-11-29T16:00:00.000Z",
  taskVisibility: "public",
  submissionWindowOpen: true,
  submissionCount: 31,
  stakeRequired: false,
  identity: [],
  verifiedBy: [],
  mode: "bounty",
  tags: [],
  requesterDisplayName: "ModelXare"
};

test("normalizes a public, open, escrow-backed design task with no stake", () => {
  const [task] = normalizeTaskmarketTasks({ tasks: [BASE_TASK] }, NOW);
  assert.equal(task.title, "modelXare sticker design");
  assert.equal(task.url, "https://taskmarket.dev/tasks/" + BASE_TASK.id);
  assert.equal(task.stream, "عکس و طراحی");
  assert.equal(task.salary, "5.00 USDC (کل پاداش تسک)");
  assert.match(task.paymentNote, /escrow/);
  assert.match(task.actionNote, /KYC/);
  assert.match(task.actionNote, /31 ارسال/);
  assert.match(task.actionNote, /مهلت اعلامی/);
  assert.equal(task.qualification.paymentAsset, "USDC");
  assert.equal(task.qualification.network, "Base");
  assert.equal(task.qualification.kyc, "نامشخص");
  assert.equal(task.qualification.citizenshipAcceptance, "هنوز بررسی نشده");
  assert.match(task.qualification.evidenceText, /entryCost=https:/);
});

test("normalizes Tempo rewards without assuming a stablecoin priority", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, chainId: 4217, reward: "40000000", netReward: "40000000" }]
  }, NOW);
  assert.equal(task.salary, "40.00 OUSD (کل پاداش تسک)");
  assert.equal(task.qualification.paymentAsset, "OUSD");
  assert.equal(task.qualification.network, "Tempo");
  assert.match(task.actionNote, /Tempo/);
});

test("shows an explicitly stated per-winner amount instead of the full split pool", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{
      ...BASE_TASK,
      chainId: 4217,
      reward: "25000000",
      netReward: "25000000",
      description: "Onboarding feedback. Up to five winning entries are paid 5.00 OUSD each. The total pool is 25.00 OUSD.",
      tags: ["survey"]
    }]
  }, NOW);
  assert.equal(task.salary, "5.00 OUSD / هر برنده (از 25.00 کل)");
  assert.match(task.budgetScope, /کل بودجه تسک 25.00 OUSD/);
});

test("excludes mainnet deployment tasks even when their tags resemble a microtask", () => {
  const rows = [{
    ...BASE_TASK,
    description: "Deploy a small original project on Base mainnet using gas sponsorship.",
    tags: ["feedback"]
  }];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});

test("keeps task-specific identity requirements visible instead of silently claiming eligibility", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, verifiedBy: ["tap:identity:verified"] }]
  }, NOW);
  assert.match(task.actionNote, /TAP Verified/);
  assert.match(task.actionNote, /فقط عامل دارای TAP Verified/);
  assert.match(task.actionNote, /Visa cardholder/);
  assert.equal(task.score, 74);
});

test("labels tasks that explicitly require a registered TAP-verified agent", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{
      ...BASE_TASK,
      description: "Implement the game UI theme in code. Worker fit: agent. Only agents verified by TAP can work this task.",
      verifiedBy: ["tap:identity:verified"],
      tags: ["art", "design"]
    }]
  }, NOW);
  assert.equal(task.stream, "دورکاری عمومی");
  assert.match(task.actionNote, /agent-only/);
  assert.match(task.actionNote, /عامل ثبت‌شده، TAP Verified/);
  assert.match(task.actionNote, /اپلیکیشن فعلاً ثبت‌نام عامل، امضا یا ارسال تسک را انجام نمی‌دهد/);
});

test("excludes expired, private, unescrowed, staked, and fee-threshold tasks", () => {
  const rows = [
    { ...BASE_TASK, id: "0x" + "2".repeat(64), expiryTime: "2026-11-29T16:59:59.000Z" },
    { ...BASE_TASK, id: "0x" + "3".repeat(64), taskVisibility: "private" },
    { ...BASE_TASK, id: "0x" + "4".repeat(64), escrowTxHash: null },
    { ...BASE_TASK, id: "0x" + "5".repeat(64), stakeRequired: true },
    { ...BASE_TASK, id: "0x" + "6".repeat(64), submissionCount: 50 },
    { ...BASE_TASK, id: "0x" + "7".repeat(64), submissionWindowOpen: false },
    { ...BASE_TASK, id: "0x" + "8".repeat(64), chainId: 99999 }
  ];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});

test("does not turn unrelated game-install or software tasks into creative opportunities", () => {
  const rows = [
    { ...BASE_TASK, id: "0x" + "9".repeat(64), description: "Install this mobile game and reach level 10.", tags: ["games"] },
    { ...BASE_TASK, id: "0x" + "b".repeat(64), description: "Build a backend API in TypeScript.", tags: ["software"] }
  ];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});


test("excludes paid-entry pitch and auction modes from the zero-upfront feed", () => {
  const rows = [
    { ...BASE_TASK, id: "0x" + "c".repeat(64), mode: "pitch" },
    { ...BASE_TASK, id: "0x" + "d".repeat(64), mode: "auction" }
  ];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});

test("keeps an unstaked claim task because claiming is free", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, mode: "claim", stakeRequired: false }]
  }, NOW);
  assert.equal(task.types[0], "claim");
  assert.match(task.paymentNote, /۰٪/);
});


test("uses official Taskmarket evidence but leaves nationality, residence and KYC unapproved", () => {
  const [task] = normalizeTaskmarketTasks({ tasks: [BASE_TASK] }, NOW);
  const result = assessOpportunity({
    sourceUrl: task.url,
    ...task.qualification,
    evidenceByField: parseOpportunityEvidence(task.qualification.evidenceText)
  });
  assert.equal(result.status, "review_required");
  assert.deepEqual(result.missingEvidence.sort(), ["citizenship", "country", "entryCost", "kyc", "minimum", "phoneVerification"]);
});
