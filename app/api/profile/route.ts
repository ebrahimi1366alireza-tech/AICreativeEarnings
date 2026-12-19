import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { separateCreativeWorkProfile } from "@/lib/creative-work-profile.mjs";

export const runtime = "nodejs";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const COOKIE = "creativeops_supabase_access";

const fields = ["fullName", "phone", "location", "profession", "experienceYears", "languages", "bio"] as const;
type Profile = Record<(typeof fields)[number], string>;

function cleanProfile(value: unknown): Profile | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const limits: Record<string, number> = {
    fullName: 120, phone: 40, location: 120, profession: 120,
    experienceYears: 3, languages: 160, bio: 1200
  };
  const output = {} as Profile;
  for (const field of fields) {
    const raw = input[field];
    if (raw !== undefined && typeof raw !== "string") return null;
    const text = typeof raw === "string" ? raw.trim() : "";
    if (text.length > limits[field]) return null;
    output[field] = text;
  }
  if (output.experienceYears && !/^\d{1,3}$/.test(output.experienceYears)) return null;
  return output;
}

async function currentUser(request: NextRequest) {
  const access = request.cookies.get(COOKIE)?.value;
  if (!access || !URL || !KEY) return null;
  const user = await getSupabaseUser(access);
  return user ? { user, access } : null;
}

export async function GET(request: NextRequest) {
  const auth = await currentUser(request);
  if (!auth) return NextResponse.json({ error: "برای مشاهده پروفایل ابتدا وارد حساب شو." }, { status: 401 });
  const response = await fetch(`${URL}/auth/v1/user`, {
    headers: { apikey: KEY!, Authorization: `Bearer ${auth.access}` }, cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "خواندن پروفایل انجام نشد." }, { status: 502 });
  const data = await response.json();
  const ownerEmail = process.env.WINDSOR_OWNER_EMAIL?.trim().toLowerCase();
  const isOwner = Boolean(ownerEmail && auth.user.email.toLowerCase() === ownerEmail);
  const storedProfile = cleanProfile(data?.user_metadata?.creativeops_profile) || cleanProfile({});
  const profile = isOwner ? separateCreativeWorkProfile(storedProfile) : storedProfile;
  let ownerProfileDefaults: Profile | null = null;
  let ownerEnglishHeadline = "";
  let ownerEnglishSummary = "";
  if (isOwner) {
    try {
      const defaults = JSON.parse(process.env.CREATIVEOPS_OWNER_PROFILE_DEFAULT_JSON || "{}");
      const suppliedProfile = cleanProfile(defaults?.profile);
      if (suppliedProfile) {
        // The CreativeOps work profile is deliberately separate from the owner's
        // real-world chef/job-search profile. Never copy culinary role text into it.
        ownerProfileDefaults = {
          ...suppliedProfile,
          profession: "AI-assisted Digital Content & Research",
          experienceYears: "",
          bio: "Focused on AI-assisted content creation, research, translation support, and structured digital task execution. Work samples and task outputs are reviewed before submission."
        };
        ownerEnglishHeadline = "AI-Assisted Digital Content & Research";
        ownerEnglishSummary = "Focused on AI-assisted content creation, research, translation support, and structured digital task execution. Experience, qualifications, and platform-specific capabilities are stated only when verified.";
      }
    } catch {
      ownerProfileDefaults = null;
    }
  }
  const ownerProfileEnabled = Boolean(isOwner && ownerProfileDefaults);
  return NextResponse.json({
    profile,
    ownerProfileEnabled,
    ...(ownerProfileEnabled ? { ownerProfileDefaults, ownerEnglishHeadline, ownerEnglishSummary } : {})
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const auth = await currentUser(request);
  if (!auth) return NextResponse.json({ error: "برای ذخیره پروفایل ابتدا وارد حساب شو." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const profile = cleanProfile(body?.profile);
  if (!profile || !profile.fullName || !profile.profession) {
    return NextResponse.json({ error: "نام کامل و عنوان شغلی را وارد کن؛ سابقه و بقیه موارد اختیاری‌اند." }, { status: 400 });
  }
  const response = await fetch(`${URL}/auth/v1/user`, {
    method: "PUT",
    headers: { apikey: KEY!, Authorization: `Bearer ${auth.access}`, "Content-Type": "application/json" },
    body: JSON.stringify({ data: { creativeops_profile: profile } }),
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "ذخیره پروفایل انجام نشد." }, { status: 502 });
  return NextResponse.json({ saved: true, profile });
}
