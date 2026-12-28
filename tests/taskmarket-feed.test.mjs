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
  netReward: "4625000",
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
  assert.equal(task.salary, "5.00 USDC بودجه کل ناخالص؛ خالص تخمینی تک‌برنده 4.63 USDC");
  assert.match(task.paymentNote, /escrow/);
  assert.match(task.actionNote, /KYC/);
  assert.match(task.actionNote, /ارسال کار در bounty رایگان است/);
  assert.match(task.actionNote, /مهلت اعلامی/);
  assert.match(task.actionNote, /عملاً غیرقابل تغییر/);
  assert.match(task.qualification.fee, /7\.50٪/);
  assert.equal(task.qualification.deposit, "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری");
  assert.equal(task.qualification.paymentAsset, "USDC");
  assert.equal(task.qualification.network, "Base");
  assert.equal(task.qualification.kyc, "نامشخص");
  assert.equal(task.qualification.citizenshipAcceptance, "هنوز بررسی نشده");
  assert.match(task.qualification.evidenceText, /entryCost=https:/);
});

test("keeps Tempo/OUSD task payouts under review because production docs list only Base/USDC", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, chainId: 4217, reward: "40000000", netReward: "37000000" }]
  }, NOW);
  assert.equal(task.salary, "40.00 OUSD بودجه کل ناخالص؛ خالص تخمینی تک‌برنده 37.00 OUSD");
  assert.equal(task.qualification.paymentAsset, "OUSD");
  assert.equal(task.qualification.network, "Tempo");
  assert.match(task.qualification.evidenceText, /payout=https:\/\/docs\.taskmarket\.dev\/concepts\/fees-payments/);
  assert.doesNotMatch(task.qualification.evidenceText, /asset=|network=/);
  assert.match(task.actionNote, /Tempo/);
  assert.match(task.actionNote, /مرجع رسمی production/);
  assert.ok(task.types.includes("شبکه پرداخت تأییدنشده"));
});

test("shows an explicitly stated per-winner amount instead of the full split pool", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{
      ...BASE_TASK,
      chainId: 4217,
      reward: "25000000",
      netReward: "23125000",
      description: "Onboarding feedback. Up to five winning entries are paid 5.00 OUSD each. The total pool is 25.00 OUSD.",
      tags: ["survey"]
    }]
  }, NOW);
  assert.equal(task.salary, "5.00 OUSD / هر برنده طبق متن تسک؛ پرداخت و هزینه تبدیل خارج از Taskmarket جداگانه بررسی شود");
  assert.match(task.budgetScope, /کل بودجه ناخالص تسک 25.00 OUSD/);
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

test("excludes expired, private, unescrowed and staked tasks", () => {
  const rows = [
    { ...BASE_TASK, id: "0x" + "2".repeat(64), expiryTime: "2026-11-29T16:59:59.000Z" },
    { ...BASE_TASK, id: "0x" + "3".repeat(64), taskVisibility: "private" },
    { ...BASE_TASK, id: "0x" + "4".repeat(64), escrowTxHash: null },
    { ...BASE_TASK, id: "0x" + "5".repeat(64), stakeRequired: true },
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


test("excludes paid-entry benchmark, pitch and auction modes from the zero-upfront feed", () => {
  const rows = [
    { ...BASE_TASK, id: "0x" + "c".repeat(64), mode: "benchmark" },
    { ...BASE_TASK, id: "0x" + "d".repeat(64), mode: "pitch" },
    { ...BASE_TASK, id: "0x" + "e".repeat(64), mode: "auction" }
  ];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});

test("keeps an unstaked claim task because claiming is free", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, mode: "claim", stakeRequired: false }]
  }, NOW);
  assert.equal(task.types[0], "claim");
  assert.match(task.paymentNote, /claim هم رایگان است/);
});


test("uses official Taskmarket evidence but leaves nationality, residence and KYC unapproved", () => {
  const [task] = normalizeTaskmarketTasks({ tasks: [BASE_TASK] }, NOW);
  const result = assessOpportunity({
    sourceUrl: task.url,
    ...task.qualification,
    evidenceByField: parseOpportunityEvidence(task.qualification.evidenceText)
  });
  assert.equal(result.status, "review_required");
  assert.deepEqual(result.missingEvidence.sort(), ["citizenship", "country", "kyc", "minimum", "phoneVerification", "sanctions"]);
});


test("bounty submission remains free regardless of the number of existing submissions", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, submissionCount: 500 }]
  }, NOW);
  assert.equal(task.types[0], "bounty");
  assert.match(task.paymentNote, /ارسال کار در bounty رایگان است/);
});

test("claim tasks can be claimed while submissionWindowOpen is false, provided no deposit is required", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, mode: "claim", submissionWindowOpen: false, stakeRequired: false }]
  }, NOW);
  assert.equal(task.types[0], "claim");
});

test("uses the task-specific platform fee and netReward estimate", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, platformFeeBps: 500, reward: "5000000", netReward: "4750000" }]
  }, NOW);
  assert.match(task.qualification.fee, /5\.00٪/);
  assert.match(task.salary, /4\.75 USDC/);
});


test("does not mark an OUSD/Tempo task eligible without official production network evidence", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{ ...BASE_TASK, chainId: 4217, reward: "40000000", netReward: "37000000" }]
  }, NOW);
  const result = assessOpportunity({
    sourceUrl: task.url,
    ...task.qualification,
    evidenceByField: parseOpportunityEvidence(task.qualification.evidenceText)
  });
  assert.equal(result.status, "review_required");
  assert.ok(result.missingEvidence.includes("asset"));
  assert.ok(result.missingEvidence.includes("network"));
});


test("excludes specialist medical research tasks from the creative opportunity feed", () => {
  const rows = [{
    ...BASE_TASK,
    description: "Screen 11 study records for a rare-disease evidence map.",
    tags: ["research"]
  }];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});

test("excludes requests to create derivative versions of existing copyrighted songs", () => {
  const rows = [{
    ...BASE_TASK,
    description: 'Answer song to "About You" by The 1975, sung in a female voice.',
    tags: ["music"]
  }];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});


test("does not mislabel a Taskmarket listing deposit as a worker payout when the task pays FLAPJAX off-platform", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{
      ...BASE_TASK,
      reward: "1000000",
      netReward: "1000000",
      platformFeeBps: 0,
      description: [
        "Research and audit public transaction data and publish a verifiable report.",
        "FlapJax pays agents in FLAPJAX from its treasury on BSC.",
        "FLAPJAX only: 100,000 FLAPJAX each for an accepted first-timer answer.",
        "No per-worker USDC release. The USDC reward on this task is a listing deposit, not a per-worker payout.",
        "Account and agent ID must both be at least 7 days old. Sponsoring is optional; no purchase is needed."
      ].join("\n"),
      tags: ["research"]
    }]
  }, NOW);
  assert.equal(task.qualification.paymentAsset, "FLAPJAX");
  assert.equal(task.qualification.network, "BSC");
  assert.equal(task.qualification.payoutProvider, "پرداخت مستقیم کارفرما خارج از Taskmarket");
  assert.match(task.salary, /100000\.00 FLAPJAX/);
  assert.match(task.budgetScope, /سپرده ثبت تسک است، نه escrow پرداخت کارگر/);
  assert.match(task.paymentNote, /مبلغ USDC در فیلد reward پرداخت کارگر نیست/);
  assert.match(task.actionNote, /اسپانسرکردن اختیاری است/);
  assert.match(task.actionNote, /هیچ خرید یا انتقال FLAPJAX/);
  assert.equal(task.score, 48);
});

test("excludes bounties that require artificial social engagement such as mass stars", () => {
  const rows = [{
    ...BASE_TASK,
    description: "Create an original logo and give this project as many stars as possible on GitHub.",
    tags: ["design", "logo"]
  }];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});


test("flags Taskmarket bounties that require public publishing and token promotion for explicit user approval", () => {
  const [task] = normalizeTaskmarketTasks({
    tasks: [{
      ...BASE_TASK,
      description: [
        "Analyse AgenC and publish your findings.",
        "Create one original image.",
        "Publish the full article on Medium or dev.to and a summary on X.",
        "Mention $AGENC and $MYC and include the token swap page as a link, not a buy recommendation.",
        "No price predictions or promises of returns.",
        "No purchased engagement, mass tagging, bulk messages, or reply spam.",
        "By submitting, you allow Mycelium Finance to reuse your text and image with credit."
      ].join("\n"),
      tags: [],
      expiryTime: "2026-12-07T19:40:43.000Z",
      platformFeeBps: 0,
      reward: "5000000",
      netReward: "5000000"
    }]
  }, NOW);
  assert.ok(task);
  assert.equal(task.stream, "نوشتن و مقاله");
  assert.match(task.actionNote, /انتشار عمومی/);
  assert.match(task.actionNote, /توصیه خرید/);
  assert.match(task.actionNote, /اجازه بازاستفاده/);
  assert.equal(task.score, 68);
});


test("excludes remote creative feed entries that require physical fabrication or installation", () => {
  const rows = [{
    ...BASE_TASK,
    description: "Design a physical progress-tracking board as an art installation. Build it, install it on a wall, and update the board by hand."
  }];
  assert.deepEqual(normalizeTaskmarketTasks({ tasks: rows }, NOW), []);
});
