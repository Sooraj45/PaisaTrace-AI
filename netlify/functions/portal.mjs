import operations from "../../api/operations.js";
import clients from "../../api/clients.js";
import tickets from "../../api/tickets.js";

const routes = new Map([
  ["/operations", operations],
  ["/api/operations", operations],
  ["/api/clients", clients],
  ["/api/tickets", tickets],
]);
export const config = { path: ["/operations", "/api/operations", "/api/clients", "/api/tickets"] };

export default async function portal(request) {
  const url = new URL(request.url);
  const handler = routes.get(url.pathname);
  if (!handler) return new Response(null, {status: 404});
  process.env.SAATHI_APP = "ops";
  process.env.SAATHI_NETLIFY = "1";
  const headers = Object.fromEntries(request.headers);
  headers.host = url.host;
  let body;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const raw = await request.text();
    if (handler === operations && Buffer.byteLength(raw) > 4096) return new Response(null, {status: 413});
    try { body = JSON.parse(raw); }
    catch { return Response.json({error: "Send valid JSON."}, {status: 400}); }
  }
  let status = 200;
  const outgoing = new Headers();
  let result;
  const res = {
    setHeader(name, value) { outgoing.set(name, value); },
    status(code) { status = code; return this; },
    writeHead(code, fields) {
      status = code;
      for (const [name, value] of Object.entries(fields)) outgoing.set(name, value);
    },
    end(data) { result = new Response(data, {status, headers:outgoing}); },
    json(data) { outgoing.set("Content-Type","application/json"); this.end(JSON.stringify(data)); },
  };
  await handler({method:request.method, url: url.href, headers, body}, res);
  return result;
}
