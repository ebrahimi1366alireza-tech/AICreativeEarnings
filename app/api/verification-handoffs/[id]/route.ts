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
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "شناسه معتبر نیست." }, { status: 400 });
  const body = await request.json().catch(() => null);
  if (!body || !["opened","notified","user_marked_complete"].includes(body.status)) return NextResponse.json({ error: "تغییر وضعیت مجاز نیست." }, { status: 400 });
  const update: Record<string,string> = { status: body.status, updated_at: new Date().toISOString() };
  if (body.status === "user_marked_complete") update.user_completed_at = new Date().toISOString();
  const providerGuard = body.status === "user_marked_complete" ? "&provider=neq.didit" : "";\n  const response = await fetch(`${base}/rest/v1/human_verification_handoffs?id=eq.${encodeURIComponent(id)}${providerGuard}&select=id,status,updated_at`, {
    method: "PATCH", headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(update), cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "به‌روزرسانی وضعیت انجام نشد." }, { status: 502 });
  const rows = await response.json();
  if (!rows.length) return NextResponse.json({ error: "کار پیدا نشد یا دسترسی به آن مجاز نیست." }, { status: 404 });
  return NextResponse.json({ handoff: rows[0], verified: false, note: "اعلام کاربر ثبت شد؛ این وضعیت به‌تنهایی تأیید KYC نیست." });
}
