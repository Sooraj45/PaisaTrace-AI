const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { readIdentity, sessionCookie, sessionKey, signInIdentity } = require("../lib/operations-session");

const dashboard = process.env.LAMBDA_TASK_ROOT && !process.env.VERCEL ? resolve(process.env.LAMBDA_TASK_ROOT, "dist/index.html") : resolve(__dirname, "../dist/index.html");

async function readJSON(req) {
  if (req.body !== undefined && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  if (req.body !== undefined) return JSON.parse(req.body.toString());
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > 4096) throw new Error("Request too large");
  }
  return JSON.parse(body);
}

function attr(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

module.exports = async function operations(req, res) {
  const reply = (status, error, details = {}) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(error ? { error } : { ok: true, ...details }));
  };
  if ((process.env.VERCEL || process.env.SAATHI_NETLIFY) && process.env.SAATHI_APP !== "ops") return reply(404, "Open the separate Operations portal.");

  if (req.method === "GET" || req.method === "HEAD") {
    const identity = readIdentity(req);
    if (!identity) {
      res.writeHead(302, { Location: "/saathi-login.html", "Cache-Control": "no-store" });
      return res.end();
    }
    try {
      const html = await readFile(dashboard, "utf8");
      const { role, actor, login, access } = identity;
      const mode = (process.env.VERCEL || process.env.SAATHI_NETLIFY) && role === "operator" ? "live-operator" : role;
      const meta = Object.entries({ session: mode, actor, login, access })
        .map(([name, value]) => `<meta name="saathi-operations-${name}" content="${attr(value)}">`).join("");
      const page = html.replace("<head>", () => `<head><link rel="icon" type="image/png" href="/saathi-icon.png">${meta}`);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" });
      return res.end(req.method === "HEAD" ? undefined : page);
    } catch {
      return reply(503, "The Operations dashboard is unavailable.");
    }
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, HEAD, POST");
    return reply(405, "Unsupported method.");
  }
  const scheme = (process.env.VERCEL || process.env.SAATHI_NETLIFY) ? "https" : "http";
  if (req.headers.origin !== `${scheme}://${req.headers.host}`) return reply(403, "Open the login page on this site.");
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")) return reply(415, "Send JSON.");
  if (Number(req.headers["content-length"]) > 4096) return reply(413, "Request too large.");
  let body;
  try { body = await readJSON(req); }
  catch { return reply(400, "Invalid sign-in request."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply(400, "Invalid sign-in request.");

  if (body.logout === true) {
    res.setHeader("Set-Cookie", sessionCookie(null));
    return reply(200);
  }
  if (!sessionKey()) return reply(503, "Operator sessions are unavailable.");
  const identity = signInIdentity(body);
  if (!identity) return reply(401, "Check your login ID and password.");
  res.setHeader("Set-Cookie", sessionCookie(identity.role, identity.login));
  return reply(200, null, { access: identity.access });
};
