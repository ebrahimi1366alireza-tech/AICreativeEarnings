import { NextRequest, NextResponse } from "next/server";
import { clearSupabaseSessionCookies, getSupabaseUser } from "@/lib/supabase-auth";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export async function POST(request: NextRequest) {
  const accessToken = request.cookies.get("creativeops_supabase_access")?.value;
  const pushToken = request.cookies.get("creativeops_push_token")?.value;
  const user = await getSupabaseUser(accessToken);

  // Remove only this device's token before clearing the authenticated session.
  if (user && pushToken && SUPABASE_URL && SUPABASE_KEY && accessToken) {
    const query = new URLSearchParams({ user_id: `eq.${user.id}`, token: `eq.${pushToken}` });
    await fetch(`${SUPABASE_URL}/rest/v1/push_devices?${query}`, {
      method: "DELETE",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${accessToken}` },
      cache: "no-store"
    }).catch(() => undefined);
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("creativeops_google_session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  response.cookies.set("creativeops_push_token", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  clearSupabaseSessionCookies(response);
  return response;
}
