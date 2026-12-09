import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}
function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function encodeJson(value: unknown) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}
function pemToBytes(pem: string) {
  const base64 = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}
async function getFcmAccessToken(account: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encodeJson({ alg: "RS256", typ: "JWT" })}.${encodeJson({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  })}`;
  const key = await crypto.subtle.importKey(
    "pkcs8", pemToBytes(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const assertion = `${unsigned}.${base64Url(signature)}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  if (!response.ok) throw new Error("Google OAuth token exchange failed");
  const payload = await response.json();
  if (typeof payload.access_token !== "string") throw new Error("Google OAuth response did not include an access token");
  return payload.access_token as string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const keyMap = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  const apiKey = Deno.env.get("SUPABASE_ANON_KEY") || (keyMap ? JSON.parse(keyMap).default : "");
  const serviceAccountRaw = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if (!supabaseUrl || !apiKey) return reply(503, { error: "Supabase client configuration is missing." });
  if (!serviceAccountRaw) return reply(503, { configured: false, error: "FCM service account is not configured yet." });

  const accessToken = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? "";
  if (accessToken.length < 32 || accessToken.length > 4096) return reply(401, { error: "A valid user session is required." });

  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: apiKey, Authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  if (!authResponse.ok) return reply(401, { error: "The user session is invalid or expired." });
  const user = await authResponse.json();
  if (typeof user.id !== "string") return reply(401, { error: "The user identity is unavailable." });

  let body: { handoffId?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: "Invalid request body." }); }
  const handoffId = typeof body.handoffId === "string" ? body.handoffId : "";
  if (!/^[0-9a-f-]{36}$/i.test(handoffId)) return reply(400, { error: "Invalid handoff identifier." });

  const headers = { apikey: apiKey, Authorization: `Bearer ${accessToken}` };
  const handoffQuery = new URLSearchParams({
    select: "id,owner_id,title,description,provider_url,status",
    id: `eq.${handoffId}`,
    owner_id: `eq.${user.id}`,
    limit: "1"
  });
  const handoffResponse = await fetch(`${supabaseUrl}/rest/v1/human_verification_handoffs?${handoffQuery}`, { headers, cache: "no-store" });
  if (!handoffResponse.ok) return reply(502, { error: "Could not read the requested handoff." });
  const handoffs = await handoffResponse.json();
  const handoff = Array.isArray(handoffs) ? handoffs[0] : null;
  if (!handoff || handoff.status !== "pending_user") return reply(404, { error: "No pending handoff was found for this user." });

  const deviceQuery = new URLSearchParams({
    select: "id,token",
    user_id: `eq.${user.id}`,
    enabled: "eq.true",
    platform: "eq.android"
  });
  const deviceResponse = await fetch(`${supabaseUrl}/rest/v1/push_devices?${deviceQuery}`, { headers, cache: "no-store" });
  if (!deviceResponse.ok) return reply(502, { error: "Could not read registered devices." });
  const devices = await deviceResponse.json();
  if (!Array.isArray(devices) || devices.length === 0) return reply(200, { sent: 0, reason: "no_registered_devices" });

  let serviceAccount: { project_id: string; client_email: string; private_key: string };
  try { serviceAccount = JSON.parse(serviceAccountRaw); }
  catch { return reply(503, { configured: false, error: "FCM service account JSON is invalid." }); }
  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    return reply(503, { configured: false, error: "FCM service account JSON is incomplete." });
  }

  try {
    const googleToken = await getFcmAccessToken(serviceAccount);
    const results = await Promise.all(devices.map(async (device: { id: string; token: string }) => {
      const sent = await fetch(`https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${googleToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token: device.token,
            notification: {
              title: "اقدام شما برای ادامه کار لازم است",
              body: handoff.title
            },
            data: {
              handoffId: handoff.id,
              providerUrl: handoff.provider_url,
              route: `/?verification_handoff=${handoff.id}`
            },
            android: { priority: "HIGH", notification: { channel_id: "verification-handoffs", sound: "default" } }
          }
        })
      });
      if (sent.ok) return true;
      const failure = await sent.text().catch(() => "");
      if (sent.status === 404 || failure.includes("UNREGISTERED")) {
        const removeQuery = new URLSearchParams({ id: `eq.${device.id}`, user_id: `eq.${user.id}` });
        await fetch(`${supabaseUrl}/rest/v1/push_devices?${removeQuery}`, {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ enabled: false, updated_at: new Date().toISOString() })
        });
      }
      return false;
    }));
    return reply(200, { sent: results.filter(Boolean).length, attempted: results.length });
  } catch (error) {
    console.error("FCM delivery failed", error instanceof Error ? error.message : "unknown error");
    return reply(502, { error: "FCM delivery failed." });
  }
});
