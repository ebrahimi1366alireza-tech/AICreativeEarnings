import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser, supabaseAuthRequest } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const COOKIE = "creativeops_supabase_access";

export async function PUT(request: NextRequest) {
  const accessToken = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) {
    return NextResponse.json({ error: "نشست بازیابی معتبر نیست؛ دوباره از ایمیل بازیابی وارد شو." }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as { password?: string } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (password.length < 12 || password.length > 128) {
    return NextResponse.json({ error: "رمز جدید باید بین ۱۲ تا ۱۲۸ نویسه باشد." }, { status: 400 });
  }

  const result = await supabaseAuthRequest("user", { password }, accessToken, "PUT");
  if (!result.ok) {
    return NextResponse.json({ error: "تغییر رمز انجام نشد؛ لینک بازیابی ممکن است منقضی شده باشد." }, { status: result.status >= 500 ? 502 : 400 });
  }
  return NextResponse.json({ ok: true, message: "رمز عبور با موفقیت تغییر کرد." }, { headers: { "Cache-Control": "private, no-store" } });
}
