import { NextRequest, NextResponse } from "next/server";
import { supabaseAuthRequest } from "@/lib/supabase-auth";
import { getSocialProviderReadiness } from "@/lib/social-platform-registry.mjs";
import { getSocialOAuthBaseUrl } from "@/lib/social-oauth-providers.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  if (!access) return NextResponse.json({ error: "برای مشاهده وضعیت اتصال ابتدا وارد حساب شو." }, { status: 401 });
  const user = await supabaseAuthRequest("user", undefined, access).catch(() => null);
  if (!user?.ok || !user.data?.id) return NextResponse.json({ error: "نشست حساب معتبر نیست." }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return NextResponse.json({ error: "تنظیمات پایگاه داده در دسترس نیست." }, { status: 503 });
  }

  const query = new URLSearchParams({
    select: "provider,provider_account_id,account_label,scopes,status,connected_at,token_expires_at,last_refreshed_at,revoked_at,updated_at",
    owner_id: `eq.${String(user.data.id)}`,
    order: "updated_at.desc"
  });
  const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/social_connections?${query}`, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${access}` },
    cache: "no-store"
  }).catch(() => null);

  if (!response?.ok) {
    return NextResponse.json({ error: "وضعیت اتصال شبکه‌های اجتماعی فعلاً قابل دریافت نیست." }, { status: 503 });
  }
  const connections = await response.json().catch(() => []);
  const rows = Array.isArray(connections) ? connections : [];
  const latestByProvider = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    if (typeof row?.provider === "string" && !latestByProvider.has(row.provider)) latestByProvider.set(row.provider, row);
  }

  let canConnect = false;
  try { canConnect = request.nextUrl.origin === getSocialOAuthBaseUrl(); } catch { /* OAuth infrastructure is not configured yet. */ }
  const providers = getSocialProviderReadiness().map(provider => {
    const connection = latestByProvider.get(provider.id);
    return {
      ...provider,
      canConnect,
      connectionState: connection?.status || "disconnected",
      account: connection ? {
        id: connection.provider_account_id,
        label: connection.account_label,
        scopes: connection.scopes,
        connectedAt: connection.connected_at,
        tokenExpiresAt: connection.token_expires_at,
        lastRefreshedAt: connection.last_refreshed_at,
        revokedAt: connection.revoked_at
      } : null
    };
  });

  return NextResponse.json(
    { providers, checkedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
