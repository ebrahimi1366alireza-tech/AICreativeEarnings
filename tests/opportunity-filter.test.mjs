import test from "node:test";
import assert from "node:assert/strict";
import { isDisallowedOpportunity, isExplicitlyCountryRestricted, isOutsideAllowedCountries, filterDiscoveredOpportunities } from "../lib/opportunity-filter.mjs";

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


test("recognizes explicit Armenian and Iranian eligibility restrictions", () => {
  for (const value of ["Armenia only", "Armenian residents only", "Iranian citizens only", "Iranian passport holders only", "Must be based in Armenia"]) {
    assert.equal(isExplicitlyCountryRestricted(value), true, value);
  }
  for (const value of ["Worldwide; applicants may live in Armenia", "Remote worldwide; Iranian nationality not mentioned", "Armenia is the employer's headquarters"]) {
    assert.equal(isExplicitlyCountryRestricted(value), false, value);
  }
});

test("applies hard exclusions consistently to every discovery feed", () => {
  const rows = [
    { title: "Logo design", description: "Worldwide freelance brief", location: "Worldwide" },
    { title: "Install a game", description: "Earn rewards", location: "Worldwide" },
    { title: "Video editor", description: "Armenian residents only", location: "Remote" },
    { title: "Article writer", description: "Remote worldwide", location: "Worldwide" }
  ];
  assert.deepEqual(filterDiscoveredOpportunities(rows).map(row => row.title), ["Logo design", "Article writer"]);
});


test("rejects explicit nationality and residence prohibitions without overmatching country mentions", () => {
  for (const value of [
    "Not available to Iranian citizens",
    "We do not accept applicants from Iran",
    "Iranian passport holders are not eligible",
    "Residents of Armenia are ineligible",
    "Service is unavailable in Armenia",
    "Users from the Republic of Armenia are prohibited"
  ]) {
    assert.equal(isExplicitlyCountryRestricted(value), true, value);
  }
  for (const value of [
    "The company is based in Armenia",
    "Applicants worldwide; Iran is listed in the country selector",
    "We have customers in the United States and Armenia"
  ]) {
    assert.equal(isExplicitlyCountryRestricted(value), false, value);
  }
});


test("checks title, company and payment notes for country prohibitions", () => {
  const rows = [
    { title: "Worldwide design role", description: "Remote", location: "Worldwide", paymentNote: "Not available to Iranian citizens" },
    { title: "Iranian passport holders are not eligible", description: "Remote design role", location: "Worldwide" },
    { title: "Creative writer", company: "Armenian company", description: "Worldwide remote work", location: "Worldwide" }
  ];
  assert.deepEqual(filterDiscoveredOpportunities(rows).map(row => row.title), ["Creative writer"]);
});
