import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { runAssistantPipeline } from "@/lib/assistant-pipeline.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
const WINDOW_MS = 60_000;
const MAX_RUNS_PER_WINDOW = 10;
const runCounts = new Map<string, { count: number; resetAt: number }>();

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
    if (typeof field === "string") output[key] = field.replace(/[\\u0000-\\u001F\\u007F]/g, "").trim().slice(0, max);
  }
  return output;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "درخواست از مبدأ نامعتبر رد شد." }, { status: 403 });
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user) return NextResponse.json({ error: "برای اجرای دستیارها ابتدا وارد حساب شو." }, { status: 401 });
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

  try {
    const result = runAssistantPipeline(input);
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "اجرای زنجیره دستیار با خطای داخلی روبه‌رو شد." }, { status: 500 });
  }
}
