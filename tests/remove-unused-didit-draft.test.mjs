import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("unused Didit draft database objects are removed and original handoff policy restored", () => {
  const migration = read("supabase/migrations/20261224002003_remove_unused_didit_kyc_draft.sql");
  assert.match(migration, /drop table if exists public\.didit_webhook_events/);
  assert.match(migration, /drop column if exists provider/);
  assert.match(migration, /status in \('opened', 'notified', 'user_marked_complete'\)/);
  assert.match(migration, /grant insert \(owner_id, assistant_job_id/);
});

test("unused Didit webhook endpoint is inactive", () => {
  const handler = read("supabase/functions/didit-kyc-webhook/index.ts");
  assert.match(handler, /status: 410/);
  assert.match(handler, /Not found/);
});
