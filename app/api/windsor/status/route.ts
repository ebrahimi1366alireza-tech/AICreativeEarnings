import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONNECTORS = ["instagram", "facebook_organic"] as const;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store, private" }
  });
}

async function windsorGet(path: string, apiKey: string) {
  const url = new URL(path);
  url.searchParams.set("api_key", apiKey);
  const response = await fetch(url, {
    method: "GET",
    headers: { "User-Agent": "CreativeOps-AI-Earnings/1.0", Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(12000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Windsor request failed: ${response.status}`);
  return data;
}

function normalizeAccounts(data: unknown) {
  if (!Array.isArray(data)) return [];
  return data.map((item: any) => ({
    connector: String(item.datasource || item.connector || ""),
    accountId: String(item.account_id || item.id || ""),
    accountName: String(item.account_name || item.name || ""),
    status: String(item.status || "unknown")
  })).filter(item => item.connector && item.accountId);
}

export async function GET(request: NextRequest) {
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user) return jsonError("ابتدا وارد حساب شو.", 401);

  const ownerEmail = process.env.WINDSOR_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || user.email.toLowerCase() !== ownerEmail) {
    return jsonError("این اتصال فقط برای حساب مالک پروژه فعال است.", 403);
  }

  const apiKey = process.env.WINDSOR_API_KEY?.trim();
  if (!apiKey) return jsonError("کلید Windsor در محیط سرور تنظیم نشده است.", 503);

  try {
    const [accountData, ...actionData] = await Promise.all([
      windsorGet("https://onboard.windsor.ai/api/common/ds-accounts/?datasource=all", apiKey),
      ...CONNECTORS.map(connector => windsorGet(`https://connectors.windsor.ai/${connector}/actions`, apiKey))
    ]);

    const accounts = normalizeAccounts(accountData);
    const connectors = CONNECTORS.map((connector, index) => ({
      id: connector,
      accounts: accounts.filter(account => account.connector === connector),
      actions: Array.isArray(actionData[index])
        ? actionData[index].map((action: any) => ({
            id: String(action.id || ""),
            name: String(action.name || action.id || ""),
            description: String(action.description || ""),
            schema: action.schema && typeof action.schema === "object" ? action.schema : {},
            requiresFiles: Boolean(action.requires_files),
            destructive: Boolean(action.destructive)
          })).filter((action: any) => action.id)
        : []
    }));

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      connectors
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return jsonError("دریافت وضعیت حساب‌ها از Windsor انجام نشد. تنظیم کلید API و دسترسی سرویس را بررسی کن.", 502);
  }
}
