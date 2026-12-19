const { createHash, createHmac, randomBytes, timingSafeEqual } = require("node:crypto");
const team = require("../ops-team.json");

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

const operatorLogin = () => (process.env.SAATHI_OPERATOR_EMAIL || "ops@demo").trim().toLowerCase();
const demoAccounts = new Map([
  ["admin@demo", "Supervisor"],
  ...team.map(({ name }) => [name.toLowerCase() + "@demo", name]),
]);

function demoIdentity(login) {
  const actor = demoAccounts.get(login);
  return actor ? { role: "demo", access: actor === "Supervisor" ? "super-admin" : "agent", actor, login } : null;
}

function readIdentity(req) {
  const key = sessionKey();
  const token = (req.headers.cookie || "").split(/;\s*/)
    .find(cookie => cookie.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  if (!key || !token) return null;
  const [data, mac, extra] = token.split(".");
  if (!data || !mac || extra !== undefined || !equal(signature(data, key), mac)) return null;
  try {
    const { role, login, expires } = JSON.parse(Buffer.from(data, "base64url").toString());
    if (!(expires > Date.now())) return null;
    if (role === "operator" && (login === undefined || login === operatorLogin())) {
      return { role, access: "super-admin", actor: "Supervisor", login: operatorLogin() };
    }
    // Cookies issued before named demo logins represented the entire demo workspace.
    if (role === "demo") return demoIdentity(login === undefined ? "admin@demo" : login);
  } catch { /* An invalid cookie has no session. */ }
  return null;
}

function readSession(req) {
  return readIdentity(req)?.role || null;
}

function sessionCookie(role, login) {
  const maxAge = role === "operator" ? 8 * 60 * 60 : role === "demo" ? 60 * 60 : 0;
  const data = role ? Buffer.from(JSON.stringify({ role, login, expires: Date.now() + maxAge * 1000 })).toString("base64url") : "";
  const token = role ? data + "." + signature(data, sessionKey()) : "";
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${(process.env.VERCEL || process.env.SAATHI_NETLIFY) ? "; Secure" : ""}`;
}

function matchesOperator(email, password) {
  const expected = process.env.SAATHI_OPERATOR_PASSWORD;
  if (!expected || expected.length < 16 || typeof email !== "string" || typeof password !== "string") return false;
  const validPassword = equal(password, expected);
  return validPassword && email.trim().toLowerCase() === operatorLogin();
}

function signInIdentity({ email, password, isDemo }) {
  if (isDemo === true && email === undefined && password === undefined) return demoIdentity("admin@demo");
  if (typeof email !== "string" || typeof password !== "string") return null;
  const login = email.trim().toLowerCase();
  if (isDemo !== true && matchesOperator(login, password)) {
    return { role: "operator", access: "super-admin", actor: "Supervisor", login };
  }
  return password === "demo" ? demoIdentity(login) : null;
}

module.exports = { readSession, readIdentity, sessionCookie, sessionKey, matchesOperator, signInIdentity };
