import { getStore } from "@netlify/blobs";
import { providerConfig } from "./merchant-dialogue.mjs";

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export async function reserveCall() {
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

export async function assistantRequest(request, { maxBytes, validate, run, geminiOnly = false }) {
  const provider = providerConfig();
  if (!geminiOnly && request.method === "GET") {
    return json({ configured: !!provider, provider: provider?.name || null });
  }
  if (request.method !== "POST") return json({ error: "method" }, 405);
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "origin" }, 403);
  if (!/^application\/json\b/i.test(request.headers.get("content-type") || "")) return json({ error: "format" }, 415);
  if (Number(request.headers.get("content-length")) > maxBytes) return json({ error: "length" }, 413);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > maxBytes) return json({ error: "length" }, 413);
  let input;
  try { input = validate(JSON.parse(raw)); } catch {}
  if (!input) return json({ error: "invalid_request" }, 400);
  if (!provider || (geminiOnly && provider.name !== "gemini")) return json({ error: "unconfigured" }, 503);
  try {
    if (!await reserveCall()) return json({ error: "limit" }, 429);
    const result = await run(input, provider);
    if (result instanceof Response) return result;
    return json({ ...result, provider: provider.name });
  } catch (error) {
    if (error.message === "inaudible") return json({ error: "inaudible" }, 422);
    if (error.message === "limit") return json({ error: "limit" }, 429);
    return json({ error: error.message === "credentials" ? "credentials" : "provider" }, 503);
  }
}
