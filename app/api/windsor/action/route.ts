import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS: Record<string, Set<string>> = {
  instagram: new Set(["create_image_post", "create_carousel_post", "create_video_post", "create_story", "reply_to_comment", "reply_to_message"]),
  facebook_organic: new Set(["create_post", "create_photo_post", "create_multi_photo_post", "create_reel", "create_video_post", "create_photo_story", "create_video_story", "send_message"])
};

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store, private" }
  });
}

async function windsorGet(path: string, apiKey: string) {
  const url = new URL(path);
  url.searchParams.set("api_key", apiKey);
  const response = await fetch(url, {
    headers: { "User-Agent": "CreativeOps-AI-Earnings/1.0", Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(12000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error("Windsor lookup failed");
  return data;
}

function validateTopLevelParams(params: unknown, schema: Record<string, any>) {
  if (!params || typeof params !== "object" || Array.isArray(params)) return "پارامترهای عملیات باید یک شیء معتبر باشند.";
  const value = params as Record<string, unknown>;
  const properties = schema.properties && typeof schema.properties === "object" ? schema.properties as Record<string, any> : {};
  const required = Array.isArray(schema.required) ? schema.required as string[] : [];
  for (const key of required) {
    if (!(key in value) || value[key] === null || value[key] === undefined) return `فیلد الزامی «${key}» وارد نشده است.`;
  }
  if (schema.additionalProperties === false) {
    for (const key of Object.keys(value)) if (!(key in properties)) return `فیلد «${key}» برای این عملیات مجاز نیست.`;
  }
  for (const [key, item] of Object.entries(value)) {
    const rule = properties[key];
    if (!rule || item === null) continue;
    if (rule.type === "string" && typeof item !== "string") return `نوع فیلد «${key}» معتبر نیست.`;
    if (rule.type === "boolean" && typeof item !== "boolean") return `نوع فیلد «${key}» معتبر نیست.`;
    if (rule.type === "integer" && (!Number.isInteger(item))) return `نوع فیلد «${key}» معتبر نیست.`;
    if (rule.type === "number" && (typeof item !== "number" || !Number.isFinite(item))) return `نوع فیلد «${key}» معتبر نیست.`;
    if (typeof item === "string" && rule.minLength && item.length < rule.minLength) return `فیلد «${key}» کوتاه‌تر از حد مجاز است.`;
    if (typeof item === "string" && rule.maxLength && item.length > rule.maxLength) return `فیلد «${key}» طولانی‌تر از حد مجاز است.`;
    if (Array.isArray(item) && rule.minItems && item.length < rule.minItems) return `تعداد موارد «${key}» کمتر از حد مجاز است.`;
    if (Array.isArray(item) && rule.maxItems && item.length > rule.maxItems) return `تعداد موارد «${key}» بیشتر از حد مجاز است.`;
  }
  return null;
}

export async function POST(request: NextRequest) {
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user) return fail("ابتدا وارد حساب شو.", 401);

  const ownerEmail = process.env.WINDSOR_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || user.email.toLowerCase() !== ownerEmail) {
    return fail("این اتصال فقط برای حساب مالک پروژه فعال است.", 403);
  }

  const expectedOrigin = process.env.SOCIAL_OAUTH_BASE_URL;
  if (!expectedOrigin || request.headers.get("origin") !== expectedOrigin || request.nextUrl.origin !== expectedOrigin) {
    return fail("مبدأ درخواست معتبر نیست.", 403);
  }

  const apiKey = process.env.WINDSOR_API_KEY?.trim();
  if (!apiKey) return fail("کلید Windsor در محیط سرور تنظیم نشده است.", 503);

  const body = await request.json().catch(() => null);
  if (!body || body.confirm !== true) return fail("برای اجرای عملیات، تأیید صریح لازم است.", 400);

  const connector = body.connector;
  const account = body.account;
  const action = body.action;
  const params = body.params ?? {};
  if (typeof connector !== "string" || !ALLOWED_ACTIONS[connector] ||
      typeof action !== "string" || !ALLOWED_ACTIONS[connector].has(action) ||
      typeof account !== "string" || account.length < 1 || account.length > 256) {
    return fail("سرویس، حساب یا عملیات درخواستی مجاز نیست.", 400);
  }
  if (JSON.stringify(params).length > 24000) return fail("حجم اطلاعات عملیات بیش از حد مجاز است.", 413);

  try {
    const [accountData, actionsData] = await Promise.all([
      windsorGet("https://onboard.windsor.ai/api/common/ds-accounts/?datasource=all", apiKey),
      windsorGet(`https://connectors.windsor.ai/${connector}/actions`, apiKey)
    ]);
    const accounts = Array.isArray(accountData) ? accountData : [];
    const linked = accounts.find((item: any) =>
      String(item.datasource || item.connector || "") === connector &&
      String(item.account_id || item.id || "") === account
    );
    if (!linked || String(linked.status || "").toLowerCase() !== "active") {
      return fail("این حساب در Windsor فعال نیست؛ ورود مجدد یا اتصال دوباره لازم است.", 409);
    }
    const actions = Array.isArray(actionsData) ? actionsData : [];
    const selected = actions.find((item: any) => item.id === action);
    if (!selected) return fail("این عملیات در دسترسی فعلی Windsor وجود ندارد.", 400);
    const validationError = validateTopLevelParams(params, selected.schema || {});
    if (validationError) return fail(validationError, 400);

    const response = await fetch(`https://connectors.windsor.ai/${connector}/actions?api_key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "CreativeOps-AI-Earnings/1.0", Accept: "application/json" },
      body: JSON.stringify({ account, action, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(25000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      return fail(response.status === 403
        ? "مجوز عملیات نوشتن در Windsor فعال نیست."
        : "Windsor عملیات را نپذیرفت؛ پارامترها و وضعیت حساب را بررسی کن.", response.status === 403 ? 403 : 502);
    }
    return NextResponse.json({ success: true, connector, action, result }, {
      headers: { "Cache-Control": "no-store, private" }
    });
  } catch {
    return fail("ارتباط امن با Windsor برای اجرای عملیات برقرار نشد.", 502);
  }
}
