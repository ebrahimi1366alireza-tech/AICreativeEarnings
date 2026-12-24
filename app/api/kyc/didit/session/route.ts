import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "creativeops_supabase_access";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authenticated(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user) return { response: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  if (!token || !SUPABASE_URL || !SUPABASE_KEY) {
    return { response: NextResponse.json({ error: "تنظیمات امن پایگاه داده کامل نیست." }, { status: 503 }) };
  }
  return { user, token };
}

async function database(token: string, path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY!,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
}

export async function GET(request: NextRequest) {
  const session = await authenticated(request);
  if ("response" in session) return session.response;
  const environment = process.env.DIDIT_ENVIRONMENT === "live" ? "live" : "sandbox";
  const query = new URLSearchParams({
    select: "id,status,provider_status,provider_url,didit_environment,created_at,updated_at",
    provider: "eq.didit",
    didit_environment: `eq.${environment}`,
    order: "created_at.desc",
    limit: "1",
  });
  const response = await database(session.token, `human_verification_handoffs?${query}`);
  if (!response.ok) return NextResponse.json({ error: "خواندن وضعیت احراز هویت انجام نشد." }, { status: 502 });
  const rows = await response.json();
  return NextResponse.json({ verification: rows[0] || null, environment }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const session = await authenticated(request);
  if ("response" in session) return session.response;

  const apiKey = process.env.DIDIT_API_KEY;
  const workflowId = process.env.DIDIT_WORKFLOW_ID;
  const environment = process.env.DIDIT_ENVIRONMENT === "live" ? "live" : "sandbox";

  if (environment !== "sandbox") {
    return NextResponse.json({ error: "اجرای احراز هویت زنده تا دریافت اجازه صریح برای هزینه فعال نمی‌شود." }, { status: 409 });
  }
  if (!apiKey || !workflowId || !SUPABASE_SERVICE_KEY) {
    return NextResponse.json({ error: "اتصال آزمایشی کامل نیست؛ کلید Sandbox، شناسه Workflow و کلید امن سرور Supabase لازم است." }, { status: 503 });
  }
  if (!apiKey.startsWith("sk_test_") || !UUID.test(workflowId)) {
    return NextResponse.json({ error: "برای جلوگیری از هزینه ناخواسته، فقط کلید sk_test_ و شناسه معتبر Workflow پذیرفته می‌شود." }, { status: 503 });
  }

  const activeQuery = new URLSearchParams({
    select: "id,status",
    provider: "eq.didit",
    owner_id: `eq.${session.user.id}`,
    didit_environment: "eq.sandbox",
    status: "in.(pending_user,opened,needs_review)",
    expires_at: `gt.${new Date().toISOString()}`,
    limit: "1",
  });
  const activeResponse = await database(session.token, `human_verification_handoffs?${activeQuery}`);
  if (!activeResponse.ok) return NextResponse.json({ error: "بررسی درخواست قبلی احراز هویت انجام نشد." }, { status: 502 });
  const activeRows = await activeResponse.json();
  if (activeRows.length) return NextResponse.json({ error: "یک درخواست آزمایشی هنوز باز است؛ ابتدا همان درخواست را تکمیل کن.", handoffId: activeRows[0].id }, { status: 409 });

  const callback = new URL("/", request.nextUrl.origin).toString() + "?kyc=didit";
  let providerResponse: Response;
  try {
    providerResponse = await fetch("https://verification.didit.me/v3/session/", {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        workflow_id: workflowId,
        vendor_data: session.user.id,
        callback,
        language: "fa",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return NextResponse.json({ error: "ارتباط با سرویس آزمایشی Didit برقرار نشد." }, { status: 502 });
  }

  const providerData = await providerResponse.json().catch(() => ({}));
  if (!providerResponse.ok || typeof providerData.session_id !== "string" ||
      !UUID.test(providerData.session_id) || typeof providerData.url !== "string" ||
      !providerData.url.startsWith("https://")) {
    console.error("Didit sandbox session creation failed", providerResponse.status);
    return NextResponse.json({ error: "Didit نتوانست نشست آزمایشی معتبر بسازد؛ تنظیمات کلید و Workflow را بررسی کن." }, { status: 502 });
  }

  const insert = await fetch(`${SUPABASE_URL}/rest/v1/human_verification_handoffs?select=id,status,provider_url,didit_environment,created_at`, {
    method: "POST",
    headers: { apikey: SUPABASE_SERVICE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      owner_id: session.user.id,
      action_type: "kyc_identity_details",
      title: "احراز هویت آزمایشی با Didit",
      description: "این نشست فقط Sandbox است و نتیجه آن احراز هویت واقعی یا پذیرش حساب در پلتفرم‌های درآمدزا محسوب نمی‌شود.",
      provider_url: providerData.url,
      status: "pending_user",
      provider: "didit",
      didit_session_id: providerData.session_id,\n      didit_workflow_id: workflowId,
      didit_environment: "sandbox",
      provider_status: "Not Started",
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    }),
  });
  if (!insert.ok) {
    console.error("Could not persist Didit sandbox session", insert.status);
    return NextResponse.json({ error: "نشست آزمایشی ساخته شد اما ذخیره امن آن در اپ انجام نشد؛ از ساخت نشست تکراری خودداری کن و پشتیبانی فنی را بررسی کن." }, { status: 502 });
  }
  const rows = await insert.json();
  return NextResponse.json({ verification: rows[0], url: providerData.url, environment: "sandbox" }, { status: 201 });
}
