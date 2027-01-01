import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { createSessionOnboardingRelayClient } from "@/lib/self-hosted-browser-relay.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "creativeops_supabase_access";
const GRANT_COOKIE = "creativeops_browser_onboarding_grant";
const NO_STORE = { "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" };

function sameOrigin(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin &&
    request.headers.get("sec-fetch-site") !== "cross-site";
}

function clearGrantCookie(response: NextResponse) {
  response.cookies.set(GRANT_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0
  });
  return response;
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "درخواست از مبدأ نامعتبر پذیرفته نمی‌شود." }, { status: 403, headers: NO_STORE });
  const access = request.cookies.get(COOKIE)?.value;
  const owner = access ? await getSupabaseUser(access) : null;
  if (!owner?.id) return NextResponse.json({ error: "برای ادامه ورود ابتدا وارد حساب شو." }, { status: 401, headers: NO_STORE });

  const token = request.cookies.get(GRANT_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "مجوز ادامه ورود وجود ندارد یا منقضی شده است." }, { status: 410, headers: NO_STORE });

  const relay = createSessionOnboardingRelayClient();
  if (!relay.configured) return NextResponse.json({ error: "مرورگر اختصاصی هنوز به میزبان امن متصل نشده است." }, { status: 503, headers: NO_STORE });
  const result = await relay.claimGrant({ ownerId: owner.id, token });
  if (!result.ok) {
    const response = NextResponse.json({ error: "مجوز ورود قابل استفاده نیست یا قبلاً مصرف شده است." }, { status: 410, headers: NO_STORE });
    return result.reason === "browser_relay_unavailable" ? response : clearGrantCookie(response);
  }

  const response = NextResponse.json({
    claimed: true,
    provider: result.grant.provider,
    accountId: result.grant.accountId,
    expiresAt: result.grant.expiresAt
  }, { headers: NO_STORE });
  return clearGrantCookie(response);
}
