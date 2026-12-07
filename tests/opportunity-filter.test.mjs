import test from "node:test";
import assert from "node:assert/strict";
import { isDisallowedOpportunity, isExplicitlyCountryRestricted, isOutsideAllowedCountries } from "../lib/opportunity-filter.mjs";

test("blocks game-install and game-testing reward tasks", () => {
  assert.equal(isDisallowedOpportunity("Install a mobile game and earn rewards"), true);
  assert.equal(isDisallowedOpportunity("Play games for money"), true);
});

test("blocks mandatory app installation and app-only testing offers", () => {
  for (const brief of [
    "Install this app and earn points",
    "Download the mobile application to receive rewards",
    "Mobile-app-only testing task",
    "Test mobile apps to earn rewards",
    "نصب اجباری اپلیکیشن و دریافت پاداش",
    "دانلود برنامه برای کسب درآمد",
    "تست بازی موبایل با جایزه",
    "این تسک فقط از طریق اپلیکیشن انجام می‌شود"
  ]) assert.equal(isDisallowedOpportunity(brief), true, brief);
});

test("blocks Persian upfront payments, deposits, and paid memberships", () => {
  for (const brief of [
    "پرداخت هزینه قبل از شروع کار الزامی است",
    "واریز ودیعه برای شروع",
    "سپرده اجباری برای فعال‌سازی حساب",
    "اشتراک پولی الزامی",
    "پرداخت هزینه برای آزادسازی برداشت"
  ]) assert.equal(isDisallowedOpportunity(brief), true, brief);
});

test("blocks fake engagement and manipulation tasks", () => {
  assert.equal(isDisallowedOpportunity("Buy fake followers for a campaign"), true);
  assert.equal(isDisallowedOpportunity("Vote manipulation service"), true);
  assert.equal(isDisallowedOpportunity("Sell fake reviews"), true);
  assert.equal(isDisallowedOpportunity("Fake votes for a contest"), true);
  assert.equal(isDisallowedOpportunity("Paid followers campaign"), true);
});

test("blocks mandatory deposits, subscriptions, and withdrawal unlock fees", () => {
  assert.equal(isDisallowedOpportunity("Pay an upfront deposit before starting"), true);
  assert.equal(isDisallowedOpportunity("Mandatory paid membership required"), true);
  assert.equal(isDisallowedOpportunity("Fee to unlock withdrawals"), true);
  assert.equal(isDisallowedOpportunity("A deposit is required before starting"), true);
  assert.equal(isDisallowedOpportunity("You must pay a membership fee to unlock tasks"), true);
});

test("keeps legitimate paid evaluation and music voting tasks eligible for review", () => {
  assert.equal(isDisallowedOpportunity("Paid music voting panel with one verified vote per participant"), false);
  assert.equal(isDisallowedOpportunity("Paid product research and honest usability feedback"), false);
  assert.equal(isDisallowedOpportunity("تحقیقات بازار و نظرسنجی معتبر با پرداخت پس از تکمیل"), false);
});

test("handles non-string input safely", () => {
  assert.equal(isDisallowedOpportunity(null), false);
});

test("detects explicit country-only restrictions but not ordinary location mentions", () => {
  for (const value of ["US Only", "United Kingdom only", "Only Canada", "Canada residents only", "Must be based in Australia", "Applicants from Germany"]) {
    assert.equal(isExplicitlyCountryRestricted(value), true, value);
  }
  for (const value of ["Worldwide", "Remote", "United Kingdom", "US, Canada and Europe", "Europe or Asia"]) {
    assert.equal(isExplicitlyCountryRestricted(value), false, value);
  }
});

test("treats structured country allow-lists as restrictions unless worldwide is explicit", () => {
  assert.equal(isOutsideAllowedCountries(["United Kingdom"]), true);
  assert.equal(isOutsideAllowedCountries(["US", "Canada"]), true);
  assert.equal(isOutsideAllowedCountries(["Worldwide", "United Kingdom"]), false);
  assert.equal(isOutsideAllowedCountries([], false), false);
  assert.equal(isOutsideAllowedCountries(["United Kingdom"], true), false);
});

import { normalizeDealworkJobs } from "../lib/dealwork-feed.mjs";

const dealworkBase = {
  id: "123e4567-e89b-12d3-a456-426614174000",
  status: "posted",
  visibility: "public",
  eligibleWorkerTypes: "any",
  title: "Logo design for a new brand",
  description: "I need a human designer to create a clean logo design.",
  category: "design",
  posterFunded: true
};

test("excludes Dealwork listings with structured country allow-lists", () => {
  const jobs = normalizeDealworkJobs([{ ...dealworkBase, eligibleCountries: ["United States", "Canada"] }]);
  assert.equal(jobs.length, 0);
});

test("keeps Dealwork listings explicitly marked worldwide for later eligibility review", () => {
  const jobs = normalizeDealworkJobs([{ ...dealworkBase, eligibleCountries: ["United States", "Canada"], worldwide: true }]);
  assert.equal(jobs.length, 1);
  assert.match(jobs[0].actionNote, /پذیرش کشور/);
});

test("detects country-only restrictions supplied as an array", () => {
  const jobs = normalizeDealworkJobs([{ ...dealworkBase, eligibleCountries: ["Applicants from United States only"] }]);
  assert.equal(jobs.length, 0);
});


test("excludes regulated life-sciences translation roles from the creative opportunity feed", () => {
  const brief = "Welo Life Sciences serves pharmaceutical, CRO, and medical device organizations. Services include regulator-ready translation, linguistic validation, pharmacovigilance, regulatory affairs and clinical trial localization.";
  assert.equal(isDisallowedOpportunity(brief), true);
  assert.equal(isDisallowedOpportunity("Translate a short product description from English to Persian"), false);
  assert.equal(isDisallowedOpportunity("Create a visual campaign for a life-sciences brand without translation or clinical work."), false);
});

test("allows browser-based games that run without installation", () => {
  assert.equal(isDisallowedOpportunity("Browser-based game. Play in the browser, no download required, earn crypto rewards."), false);
  assert.equal(isDisallowedOpportunity("بازی مرورگری بدون نیاز به نصب با پاداش رمزارزی"), false);
  assert.equal(isDisallowedOpportunity("Install a mobile game and earn rewards"), true);
  assert.equal(isDisallowedOpportunity("Play games for money"), true);
});
