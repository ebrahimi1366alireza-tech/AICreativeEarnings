import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function validSignature(body: unknown, timestamp: string | null, signature: string | null, secret: string) {
  if (!timestamp || !/^\d{10}$/.test(timestamp) || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false;
  const expected = createHmac("sha256", secret).update(canonical(body), "utf8").digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(request: NextRequest) {
  const secret = process.env.DIDIT_WEBHOOK_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!secret || !serviceKey || !supabaseUrl) {
    return NextResponse.json({ error: "Webhook receiver is not configured" }, { status: 503 });
  }

  const raw = await request.text();
  if (raw.length > 256_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  let event: DiditEvent;
  try { event = JSON.parse(raw) as DiditEvent; }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const timestamp = request.headers.get("x-timestamp");
  const signature = request.headers.get("x-signature-v2");
  if (!validSignature(event, timestamp, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  if (event.webhook_type !== "status.updated" || event.environment !== "sandbox" ||
      !event.event_id || !UUID.test(event.event_id) || !event.session_id || !UUID.test(event.session_id) ||
      !event.vendor_data || !UUID.test(event.vendor_data) || !event.workflow_id || !UUID.test(event.workflow_id) ||
      !Number.isSafeInteger(event.timestamp)) {
    return NextResponse.json({ error: "Unsupported or incomplete event" }, { status: 400 });
  }

  const expectedWorkflow = process.env.DIDIT_WORKFLOW_ID;
  if (!expectedWorkflow || event.workflow_id.toLowerCase() !== expectedWorkflow.toLowerCase()) {
    return NextResponse.json({ error: "Workflow mismatch" }, { status: 403 });
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/process_didit_sandbox_webhook`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_event_id: event.event_id,
      p_session_id: event.session_id,
      p_owner_id: event.vendor_data,
      p_provider_status: event.status ?? "Unknown",
      p_environment: event.environment,
      p_workflow_id: event.workflow_id,
      p_event_timestamp: event.timestamp,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(3500),
  }).catch(() => null);

  if (!response) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  if (response.status === 409) return NextResponse.json({ received: true, duplicate: true });
  if (!response.ok) {
    console.error("Didit webhook persistence failed", response.status);
    return NextResponse.json({ error: "Could not persist verification event" }, { status: 503 });
  }
  return NextResponse.json({ received: true });
}
