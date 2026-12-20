import { getStore } from "@netlify/blobs";
import { authorized, syncOrder, processCustomer, requestQueue, changeRequest, merchantOrder, updateOrderEvent } from "../../lib/customer-commerce.mjs";
export const config = { path: "/api/customer-records", rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ["ip","domain"] } };
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export default async function customerRecords(request) {
  const url = new URL(request.url);
  const admin = url.searchParams.get("sync") === "1";
  if (admin && !authorized(request.headers.get("authorization"), process.env.SAATHI_COMMERCE_SYNC_TOKEN)) return json({ error: "unauthorized" }, 401);
  if (!admin && request.headers.get("origin") !== url.origin) return json({ error: "origin" }, 403);
  try {
    const store = getStore({ name: "saathi-customer-service-v1", consistency: "strong" });
    if (admin && request.method === "GET") return json(url.searchParams.has("order") ?
      await merchantOrder(store,url.searchParams.get("order")) : await requestQueue(store, url.searchParams.get("cursor")));
    if (!(admin ? ["PUT","PATCH"] : ["POST"]).includes(request.method)) return json({ error: "method" }, 405);
    if (!/^application\/json\b/i.test(request.headers.get("content-type") || "")) return json({ error: "format" }, 415);
    if (Number(request.headers.get("content-length")) > 8000) return json({ error: "length" }, 413);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 8000) return json({ error: "length" }, 413);
    let body;
    try { body = JSON.parse(raw); } catch {}
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_request" }, 400);
    if (admin && request.method === "PUT") {
      const order = await syncOrder(store, body);
      return json({ orderId: order.orderId, updatedAt: order.updatedAt,
        receiptUrl: url.origin + "/dist/index.html?preview#/customer?access=" + encodeURIComponent(body.access) });
    }
    if (admin) return json(["payment","delivery"].includes(body.type) ? await updateOrderEvent(store,body) : await changeRequest(store, body));
    return json(await processCustomer(store, body, request.headers.get("X-Saathi-Customer")));
  } catch (e) {
    return json({ error: e.status >= 400 && e.status < 500 ? e.message : "service_unavailable" }, e.status >= 400 && e.status < 500 ? e.status : 503);
  }
}
