import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { separateCreativeWorkProfile } from "../lib/creative-work-profile.mjs";

test("culinary job profile text is replaced in the CreativeOps work profile without inventing digital experience", () => {
  const result = separateCreativeWorkProfile({
    fullName: "Owner Example",
    phone: "",
    location: "Armenia",
    profession: "Executive Chef | Persian & Afghan Cuisine Specialist",
    experienceYears: "24",
    languages: "Persian",
    bio: "24 years of professional kitchen experience."
  });
  assert.equal(result.fullName, "Owner Example");
  assert.equal(result.location, "Armenia");
  assert.equal(result.profession, "AI-assisted Digital Content & Research");
  assert.equal(result.experienceYears, "");
  assert.match(result.bio, /AI-assisted content creation, research, translation support/);
  assert.doesNotMatch(JSON.stringify(result), /chef|cook|culinary|kitchen|آشپز|سرآشپز|آشپزی/iu);
});

test("an already digital work profile is preserved exactly", () => {
  const profile = {
    fullName: "Owner Example",
    phone: "",
    location: "Armenia",
    profession: "AI Content Evaluator",
    experienceYears: "",
    languages: "Persian",
    bio: "Digital content evaluation and research."
  };
  assert.deepEqual(separateCreativeWorkProfile(profile), profile);
});

test("the profile API applies culinary normalization only to the configured owner", () => {
  const route = readFileSync("app/api/profile/route.ts", "utf8");
  assert.match(route, /const profile = isOwner \? separateCreativeWorkProfile\(storedProfile\) : storedProfile/);
});

test("Freelancer task-platform profile contains digital skills only, never chef or culinary claims", () => {
  const profile = JSON.parse(readFileSync("browser-agent/profiles/freelancer-ai-content-creator.json", "utf8"));
  assert.match(profile.headline, /AI-Assisted Digital Content Creator/);
  assert.match(profile.summary, /AI-assisted digital content creation/);
  assert.ok(profile.skills.includes("AI Output Evaluation"));
  assert.ok(profile.skills.includes("Research and Summarization"));
  assert.ok(profile.skills.includes("Translation Support"));
  assert.doesNotMatch(JSON.stringify(profile), /chef|cook|culinary|kitchen|recipe|menu development|آشپز|سرآشپز/iu);
  const helper = readFileSync("browser-agent/freelancer-profile-assist.py", "utf8");
  assert.match(helper, /freelancer-ai-content-creator\.json/);
});
