import test from "node:test";
import assert from "node:assert/strict";
import { classifyQuickStartEffort, compareQuickStartEffort } from "../lib/quick-start-priority.mjs";

test("recognizes short paid surveys and short translations as easy", () => {
  assert.equal(classifyQuickStartEffort({ title: "Paid 3-question survey" }).level, "easy");
  assert.equal(classifyQuickStartEffort({ title: "Translate a 3-sentence welcome note" }).level, "easy");
});

test("marks capped opportunities without treating the cap as eligibility", () => {
  const result = classifyQuickStartEffort({ title: "Write 60-80 words (first 12 valid paid)" });
  assert.equal(result.level, "easy");
  assert.equal(result.limitedSlots, true);
});

test("pushes complex production tasks below quick tasks", () => {
  const jobs = [
    { title: "Procedural Floor Adaptive WebAudio Soundscape", score: 100 },
    { title: "Paid 3-question survey", score: 60 }
  ];
  jobs.sort(compareQuickStartEffort);
  assert.equal(jobs[0].title, "Paid 3-question survey");
});

test("keeps unknown tasks unclassified instead of inventing ease", () => {
  assert.equal(classifyQuickStartEffort({ title: "Remote project" }).level, "unknown");
});


test("does not call a TAP- and Visa-gated task easy even when it is a short survey", () => {
  const result = classifyQuickStartEffort({
    title: "Paid 3-question survey",
    actionNote: "Only TAP Verified agents with a Visa cardholder may work."
  });
  assert.equal(result.level, "tap_required");
  assert.equal(result.rank, 0);
});

test("recognizes a full original song as complex production work", () => {
  assert.equal(classifyQuickStartEffort({
    title: "Answer song",
    description: "Make a full original song about 3 to 5 minutes, MP3 or WAV."
  }).level, "complex");
});


test("separates ordinary Taskmarket wallet setup from TAP-gated eligibility", () => {
  const result = classifyQuickStartEffort({
    title: "Answer song",
    description: "Make a full original song about 3 to 5 minutes, MP3 or WAV.",
    actionNote: "For execution a Taskmarket wallet and CLI/API are required."
  });
  assert.equal(result.level, "complex_setup");
  assert.match(result.label, /کیف پول Taskmarket/);
});
