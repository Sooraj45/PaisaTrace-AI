import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite/package.json"))("esbuild");
// Previews and branch deploys must not initialize either production data store.
const operationsSite = process.env.SITE_NAME === "saathi-operations" ||
  process.env.URL === "https://saathi-operations.netlify.app";
const canonical = process.env.CONTEXT === "production" && operationsSite;
const storageMode = JSON.stringify(canonical ? "production" : "disabled");
console.log("Ticket and customer storage:", canonical ? "Netlify Blobs (production)" : "disabled on this build");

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
  define: {
    "process.env.SAATHI_CANONICAL_TICKET_STORE": storageMode,
    "process.env.SAATHI_CANONICAL_CLIENT_STORE": storageMode
  },
  target: "node22",
  format: "cjs",
  bundle: true,
  minify: false
});
