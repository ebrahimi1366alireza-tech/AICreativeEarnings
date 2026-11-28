import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { runAssistantPipeline } from "@/lib/assistant-pipeline.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
const WINDOW_MS = 60_000;
const MAX_RUNS_PER_WINDOW = 10;
const runCounts = new Map<string, { count: number; resetAt: number }>();
const RUNS_KEY = "creativeops-assistant-runs-v1";

type StoredRun = {
  id: string;
  title: string;
  status: "queued" | "running" | "review_required" | "failed";
  createdAt: string;
  updatedAt: string;
  input: Record<string, string>;
  result?: unknown;
  error?: string;
};

function isLimited(userId: string) {
  const now = Date.now();
  const current = runCounts.get(userId);
  if (!current || current.resetAt <= now) {
    runCounts.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  if (current.count >= MAX_RUNS_PER_WINDOW) return true;
  current.count += 1;
  return false;
}

function cleanInput(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const allowed: Record<string, number> = {
    id: 100, title: 180, sourceUrl: 1000, countryCheck: 500, citizenshipAcceptance: 500,
    payout: 500, deposit: 300, paymentAsset: 80, network: 100, minimum: 120, fee: 120,
    kyc: 300, evidenceText: 5000, contentType: 40, platform: 120, product: 180,
    audience: 300, message: 2000, specifications: 2000, existingAssets: 1000,
    requiredAssets: 1000, includedAssets: 1000, rights: 40, rightsEvidenceReference: 1000,
    budget: 40, currency: 20, expectedAmount: 40, orderId: 120, clientName: 120,
    deliveryChannel: 120, version: 40, feeAmount: 40
  };
  const input = value as Record<string, unknown>;
  const output: Record<string, string> = {};
  for (const [key, max] of Object.entries(allowed)) {
    const field = input[key];
    if (typeof field === "string") output[key] = field.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
  }
  return output;
}

async function persistRun(userId: string, accessToken: string, run: StoredRun) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new Error("تنظیمات ذخیره‌سازی ابری کامل نیست.");

  const headers = { apikey: key, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
  const read = await fetch(`${base}/rest/v1/workspace_state?owner_id=eq.${encodeURIComponent(userId)}&select=data&limit=1`, {
    headers, cache: "no-store"
  });
  if (!read.ok) throw new Error("خواندن صف دستیارها از فضای ابری انجام نشد.");
  const rows = await read.json();
  const data = rows?.[0]?.data && typeof rows[0].data === "object" && !Array.isArray(rows[0].data) ? rows[0].data : {};
  const existing = Array.isArray(data[RUNS_KEY]) ? data[RUNS_KEY] as StoredRun[] : [];
  const next = [...existing.filter(item => item?.id !== run.id), run].slice(-50);
  const write = await fetch(`${base}/rest/v1/workspace_state?on_conflict=owner_id`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      owner_id: userId,
      data: { ...data, [RUNS_KEY]: next },
      updated_at: new Date().toISOString()
    }),
    cache: "no-store"
  });
  if (!write.ok) throw new Error("ثبت وضعیت اجرای دستیارها در فضای ابری انجام نشد.");
}

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) return NextResponse.json({ error: "برای مشاهده صف دستیارها ابتدا وارد حساب شو." }, { status: 401 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی ابری کامل نیست." }, { status: 503 });
  const response = await fetch(`${base}/rest/v1/workspace_state?owner_id=eq.${encodeURIComponent(user.id)}&select=data&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "خواندن صف دستیارها انجام نشد." }, { status: 502 });
  const rows = await response.json();
  const data = rows?.[0]?.data;
  const runs = data && typeof data === "object" && Array.isArray(data[RUNS_KEY]) ? data[RUNS_KEY] : [];
  return NextResponse.json({ runs }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "درخواست از مبدأ نامعتبر رد شد." }, { status: 403 });
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) return NextResponse.json({ error: "برای اجرای دستیارها ابتدا وارد حساب شو." }, { status: 401 });
  if (isLimited(user.id)) {
    return NextResponse.json({ error: "حداکثر ده اجرای زنجیره در هر دقیقه مجاز است." }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > 16_000) return NextResponse.json({ error: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "ساختار درخواست معتبر نیست." }, { status: 400 });
  }
  const input = cleanInput(body);
  if (!input?.title) return NextResponse.json({ error: "عنوان پروژه الزامی است." }, { status: 400 });

  const now = new Date().toISOString();
  const run: StoredRun = {
    id: input.id || crypto.randomUUID(),
    title: input.title,
    status: "queued",
    createdAt: now,
    updatedAt: now,
    input
  };

  try {
    await persistRun(user.id, accessToken, run);
    run.status = "running";
    run.updatedAt = new Date().toISOString();
    await persistRun(user.id, accessToken, run);

    const result = runAssistantPipeline(input as unknown as Parameters<typeof runAssistantPipeline>[0]);
    if (!result.ok) {
      run.status = "failed";
      run.error = result.error || "اجرای زنجیره ناموفق بود.";
      run.updatedAt = new Date().toISOString();
      await persistRun(user.id, accessToken, run);
      return NextResponse.json({ ok: false, error: run.error, runId: run.id }, { status: 400 });
    }

    run.status = "review_required";
    run.result = result;
    run.updatedAt = new Date().toISOString();
    await persistRun(user.id, accessToken, run);
    return NextResponse.json({ ...result, runId: run.id, queueStatus: run.status }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "ذخیره یا اجرای صف دستیارها ناموفق بود."
    }, { status: 503 });
  }
}
