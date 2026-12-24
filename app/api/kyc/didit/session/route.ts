import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser, setSupabaseSessionCookies, supabaseAuthRequest, type SupabaseSession } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "creativeops_supabase_access";
const REFRESH_COOKIE = "creativeops_supabase_refresh";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AuthenticatedSession = {
  user: NonNullable<Awaited<ReturnType<typeof getSupabaseUser>>>;
  token: string;
  refreshedSession: SupabaseSession | null;
};

async function authenticated(request: NextRequest) {
  const access = request.cookies.get(COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  let token = access;
  let user = await getSupabaseUser(access);
  let refreshedSession: SupabaseSession | null = null;

  // Do not depend on a preceding browser request to /api/auth/status to rotate
  // cookies. Android WebViews and interrupted fetch sequences can otherwise
  // leave this API with an expired access token even though refresh is valid.
  if (!user && refresh) {
    const renewed = await supabaseAuthRequest("token?grant_type=refresh_token", {
      refresh_token: refresh,
    }).catch(() => null);
    if (renewed?.ok && renewed.data?.access_token) {
      refreshedSession = renewed.data as SupabaseSession;
      token = refreshedSession.access_token;
      user = await getSupabaseUser(token);
    }
  }

  if (!user) {
    return { response: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  }
  if (!token || !SUPABASE_URL || !SUPABASE_KEY) {
    return { response: NextResponse.json({ error: "تنظیمات امن پایگاه داده کامل نیست." }, { status: 503 }) };
  }
  return { user, token, refreshedSession } satisfies AuthenticatedSession;
}

function respond(session: AuthenticatedSession, body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init);
  if (session.refreshedSession) setSupabaseSessionCookies(response, session.refreshedSession);
  return response;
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
  const apiKeyLegacyFormat = Boolean(apiKey && !apiKey.startsWith("sk_test_") && !apiKey.startsWith("sk_live_"));
  const legacySandboxConfirmed = process.env.DIDIT_LEGACY_SANDBOX_KEY_CONFIRMED === "true";
  const sandboxKeyAccepted = apiKeyTestPrefix || (apiKeyLegacyFormat && legacySandboxConfirmed);
  const workflowIdPresent = Boolean(workflowId);
  const workflowIdValid = Boolean(workflowId && UUID.test(workflowId));
  return {
    configurationReady: safeEnvironment && sandboxKeyAccepted && workflowIdValid,
    checks: { safeEnvironment, apiKeyPresent, apiKeyTestPrefix, apiKeyLegacyFormat, legacySandboxConfirmed, workflowIdPresent, workflowIdValid },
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
  if (!response.ok) return respond(session, { error: "خواندن وضعیت احراز هویت انجام نشد." }, { status: 502 });
  const rows = await response.json();
  return respond(session, { verification: rows[0] || null, environment, configurationReady, checks }, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  const session = await authenticated(request);
  if ("response" in session) return session.response;

  const apiKey = process.env.DIDIT_API_KEY;
  const workflowId = process.env.DIDIT_WORKFLOW_ID;
  const environment = process.env.DIDIT_ENVIRONMENT === "live" ? "live" : "sandbox";

  if (environment !== "sandbox") {
    return respond(session, { error: "اجرای احراز هویت زنده تا دریافت اجازه صریح برای هزینه فعال نمی‌شود." }, { status: 409 });
  }
  if (!apiKey || !workflowId) {
    return respond(session, { error: "اتصال آزمایشی کامل نیست؛ کلید Sandbox و شناسه Workflow لازم است." }, { status: 503 });
  }
  const testKey = apiKey.startsWith("sk_test_");
  const legacySandboxKey = !apiKey.startsWith("sk_live_") && !testKey && process.env.DIDIT_LEGACY_SANDBOX_KEY_CONFIRMED === "true";
  if ((!testKey && !legacySandboxKey) || !UUID.test(workflowId)) {
    return respond(session, { error: "کلید Sandbox معتبر نیست. کلیدهای قدیمی بدون پیشوند فقط با تأیید صریح Sandbox پذیرفته می‌شوند؛ کلید Live هرگز استفاده نمی‌شود." }, { status: 503 });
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
  if (!activeResponse.ok) return respond(session, { error: "بررسی درخواست قبلی احراز هویت انجام نشد." }, { status: 502 });
  const activeRows = await activeResponse.json();
  if (activeRows.length) {
    return respond(session, { error: "یک درخواست آزمایشی هنوز باز است؛ ابتدا همان درخواست را تکمیل کن.", handoffId: activeRows[0].id }, { status: 409 });
  }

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
  } catch (error) {
    const reason = error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network_error";
    const diagnosticId = crypto.randomUUID();
    console.error("Didit sandbox transport failure", { diagnosticId, reason });
    return respond(session, { error: "ارتباط با سرویس آزمایشی Didit برقرار نشد.", diagnosticId, providerCode: reason }, { status: 502 });
  }

  const providerData = await providerResponse.json().catch(() => ({}));
  const providerUrl = typeof providerData.url === "string" && URL.canParse(providerData.url)
    ? new URL(providerData.url)
    : null;
  if (!providerResponse.ok || typeof providerData.session_id !== "string" ||
      !UUID.test(providerData.session_id) || !providerUrl || providerUrl.protocol !== "https:" ||
      !(providerUrl.hostname === "didit.me" || providerUrl.hostname.endsWith(".didit.me"))) {
    const diagnosticId = crypto.randomUUID();
    const providerCode = typeof providerData.code === "string" ? providerData.code.slice(0, 80) : "invalid_provider_response";
    const providerDetail = typeof providerData.detail === "string" ? providerData.detail.slice(0, 180) :
      typeof providerData.message === "string" ? providerData.message.slice(0, 180) : undefined;
    console.error("Didit sandbox session creation failed", { diagnosticId, providerStatus: providerResponse.status, providerCode, providerDetail });
    return respond(session, { error: "Didit نشست آزمایشی معتبر نساخت.", diagnosticId, providerStatus: providerResponse.status, providerCode, ...(providerDetail ? { providerDetail } : {}) }, { status: 502 });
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
    const diagnosticId = crypto.randomUUID();
    console.error("Could not persist Didit sandbox session", { diagnosticId, databaseStatus: insert.status });
    return respond(session, { error: "نشست آزمایشی ساخته شد اما ذخیره امن آن در اپ انجام نشد؛ نشست را دوباره نساز.", diagnosticId, databaseStatus: insert.status }, { status: 502 });
  }
  const saved = await insert.json();
  return respond(session, {
    verification: { ...saved, provider_url: providerData.url, didit_environment: "sandbox", provider_status: "Not Started" },
    url: providerData.url,
    environment: "sandbox",
  }, { status: 201 });
}
