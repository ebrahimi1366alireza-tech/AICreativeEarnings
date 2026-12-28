import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const handoffRoute = read("../app/api/verification-handoffs/route.ts");
const tokenRoute = read("../app/api/push-tokens/route.ts");
const pushFunction = read("../supabase/functions/push-notification/index.ts");

test("new human handoffs trigger authenticated best-effort FCM dispatch", () => {
  assert.match(handoffRoute, /\/functions\/v1\/push-notification/);
  assert.match(handoffRoute, /Authorization:\s*`Bearer \$\{session\.token\}`/);
  assert.match(handoffRoute, /JSON\.stringify\(\{ handoffId: handoff\.id \}\)/);
  assert.match(handoffRoute, /Remote push was not delivered/);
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
  assert.ok(center.indexOf("LocalNotifications.createChannel") < center.indexOf("await LocalNotifications.schedule"), "handoff channel must exist before local notification scheduling");
  assert.ok(center.indexOf("PushNotifications.createChannel") < center.indexOf("id:2100000000"), "test notification channel must exist before it is scheduled");
  assert.ok(center.indexOf("await LocalNotifications.schedule") < center.indexOf("await PushNotifications.register()"), "local notification must be scheduled before optional FCM registration");
  assert.match(center, /channelId:"verification-handoffs"/);
  assert.match(center, /isExactNotification:false/, "local notifications must not request exact-alarm access");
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

test("handoff API reports real FCM state and marks remote delivery before local fallback", () => {
  assert.match(handoffRoute, /pushStatus/);
  assert.match(handoffRoute, /configured === false/);
  assert.match(handoffRoute, /no_registered_devices/);
  assert.match(handoffRoute, /status: "notified"/);
  assert.match(handoffRoute, /marked\.ok \? "sent" : "sent_unmarked"/);
  assert.doesNotMatch(handoffRoute, /pushAttempted/);
});

test("registration UI surfaces push failures and suppresses duplicate local alerts after remote delivery", () => {
  const registration = read("../app/components/registration-action-center.tsx");
  assert.match(registration, /pushMessages/);
  assert.match(registration, /not_configured/);
  assert.match(registration, /no_devices/);
  assert.match(registration, /creativeops-handoff-notified-/);
});

test("handoff push changes resolve to focused delivery regression coverage", () => {
  const mapping = JSON.parse(read("../test-map.json"));
  for (const path of [
    "app/api/verification-handoffs/route.ts",
    "app/components/registration-action-center.tsx",
    "tests/verification-push.test.mjs"
  ]) {
    const rule = mapping.rules.find(item => new RegExp(item.pattern).test(path));
    assert.ok(rule, `No test mapping for ${path}`);
    assert.ok(rule.tests.includes("tests/verification-push.test.mjs"), `Missing push delivery test for ${path}`);
  }
});


test("Android emulator smoke triggers and verifies a real local notification", () => {
  const flow = read("../maestro/flows/app-launch.yaml");
  const runner = read("../maestro/run-smoke.sh");
  assert.match(flow, /فعال‌سازی و آزمایش اعلان/);
  assert.match(flow, /scrollUntilVisible:[\s\S]*text: "متوجه شدم"[\s\S]*direction: DOWN/);
  assert.doesNotMatch(flow, /text: "Wait"/);
  assert.match(flow, /اعلان‌های AI Creative فعال شد/);
  assert.match(flow, /swipe:/);
  assert.doesNotMatch(flow, /point:|فرصت‌های درآمدی|میز تولید و پیگیری تحویل|ثبت درآمد و پرداخت‌ها/);
  const androidSmoke = read("../scripts/android-emulator-smoke.sh");
  assert.equal((androidSmoke.match(/if ! adb shell pm grant/g) || []).length, 1, "Android smoke script must not contain duplicated execution blocks");
  assert.equal((androidSmoke.match(/Android install, launch/g) || []).length, 1);
  for (const tab of ["opportunities", "tasks", "income", "home"]) assert.match(androidSmoke, new RegExp("capture_tab " + tab));
  assert.match(runner, /maestro" test --debug-output maestro-results\/debug maestro\/flows/);
  assert.match(runner, /ERROR: notification evidence was not found/);
  assert.match(runner, /timeout --signal=TERM --kill-after=10s 90s adb install/);
  const webviewSmoke = read("../scripts/android-emulator-smoke.sh");
  assert.match(webviewSmoke, /ADB_READY=0[\s\S]*adb wait-for-device[\s\S]*12 bounded recovery attempts/);
  const androidWorkflow = read("../.github/workflows/android-emulator-smoke.yml");
  assert.match(androidWorkflow, /cores: 4[\s\S]*ram-size: 4096M[\s\S]*heap-size: 512M/);
  assert.match(androidWorkflow, /-verbose -show-kernel/);
  assert.match(androidWorkflow, /system-images;android-35;default;x86_64/);
  assert.match(androidWorkflow, /target: default/);
  assert.match(read("../scripts/android-emulator-ci.sh"), /capture_runner_diagnostics after-maestro/);
  assert.match(webviewSmoke, /timeout --signal=TERM --kill-after=5s 45s node scripts\/android-webview-inspect\.mjs/);
  assert.match(read("../scripts/android-webview-inspect.mjs"), /timed out after 15 seconds/);
});
