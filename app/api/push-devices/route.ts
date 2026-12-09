import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const COOKIE = "creativeops_supabase_access";

async function auth(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user) return { response: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  if (!SUPABASE_URL || !SUPABASE_KEY || !token) return { response: NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 }) };
  return { user, token };
}

export async function POST(request: NextRequest) {
  const session = await auth(request);
  if ("response" in session) return session.response;
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const platform = body?.platform;
  if (token.length < 40 || token.length > 4096 || platform !== "android") {
    return NextResponse.json({ error: "توکن اعلان یا نوع دستگاه معتبر نیست." }, { status: 400 });
  }

  const response = await fetch(`${SUPABASE_URL}/rest/v1/push_devices?on_conflict=token`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY!,
      Authorization: `Bearer ${session.token}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify({
      user_id: session.user.id,
      token,
      platform,
      enabled: true,
      last_seen_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }),
    cache: "no-store"
  });
  if (!response.ok) {
    return NextResponse.json({ error: "ثبت امن دستگاه برای اعلان انجام نشد." }, { status: 502 });
  }
  const result = NextResponse.json({ registered: true });
  result.cookies.set("creativeops_push_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24 * 365
  });
  return result;
}

export async function DELETE(request: NextRequest) {
  const session = await auth(request);
  if ("response" in session) return session.response;
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (token.length < 40 || token.length > 4096) return NextResponse.json({ error: "توکن دستگاه معتبر نیست." }, { status: 400 });

  const query = new URLSearchParams({ user_id: `eq.${session.user.id}`, token: `eq.${token}` });
  const response = await fetch(`${SUPABASE_URL}/rest/v1/push_devices?${query}`, {
    method: "DELETE",
    headers: { apikey: SUPABASE_KEY!, Authorization: `Bearer ${session.token}` },
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "لغو ثبت دستگاه انجام نشد." }, { status: 502 });
  return NextResponse.json({ removed: true });
}
