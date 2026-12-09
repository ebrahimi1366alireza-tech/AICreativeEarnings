import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const COOKIE = "creativeops_supabase_access";
const TYPES = new Set(["gmail_login_or_google_consent","phone_verification","passport_upload_or_scan","face_liveness","kyc_identity_details","kyc_address_proof","captcha","legal_consent","permission_consent","final_confirmation","other_human_action"]);
const STATUSES = new Set(["pending_user","notified","opened","user_marked_complete","verified","rejected","expired","needs_review"]);

async function auth(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user) return { response: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  if (!SUPABASE_URL || !SUPABASE_KEY || !token) return { response: NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 }) };
  return { user, token };
}
function validProviderUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try { const url = new URL(value); return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password; }
  catch { return false; }
}
async function db(token: string, path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init, headers: { apikey: SUPABASE_KEY!, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store"
  });
}
export async function GET(request: NextRequest) {
  const session = await auth(request); if ("response" in session) return session.response;
  const response = await db(session.token, "human_verification_handoffs?select=id,action_type,title,description,provider_url,status,opportunity_id,platform,expires_at,created_at,updated_at&order=created_at.desc&limit=50");
  if (!response.ok) return NextResponse.json({ error: "خواندن کارهای تأیید انسانی انجام نشد." }, { status: 502 });
  return NextResponse.json({ handoffs: await response.json() }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  const session = await auth(request); if ("response" in session) return session.response;
  const body = await request.json().catch(() => null);
  if (!body || !TYPES.has(body.actionType) || typeof body.title !== "string" || body.title.trim().length < 1 || body.title.length > 180 ||
      typeof body.description !== "string" || body.description.length > 1000 || !validProviderUrl(body.providerUrl) ||
      (body.platform !== undefined && (typeof body.platform !== "string" || body.platform.length > 120)) ||
      (body.opportunityId !== undefined && (typeof body.opportunityId !== "string" || body.opportunityId.length > 160))) {
    return NextResponse.json({ error: "اطلاعات مرحله انسانی معتبر نیست؛ فقط پیوند رسمی HTTPS پذیرفته می‌شود." }, { status: 400 });
  }
  const payload = { owner_id: session.user.id, action_type: body.actionType, title: body.title.trim(), description: body.description,
    provider_url: body.providerUrl, platform: body.platform || null, opportunity_id: body.opportunityId || null,
    status: "pending_user", expires_at: body.expiresAt || null };
  const response = await db(session.token, "human_verification_handoffs?select=id,action_type,title,description,provider_url,status,opportunity_id,platform,expires_at,created_at,updated_at",
    { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(payload) });
  if (!response.ok) return NextResponse.json({ error: "ثبت مرحله در انتظار انجام نشد." }, { status: 502 });
  const rows = await response.json();
  const handoff = rows[0];
  // Best-effort remote push: never fail to save a human checkpoint if FCM is not configured.
  // A missing device token or service-account secret must leave the in-app handoff usable.
  // Do not return FCM provider errors or credential details to the browser.
  // The Edge Function validates the caller's JWT and only sends to this user's registered Android devices.
  try {
    const pushResponse = await fetch(`${SUPABASE_URL}/functions/v1/push-notification`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY!, Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ handoffId: handoff.id }),
      cache: "no-store"
    });
    if (!pushResponse.ok) console.warn("Remote push was not sent for handoff", handoff.id, pushResponse.status);
  } catch {
    console.warn("Remote push request failed for handoff", handoff.id);
  }
  return NextResponse.json({ handoff, pushAttempted: true }, { status: 201 });
}
