import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/202612090001_push_notification_devices.sql");
const deviceRoute = read("../app/api/push-devices/route.ts");
const handoffRoute = read("../app/api/verification-handoffs/route.ts");
const edge = read("../supabase/functions/push-notification/index.ts");
const component = read("../app/components/human-verification-center.tsx");
const workflow = read("../.github/workflows/android-apk.yml");
const logoutRoute = read("../app/api/auth/logout/route.ts");

test("push device storage is owner-scoped and protected by RLS", () => {
  assert.match(migration, /token text not null unique/);
  assert.match(migration, /alter table public\.push_devices enable row level security/i);
  assert.equal((migration.match(/create policy /gi) || []).length, 4);
  assert.match(migration, /auth\.uid\(\)\) = user_id/g);
});

test("device registration requires an authenticated Android user and validates the FCM token", () => {
  assert.match(deviceRoute, /getSupabaseUser\(token\)/);
  assert.match(deviceRoute, /token\.length < 40 \|\| token\.length > 4096/);
  assert.match(deviceRoute, /platform !== "android"/);
  assert.match(deviceRoute, /push_devices\?on_conflict=token/);
});

test("FCM sender validates user ownership and keeps service-account credentials server-side", () => {
  assert.match(edge, /FCM_SERVICE_ACCOUNT_JSON/);
  assert.match(edge, /auth\/v1\/user/);
  assert.match(edge, /owner_id: `eq\.\$\{user\.id\}`/);
  assert.match(edge, /human_verification_handoffs/);
  assert.match(edge, /fcm\.googleapis\.com\/v1\/projects/);
  assert.match(edge, /priority: "HIGH"/);
  assert.match(edge, /platform: "eq\.android"/);
  assert.doesNotMatch(component, /FCM_SERVICE_ACCOUNT_JSON|private_key/);
});

test("new verification handoffs dispatch push without failing the handoff on provider errors", () => {
  assert.match(handoffRoute, /functions\/v1\/push-notification/);
  assert.match(handoffRoute, /AbortSignal\.timeout\(5000\)/);
  assert.match(handoffRoute, /return NextResponse\.json\(\{ handoff \}, \{ status: 201 \}\)/);
});

test("Android build accepts a private Firebase config only through a GitHub Actions secret", () => {
  assert.match(workflow, /secrets\.FIREBASE_GOOGLE_SERVICES_JSON/);
  assert.match(workflow, /com\.aicreativeearnings\.app/);
  assert.match(workflow, /google-services\.json/);
  assert.equal(existsSync(new URL("../android/app/google-services.json", import.meta.url)), false);
});

test("logout unregisters only the current device token and clears its HttpOnly cookie", () => {
  assert.match(deviceRoute, /creativeops_push_token/);
  assert.match(deviceRoute, /httpOnly: true/);
  assert.match(logoutRoute, /creativeops_push_token/);
  assert.match(logoutRoute, /user_id: `eq\.\$\{user\.id\}`/);
  assert.match(logoutRoute, /token: `eq\.\$\{pushToken\}`/);
  assert.match(logoutRoute, /method: "DELETE"/);
});

test("native push registration is opt-in, handles taps, and removes listeners", () => {
  assert.match(component, /PushNotifications\.addListener\("registration"/);
  assert.match(component, /PushNotifications\.addListener\("registrationError"/);
  assert.match(component, /PushNotifications\.addListener\("pushNotificationReceived"/);
  assert.match(component, /PushNotifications\.addListener\("pushNotificationActionPerformed"/);
  assert.match(component, /PushNotifications\.createChannel\(/);
  assert.match(component, /PushNotifications\.register\(\)/);
  assert.match(component, /for\(const item of pushListeners\)void item\.remove\(\)/);
});

test("background handoff refresh never asks Android or browser for notification permission", () => {
  const notify = component.slice(component.indexOf("async function notify"), component.indexOf("async function enableNotifications"));
  assert.match(notify, /permission\.display!==\"granted\" && !automatic/);
  assert.match(notify, /permission===\"default\" && !automatic/);
});
