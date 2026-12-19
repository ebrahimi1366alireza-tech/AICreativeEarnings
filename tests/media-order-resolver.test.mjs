import test from "node:test";
import assert from "node:assert/strict";
import { resolveMediaOrder } from "../supabase/functions/assistant-jobs-worker/media-order-resolver.mjs";

const ownerId = "11111111-1111-4111-8111-111111111111";
const orderId = "22222222-2222-4222-8222-222222222222";

test("an explicitly supplied media order must exist and belong to the owner", async () => {
  let created = 0;
  const result = await resolveMediaOrder({
    ownerId, orderId,
    findOwnedOrder: async args => {
      assert.deepEqual(args, { ownerId, orderId });
      return { data: null, error: null };
    },
    createOrder: async () => { created++; return { data: { id: orderId } }; }
  });
  assert.deepEqual(result, { ok: false, reason: "production_order_not_owned_or_missing" });
  assert.equal(created, 0);
});

test("a verified owned order is reused without creating another order", async () => {
  let created = 0;
  const result = await resolveMediaOrder({
    ownerId, orderId,
    findOwnedOrder: async () => ({ data: { id: orderId }, error: null }),
    createOrder: async () => { created++; return { data: { id: orderId } }; }
  });
  assert.deepEqual(result, { ok: true, orderId, created: false });
  assert.equal(created, 0);
});

test("a new order is created only when no order ID was supplied", async () => {
  const result = await resolveMediaOrder({
    ownerId,
    findOwnedOrder: async () => { throw new Error("must not look up"); },
    createOrder: async args => {
      assert.deepEqual(args, { ownerId });
      return { data: { id: orderId }, error: null };
    }
  });
  assert.deepEqual(result, { ok: true, orderId, created: true });
});

test("malformed supplied order IDs fail closed", async () => {
  let lookups = 0, created = 0;
  const result = await resolveMediaOrder({
    ownerId, orderId: "not-a-uuid",
    findOwnedOrder: async () => { lookups++; return { data: null }; },
    createOrder: async () => { created++; return { data: { id: orderId } }; }
  });
  assert.deepEqual(result, { ok: false, reason: "production_order_id_invalid" });
  assert.equal(lookups, 0);
  assert.equal(created, 0);
});
