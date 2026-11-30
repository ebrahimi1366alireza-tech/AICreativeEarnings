import { NextRequest, NextResponse } from "next/server";
import { setSupabaseSessionCookies, supabaseAuthRequest, type SupabaseSession } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const access = request.cookies.get("creativeops_supabase_access")?.value;
    if (!access) return NextResponse.json({ error: "نشست ورود منقضی شده است؛ دوباره وارد شو." }, { status: 401 });
    const body = await request.json() as { phone?: string; token?: string };
    const phone = String(body.phone || "").trim();
    const token = String(body.token || "").trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6}$/.test(token)) {
      return NextResponse.json({ error: "شماره بین‌المللی و کد شش‌رقمی معتبر وارد کن." }, { status: 400 });
    }
    const result = await supabaseAuthRequest("verify", { phone, token, type: "phone_change" }, access);
    if (!result.ok) {
      return NextResponse.json({ error: result.data?.msg || result.data?.message || "کد تغییر شماره معتبر نیست یا منقضی شده است." }, { status: result.status });
    }
    const response = NextResponse.json({ ok: true, message: "شماره جدید تأیید شد. حساب و سوابق آن بدون تغییر باقی ماند." });
    if (result.data?.access_token) setSupabaseSessionCookies(response, result.data as SupabaseSession);
    return response;
  } catch {
    return NextResponse.json({ error: "تأیید شماره جدید انجام نشد." }, { status: 500 });
  }
}
