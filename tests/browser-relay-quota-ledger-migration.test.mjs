import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/migrations/20270102000100_browser_relay_durable_quota_ledger.sql", import.meta.url), "utf8");

test("quota ledger is client-inaccessible and has no secret-bearing columns", () => {
  assert.match(sql, /create schema if not exists private/i);
  assert.match(sql, /revoke all on schema private from public, anon, authenticated/i);
  assert.match(sql, /grant usage on schema private to service_role/i);
  assert.match(sql, /alter table public\.browser_relay_nodes enable row level security/i);
  assert.match(sql, /alter table public\.browser_relay_quota_reservations enable row level security/i);
  assert.match(sql, /revoke all on table public\.browser_relay_nodes from public, anon, authenticated/i);
  assert.match(sql, /revoke all on table public\.browser_relay_quota_reservations from public, anon, authenticated/i);
  assert.match(sql, /browser_relay_nodes/i);
  assert.match(sql, /browser_relay_quota_reservations/i);
  assert.doesNotMatch(sql, /cookie|session_secret|hmac_secret|api_key|password/i);
});

test("quota reservations are atomic, idempotent, and serialized", () => {
  assert.match(sql, /for update/i);
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.match(sql, /reservation_key text not null unique/i);
  assert.match(sql, /reservation_key_conflict/i);
  assert.match(sql, /quota_exhausted/i);
  assert.match(sql, /remainingAfterReservation/i);
});

test("unknown, paid, stale, undersized, or unapproved nodes fail closed", () => {
  for (const fragment of [
    "paid boolean not null default false check (paid = false)",
    "free_tier_verified is not true",
    "provider_terms_verified is not true",
    "browser_relay_permitted is not true",
    "health_observed_at < pg_catalog.now() - interval '5 minutes'",
    "quota_observed_at < pg_catalog.now() - interval '15 minutes'",
    "v_node.vcpu < 2",
    "v_node.memory_gib < 8",
    "v_node.disk_gib < 15",
    "encrypted_session_restore_verified is not true",
    "quota_reset_unconfirmed"
  ]) assert.ok(sql.includes(fragment), "missing fail-closed guard: " + fragment);
});

test("only service_role can execute the public RPC wrappers", () => {
  assert.match(sql, /security invoker/i);
  assert.match(sql, /revoke all on function public\.reserve_browser_relay_quota\(text,text,numeric,text\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.reserve_browser_relay_quota\(text,text,numeric,text\) to service_role/i);
  assert.match(sql, /revoke all on function public\.finish_browser_relay_quota_reservation\(uuid,text\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.finish_browser_relay_quota_reservation\(uuid,text\) to service_role/i);
  assert.doesNotMatch(sql, /security definer/i);
});

test("ambiguous browser execution remains quota-consuming", () => {
  assert.match(sql, /status in \('reserved','ambiguous'\)/i);
  assert.match(sql, /r\.status = 'consumed' and r\.finished_at > v_node\.quota_observed_at/i);
  assert.match(sql, /ambiguous execution remains quota-consuming/i);
});
