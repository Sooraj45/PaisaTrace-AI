import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite/package.json"))("esbuild");
// Only the production Operations deployment may import or mutate the shared ticket ledger.
const operationsSite = process.env.SITE_NAME === "saathi-operations" ||
  process.env.URL === "https://saathi-operations.netlify.app";
const canonicalTickets = process.env.CONTEXT === "production" && operationsSite;
console.log("Shared ticket storage:", canonicalTickets ? "Netlify Blobs (production)" : "disabled on this build");

// Netlify traces the ESM function entry points. Bundle the shared CommonJS
// handlers first so their runtime dependencies travel with both functions.
await build({
  stdin: {
    contents: 'module.exports = { operations: require("./api/operations.js"), clients: require("./api/clients.js"), tickets: require("./api/tickets.js") };',
    resolveDir: process.cwd(),
    sourcefile: "operations-handlers.cjs"
  },
  outfile: "netlify/generated/handlers.cjs",
  platform: "node",
  define: { "process.env.SAATHI_CANONICAL_TICKET_STORE": JSON.stringify(canonicalTickets ? "production" : "disabled") },
  target: "node22",
  format: "cjs",
  bundle: true,
  minify: false
});
