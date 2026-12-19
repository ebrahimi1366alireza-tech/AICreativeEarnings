import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const recovered = [
  "20261123103328_create_ai_creative_earnings_core.sql",
  "20261123103335_tighten_function_permissions_and_index_foreign_key.sql",
  "20261123125232_add_user_workspace_sync.sql",
  "20261125090327_verification_handoffs.sql",
  "20261125183432_optimize_verification_handoffs_policies_and_indexes.sql",
  "20261125183857_private_portfolio_storage.sql",
  "20261125224103_creative_daily_usage_20261126.sql",
  "20261125224157_deny_client_usage_table_access.sql",
  "20261128124449_assistant_durable_background_queue.sql",
  "20261128124532_schedule_assistant_queue_worker.sql",
  "20261128124721_limit_assistant_job_payload_size.sql",
  "20261129010801_allow_legacy_successful_jobs_consent.sql",
  "20261204011211_social_oauth_storage.sql",
  "20261204192928_social_connections_safe_metadata_rpc.sql",
  "20261204193355_social_connections_metadata_invoker.sql",
  "20261206041549_create_social_analytics_daily.sql",
  "20261209032550_push_notification_devices.sql"
];

test("all unmatched production migration statements are preserved in a non-executable recovery archive", () => {
  assert.equal(recovered.length, 17);
  for (const name of recovered) {
    const sql = readFileSync(`supabase/migration-recovery/${name}`, "utf8");
    assert.ok(sql.trim().length > 80, name + " should contain recovered SQL");
    assert.match(sql, /\b(?:create|alter|drop|grant|revoke|select|do)\b/i, name + " should contain SQL");
  }
});

test("the worker scheduling archive redacts the public key literal and is clearly non-executable", () => {
  const sql = readFileSync("supabase/migration-recovery/20261128124532_schedule_assistant_queue_worker.sql", "utf8");
  assert.match(sql, /REDACTED_PUBLISHABLE_KEY/);
  assert.doesNotMatch(sql, /sb_publishable_[A-Za-z0-9_-]+/);
  assert.match(sql, /ARCHIVAL COPY ONLY/);
});
