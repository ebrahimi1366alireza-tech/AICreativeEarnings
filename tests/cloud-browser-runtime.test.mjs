import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dockerfile = readFileSync("deploy/cloud-browser/Dockerfile", "utf8");

test("cloud browser CDP is not exposed on a public interface", () => {
  assert.match(dockerfile, /--remote-debugging-address=127\.0\.0\.1/);
  assert.doesNotMatch(dockerfile, /--remote-debugging-address=0\.0\.0\.0/);
  assert.doesNotMatch(dockerfile, /^EXPOSE\s+9222\s*$/m);
});

test("cloud browser keeps a stable profile path for a persistent volume", () => {
  assert.match(dockerfile, /CHROME_PROFILE=\/home\/browser\/profile/);
  assert.match(dockerfile, /--user-data-dir=\\"?\$CHROME_PROFILE/);
  assert.match(dockerfile, /HEALTHCHECK/);
});
