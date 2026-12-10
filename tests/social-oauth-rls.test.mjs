import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/202612100002_social_analytics_rls_explicit_deny_and_initplan.sql", import.meta.url),
  "utf8"
);

test("social connection policy uses a scalar auth.uid lookup", () => {
  assert.match(migration, /using \(\(select auth\.uid\(\)\) = owner_id\)/i);
});

test("social analytics daily denies direct anon and authenticated access", () => {
  assert.match(migration, /Deny direct client access to social analytics daily/i);
  assert.match(migration, /for all\s+to anon, authenticated\s+using \(false\)\s+with check \(false\)/i);
});
