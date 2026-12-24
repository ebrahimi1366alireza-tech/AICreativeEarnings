import { NextResponse } from "next/server";
import { supabaseAuthRequest } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { email?: string };
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^\\S+@\\S+\\.\\S+$/.test(email)) {
      return NextResponse.json({ error: "ایمیل معتبر وارد کن." }, { status: 400 });
    }

    const result = await supabaseAuthRequest("recover", { email });
    if (!result.ok && (result.status === 429 || result.status >= 500)) {
      return NextResponse.json({ error: "فعلاً ارسال ایمیل بازیابی ممکن نیست؛ کمی بعد دوباره تلاش کن." }, { status: result.status === 429 ? 429 : 503 });
    }

    // Keep the response identical whether the account exists or not.
    return NextResponse.json({
      ok: true,
      message: "اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی برایت ارسال می‌شود."
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ارتباط با سرویس بازیابی رمز برقرار نشد." }, { status: 503 });
  }
}
