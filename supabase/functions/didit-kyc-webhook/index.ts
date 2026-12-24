import "jsr:@supabase/functions-js/edge-runtime.d.ts";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function sortCanonical(value: Json): Json {
  if (Array.isArray(value)) return value.map(sortCanonical);
  if (value !== null && typeof value === "object") {
    const out: Record<string, Json> = {};
    for (const key of Object.keys(value).sort()) out[key] = sortCanonical(value[key]);
    return out;
  }
  if (typeof value === "number" && !Number.isInteger(value) && value % 1 === 0) return Math.trunc(value);
  return value;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

async function signatureMatches(body: Json, signature: string, secret: string): Promise<boolean> {
  const canonical = JSON.stringify(sortCanonical(body));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(canonical));
  return constantTimeEqual(toHex(new Uint8Array(digest)), signature.toLowerCase());
}

function approvedFeatureSet(decision: Record<string, unknown>): boolean {
  const features = Array.isArray(decision.features) ? decision.features : [];
  const required = ["ID_VERIFICATION", "LIVENESS", "FACE_MATCH"];
  if (!required.every(feature => features.includes(feature))) return false;
  const groups: [string, string][] = [
    ["id_verifications", "ID_VERIFICATION"],
    ["liveness_checks", "LIVENESS"],
    ["face_matches", "FACE_MATCH"]
  ];
  return groups.every(([field]) => {
    const results = decision[field];
    return Array.isArray(results) && results.length > 0 &&
      results.every((item: unknown) => item && typeof item === "object" && (item as Record<string, unknown>).status === "Approved");
  });
}

function mappedStatus(status: string, decision: unknown): "verified" | "rejected" | "expired" | "needs_review" | "pending_user" | "opened" {
  switch (status) {
    case "Approved":
      return decision && typeof decision === "object" && approvedFeatureSet(decision as Record<string, unknown>) ? "verified" : "needs_review";
    case "Declined": return "rejected";
    case "Abandoned": return "expired";
    case "Resubmitted": return "pending_user";
    case "In Progress": return "opened";
    case "Not Started": return "pending_user";
    case "In Review": return "needs_review";
    default: return "needs_review";
  }
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("DIDIT_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: "Webhook receiver is not configured" }, { status: 503 });
  }

  const timestampHeader = request.headers.get("x-timestamp");
  const currentSignature = request.headers.get("x-signature-v2");
  const previousSignature = request.headers.get("x-signature-v2-previous");
  if (!timestampHeader || !/^\d{1,12}$/.test(timestampHeader) || (!currentSignature && !previousSignature)) {
    return Response.json({ error: "Missing signature headers" }, { status: 401 });
  }
  const timestamp = Number(timestampHeader);
  if (!Number.isSafeInteger(timestamp) || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
    return Response.json({ error: "Stale webhook" }, { status: 401 });
  }

  const raw = await request.text();
  if (raw.length > 1_000_000) return Response.json({ error: "Payload too large" }, { status: 413 });
  let body: Json;
  try { body = JSON.parse(raw) as Json; } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Invalid event envelope" }, { status: 400 });

  let verified = false;
  for (const signature of [currentSignature, previousSignature].filter((value): value is string => Boolean(value))) {
    if (/^[a-f0-9]{64}$/i.test(signature) && await signatureMatches(body, signature, secret)) verified = true;
  }
  if (!verified) return Response.json({ error: "Invalid signature" }, { status: 401 });

  const event = body as Record<string, unknown>;
  const eventId = typeof event.event_id === "string" ? event.event_id : "";
  const sessionId = typeof event.session_id === "string" ? event.session_id : "";
  const webhookType = typeof event.webhook_type === "string" ? event.webhook_type : "";
  const status = typeof event.status === "string" ? event.status : "";
  const environment = event.environment === "live" ? "live" : event.environment === "sandbox" ? "sandbox" : null;
  const eventUpdatedAt = typeof event.created_at === "number" && Number.isSafeInteger(event.created_at) ? event.created_at : null;
  if (!/^[0-9a-f-]{36}$/i.test(eventId) || !/^[0-9a-f-]{36}$/i.test(sessionId) ||
      !["status.updated", "data.updated"].includes(webhookType) || !environment || eventUpdatedAt === null) {
    return Response.json({ error: "Unsupported event envelope" }, { status: 400 });
  }

  // Record only minimal event metadata; never persist passport images, selfie URLs or raw KYC payloads.
  const eventInsert = await fetch(`${supabaseUrl}/rest/v1/didit_webhook_events?on_conflict=event_id`, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal"
    },
    body: JSON.stringify({
      event_id: eventId, session_id: sessionId, webhook_type: webhookType,
      provider_status: status || null, environment
    })
  });
  if (!eventInsert.ok) {
    console.error("Could not persist Didit webhook event", eventInsert.status);
    return Response.json({ error: "Event persistence failed" }, { status: 500 });
  }

  if (webhookType !== "status.updated") return Response.json({ received: true, updated: false });
  const nextStatus = mappedStatus(status, event.decision);
  const patch: Record<string, unknown> = {
    status: nextStatus,
    provider_status: status,
    last_provider_event_id: eventId,
    provider_event_timestamp: eventUpdatedAt,
    updated_at: new Date().toISOString()
  };
  if (nextStatus === "verified") patch.verified_at = new Date().toISOString();

  const update = await fetch(
    `${supabaseUrl}/rest/v1/human_verification_handoffs?didit_session_id=eq.${encodeURIComponent(sessionId)}&provider=eq.didit&didit_environment=eq.${environment}&or=(provider_event_timestamp.is.null,provider_event_timestamp.lt.${eventUpdatedAt})`,
    {
      method: "PATCH",
      headers: {
        apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json", Prefer: "return=minimal"
      },
      body: JSON.stringify(patch)
    }
  );
  if (!update.ok) {
    console.error("Could not update Didit verification status", update.status);
    return Response.json({ error: "Status update failed" }, { status: 500 });
  }
  return Response.json({ received: true, updated: true, status: nextStatus });
});
