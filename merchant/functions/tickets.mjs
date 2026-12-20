export const config = { path: "/api/tickets" };

const ticketService = "https://saathi-operations.netlify.app/api/tickets?role=merchant";
const privateResponse = { "Cache-Control": "private, no-store" };
const maxBodyBytes = 16384;

function errorResponse(status, error, extraHeaders = {}) {
  return Response.json({ error }, { status, headers: { ...privateResponse, ...extraHeaders } });
}

export default async function merchantTickets(request) {
  const { method } = request;
  if (!["GET", "POST", "PATCH"].includes(method)) {
    return errorResponse(405, "Unsupported method.", { Allow: "GET, POST, PATCH" });
  }
  const role = new URL(request.url).searchParams.get("role");
  if (role !== null && role !== "merchant") return errorResponse(403, "Open the Operations portal for support access.");
  const owner = request.headers.get("X-Saathi-Merchant");
  if (!owner) return errorResponse(401, "Merchant demo session required.");

  const headers = { Accept: "application/json", "X-Saathi-Merchant": owner };
  let body;
  if (method !== "GET") {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) {
      return errorResponse(415, "Send a JSON request.");
    }
    if (Number(request.headers.get("Content-Length")) > maxBodyBytes) return errorResponse(413, "Ticket request is too large.");
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > maxBodyBytes) return errorResponse(413, "Ticket request is too large.");
    let data;
    try { data = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { return errorResponse(400, "Invalid JSON."); }
    if (!data || typeof data !== "object" || Array.isArray(data)) return errorResponse(400, "Send an object.");
    if (data.role !== undefined && data.role !== "merchant") return errorResponse(403, "Only merchant ticket actions are available.");
    body = JSON.stringify({ ...data, role: "merchant" });
    headers["Content-Type"] = "application/json";
  }

  try {
    const upstream = await fetch(ticketService, {
      method, headers, body, credentials: "omit", redirect: "error", cache: "no-store",
      signal: AbortSignal.timeout(11000),
    });
    const retryAfter = upstream.headers.get("Retry-After");
    const responseHeaders = retryAfter ? { "Retry-After": retryAfter } : {};
    if (!/^application\/json(?:\s*;|$)/i.test(upstream.headers.get("Content-Type") || "")) {
      return errorResponse(upstream.ok ? 502 : upstream.status, "The shared ticket service is unavailable.", responseHeaders);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { ...privateResponse, ...responseHeaders, "Content-Type": "application/json; charset=utf-8" },
    });
  } catch {
    return errorResponse(503, "The shared ticket service is unavailable. Please try again.");
  }
}
