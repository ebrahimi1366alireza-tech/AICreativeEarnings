import { cookies } from "next/headers";
import { getSupabaseUser } from "@/lib/supabase-auth";
import JobIntelligenceWorkspace from "../components/job-intelligence-workspace";
import CloudWorkspaceSync from "../components/cloud-workspace-sync";

export const dynamic = "force-dynamic";

export default async function JobIntelligencePage() {
  const jar = await cookies();
  const accessToken = jar.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(accessToken);
  const ownerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();

  if (!user || !ownerEmail || user.email.toLowerCase() !== ownerEmail) {
    return (
      <main className="app-shell" dir="rtl">
        <section className="panel">
          <span className="eyebrow">PRIVATE MODULE</span>
          <h1>بخش خصوصی کاریابی</h1>
          <p>این بخش فقط برای حساب مالک فعال است. ابتدا وارد حساب مالک شو؛ اگر مالک هنوز در تنظیمات سرور تعریف نشده باشد، دسترسی بسته می‌ماند.</p>
          <a className="primary-button" href="/">بازگشت به داشبورد</a>
        </section>
      </main>
    );
  }

  return (
    <>
      <CloudWorkspaceSync />
      <JobIntelligenceWorkspace />
    </>
  );
}
