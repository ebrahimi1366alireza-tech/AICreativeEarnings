import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/202612130002_assistant_deliverable_human_reviews.sql");
const route = read("../app/api/assistants/jobs/[id]/review/route.ts");
const ui = read("../app/components/assistant-pipeline.tsx");

test("deliverable review decisions are owner-scoped and limited to explicit human choices", () => {
  assert.match(migration, /create table if not exists public\\.assistant_deliverable_reviews/i);
  assert.match(migration, /references auth\\.users\\(id\\)/i);
  assert.match(migration, /references public\\.assistant_jobs\\(id\\)/i);
  assert.match(migration, /approved_for_manual_delivery/);
  assert.match(migration, /revision_requested/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /unique\\s*\\(owner_id,\\s*job_id\\)/i);
});

test("review endpoint authenticates the current owner and resolves a persisted private deliverable", () => {
  assert.match(route, /getSupabaseUser\\(accessToken\\)/);
  assert.match(route, /owner_id=eq\\.\\$\\{encodeURIComponent\\(user\\.id\\)\\}/);
  assert.match(route, /job\\.status !== "review_required"/);
  assert.match(route, /job\\.result\\?\\.ok !== true/);
  assert.match(route, /resolveOwnedDeliverable/);
  assert.match(route, /deliverable\\.artifactSha256/);
});

test("review persistence is tied to the exact artifact hash and never claims delivery or earnings", () => {
  assert.match(route, /artifact_sha256: deliverable\\.artifactSha256/);
  assert.match(route, /on_conflict=owner_id,job_id/);
  assert.match(route, /externalDeliveryPerformed: false/);
  assert.match(route, /earningsRecorded: false/);
  assert.match(route, /approved_for_manual_delivery/);
});

test("task history exposes human approval and revision controls for generated text drafts", () => {
  assert.match(ui, /reviewDeliverable\\(item\\.id,"approved_for_manual_delivery"\\)/);
  assert.match(ui, /reviewDeliverable\\(item\\.id,"revision_requested"\\)/);
  assert.match(ui, /item\\.status === "review_required"/);
  assert.match(ui, /draft\\?\\.kind === "text_draft"/);
  assert.match(ui, /تأیید فقط مجوز تحویل دستی است/);
});
