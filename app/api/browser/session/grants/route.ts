import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { createSessionOnboardingRelayClient } from "@/lib/self-hosted-browser-relay.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "creativeops_supabase_access";
const ALLOWED_PROVIDERS = new Set(["instagram"]);
const NO_STORE = { "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" };
const GRANT_COOKIE = "creativeops_browser_onboarding_grant";

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  return origin === request.nextUrl.origin && fetchSite !== "cross-site";
}

async function authenticatedOwner(request: NextRequest) {
  const access = request.cookies.get(COOKIE)?.value;
  if (!access) return null;
  const user = await getSupabaseUser(access);
  return user?.id ? user : null;
}

async function readBody(request: NextRequest) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > 4096) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { return null; }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "درخواست از مبدأ نامعتبر پذیرفته نمی‌شود." }, { status: 403, headers: NO_STORE });
  const owner = await authenticatedOwner(request);
  if (!owner) return NextResponse.json({ error: "برای ساخت مجوز ورود ابتدا وارد حساب شو." }, { status: 401, headers: NO_STORE });
  const body = await readBody(request);
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(key => !["provider", "accountId"].includes(key))) {
    return NextResponse.json({ error: "درخواست مجوز ورود معتبر نیست." }, { status: 400, headers: NO_STORE });
  }
  const provider = typeof body.provider === "string" ? body.provider : "";
  const accountId = typeof body.accountId === "string" ? body.accountId : "primary";
  if (!ALLOWED_PROVIDERS.has(provider) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(accountId)) {
    return NextResponse.json({ error: "سرویس یا شناسه حساب پشتیبانی نمی‌شود." }, { status: 400, headers: NO_STORE });
  }

  const relay = createSessionOnboardingRelayClient();
  if (!relay.configured) return NextResponse.json({ error: "مرورگر اختصاصی هنوز به میزبان امن متصل نشده است." }, { status: 503, headers: NO_STORE });
  const result = await relay.createGrant({ ownerId: owner.id, provider, accountId });
  if (!result.ok) return NextResponse.json({ error: "ساخت مجوز ورود موقت انجام نشد." }, { status: 503, headers: NO_STORE });

  const response = NextResponse.json({
    created: true,
    provider: result.grant.provider,
    accountId: result.grant.accountId,
    expiresAt: result.grant.expiresAt
  }, { status: 201, headers: NO_STORE });
  response.cookies.set(GRANT_COOKIE, result.grant.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/browser/session",
    maxAge: Math.max(1, Math.min(300, Math.floor((result.grant.expiresAt - Date.now()) / 1000)))
  });
  return response;
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "درخواست از مبدأ نامعتبر پذیرفته نمی‌شود." }, { status: 403, headers: NO_STORE });
  const owner = await authenticatedOwner(request);
  if (!owner) return NextResponse.json({ error: "برای لغو مجوز ابتدا وارد حساب شو." }, { status: 401, headers: NO_STORE });
  const token = request.cookies.get(GRANT_COOKIE)?.value;
  if (!token) return NextResponse.json({ revoked: false }, { headers: NO_STORE });

  const relay = createSessionOnboardingRelayClient();
  if (!relay.configured) return NextResponse.json({ error: "مرورگر اختصاصی هنوز به میزبان امن متصل نشده است." }, { status: 503, headers: NO_STORE });
  const result = await relay.revokeGrant({ ownerId: owner.id, token });
  if (!result.ok) return NextResponse.json({ error: "لغو مجوز ورود انجام نشد." }, { status: 503, headers: NO_STORE });
  const response = NextResponse.json({ revoked: result.revoked }, { headers: NO_STORE });
  response.cookies.set(GRANT_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/browser/session", maxAge: 0 });
  return response;
}
