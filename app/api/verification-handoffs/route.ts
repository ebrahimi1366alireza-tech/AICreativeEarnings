import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const COOKIE = "creativeops_supabase_access";
const TYPES = new Set(["gmail_login_or_google_consent","phone_verification","passport_upload_or_scan","face_liveness","kyc_identity_details","kyc_address_proof","captcha","legal_consent","permission_consent","final_confirmation","other_human_action"]);
const KYC_TYPES = new Set(["passport_upload_or_scan","face_liveness","kyc_identity_details","kyc_address_proof"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function auth(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user) return { response: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  if (!SUPABASE_URL || !SUPABASE_KEY || !token) return { response: NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 }) };
  return { user, token };
}
function validProviderUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash) return false;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/(?:^|\/)(?:session|token|auth|challenge)\/[A-Za-z0-9_-]{16,}(?:\/|$)/i.test(url.pathname)) return false;
    if ([...url.searchParams.keys()].some(key => /token|session|auth|code|otp|secret|signature|ticket|jwt|api.?key/i.test(key))) return false;
    return true;
  } catch { return false; }
}
function validExpiry(value: unknown): value is string | null | undefined {
  if (value === undefined || value === null) return true;
  if (typeof value !== "string" || value.length > 64 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp > Date.now();
}
async function db(token: string, path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init, headers: { apikey: SUPABASE_KEY!, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store"
  });
}
export async function GET(request: NextRequest) {
  const session = await auth(request); if ("response" in session) return session.response;
  const response = await db(session.token, "human_verification_handoffs?select=id,assistant_job_id,action_type,title,description,provider_url,status,opportunity_id,platform,expires_at,created_at,updated_at&order=created_at.desc&limit=50");
  if (!response.ok) return NextResponse.json({ error: "خواندن کارهای تأیید انسانی انجام نشد." }, { status: 502 });
  return NextResponse.json({ handoffs: await response.json() }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  const session = await auth(request); if ("response" in session) return session.response;
  const body = await request.json().catch(() => null);
  if (!body || !TYPES.has(body.actionType) || typeof body.title !== "string" || body.title.trim().length < 1 || body.title.length > 180 ||
      typeof body.description !== "string" || body.description.length > 1000 || !validProviderUrl(body.providerUrl) ||
      (body.platform !== undefined && (typeof body.platform !== "string" || body.platform.length > 120)) ||
      (body.opportunityId !== undefined && (typeof body.opportunityId !== "string" || body.opportunityId.length > 160)) ||
      (body.assistantJobId !== undefined && body.assistantJobId !== null && (typeof body.assistantJobId !== "string" || !UUID.test(body.assistantJobId))) ||
      !validExpiry(body.expiresAt)) {
    return NextResponse.json({ error: "اطلاعات مرحله انسانی معتبر نیست؛ شناسه کار، زمان انقضا و پیوند HTTPS باید معتبر باشند." }, { status: 400 });
  }
  if (KYC_TYPES.has(body.actionType) &&
      (body.eligibilityReviewed !== true || !validProviderUrl(body.eligibilityEvidenceUrl) || (body.residenceEvidenceUrl !== undefined && !validProviderUrl(body.residenceEvidenceUrl)))) {
    return NextResponse.json({ error: "برای ثبت مرحله KYC، تأیید صریح بررسی شرایط رسمی و پیوند HTTPS منبع پذیرش تابعیت/اقامت الزامی است." }, { status: 400 });
  }
  const assistantJobId = body.assistantJobId || null;
  if (assistantJobId) {
    const jobResponse = await db(session.token,
      `assistant_jobs?id=eq.${encodeURIComponent(assistantJobId)}&owner_id=eq.${encodeURIComponent(session.user.id)}&select=id,status,checkpoint_key&limit=1`);
    if (!jobResponse.ok) return NextResponse.json({ error: "بررسی مالکیت کار انجام نشد." }, { status: 502 });
    const jobs = await jobResponse.json();
    if (!jobs.length) return NextResponse.json({ error: "کار پیدا نشد یا متعلق به این حساب نیست." }, { status: 404 });
    if (jobs[0].status !== "paused_for_human" || typeof jobs[0].checkpoint_key !== "string") {
      return NextResponse.json({ error: "این کار هنوز با checkpoint معتبر برای تأیید انسانی متوقف نشده است." }, { status: 409 });
    }
  }
  const payload = { owner_id: session.user.id, assistant_job_id: assistantJobId,
    action_type: body.actionType, title: body.title.trim(), description: KYC_TYPES.has(body.actionType) ? (body.description + "\nمنبع رسمی بررسی شرایط: " + body.eligibilityEvidenceUrl).slice(0, 1000) : body.description,
    provider_url: body.providerUrl, platform: body.platform || null, opportunity_id: body.opportunityId || null,
    status: "pending_user", expires_at: body.expiresAt || null };
  const response = await db(session.token, "human_verification_handoffs?select=id,assistant_job_id,action_type,title,description,provider_url,status,opportunity_id,platform,expires_at,created_at,updated_at",
    { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(payload) });
  if (!response.ok) return NextResponse.json({ error: "ثبت مرحله در انتظار انجام نشد." }, { status: 502 });
  const rows = await response.json();
  const handoff = rows[0];
  // Best-effort remote push: never fail to save a human checkpoint if FCM is not configured.
  let pushStatus: "sent" | "sent_unmarked" | "not_configured" | "no_devices" | "failed" = "failed";
  try {
    const pushResponse = await fetch(`${SUPABASE_URL}/functions/v1/push-notification`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY!, Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ handoffId: handoff.id }),
      cache: "no-store"
    });
    const pushResult = await pushResponse.json().catch(() => ({})) as { configured?: boolean; sent?: number; reason?: string };
    if (pushResult.configured === false) {
      pushStatus = "not_configured";
    } else if (pushResult.reason === "no_registered_devices") {
      pushStatus = "no_devices";
    } else if (pushResponse.ok && Number(pushResult.sent) > 0) {
      const marked = await db(session.token,
        `human_verification_handoffs?id=eq.${encodeURIComponent(handoff.id)}&owner_id=eq.${encodeURIComponent(session.user.id)}`,
        { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "notified", updated_at: new Date().toISOString() }) });
      pushStatus = marked.ok ? "sent" : "sent_unmarked";
    } else {
      pushStatus = "failed";
      console.warn("Remote push was not delivered for handoff", handoff.id, pushResponse.status);
    }
  } catch {
    pushStatus = "failed";
    console.warn("Remote push request failed for handoff", handoff.id);
  }
  return NextResponse.json({ handoff, pushStatus }, { status: 201 });
}
