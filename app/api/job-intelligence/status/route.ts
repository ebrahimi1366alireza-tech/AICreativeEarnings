import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(accessToken);
  const ownerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();
  const isOwner = Boolean(user?.email && ownerEmail && user.email.toLowerCase() === ownerEmail);

  return NextResponse.json(
    { authenticated: Boolean(user), enabled: isOwner },
    { status: isOwner ? 200 : user ? 403 : 401, headers: { "Cache-Control": "no-store" } }
  );
}
