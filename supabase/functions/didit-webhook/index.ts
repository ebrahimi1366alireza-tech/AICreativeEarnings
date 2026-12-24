type DiditEvent = {
  event_id?: string;
  session_id?: string;
  status?: string;
  webhook_type?: string;
  environment?: string;
  workflow_id?: string;
  vendor_data?: string;
  timestamp?: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function signatureFor(body: unknown, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(canonical(body)));
  return hex(new Uint8Array(signed));
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("DIDIT_WEBHOOK_SECRET");
  const previousSecret = Deno.env.get("DIDIT_WEBHOOK_SECRET_PREVIOUS");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const expectedWorkflow = Deno.env.get("DIDIT_WORKFLOW_ID");
  if (!secret || !serviceKey || !supabaseUrl || !expectedWorkflow) {
    return Response.json({ error: "Webhook receiver is not configured" }, { status: 503 });
  }

  const raw = await request.text();
  if (raw.length > 256_000) return Response.json({ error: "Payload too large" }, { status: 413 });
  let event: DiditEvent;
  try { event = JSON.parse(raw) as DiditEvent; }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  const timestamp = request.headers.get("x-timestamp") || "";
  const signature = request.headers.get("x-signature-v2") || "";
  const seconds = Number(timestamp);
  if (!/^\d{10}$/.test(timestamp) || !Number.isSafeInteger(seconds) ||
      Math.abs(Date.now() / 1000 - seconds) > 300 || !/^[a-f0-9]{64}$/i.test(signature)) {
    return Response.json({ error: "Invalid or stale webhook signature" }, { status: 401 });
  }
  const expectedSignature = await signatureFor(event, secret);
  const currentMatches = constantTimeEqual(signature.toLowerCase(), expectedSignature);
  const previousSignature = request.headers.get("x-signature-v2-previous") || "";
  const previousMatches = !!previousSecret && /^[a-f0-9]{64}$/i.test(previousSignature) &&
    constantTimeEqual(previousSignature.toLowerCase(), await signatureFor(event, previousSecret));
  if (!currentMatches && !previousMatches) {
    return Response.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  if (event.webhook_type !== "status.updated" || event.environment !== "sandbox" ||
      !event.event_id || !UUID.test(event.event_id) || !event.session_id || !UUID.test(event.session_id) ||
      !event.vendor_data || !UUID.test(event.vendor_data) || !event.workflow_id || !UUID.test(event.workflow_id) ||
      event.workflow_id.toLowerCase() !== expectedWorkflow.toLowerCase() ||
      !Number.isSafeInteger(event.timestamp)) {
    return Response.json({ error: "Unsupported, incomplete or mismatched event" }, { status: 400 });
  }

  const rpc = await fetch(`${supabaseUrl}/rest/v1/rpc/process_didit_sandbox_webhook`, {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      p_event_id: event.event_id,
      p_session_id: event.session_id,
      p_owner_id: event.vendor_data,
      p_provider_status: event.status ?? "Unknown",
      p_environment: event.environment,
      p_workflow_id: event.workflow_id,
      p_event_timestamp: event.timestamp,
    }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => null);

  if (!rpc) return Response.json({ error: "Database unavailable" }, { status: 503 });
  if (!rpc.ok) {
    console.error("Didit webhook RPC failed", rpc.status);
    return Response.json({ error: "Could not persist verification event" }, { status: 503 });
  }
  const result = await rpc.json().catch(() => ({}));
  return Response.json({ received: true, duplicate: result?.duplicate === true });
});
