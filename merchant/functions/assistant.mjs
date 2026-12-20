import { providerConfig, validateInput, planReply } from "../../lib/merchant-dialogue.mjs";
import { getStore } from "@netlify/blobs";

export const config = { path: "/api/assistant", rateLimit: { windowLimit: 16, windowSize: 60, aggregateBy: ["ip", "domain"] } };
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
async function reserveCall() {
  const store = getStore({ name:"saathi-ai-usage-v1", consistency:"strong" });
  const key = new Date().toISOString().slice(0,10);
  const limit = Number(process.env.SAATHI_AI_DAILY_LIMIT || 500);
  if (!Number.isSafeInteger(limit) || limit < 1) return false;
  for (let i=0;i<5;i++) {
    const before = await store.getWithMetadata(key,{type:"json"});
    const used = before?.data?.calls || 0;
    if (used >= limit) return false;
    if ((await store.setJSON(key,{calls:used+1},before ? {onlyIfMatch:before.etag} : {onlyIfNew:true})).modified) return true;
  }
  return false;
}
export default async function assistant(request) {
  const provider = providerConfig();
  if (request.method === "GET") return json({ configured: !!provider, provider: provider?.name || null });
  if (request.method !== "POST") return json({ error: "method" }, 405);
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "origin" }, 403);
  if (!/^application\/json\b/i.test(request.headers.get("content-type") || "")) return json({ error: "format" }, 415);
  if (Number(request.headers.get("content-length")) > 32000) return json({ error: "length" }, 413);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 32000) return json({ error: "length" }, 413);
  let input;
  try { input = validateInput(JSON.parse(raw)); } catch {}
  if (!input) return json({ error: "invalid_request" }, 400);
  if (!provider) return json({ error: "unconfigured" }, 503);
  try {
    if (!await reserveCall()) return json({error:"limit"},429);
    return json({ ...await planReply(input, provider), provider: provider.name });
  }
  catch (error) { return json({ error: ["limit","credentials"].includes(error.message) ? error.message : "provider" }, error.status || 503); }
}
