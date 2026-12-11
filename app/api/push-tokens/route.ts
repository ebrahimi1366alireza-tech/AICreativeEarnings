import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

async function authenticate(request: NextRequest) {
  const accessToken = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) return { error: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  if (!BASE || !KEY) return { error: NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 }) };
  return { user, accessToken };
}

export async function POST(request: NextRequest) {
  const session = await authenticate(request);
  if ("error" in session) return session.error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== "string" || body.token.length < 40 || body.token.length > 4096 ||
      !["android", "ios"].includes(body.platform)) {
    return NextResponse.json({ error: "توکن اعلان معتبر نیست." }, { status: 400 });
  }
  const response = await fetch(`${BASE}/rest/v1/push_devices?on_conflict=token`, {
    method: "POST",
    headers: { apikey: KEY!, Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: session.user.id, token: body.token, platform: body.platform, enabled: true, last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "ثبت دستگاه برای اعلان انجام نشد." }, { status: 502 });
  const result = NextResponse.json({ registered: true });
  result.cookies.set("creativeops_push_token", body.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24 * 365
  });
  return result;
}

export async function DELETE(request: NextRequest) {
  const session = await authenticate(request);
  if ("error" in session) return session.error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== "string" || body.token.length < 40 || body.token.length > 4096) {
    return NextResponse.json({ error: "توکن معتبر نیست." }, { status: 400 });
  }
  const response = await fetch(`${BASE}/rest/v1/push_devices?token=eq.${encodeURIComponent(body.token)}&user_id=eq.${encodeURIComponent(session.user.id)}`, {
    method: "DELETE",
    headers: { apikey: KEY!, Authorization: `Bearer ${session.accessToken}` },
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "حذف دستگاه انجام نشد." }, { status: 502 });
  return NextResponse.json({ removed: true });
}
