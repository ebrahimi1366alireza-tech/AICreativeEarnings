import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/202612130004_enforce_owner_bound_deliverable_ledger.sql");

test("human review insert and update require the referenced job to belong to the same owner", () => {
  assert.match(migration, /Owners create own deliverable reviews[\s\S]*?for insert to authenticated[\s\S]*?j\.id = assistant_deliverable_reviews\.job_id[\s\S]*?j\.owner_id = assistant_deliverable_reviews\.owner_id/i);
  assert.match(migration, /Owners update own deliverable reviews[\s\S]*?for update to authenticated[\s\S]*?using[\s\S]*?j\.owner_id = assistant_deliverable_reviews\.owner_id[\s\S]*?with check[\s\S]*?j\.owner_id = assistant_deliverable_reviews\.owner_id/i);
});

test("manual delivery requires both same-owner job ownership and exact approved artifact review", () => {
  assert.match(migration, /Owners confirm only approved artifacts[\s\S]*?for insert to authenticated[\s\S]*?j\.id = assistant_manual_deliveries\.job_id[\s\S]*?j\.owner_id = assistant_manual_deliveries\.owner_id[\s\S]*?r\.artifact_sha256 = assistant_manual_deliveries\.artifact_sha256[\s\S]*?r\.decision = 'approved_for_manual_delivery'/i);
});

test("earnings insert and update require delivery and job to share the ledger owner", () => {
  assert.match(migration, /Owners add earnings for own deliveries[\s\S]*?for insert to authenticated[\s\S]*?join public\.assistant_jobs j on j\.id = d\.job_id[\s\S]*?d\.owner_id = assistant_earnings_ledger\.owner_id[\s\S]*?j\.owner_id = assistant_earnings_ledger\.owner_id/i);
  assert.match(migration, /Owners update own earnings ledger[\s\S]*?for update to authenticated[\s\S]*?using[\s\S]*?j\.owner_id = assistant_earnings_ledger\.owner_id[\s\S]*?with check[\s\S]*?verification_status = 'user_attested_only'[\s\S]*?j\.owner_id = assistant_earnings_ledger\.owner_id/i);
});
