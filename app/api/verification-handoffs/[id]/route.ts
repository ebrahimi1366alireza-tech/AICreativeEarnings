import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
export const runtime = "nodejs";
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const token = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(token);
  if (!user) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key || !token) return NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 });
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "شناسه معتبر نیست." }, { status: 400 });
  const body = await request.json().catch(() => null);
  if (!body || !["opened","notified","user_marked_complete","rejected"].includes(body.status)) return NextResponse.json({ error: "تغییر وضعیت مجاز نیست." }, { status: 400 });
  let rows: any[] = [];
  let resumedSameJob = false;
  if (body.status === "user_marked_complete") {
    const resumed = await fetch(`${base}/rest/v1/rpc/complete_assistant_human_handoff`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_handoff_id: id }),
      cache: "no-store"
    });
    if (!resumed.ok && resumed.status === 404) {
      // Backward compatibility while the additive checkpoint migration is not yet deployed:
      // legacy handoffs are still marked complete, but cannot resume an assistant job.
      const legacy = await fetch(`${base}/rest/v1/human_verification_handoffs?id=eq.${encodeURIComponent(id)}&select=id,status,updated_at`, {
        method: "PATCH",
        headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ status: "user_marked_complete", user_completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
        cache: "no-store"
      });
      if (!legacy.ok) return NextResponse.json({ error: "به‌روزرسانی وضعیت انجام نشد." }, { status: 502 });
      rows = await legacy.json();
    } else {
      if (!resumed.ok) return NextResponse.json({ error: "مرحله منقضی شده یا تسک دیگر در وضعیت توقف نیست." }, { status: 409 });
      const accepted = await resumed.json();
      if (!accepted?.completed) return NextResponse.json({ error: "این مرحله قبلاً تکمیل شده یا قابل ادامه نیست." }, { status: 409 });
      resumedSameJob = accepted.resumed === true;
      const lookup = await fetch(`${base}/rest/v1/human_verification_handoffs?id=eq.${encodeURIComponent(id)}&select=id,status,updated_at`, {
        headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store"
      });
      if (!lookup.ok) return NextResponse.json({ error: "مرحله ثبت شد اما وضعیت نهایی خوانده نشد." }, { status: 502 });
      rows = await lookup.json();
    }
  } else {
    const update: Record<string,string> = { status: body.status, updated_at: new Date().toISOString() };
    const response = await fetch(`${base}/rest/v1/human_verification_handoffs?id=eq.${encodeURIComponent(id)}&select=id,status,updated_at`, {
      method: "PATCH", headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify(update), cache: "no-store"
    });
    if (!response.ok) return NextResponse.json({ error: "به‌روزرسانی وضعیت انجام نشد." }, { status: 502 });
    rows = await response.json();
  }
  if (!rows.length) return NextResponse.json({ error: "کار پیدا نشد یا دسترسی به آن مجاز نیست." }, { status: 404 });
  return NextResponse.json({
    handoff: rows[0],
    resumed: resumedSameJob,
    verified: false,
    note: "اعلام کاربر ثبت شد؛ این وضعیت به‌تنهایی تأیید KYC نیست. تسک متصل، در صورت توقف معتبر، فقط به صف اجرا بازگشت."
  });
}
