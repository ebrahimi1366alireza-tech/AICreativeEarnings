import { NextResponse } from "next/server";
import { setSupabaseSessionCookies, supabaseAuthRequest, type SupabaseSession } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { phone?: string; token?: string };
    const phone = String(body.phone || "").trim();
    const token = String(body.token || "").trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6}$/.test(token)) {
      return NextResponse.json({ error: "شماره بین‌المللی و کد شش‌رقمی معتبر وارد کن." }, { status: 400 });
    }
    const result = await supabaseAuthRequest("verify", { phone, token, type: "sms" });
    if (!result.ok || !result.data?.access_token) {
      return NextResponse.json({ error: result.data?.msg || result.data?.message || "کد تأیید معتبر نیست یا منقضی شده است." }, { status: result.status || 400 });
    }
    const response = NextResponse.json({ ok: true, message: "شماره تأیید شد و وارد حساب شدی." });
    setSupabaseSessionCookies(response, result.data as SupabaseSession);
    return response;
  } catch {
    return NextResponse.json({ error: "تأیید شماره انجام نشد." }, { status: 500 });
  }
}
