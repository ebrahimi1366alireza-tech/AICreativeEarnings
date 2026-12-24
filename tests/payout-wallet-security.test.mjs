import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../app/api/payout-wallet/route.ts");
const component = read("../app/components/account-connections.tsx");
const createMigration = read("../supabase/migrations/20261224001608_owner_scoped_payout_wallet.sql");
const whitespaceMigration = read("../supabase/migrations/20261224001634_fix_payout_wallet_address_whitespace_check.sql");
const verificationMigration = read("../supabase/migrations/20261224001704_lock_payout_wallet_unverified_state.sql");

test("payout wallet API requires the signed-in account and scopes every operation to its owner", () => {
  assert.match(route, /getSupabaseUser\(token\)/);
  assert.match(route, /status: 401/);
  assert.match(route, /owner_id: `eq\.\$\{auth\.user\.id\}`/);
  assert.match(route, /owner_id: auth\.user\.id/);
  assert.match(route, /export async function DELETE/);
});

test("payout wallet API rejects recovery phrases and malformed public wallet metadata", () => {
  assert.match(route, /MNEMONIC_LIKE/);
  assert.match(route, /PRIVATE_KEY_LIKE/);
  assert.match(route, /\/\\s\//);
  assert.match(route, /ASSET\.test\(asset\)/);
  assert.match(route, /NETWORK\.test\(network\)/);
  assert.doesNotMatch(route, /privateKey|seedPhrase|mnemonicWords/i);
});

test("payout wallet database is owner-only and cannot be self-marked verified", () => {
  assert.match(createMigration, /enable row level security/i);
  assert.match(createMigration, /owner_id = auth\.uid\(\)/i);
  assert.match(createMigration, /revoke all on public\.payout_wallets from anon/i);
  assert.match(whitespaceMigration, /address !~ '\\s'/);
  assert.match(verificationMigration, /check \(address_verified = false\)/i);
  assert.match(verificationMigration, /revoke insert, update on public\.payout_wallets from authenticated/i);
  assert.match(verificationMigration, /grant insert \(owner_id, asset_symbol, network, address, updated_at\)/i);
  assert.match(verificationMigration, /grant update \(asset_symbol, network, address, updated_at\)/i);
  assert.match(read("../supabase/migrations/20261224001834_allow_owner_key_upsert_payout_wallet.sql"), /grant update \(owner_id, asset_symbol, network, address, updated_at\)/i);
});

test("wallet UI syncs the preferred address to the signed-in account and labels ownership unverified", () => {
  assert.match(component, /fetch\("\/api\/payout-wallet", \{ cache: "no-store" \}\)/);
  assert.match(component, /method: "PUT"/);
  assert.match(component, /method: "DELETE"/);
  assert.match(component, /مالکیت کیف پول تأیید نشده است/);
  assert.match(component, /ذخیره امن در حساب/);
  assert.match(component, /cleanAddress\.length < 20/);
  assert.match(component, /\[a-f0-9\]\{64,128\}/);
  assert.match(component, /ذخیره در این دستگاه/);
});

test("changed wallet UI and regression files resolve to focused tests before broad catch-alls", () => {
  const mapping = JSON.parse(read("../test-map.json"));
  const componentRule = mapping.rules.find(rule => new RegExp(rule.pattern).test("app/components/account-connections.tsx"));
  const testRule = mapping.rules.find(rule => new RegExp(rule.pattern).test("tests/payout-wallet-security.test.mjs"));
  assert.deepEqual(componentRule?.tests, ["tests/auth-password-recovery.test.mjs", "tests/payout-wallet-security.test.mjs", "e2e/app-smoke.spec.ts"]);
  assert.deepEqual(testRule?.tests, ["tests/payout-wallet-security.test.mjs"]);
});
