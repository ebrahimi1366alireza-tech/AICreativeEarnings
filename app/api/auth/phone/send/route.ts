import { NextResponse } from "next/server";
import { supabaseAuthRequest } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { phone?: string; mode?: "login" | "signup" };
    const phone = String(body.phone || "").trim();
    const mode = body.mode === "signup" ? "signup" : "login";
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return NextResponse.json({ error: "شماره را با پیش‌شماره کشور و قالب بین‌المللی وارد کن؛ نمونه: +374XXXXXXXX یا +98XXXXXXXXXX." }, { status: 400 });
    }
    const result = await supabaseAuthRequest("otp", { phone, create_user: mode === "signup", channel: "sms" });
    if (!result.ok) {
      return NextResponse.json({ error: result.data?.msg || result.data?.message || "ارسال کد پیامکی انجام نشد. تنظیمات ورود تلفنی و سرویس پیامک را بررسی کن." }, { status: result.status });
    }
    return NextResponse.json({ ok: true, message: "اگر شماره و تنظیمات سرویس معتبر باشند، کد تأیید پیامکی ارسال می‌شود." });
  } catch {
    return NextResponse.json({ error: "ارتباط با سرویس احراز هویت برقرار نشد." }, { status: 500 });
  }
}
