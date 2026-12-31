import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { openCreativeWorkerAssetStream } from "@/lib/creative-engine/worker-client.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";

function ownerEmailMatches(user: { email?: string | null }) {
  const configured = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(configured && user.email?.trim().toLowerCase() === configured);
}

const EXTENSIONS: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  "video/mp4": "mp4", "video/webm": "webm",
  "audio/wav": "wav", "audio/mpeg": "mp3", "audio/flac": "flac", "audio/ogg": "ogg"
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = accessToken ? await getSupabaseUser(accessToken) : null;
  if (!user || !ownerEmailMatches(user)) {
    return NextResponse.json({ ok: false, error: "دسترسی مالک لازم است." }, { status: 403 });
  }

  const { assetId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(assetId)) {
    return NextResponse.json({ ok: false, error: "شناسه فایل معتبر نیست." }, { status: 400 });
  }

  const result = await openCreativeWorkerAssetStream({
    path: `/v1/assets/${assetId}?ownerId=${encodeURIComponent(user.id)}`
  }, { timeoutMs: 120_000 });
  if (!result.ok) {
    const status = [400, 404, 503].includes(result.status) ? result.status : 502;
    return NextResponse.json({ ok: false, error: result.reason }, { status });
  }

  const reader = result.body.getReader();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const part = await reader.read();
        if (part.done) {
          controller.close();
          result.cleanup();
        } else {
          controller.enqueue(part.value);
        }
      } catch {
        controller.error(new Error("creative_asset_stream_failed"));
        result.cleanup();
      }
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => {});
      result.cleanup();
    }
  });
  const extension = EXTENSIONS[result.mimeType] || "bin";
  return new NextResponse(stream, {
    status: 200,
    headers: {
      "content-type": result.mimeType,
      "content-length": String(result.byteLength),
      "content-disposition": `attachment; filename="creative-${assetId}.${extension}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "x-content-sha256": result.sha256
    }
  });
}
