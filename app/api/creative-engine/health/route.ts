import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { callCreativeWorkerApi } from "@/lib/creative-engine/worker-client.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";

function ownerEmailMatches(user: { email?: string | null }) {
  const configured = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(configured && user.email?.trim().toLowerCase() === configured);
}

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = accessToken ? await getSupabaseUser(accessToken) : null;
  if (!user || !ownerEmailMatches(user)) {
    return NextResponse.json({ ok: false, error: "دسترسی مالک لازم است." }, { status: 403 });
  }

  const result = await callCreativeWorkerApi({
    method: "GET",
    path: `/v1/health?ownerId=${encodeURIComponent(user.id)}`
  });
  if (!result.ok) {
    const status = [400, 404, 503].includes(result.status) ? result.status : 502;
    return NextResponse.json({ ok: false, error: result.reason }, {
      status,
      headers: { "cache-control": "no-store" }
    });
  }
  return NextResponse.json({
    ok: true,
    status: "ready",
    queueStorageReady: result.data.queueStorageReady === true,
    assetStorageReady: result.data.assetStorageReady === true
  }, { headers: { "cache-control": "no-store" } });
}
