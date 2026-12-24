import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("post-cleanup migration restores only the sandbox Didit schema and RPCs", () => {
  const migration = read("supabase/migrations/20261224002004_restore_didit_sandbox_schema_after_cleanup.sql");
  assert.match(migration, /add column if not exists didit_session_id uuid/);
  assert.match(migration, /add column if not exists didit_workflow_id uuid/);
  assert.match(migration, /create table if not exists public\.didit_webhook_events/);
  assert.match(migration, /create or replace function public\.create_didit_sandbox_handoff/);
  assert.match(migration, /create or replace function public\.process_didit_sandbox_webhook/);
  assert.match(migration, /Only sandbox events are accepted/);
  assert.match(migration, /revoke all on function public\.process_didit_sandbox_webhook/);
});
