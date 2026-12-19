const { createHash, createHmac, randomBytes, timingSafeEqual } = require("node:crypto");

const cookieName = "saathi_operations";
const localKey = randomBytes(32);
const sessionKey = () => {
  const configured = process.env.SAATHI_SESSION_SECRET;
  if (configured && Buffer.byteLength(configured) >= 32) return configured;
  return (process.env.VERCEL || process.env.SAATHI_NETLIFY) ? null : localKey;
};
const equal = (left, right) => {
  const hash = value => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(left), hash(right));
};
const signature = (data, key) => createHmac("sha256", key).update(data).digest("base64url");

function readSession(req) {
  const key = sessionKey();
  const token = (req.headers.cookie || "").split(/;\s*/)
    .find(cookie => cookie.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  if (!key || !token) return null;
  const [data, mac, extra] = token.split(".");
  if (!data || !mac || extra !== undefined || !equal(signature(data, key), mac)) return null;
  try {
    const { role, expires } = JSON.parse(Buffer.from(data, "base64url").toString());
    if (expires > Date.now() && (role === "operator" || role === "demo")) return role;
  } catch { /* An invalid cookie has no session. */ }
  return null;
}

function sessionCookie(role) {
  const maxAge = role === "operator" ? 8 * 60 * 60 : role === "demo" ? 60 * 60 : 0;
  const data = role ? Buffer.from(JSON.stringify({ role, expires: Date.now() + maxAge * 1000 })).toString("base64url") : "";
  const token = role ? data + "." + signature(data, sessionKey()) : "";
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${(process.env.VERCEL || process.env.SAATHI_NETLIFY) ? "; Secure" : ""}`;
}

function matchesOperator(email, password) {
  const expected = process.env.SAATHI_OPERATOR_PASSWORD;
  if (!expected || expected.length < 16 || typeof email !== "string" || typeof password !== "string") return false;
  const validPassword = equal(password, expected);
  return validPassword && email.trim().toLowerCase() === (process.env.SAATHI_OPERATOR_EMAIL || "ops@demo").trim().toLowerCase();
}

module.exports = { readSession, sessionCookie, sessionKey, matchesOperator };
