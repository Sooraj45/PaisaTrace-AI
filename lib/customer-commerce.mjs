import { createHash, timingSafeEqual } from "node:crypto";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ref = /^[\w.-]{1,64}$/;
const clean = (value, max) => typeof value === "string" && value.trim().length <= max ? value.trim() : "";
const digest = text => createHash("sha256").update(text).digest("hex");
function fail(status, code) { throw Object.assign(new Error(code), { status }); }
export function authorized(header, secret) {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  return timingSafeEqual(Buffer.from(digest(header.slice(7))), Buffer.from(digest(secret)));
}
const paid = ["pending", "paid", "failed", "refunded", "partially_paid"];
const delivery = ["processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"];
const caseStates = ["received", "checking", "resolved"];
const iso = value => typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value));
const amount = value => Number.isSafeInteger(value) && value >= 0 && value <= 1e12;

async function update(store, key, apply) {
  for (let i = 0; i < 4; i++) {
    const before = await store.getWithMetadata(key, { type: "json" });
    const after = apply(before?.data);
    if (after === before?.data) return after;
    const options = before ? { onlyIfMatch: before.etag } : { onlyIfNew: true };
    if ((await store.setJSON(key, after, options)).modified) return after;
  }
  fail(409, "retry");
}
export async function syncOrder(store, input) {
  if (!uuid.test(input.access || "") || !ref.test(input.orderId || "") || !iso(input.updatedAt) ||
      !paid.includes(input.paymentStatus) || !delivery.includes(input.deliveryStatus) ||
      !amount(input.totalPaise) || !amount(input.receivedPaise) || (input.expectedDelivery && !iso(input.expectedDelivery))) fail(400, "invalid_order");
  const order = {
    orderId: input.orderId, totalPaise: input.totalPaise, receivedPaise: input.receivedPaise,
    paymentStatus: input.paymentStatus, deliveryStatus: input.deliveryStatus,
    carrier: clean(input.carrier, 70), trackingId: clean(input.trackingId, 80),
    expectedDelivery: input.expectedDelivery ? new Date(input.expectedDelivery).toISOString() : "",
    updatedAt: new Date(input.updatedAt).toISOString(),
  };
  const owner = digest(input.access);
  const key = "orders/" + order.orderId.toLowerCase();
  // A receipt binding alone never grants access unless the order agrees.
  // Both writes can be retried after a partial failure.
  await update(store, "receipts/" + owner, before => {
    if (before && before.key !== key) fail(409, "receipt_in_use");
    return before || { key };
  });
  const saved = await update(store, key, before => {
    if (before && before.owner !== owner) fail(409, "order_exists");
    if (before && before.order.updatedAt >= order.updatedAt) {
      if (before.order.updatedAt === order.updatedAt && JSON.stringify(before.order) !== JSON.stringify(order)) fail(409, "version_conflict");
      return before;
    }
    return { owner, order };
  });
  return saved.order;
}

export async function processCustomer(store, input, access) {
  if (!uuid.test(access || "") || !["guest", "receipt"].includes(input.scope)) fail(400, "invalid_session");
  const scope = input.scope + "-" + digest(access);
  const prefix = "requests/" + scope + "/";
  const receipt = input.scope === "receipt" ? await store.get("receipts/" + digest(access), { type:"json" }) : null;
  const entry = receipt ? await store.get(receipt.key, { type:"json" }) : null;
  const order = entry && entry.owner === digest(access) ? entry.order : null;
  if (input.scope === "receipt" && !order) fail(404, "no_receipt");
  const reference = clean(input.reference, 80);
  if (["order","payment","delivery"].includes(input.action)) {
    if (!order || (reference && reference.toLowerCase() !== order.orderId.toLowerCase())) return { result: "receipt_needed" };
    return { result: "order", order };
  }
  if (input.action === "case_status") {
    if (!/^REQ-[0-9a-f-]{36}$/i.test(reference)) return { result: "need_case_id" };
    const record = await store.get(prefix + reference, { type: "json" });
    return record ? { result: "case", record: publicCase(record) } : { result: "case_unknown" };
  }
  if (!["complaint","order_request"].includes(input.action) || !uuid.test(input.requestId || "") || !clean(input.message, 1200)) fail(400, "invalid_request");
  const id = "REQ-" + input.requestId;
  const created = await update(store, prefix + id, previous => {
    if (previous && (previous.kind !== input.action || previous.message !== input.message.trim())) fail(409, "request_conflict");
    return previous || { id, kind: input.action, message: input.message.trim(), orderId: order?.orderId || "",
      status: "received", createdAt: new Date().toISOString() };
  });
  return { result: "created", record: publicCase(created) };
}
const publicCase = ({ id, kind, status, orderId }) => ({ id, kind, status, orderId });
export async function requestQueue(store, cursor) {
  const { blobs } = await store.list({ prefix: "requests/" });
  const keys = blobs.map(b => b.key).filter(k => !cursor || k > cursor).sort();
  const batch = keys.slice(0, 40);
  const requests = await Promise.all(batch.map(async key => ({ key, ...await store.get(key, { type: "json" }) })));
  return { requests, cursor: keys.length > batch.length ? batch.at(-1) : null };
}
export async function merchantOrder(store, orderId) {
  if (!ref.test(orderId)) fail(400, "invalid_order");
  const saved = await store.get("orders/" + orderId.toLowerCase(), { type:"json" });
  if (!saved) fail(404, "order_unknown");
  return saved.order;
}
export async function updateOrderEvent(store, input) {
  if (!ref.test(input.orderId || "") || !iso(input.updatedAt)) fail(400, "invalid_order");
  const payment = input.type === "payment";
  if (payment ? (!paid.includes(input.paymentStatus) || !amount(input.receivedPaise)) :
      (input.type !== "delivery" || !delivery.includes(input.deliveryStatus) || (input.expectedDelivery && !iso(input.expectedDelivery)))) fail(400,"invalid_event");
  const stamp = new Date(input.updatedAt).toISOString();
  const result = await update(store,"orders/"+input.orderId.toLowerCase(),before=>{
    if (!before) fail(404,"order_unknown");
    const clock = payment ? "paymentUpdatedAt" : "deliveryUpdatedAt";
    const previous = before[clock] || before.snapshotAt || before.order.updatedAt;
    if (stamp < previous) return before;
    const fields = payment ? {paymentStatus:input.paymentStatus,receivedPaise:input.receivedPaise} : {
      deliveryStatus:input.deliveryStatus,
      ...(input.carrier !== undefined && { carrier:clean(input.carrier,70) }),
      ...(input.trackingId !== undefined && { trackingId:clean(input.trackingId,80) }),
      ...(input.expectedDelivery !== undefined && { expectedDelivery:input.expectedDelivery ? new Date(input.expectedDelivery).toISOString() : "" }),
    };
    if (stamp === previous) {
      if (Object.entries(fields).some(([k,v])=>before.order[k] !== v)) fail(409,"version_conflict");
      return before;
    }
    return {...before, snapshotAt:before.snapshotAt || before.order.updatedAt, [clock]:stamp,
      order:{...before.order,...fields,updatedAt:stamp > before.order.updatedAt ? stamp : before.order.updatedAt}};
  });
  return result.order;
}
export async function changeRequest(store, input) {
  if (!/^requests\/(?:guest|receipt)-[a-f0-9]{64}\/REQ-[0-9a-f-]{36}$/i.test(input.key || "") || !caseStates.includes(input.status)) fail(400, "invalid_request");
  return publicCase(await update(store, input.key, prev => {
    if (!prev) fail(404, "case_unknown");
    return prev.status === input.status ? prev : { ...prev, status: input.status, updatedAt: new Date().toISOString() };
  }));
}
