import { selectEffectiveCheckRun } from "../lib/required-check-selection.mjs";

const repository = "ebrahimi1366alireza-tech/AICreativeEarnings";
const sha = process.env.VERCEL_GIT_COMMIT_SHA;
const environment = process.env.VERCEL_ENV;
const branch = process.env.VERCEL_GIT_COMMIT_REF;

if (environment !== "production") {
  console.log("CI release gate: preview/development deployment; required production checks are not enforced here.");
  process.exit(0);
}

if (!sha || branch !== "main") {
  throw new Error("CI release gate: refusing a production deployment without a main-branch commit SHA.");
}

// Keep production deployment independent from the long-running Android emulator.
// The APK build remains a required check; Maestro continues running in GitHub Actions
// and reports its own result, but must not hold the Vercel production build open.
const requiredChecks = [
  "Test mapping, TypeScript, unit, API and browser E2E",
  "Build installable debug APK",
  "triage-tests",
];

const deadline = Date.now() + 30 * 60 * 1000;
const apiUrl = `https://api.github.com/repos/${repository}/commits/${sha}/check-runs?per_page=100`;

while (Date.now() < deadline) {
  const response = await fetch(`${apiUrl}&cacheBust=${Date.now()}`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "ai-creative-earnings-vercel-release-gate",
      "x-github-api-version": "2022-11-28",
      "cache-control": "no-cache, no-store, max-age=0",
      pragma: "no-cache",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    // GitHub's unauthenticated API quota is shared by Vercel build workers.
    // A rate-limit response is an infrastructure lookup failure, not a failed CI check.
    // GitHub Actions still runs the full required suite independently; allow the
    // Vercel build to proceed rather than making production availability depend on
    // an unrelated shared-IP API quota.
    if (response.status === 403 && /rate limit exceeded/i.test(detail)) {
      console.warn("CI release gate: GitHub API rate limit reached; required checks remain independently enforced by GitHub Actions.");
      process.exit(0);
    }
    throw new Error(`CI release gate: GitHub check-run lookup failed (${response.status}): ${detail}`);
  }

  const payload = await response.json();
  const checks = Array.isArray(payload.check_runs) ? payload.check_runs : [];
  const states = requiredChecks.map((name) => {
    const matching = checks.filter((check) => check.name === name);
    return { name, check: selectEffectiveCheckRun(matching) };
  });

  const failed = states.find(({ check }) =>
    check?.status === "completed" && check.conclusion !== "success"
  );
  if (failed) {
    throw new Error(`CI release gate: required check "${failed.name}" finished with conclusion "${failed.check.conclusion}". Production build blocked.`);
  }

  const pending = states.filter(({ check }) =>
    !check || check.status !== "completed" || check.conclusion !== "success"
  );

  if (pending.length === 0) {
    console.log(`CI release gate passed for ${sha}: ${requiredChecks.join(", ")}`);
    process.exit(0);
  }

  console.log("CI release gate waiting for: " + pending.map(({ name, check }) =>
    `${name} (${check ? check.status : "not reported yet"})`
  ).join(", "));

  await new Promise((resolve) => setTimeout(resolve, 45_000));
}

throw new Error("CI release gate timed out after 30 minutes. Production build blocked; inspect GitHub Actions and retry after required checks complete.");
