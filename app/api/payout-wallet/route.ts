import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const COOKIE = "creativeops_supabase_access";
const ASSET = /^[A-Z0-9]{2,12}$/;
const NETWORK = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,39}$/;
const MNEMONIC_LIKE = /^(?:[a-z]{3,}\s+){11,}[a-z]{3,}$/i;
const PRIVATE_KEY_LIKE = /^(?:0x)?[a-f0-9]{64,128}$/i;

async function session(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user) return { response: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  if (!SUPABASE_URL || !SUPABASE_KEY || !token) return { response: NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 }) };
  return { user, token };
}
async function db(token: string, path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY!, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store"
  });
}
export async function GET(request: NextRequest) {
  const auth = await session(request);
  if ("response" in auth) return auth.response;
  const query = new URLSearchParams({
    select: "asset_symbol,network,address,address_verified,verification_method,updated_at",
    owner_id: `eq.${auth.user.id}`,
    limit: "1"
  });
  const response = await db(auth.token, `payout_wallets?${query}`);
  if (!response.ok) return NextResponse.json({ error: "خواندن کیف پول ذخیره‌شده انجام نشد." }, { status: 502 });
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  return NextResponse.json({ wallet: row ? {
    asset: row.asset_symbol, network: row.network, address: row.address,
    addressVerified: row.address_verified, verificationMethod: row.verification_method,
    updatedAt: row.updated_at
  } : null }, { headers: { "Cache-Control": "no-store" } });
}
export async function PUT(request: NextRequest) {
  const auth = await session(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  const asset = typeof body?.asset === "string" ? body.asset.trim().toUpperCase() : "";
  const network = typeof body?.network === "string" ? body.network.trim() : "";
  const address = typeof body?.address === "string" ? body.address.trim() : "";
  if (!ASSET.test(asset) || !NETWORK.test(network) || address.length < 20 || address.length > 180 ||
      /\s/.test(address) || MNEMONIC_LIKE.test(address) || PRIVATE_KEY_LIKE.test(address)) {
    return NextResponse.json({ error: "نماد دارایی، شبکه و آدرس عمومی معتبر لازم است. عبارت بازیابی یا کلید خصوصی را وارد نکن." }, { status: 400 });
  }
  const response = await db(auth.token, "payout_wallets?on_conflict=owner_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      owner_id: auth.user.id, asset_symbol: asset, network, address,
      updated_at: new Date().toISOString()
    })
  });
  if (!response.ok) return NextResponse.json({ error: "ذخیره آدرس کیف پول انجام نشد." }, { status: 502 });
  return NextResponse.json({ saved: true, addressVerified: false, verificationMethod: "not_verified" });
}
export async function DELETE(request: NextRequest) {
  const auth = await session(request);
  if ("response" in auth) return auth.response;
  const query = new URLSearchParams({ owner_id: `eq.${auth.user.id}` });
  const response = await db(auth.token, `payout_wallets?${query}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (!response.ok) return NextResponse.json({ error: "حذف آدرس ذخیره‌شده انجام نشد." }, { status: 502 });
  return NextResponse.json({ deleted: true });
}
