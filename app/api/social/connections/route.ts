import { NextRequest, NextResponse } from "next/server";
import { supabaseAuthRequest } from "@/lib/supabase-auth";
import { getSocialProviderReadiness } from "@/lib/social-platform-registry.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  if (!access) return NextResponse.json({ error: "برای مشاهده وضعیت اتصال ابتدا وارد حساب شو." }, { status: 401 });
  const user = await supabaseAuthRequest("user", undefined, access).catch(() => null);
  if (!user?.ok || !user.data?.id) return NextResponse.json({ error: "نشست حساب معتبر نیست." }, { status: 401 });

  // Only boolean readiness and public provider metadata are returned. Secrets and tokens never leave the server.
  return NextResponse.json(
    { providers: getSocialProviderReadiness(), checkedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
