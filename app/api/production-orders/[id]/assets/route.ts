import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { MAX_ASSET_BYTES, validateUploadedAsset } from "@/lib/asset-upload-policy.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ACCESS_COOKIE = "creativeops_supabase_access";
const BUCKET = "client-deliverables";

function config() {
  return {
    base: process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, ""),
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  };
}
function headers(key: string, token: string) {
  return { apikey: key, Authorization: `Bearer ${token}` };
}
function encodedPath(path: string) {
  return path.split("/").map(segment => encodeURIComponent(segment)).join("/");
}


export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  const { base, key } = config();
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const { id: orderId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    return NextResponse.json({ error: "شناسه سفارش معتبر نیست." }, { status: 400 });
  }
  const orderResponse = await fetch(`${base}/rest/v1/production_orders?id=eq.${encodeURIComponent(orderId)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id&limit=1`, {
    headers: headers(key, token), cache: "no-store"
  });
  const orders = await orderResponse.json().catch(() => []);
  if (!orderResponse.ok || !Array.isArray(orders) || !orders.length) {
    return NextResponse.json({ error: "سفارش پیدا نشد یا متعلق به این حساب نیست." }, { status: 404 });
  }
  const metadataOnly = request.nextUrl.searchParams.get("metadataOnly") === "true";
  const assetFields = metadataOnly ? "id,asset_type,file_name,mime_type,file_size_bytes,metadata,created_at" : "id,asset_type,file_name,mime_type,file_size_bytes,storage_path,metadata,created_at";
  const assetsResponse = await fetch(`${base}/rest/v1/assets?order_id=eq.${encodeURIComponent(orderId)}&owner_id=eq.${encodeURIComponent(user.id)}&select=${assetFields}&order=created_at.desc&limit=100`, {
    headers: headers(key, token), cache: "no-store"
  });
  const assets = await assetsResponse.json().catch(() => null);
  if (!assetsResponse.ok || !Array.isArray(assets)) {
    return NextResponse.json({ error: "خواندن فایل‌های سفارش انجام نشد." }, { status: 502 });
  }
  if (metadataOnly) {
    return NextResponse.json({
      ok: true,
      assets: assets.map((asset: Record<string, any>) => ({
        id: asset.id,
        asset_type: asset.asset_type,
        file_name: asset.file_name,
        mime_type: asset.mime_type,
        file_size_bytes: asset.file_size_bytes,
        created_at: asset.created_at,
        sha256: asset.metadata?.sha256 || null,
        signatureChecked: asset.metadata?.signature_checked === true
      }))
    }, { headers: { "Cache-Control": "no-store" } });
  }

  const withSignedUrls = await Promise.all(assets.map(async (asset: Record<string, any>) => {
    const signedResponse = await fetch(`${base}/storage/v1/object/sign/${BUCKET}/${encodedPath(String(asset.storage_path || ""))}`, {
      method: "POST",
      headers: { ...headers(key, token), "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 3600 }),
      cache: "no-store"
    });
    const signed = await signedResponse.json().catch(() => ({}));
    const signedUrl = signed?.signedURL
      ? (String(signed.signedURL).startsWith("http") ? signed.signedURL : `${base}/storage/v1${signed.signedURL}`)
      : null;
    return {
      id: asset.id,
      asset_type: asset.asset_type,
      file_name: asset.file_name,
      mime_type: asset.mime_type,
      file_size_bytes: asset.file_size_bytes,
      created_at: asset.created_at,
      sha256: asset.metadata?.sha256 || null,
      signedUrl,
      signatureChecked: asset.metadata?.signature_checked === true,
      mediaInspectionPerformed: false
    };
  }));
  return NextResponse.json({ ok: true, assets: withSignedUrls }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  }
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  const { base, key } = config();
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const { id: orderId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    return NextResponse.json({ error: "شناسه سفارش معتبر نیست." }, { status: 400 });
  }

  const orderResponse = await fetch(`${base}/rest/v1/production_orders?id=eq.${encodeURIComponent(orderId)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id&limit=1`, {
    headers: headers(key, token), cache: "no-store"
  });
  const orders = await orderResponse.json().catch(() => []);
  if (!orderResponse.ok || !Array.isArray(orders) || !orders.length) {
    return NextResponse.json({ error: "سفارش پیدا نشد یا متعلق به این حساب نیست." }, { status: 404 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "فایل دریافت نشد." }, { status: 400 });
  if (file.size < 1 || file.size > MAX_ASSET_BYTES) {
    return NextResponse.json({ error: "حجم هر فایل باید بین ۱ بایت و ۲۵ مگابایت باشد." }, { status: 413 });
  }
  const assetType = String(form.get("assetType") || "final");
  const bytes = Buffer.from(await file.arrayBuffer());
  const checked = validateUploadedAsset({ name: file.name, type: file.type, size: file.size, bytes, assetType });
  if (!checked.valid) return NextResponse.json({ error: checked.errors.join(" ") }, { status: 415 });

  const safeName = checked.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "asset";
  const path = `${user.id}/${orderId}/${randomUUID()}-${safeName}`;
  const storageResponse = await fetch(`${base}/storage/v1/object/${BUCKET}/${encodedPath(path)}`, {
    method: "POST",
    headers: {
      ...headers(key, token),
      "Content-Type": checked.mimeType,
      "x-upsert": "false"
    },
    body: bytes,
    cache: "no-store"
  });
  if (!storageResponse.ok) {
    return NextResponse.json({ error: "ذخیره فایل انجام نشد. احتمالاً migration مخزن فایل هنوز روی Supabase اجرا نشده است." }, { status: 502 });
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const assetResponse = await fetch(`${base}/rest/v1/assets`, {
    method: "POST",
    headers: { ...headers(key, token), "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      owner_id: user.id,
      order_id: orderId,
      asset_type: checked.assetType,
      file_name: checked.fileName,
      storage_path: path,
      mime_type: checked.mimeType,
      file_size_bytes: checked.size,
      metadata: { sha256, source: "owner_upload", signature_checked: true }
    }),
    cache: "no-store"
  });
  const rows = await assetResponse.json().catch(() => []);
  if (!assetResponse.ok || !Array.isArray(rows) || !rows[0]?.id) {
    await fetch(`${base}/storage/v1/object/${BUCKET}/${encodedPath(path)}`, {
      method: "DELETE", headers: headers(key, token), cache: "no-store"
    }).catch(() => null);
    return NextResponse.json({ error: "فایل ذخیره شد اما ثبت مشخصات آن ناموفق بود؛ فایل موقت حذف شد." }, { status: 502 });
  }

  const signedResponse = await fetch(`${base}/storage/v1/object/sign/${BUCKET}/${encodedPath(path)}`, {
    method: "POST",
    headers: { ...headers(key, token), "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 3600 }),
    cache: "no-store"
  });
  const signed = await signedResponse.json().catch(() => ({}));
  const signedUrl = signed?.signedURL
    ? (String(signed.signedURL).startsWith("http") ? signed.signedURL : `${base}/storage/v1${signed.signedURL}`)
    : null;
  return NextResponse.json({
    ok: true,
    asset: { ...rows[0], signedUrl, sha256, signatureChecked: true, mediaInspectionPerformed: false }
  }, { status: 201 });
}
