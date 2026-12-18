import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hourlyMigration = readFileSync(new URL("../supabase/migrations/20261207064333_assistant_worker_hourly_armenian_daytime.sql", import.meta.url), "utf8");
const quarterHourMigration = readFileSync(new URL("../supabase/migrations/20261208192139_assistant_worker_quarter_hour_cadence.sql", import.meta.url), "utf8");
const fullDayMigration = readFileSync(new URL("../supabase/migrations/20261213000000_assistant_worker_24h_cadence.sql", import.meta.url), "utf8");

test("restored hourly worker migration matches the production schedule and request headers", () => {
  assert.match(hourlyMigration, /schedule\s*:=\s*'0 4-15 \* \* \*'/);
  assert.match(hourlyMigration, /'apikey', 'sb_publishable_/);
  assert.match(hourlyMigration, /'Authorization', 'Bearer sb_publishable_/);
  assert.match(hourlyMigration, /x-assistant-worker-secret/);
});

test("restored quarter-hour migration preserves the later schedule and removes the redundant publishable-key headers", () => {
  assert.match(quarterHourMigration, /schedule\s*:=\s*'\*\/15 4-15 \* \* \*'/);
  assert.doesNotMatch(quarterHourMigration, /'apikey'|'Authorization'/);
  assert.match(quarterHourMigration, /x-assistant-worker-secret/);
});

test("assistant worker cron schedule covers every hour, including midnight and noon", () => {
  assert.match(fullDayMigration, /schedule\s*:=\s*'\*\/15 \* \* \* \*'/);
  assert.doesNotMatch(fullDayMigration, /schedule\s*:=\s*'\*\/15 [0-9,-]+ \* \* \*'/);
});
