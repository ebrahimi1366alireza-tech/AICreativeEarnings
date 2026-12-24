import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "creativeops_supabase_access";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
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

function sandboxConfigurationStatus() {
  const apiKey = process.env.DIDIT_API_KEY;
  const workflowId = process.env.DIDIT_WORKFLOW_ID;
  const safeEnvironment = process.env.DIDIT_ENVIRONMENT !== "live";
  const apiKeyPresent = Boolean(apiKey);
  const apiKeyTestPrefix = Boolean(apiKey?.startsWith("sk_test_"));
  const workflowIdPresent = Boolean(workflowId);
  const workflowIdValid = Boolean(workflowId && UUID.test(workflowId));
  return {
    configurationReady: safeEnvironment && apiKeyTestPrefix && workflowIdValid,
    checks: { safeEnvironment, apiKeyPresent, apiKeyTestPrefix, workflowIdPresent, workflowIdValid },
  };
}

export async function GET(request: NextRequest) {
  const session = await authenticated(request);
  if ("response" in session) return session.response;
  const environment = "sandbox";
  const { configurationReady, checks } = sandboxConfigurationStatus();
  const query = new URLSearchParams({
    select: "id,status,provider_status,provider_url,didit_environment,created_at,updated_at",
    provider: "eq.didit",
    didit_environment: "eq.sandbox",
    order: "created_at.desc",
    limit: "1",
  });
  const response = await database(session.token, `human_verification_handoffs?${query}`);
  if (!response.ok) return NextResponse.json({ error: "خواندن وضعیت احراز هویت انجام نشد." }, { status: 502 });
  const rows = await response.json();
  return NextResponse.json(
    { verification: rows[0] || null, environment, configurationReady, checks },
    { headers: { "Cache-Control": "no-store" } },
  );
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
  if (!apiKey || !workflowId) {
    return NextResponse.json({ error: "اتصال آزمایشی کامل نیست؛ کلید Sandbox و شناسه Workflow لازم است." }, { status: 503 });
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

  let providerResponse: Response;
  try {
    providerResponse = await fetch("https://verification.didit.me/v3/session/", {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        workflow_id: workflowId,
        vendor_data: session.user.id,
        language: "fa",
        session_expiration_time: 3600,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return NextResponse.json({ error: "ارتباط با سرویس آزمایشی Didit برقرار نشد." }, { status: 502 });
  }

  const providerData = await providerResponse.json().catch(() => ({}));
  const providerUrl = typeof providerData.url === "string" && URL.canParse(providerData.url)
    ? new URL(providerData.url)
    : null;
  if (!providerResponse.ok || typeof providerData.session_id !== "string" ||
      !UUID.test(providerData.session_id) || !providerUrl || providerUrl.protocol !== "https:" ||
      !(providerUrl.hostname === "didit.me" || providerUrl.hostname.endsWith(".didit.me"))) {
    console.error("Didit sandbox session creation failed", providerResponse.status);
    return NextResponse.json({ error: "Didit نتوانست نشست آزمایشی معتبر بسازد؛ تنظیمات کلید و Workflow را بررسی کن." }, { status: 502 });
  }

  const insert = await database(session.token, "rpc/create_didit_sandbox_handoff", {
    method: "POST",
    body: JSON.stringify({
      p_session_id: providerData.session_id,
      p_workflow_id: workflowId,
      p_provider_url: providerData.url,
      p_expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    }),
  });
  if (!insert.ok) {
    console.error("Could not persist Didit sandbox session", insert.status);
    return NextResponse.json({ error: "نشست آزمایشی ساخته شد اما ذخیره امن آن در اپ انجام نشد؛ از ساخت نشست تکراری خودداری کن و پشتیبانی فنی را بررسی کن." }, { status: 502 });
  }
  const saved = await insert.json();
  return NextResponse.json({
    verification: { ...saved, provider_url: providerData.url, didit_environment: "sandbox", provider_status: "Not Started" },
    url: providerData.url,
    environment: "sandbox",
  }, { status: 201 });
}
