import { NextResponse } from "next/server";
import { getSupabaseUser, setSupabaseSessionCookies, supabaseAuthRequest, type SupabaseSession } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as {
    accessToken?: string; refreshToken?: string; expiresIn?: number; type?: string
  } | null;
  if (body?.type !== "recovery" || typeof body.accessToken !== "string" ||
      typeof body.refreshToken !== "string" || !body.accessToken || !body.refreshToken) {
    return NextResponse.json({ error: "پیوند بازیابی معتبر نیست یا منقضی شده است." }, { status: 400 });
  }

  const user = await getSupabaseUser(body.accessToken);
  if (!user) return NextResponse.json({ error: "پیوند بازیابی معتبر نیست یا منقضی شده است." }, { status: 401 });

  const rotated = await supabaseAuthRequest("token?grant_type=refresh_token", {
    refresh_token: body.refreshToken
  }).catch(() => null);
  if (!rotated?.ok || rotated.data?.user?.id !== user.id ||
      typeof rotated.data?.access_token !== "string" || typeof rotated.data?.refresh_token !== "string") {
    return NextResponse.json({ error: "پیوند بازیابی معتبر نیست یا منقضی شده است." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  setSupabaseSessionCookies(response, rotated.data as SupabaseSession);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
