import { NextRequest, NextResponse } from "next/server";
import { supabaseAuthRequest } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const access = request.cookies.get("creativeops_supabase_access")?.value;
    if (!access) return NextResponse.json({ error: "برای تغییر شماره ابتدا وارد حساب شو." }, { status: 401 });
    const body = await request.json() as { phone?: string };
    const phone = String(body.phone || "").trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return NextResponse.json({ error: "شماره را با پیش‌شماره کشور و قالب بین‌المللی وارد کن." }, { status: 400 });
    }
    const result = await supabaseAuthRequest("user", { phone }, access, "PUT");
    if (!result.ok) {
      return NextResponse.json({ error: result.data?.msg || result.data?.message || "درخواست تغییر شماره انجام نشد." }, { status: result.status });
    }
    return NextResponse.json({ ok: true, message: "کد تأیید تغییر شماره ارسال شد. تا تأیید کد، شماره قبلی روی حساب باقی می‌ماند." });
  } catch {
    return NextResponse.json({ error: "ارتباط با سرویس احراز هویت برقرار نشد." }, { status: 500 });
  }
}
