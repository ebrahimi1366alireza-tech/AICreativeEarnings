const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function resolveMediaOrder({ ownerId, orderId, findOwnedOrder, createOrder } = {}) {
  if (!ownerId || typeof findOwnedOrder !== "function" || typeof createOrder !== "function") {
    return { ok: false, reason: "media_order_resolver_invalid" };
  }

  if (orderId !== undefined && orderId !== null && String(orderId).trim() !== "") {
    if (typeof orderId !== "string" || !UUID.test(orderId)) {
      return { ok: false, reason: "production_order_id_invalid" };
    }
    const lookup = await findOwnedOrder({ orderId, ownerId });
    if (lookup?.error) return { ok: false, reason: "production_order_lookup_failed" };
    if (!lookup?.data?.id) return { ok: false, reason: "production_order_not_owned_or_missing" };
    return { ok: true, orderId: lookup.data.id, created: false };
  }

  const created = await createOrder({ ownerId });
  if (created?.error || !created?.data?.id) {
    return { ok: false, reason: "production_order_create_failed" };
  }
  return { ok: true, orderId: created.data.id, created: true };
}
