import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261213000000_assistant_worker_24h_cadence.sql", import.meta.url), "utf8");

test("assistant worker cron schedule covers every hour, including midnight and noon", () => {
  assert.match(migration, /schedule\s*:=\s*'\*\/15 \* \* \* \*'/);
  assert.doesNotMatch(migration, /schedule\s*:=\s*'\*\/15 [0-9,-]+ \* \* \*'/);
});
