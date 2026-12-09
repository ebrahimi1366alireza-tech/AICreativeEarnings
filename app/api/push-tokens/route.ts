import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export async function POST(request: NextRequest) {
  const accessToken = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 });
  if (!BASE || !KEY) return NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== "string" || body.token.length < 20 || body.token.length > 4096 ||
      !["android", "ios", "web"].includes(body.platform)) {
    return NextResponse.json({ error: "توکن اعلان معتبر نیست." }, { status: 400 });
  }
  const response = await fetch(`${BASE}/rest/v1/device_push_tokens?on_conflict=token`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ owner_id: user.id, token: body.token, platform: body.platform, updated_at: new Date().toISOString() }),
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "ثبت دستگاه برای اعلان انجام نشد." }, { status: 502 });
  return NextResponse.json({ registered: true });
}

export async function DELETE(request: NextRequest) {
  const accessToken = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 });
  if (!BASE || !KEY) return NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== "string" || body.token.length > 4096) return NextResponse.json({ error: "توکن معتبر نیست." }, { status: 400 });
  const response = await fetch(`${BASE}/rest/v1/device_push_tokens?token=eq.${encodeURIComponent(body.token)}`, {
    method: "DELETE",
    headers: { apikey: KEY, Authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "حذف دستگاه انجام نشد." }, { status: 502 });
  return NextResponse.json({ removed: true });
}
