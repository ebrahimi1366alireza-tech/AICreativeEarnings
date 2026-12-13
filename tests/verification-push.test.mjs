import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const handoffRoute = read("../app/api/verification-handoffs/route.ts");
const tokenRoute = read("../app/api/push-tokens/route.ts");
const pushFunction = read("../supabase/functions/push-notification/index.ts");

test("new human handoffs trigger authenticated best-effort FCM dispatch", () => {
  assert.match(handoffRoute, /\/functions\/v1\/push-notification/);
  assert.match(handoffRoute, /Authorization:\s*`Bearer \$\{session\.token\}`/);
  assert.match(handoffRoute, /JSON\.stringify\(\{ handoffId: handoff\.id \}\)/);
  assert.match(handoffRoute, /Remote push failure|Remote push was not sent/);
  assert.match(handoffRoute, /catch\s*\{[\s\S]*Remote push request failed/);
});

test("FCM sender scopes handoffs and device tokens to the authenticated owner", () => {
  assert.match(pushFunction, /auth\/v1\/user/);
  assert.match(pushFunction, /owner_id:\s*`eq\.\$\{user\.id\}`/);
  assert.match(pushFunction, /handoff\.status !== "pending_user"/);
  assert.match(pushFunction, /user_id:\s*`eq\.\$\{user\.id\}`/);
  assert.match(pushFunction, /enabled:\s*"eq\.true"/);
  assert.match(pushFunction, /platform:\s*"eq\.android"/);
  assert.match(pushFunction, /channel_id:\s*"verification-handoffs"/);
});

test("FCM private key is read only from the server-side Supabase secret", () => {
  assert.match(pushFunction, /Deno\.env\.get\("FCM_SERVICE_ACCOUNT_JSON"\)/);
  assert.doesNotMatch(tokenRoute, /FCM_SERVICE_ACCOUNT_JSON|private_key/);
  assert.match(pushFunction, /getFcmAccessToken\(serviceAccount\)/);
});

test("push token registration validates input and uses the signed-in user identity", () => {
  assert.match(tokenRoute, /getSupabaseUser\(accessToken\)/);
  assert.match(tokenRoute, /body\.token\.length < 40/);
  assert.match(tokenRoute, /on_conflict=token/);
  assert.match(tokenRoute, /user_id:\s*session\.user\.id/);
});

test("human verification center owns one FCM registration and the matching Android channel", () => {
  const center = read("../app/components/human-verification-center.tsx");
  const page = read("../app/page.tsx");
  assert.match(center, /PushNotifications\.createChannel\(/);
  assert.match(center, /id:"verification-handoffs"/);
  assert.match(center, /pushRegistrationStarted\.current/);
  assert.match(center, /pushListeners\.current\.push/);
  assert.match(center, /PushNotifications\.register\(\)/);
  assert.match(center, /PushNotifications\.requestPermissions\(\)/);
  assert.match(page, /<HumanVerificationCenter\s*\/>/);
  assert.doesNotMatch(page, /PushNotificationSetup/);
});

test("signed Android release includes the same Firebase app configuration as debug builds", () => {
  const firebaseSetup = read("../scripts/configure-android-firebase.py");
  const releaseWorkflow = read("../.github/workflows/android-release.yml");
  assert.match(firebaseSetup, /com\.aicreativeearnings\.app/);
  assert.match(firebaseSetup, /google-services\.json/);
  assert.match(firebaseSetup, /com\.google\.gms\.google-services/);
  assert.match(releaseWorkflow, /Configure Firebase Cloud Messaging/);
  assert.match(releaseWorkflow, /GOOGLE_SERVICES_JSON_BASE64/);
});


test("Firebase verify-only validates the Android package without writing generated files", () => {
  const directory = mkdtempSync(join(tmpdir(), "ai-creative-firebase-verify-"));
  const config = {
    client: [{
      client_info: {
        android_client_info: { package_name: "com.aicreativeearnings.app" }
      }
    }]
  };
  const firebaseScript = fileURLToPath(new URL("../scripts/configure-android-firebase.py", import.meta.url));
  try {
    const result = spawnSync("python3", [firebaseScript, "--verify-only"], {
      cwd: directory,
      encoding: "utf8",
      env: {
        ...process.env,
        GOOGLE_SERVICES_JSON_BASE64: Buffer.from(JSON.stringify(config)).toString("base64")
      }
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /verify-only/);
    assert.equal(existsSync(join(directory, "android")), false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Firebase verify-only rejects a config for a different Android package", () => {
  const directory = mkdtempSync(join(tmpdir(), "ai-creative-firebase-invalid-"));
  const config = {
    client: [{
      client_info: {
        android_client_info: { package_name: "com.example.wrong" }
      }
    }]
  };
  const firebaseScript = fileURLToPath(new URL("../scripts/configure-android-firebase.py", import.meta.url));
  try {
    const result = spawnSync("python3", [firebaseScript, "--verify-only"], {
      cwd: directory,
      encoding: "utf8",
      env: {
        ...process.env,
        GOOGLE_SERVICES_JSON_BASE64: Buffer.from(JSON.stringify(config)).toString("base64")
      }
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /does not match com\.aicreativeearnings\.app/);
    assert.equal(existsSync(join(directory, "android")), false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
