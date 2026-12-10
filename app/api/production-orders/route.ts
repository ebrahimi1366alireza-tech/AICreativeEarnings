import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ACCESS_COOKIE = "creativeops_supabase_access";

function config() {
  return {
    base: process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, ""),
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  };
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  const { base, key } = config();
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const response = await fetch(`${base}/rest/v1/production_orders?owner_id=eq.${encodeURIComponent(user.id)}&select=id,title,brief,content_type,status,created_at&order=created_at.desc&limit=50`, {
    headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "خواندن سفارش‌ها انجام نشد." }, { status: 502 });
  return NextResponse.json({ orders: await response.json() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  }
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  const { base, key } = config();
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "درخواست معتبر نیست." }, { status: 400 });
  const title = String(body.title || "").trim().slice(0, 180);
  const brief = String(body.brief || "").trim().slice(0, 5000);
  const contentType = ["image","video","image_video","other"].includes(body.contentType) ? body.contentType : "other";
  if (!title || !brief) return NextResponse.json({ error: "عنوان و شرح سفارش لازم است." }, { status: 400 });
  const response = await fetch(`${base}/rest/v1/production_orders`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ title, brief, content_type: contentType, status: "draft", currency: "USD" }),
    cache: "no-store"
  });
  const rows = await response.json().catch(() => []);
  if (!response.ok || !Array.isArray(rows) || !rows[0]?.id) {
    return NextResponse.json({ error: "ساخت سفارش پیش‌نویس انجام نشد." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, order: rows[0] }, { status: 201 });
}
