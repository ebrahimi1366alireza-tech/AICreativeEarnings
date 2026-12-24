import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const COOKIE = "creativeops_supabase_access";
const DIDIT_API = "https://verification.didit.me/v3/session/";

function diditConfig() {
  const environment = process.env.DIDIT_ENVIRONMENT === "live" ? "live" : "sandbox";
  const apiKey = environment === "live" ? process.env.DIDIT_LIVE_API_KEY : process.env.DIDIT_SANDBOX_API_KEY;
  const workflowId = environment === "live" ? process.env.DIDIT_LIVE_WORKFLOW_ID : process.env.DIDIT_SANDBOX_WORKFLOW_ID;
  return { environment, apiKey, workflowId };
}

async function supabase(token: string, path: string, init: RequestInit = {}) {
  return fetch(`${BASE}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: KEY!, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store"
  });
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 });
  if (!BASE || !KEY) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });

  const body = await request.json().catch(() => null);
  if (!body || body.consent !== true) {
    return NextResponse.json({ error: "برای ارسال پاسپورت و داده‌های زیست‌سنجی به Didit باید رضایت صریح ثبت شود." }, { status: 400 });
  }

  const { environment, apiKey, workflowId } = diditConfig();
  if (!apiKey || !workflowId) {
    return NextResponse.json({
      error: "اتصال Didit هنوز فعال نشده است. کلید و شناسه گردش‌کار محیط sandbox باید در تنظیمات امن سرور ثبت شود.",
      provider: "didit",
      environment,
      setupRequired: environment === "live" ? ["DIDIT_LIVE_API_KEY", "DIDIT_LIVE_WORKFLOW_ID"] : ["DIDIT_SANDBOX_API_KEY", "DIDIT_SANDBOX_WORKFLOW_ID"]
    }, { status: 503 });
  }

  // Reuse an active session rather than creating duplicate billable live checks.
  const activeResponse = await supabase(token,
    `human_verification_handoffs?select=id,provider_url,didit_session_id,provider_status,status&owner_id=eq.${encodeURIComponent(user.id)}&provider=eq.didit&didit_environment=eq.${environment}&status=in.(pending_user,notified,opened,needs_review)&order=created_at.desc&limit=1`);
  if (!activeResponse.ok) return NextResponse.json({ error: "خواندن وضعیت احراز هویت قبلی انجام نشد." }, { status: 502 });
  const active = (await activeResponse.json())[0];
  let reusableUrl = false;
  try { reusableUrl = new URL(active?.provider_url || "").hostname === "verify.didit.me"; } catch { /* Ignore invalid or user-supplied URLs. */ }
  if (reusableUrl && active?.didit_session_id) {
    return NextResponse.json({
      verificationUrl: active.provider_url,
      sessionId: active.didit_session_id,
      status: active.provider_status || active.status,
      reused: true,
      environment
    });
  }

  const vendorReference = crypto.randomUUID();
  const callback = process.env.DIDIT_CALLBACK_URL;
  const payload: Record<string, unknown> = { workflow_id: workflowId, vendor_data: vendorReference };
  if (callback) {
    try {
      const callbackUrl = new URL(callback);
      if (callbackUrl.protocol !== "https:" && callbackUrl.protocol !== "aicreativeearnings:") {
        return NextResponse.json({ error: "DIDIT_CALLBACK_URL باید HTTPS یا طرح پیوند داخلی اپ باشد." }, { status: 503 });
      }
      payload.callback = callback;
    } catch {
      return NextResponse.json({ error: "DIDIT_CALLBACK_URL معتبر نیست." }, { status: 503 });
    }
  }

  let providerResponse: Response;
  try {
    providerResponse = await fetch(DIDIT_API, {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    return NextResponse.json({ error: "ارتباط امن با سرویس احراز هویت برقرار نشد." }, { status: 502 });
  }
  const session = await providerResponse.json().catch(() => ({}));
  if (!providerResponse.ok) {
    console.error("Didit session creation failed", providerResponse.status);
    return NextResponse.json({ error: "Didit نتوانست نشست احراز هویت بسازد. تنظیمات گردش‌کار و کلید محیط را بررسی کنید." }, { status: 502 });
  }

  const sessionId = typeof session.session_id === "string" ? session.session_id : "";
  const verificationUrl = typeof session.url === "string" ? session.url :
    typeof session.verification_url === "string" ? session.verification_url : "";
  let safeUrl = false;
  try {
    const parsed = new URL(verificationUrl);
    safeUrl = parsed.protocol === "https:" && parsed.hostname === "verify.didit.me" && !parsed.username && !parsed.password;
  } catch { /* invalid URL */ }
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !safeUrl) {
    console.error("Didit returned an invalid session response shape");
    return NextResponse.json({ error: "پاسخ نشست احراز هویت از Didit معتبر نبود." }, { status: 502 });
  }

  const insert = await supabase(token, "human_verification_handoffs?select=id,didit_session_id,status,provider_status", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      owner_id: user.id,
      provider: "didit",
      didit_session_id: sessionId,
      didit_vendor_reference: vendorReference,
      didit_environment: environment,
      provider_status: typeof session.status === "string" ? session.status : "Not Started",
      action_type: "passport_upload_or_scan",
      title: "احراز هویت رسمی با پاسپورت و سلفی زنده",
      description: "این مرحله در صفحه امن Didit انجام می‌شود. پاسپورت و تصویر چهره مستقیماً برای سرویس‌دهنده ارسال می‌شود و در اپ ذخیره نمی‌شود.",
      provider_url: verificationUrl,
      platform: "Didit",
      status: "pending_user"
    })
  });
  if (!insert.ok) {
    console.error("Could not persist Didit session", insert.status);
    return NextResponse.json({ error: "نشست ساخته شد اما ثبت امن آن در حساب انجام نشد؛ لینک نمایش داده نشد." }, { status: 502 });
  }
  const handoff = (await insert.json())[0];
  return NextResponse.json({ verificationUrl, sessionId, handoffId: handoff.id, status: session.status || "Not Started", reused: false, environment }, { status: 201 });
}
