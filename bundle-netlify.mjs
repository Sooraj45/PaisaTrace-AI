import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite/package.json"))("esbuild");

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
  target: "node22",
  format: "cjs",
  bundle: true,
  minify: false
});
