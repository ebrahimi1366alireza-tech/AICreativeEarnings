import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { callCreativeWorkerApi } from "@/lib/creative-engine/worker-client.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
const WINDOW_MS = 60_000;
const MAX_WRITES_PER_WINDOW = 12;
const writeCounts = new Map<string, { count: number; resetAt: number }>();
const CAPABILITIES = new Set(["text", "translation", "image", "video", "audio", "quality"]);
const FIELD_LIMITS: Record<string, number> = {
  brief: 30_000,
  sourceText: 30_000,
  prompt: 12_000,
  kind: 40,
  language: 80,
  audience: 240,
  platform: 120,
  objective: 240,
  style: 240,
  output: 30_000
};

function ownerEmailMatches(user: { email?: string | null }) {
  const configured = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(configured && user.email?.trim().toLowerCase() === configured);
}

async function requireOwner(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!accessToken) return null;
  const user = await getSupabaseUser(accessToken);
  return user && ownerEmailMatches(user) ? user : null;
}

function limited(userId: string) {
  const now = Date.now();
  const current = writeCounts.get(userId);
  if (!current || current.resetAt <= now) {
    writeCounts.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  if (current.count >= MAX_WRITES_PER_WINDOW) return true;
  current.count += 1;
  return false;
}

function cleanPayload(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const clean: Record<string, string | number> = {};
  for (const [key, max] of Object.entries(FIELD_LIMITS)) {
    const field = source[key];
    if (typeof field === "string") {
      const text = field.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
      if (text) clean[key] = text;
    }
  }
  if (typeof source.maxLength === "number" && Number.isSafeInteger(source.maxLength) && source.maxLength > 0) {
    clean.maxLength = Math.min(source.maxLength, 500_000);
  }
  if (Object.keys(clean).length === 0) return null;
  return clean;
}

function workerError(result: { status: number; reason?: string }) {
  const status = [400, 401, 404, 409, 413, 429, 503].includes(result.status) ? result.status : 502;
  return NextResponse.json({
    ok: false,
    error: result.reason || "creative_worker_api_request_failed"
  }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await requireOwner(request);
  if (!user) return NextResponse.json({ ok: false, error: "دسترسی مالک لازم است." }, { status: 403 });
  if (limited(user.id)) return NextResponse.json({ ok: false, error: "تعداد درخواست‌ها بیش از حد مجاز است." }, { status: 429 });

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > 72 * 1024) {
    return NextResponse.json({ ok: false, error: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
  }
  const reader = request.body?.getReader();
  if (!reader) return NextResponse.json({ ok: false, error: "بدنه درخواست خالی است." }, { status: 400 });
  const chunks: Uint8Array[] = [];
  let receivedBytes = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    receivedBytes += part.value.byteLength;
    if (receivedBytes > 72 * 1024) {
      await reader.cancel().catch(() => {});
      return NextResponse.json({ ok: false, error: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
    }
    chunks.push(part.value);
  }
  const raw = Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).toString("utf8");
  let input: unknown;
  try { input = JSON.parse(raw); }
  catch { return NextResponse.json({ ok: false, error: "ساختار درخواست معتبر نیست." }, { status: 400 }); }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ ok: false, error: "ساختار درخواست معتبر نیست." }, { status: 400 });
  }

  const source = input as Record<string, unknown>;
  if (typeof source.retryJobId === "string") {
    const jobId = source.retryJobId.trim();
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
      return NextResponse.json({ ok: false, error: "شناسه وظیفه معتبر نیست." }, { status: 400 });
    }
    const retry = await callCreativeWorkerApi({
      method: "POST",
      path: `/v1/jobs/${jobId}/retry?ownerId=${encodeURIComponent(user.id)}`,
      body: { ownerId: user.id }
    });
    if (!retry.ok) return workerError(retry);
    return NextResponse.json(retry.data, { status: retry.status, headers: { "cache-control": "no-store" } });
  }
  const capability = typeof source.capability === "string" ? source.capability.trim() : "";
  const payload = cleanPayload(source.payload);
  const idempotencyKey = typeof source.idempotencyKey === "string" ? source.idempotencyKey.trim() : undefined;
  const requiredText = capability === "quality"
    ? payload?.output
    : (payload?.brief || payload?.sourceText || payload?.prompt);
  if (!CAPABILITIES.has(capability) || !payload || typeof requiredText !== "string" || !requiredText.trim() ||
      (idempotencyKey !== undefined && (!/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey)))) {
    return NextResponse.json({ ok: false, error: "نوع محتوا یا بریف معتبر نیست." }, { status: 400 });
  }

  const result = await callCreativeWorkerApi({
    method: "POST",
    path: "/v1/jobs",
    body: { ownerId: user.id, capability, payload, ...(idempotencyKey ? { idempotencyKey } : {}) }
  });
  if (!result.ok) return workerError(result);
  return NextResponse.json(result.data, { status: result.status, headers: { "cache-control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const user = await requireOwner(request);
  if (!user) return NextResponse.json({ ok: false, error: "دسترسی مالک لازم است." }, { status: 403 });
  const jobId = request.nextUrl.searchParams.get("jobId");
  let path: string;
  if (jobId) {
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
      return NextResponse.json({ ok: false, error: "شناسه وظیفه معتبر نیست." }, { status: 400 });
    }
    path = `/v1/jobs/${jobId}?ownerId=${encodeURIComponent(user.id)}`;
  } else {
    const requestedLimit = Number(request.nextUrl.searchParams.get("limit") || 50);
    const limit = Number.isSafeInteger(requestedLimit) ? Math.max(1, Math.min(20, requestedLimit)) : 50;
    path = `/v1/jobs?ownerId=${encodeURIComponent(user.id)}&limit=${limit}`;
  }
  const result = await callCreativeWorkerApi({ method: "GET", path });
  if (!result.ok) return workerError(result);
  return NextResponse.json(result.data, { status: result.status, headers: { "cache-control": "no-store" } });
}

export async function DELETE(request: NextRequest) {
  const user = await requireOwner(request);
  if (!user) return NextResponse.json({ ok: false, error: "دسترسی مالک لازم است." }, { status: 403 });
  const jobId = request.nextUrl.searchParams.get("jobId");
  if (!jobId || !/^[0-9a-f-]{36}$/i.test(jobId)) {
    return NextResponse.json({ ok: false, error: "شناسه وظیفه معتبر نیست." }, { status: 400 });
  }
  const result = await callCreativeWorkerApi({
    method: "DELETE",
    path: `/v1/jobs/${jobId}?ownerId=${encodeURIComponent(user.id)}`
  });
  if (!result.ok) return workerError(result);
  return NextResponse.json(result.data, { status: result.status, headers: { "cache-control": "no-store" } });
}
