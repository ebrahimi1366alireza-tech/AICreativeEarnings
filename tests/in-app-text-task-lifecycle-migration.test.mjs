import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migrationPath = "supabase/migrations/20261216203713_in_app_text_task_lifecycle.sql";

test("restored production text-task lifecycle migration preserves its recorded schema and owner policy", () => {
  const sql = readFileSync(migrationPath, "utf8");
  assert.match(sql, /production_orders_content_type_check/);
  assert.match(sql, /add column if not exists production_order_id uuid/i);
  assert.match(sql, /assistant_jobs_production_order_fk/);
  assert.match(sql, /assistant_jobs_in_app_text_order_id_check/);
  assert.match(sql, /assistant_jobs_owner_production_order_uq/);
  assert.match(sql, /Owners create in-app text tasks/);
  assert.match(sql, /\(select auth\.uid\(\)\) = owner_id/);
  assert.match(sql, /payload ->> 'mode' = 'in_app_text'/);
  assert.match(sql, /result -> 'execution' ->> 'outputKind' = 'text_draft'/);
  assert.match(sql, /assistant_deliverable_reviews_quality_review_check/);
});
