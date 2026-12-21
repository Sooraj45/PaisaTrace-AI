import { access, copyFile, cp, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const target = process.argv[2] ?? process.env.SAATHI_APP ?? "merchant";
if (process.argv.length > 3 || !["merchant", "ops"].includes(target)) {
  throw new Error("Choose merchant or ops using node stage-vercel.mjs [merchant|ops] or SAATHI_APP.");
}

const root = fileURLToPath(new URL(".", import.meta.url));
const output = path.resolve(root, ".vercel-site");
const opsMarketAssets = ["saathi-market.webp", "saathi-three.min.js"];
const opsLoginFiles = ["saathi-login.html", ...opsMarketAssets].map(file => path.join(root, "dist", file));
const publicFiles = ["preview.html", "Saathi-judge-Indian-English.mp4", "Saathi-judge-Indian-English.srt"];
await Promise.all(["dist/index.html", ...publicFiles].map(file => access(path.join(root, file))));

// This directory is disposable build output. Reject links and non-directories.
const previous = await lstat(output).catch(error => {
  if (error.code !== "ENOENT") throw error;
});
if (previous) {
  if (path.dirname(output) !== path.resolve(root) || !previous.isDirectory() || previous.isSymbolicLink()) {
    throw new Error("Expected a generated .vercel-site directory inside the project.");
  }
  await rm(output, { recursive: true });
}
await mkdir(output);
await Promise.all([
  cp(path.join(root, "dist"), path.join(output, "dist"), {
    recursive: true,
    filter: source => target === "ops" || !opsLoginFiles.includes(source),
  }),
  ...publicFiles.map(file => copyFile(path.join(root, file), path.join(output, file))),
  copyFile(path.join(root, "public", "saathi-icon.png"), path.join(output, "saathi-icon.png")),
]);

if (target === "merchant") {
  const hostedMerchant = process.env.NETLIFY === "true" || process.env.VERCEL === "1" ||
    process.env.VITE_SAATHI_LIVE_ROLE === "merchant";
  if (hostedMerchant) {
    const version = encodeURIComponent(process.env.DEPLOY_ID || process.env.VERCEL_DEPLOYMENT_ID || "");
    for (const entry of ["preview.html", "dist/index.html"]) {
      const file = path.join(output, entry);
      const html = await readFile(file, "utf8");
      await writeFile(file, html.replace(/<html\b/i, `<html data-saathi-app="merchant" data-release="${version}"`));
    }
  }
  await copyFile(path.join(output, "preview.html"), path.join(output, "index.html"));
} else {
  const staticApp = path.join(output, "dist/index.html");
  const appHtml = await readFile(staticApp, "utf8");
  const scripts = [...appHtml.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(\/dist\/assets\/[\w.-]+\.js)"[^>]*>/g)];
  const styles = [...appHtml.matchAll(/<link\b[^>]*href="(\/dist\/assets\/[\w.-]+\.css)"[^>]*>/g)];
  const preloads = [
    ...new Set(scripts.map(([, url]) => `<link rel="modulepreload" crossorigin href="${url}">`)),
    ...new Set(styles.map(([, url]) => `<link rel="preload" as="style" href="${url}">`)),
  ].join("\n");
  const login = await readFile(path.join(root, "public", "saathi-login.html"), "utf8");
  for (const asset of opsMarketAssets) {
    await copyFile(path.join(root, "public", asset), path.join(output, asset));
  }
  await writeFile(path.join(output, "saathi-login.html"), login.replace('<template id="dashboard-assets"></template>', `<template id="dashboard-assets">${preloads}</template>`));
  await writeFile(staticApp, appHtml.replace("<head>", '<head><meta name="saathi-operations-required">'));
  // Ship a matching Merchant preview with the Operations release. Only its
  // own entry opts into the merchant UI. The dashboard still requires sign-in.
  if (process.env.NETLIFY === "true") {
    const merchant = path.join(output, "merchant");
    await mkdir(path.join(merchant, "dist"), { recursive: true });
    const preview = await readFile(path.join(root, "preview.html"), "utf8");
    const asMerchant = html => html.replace(/<html\b/i, '<html data-saathi-app="merchant"');
    await writeFile(path.join(merchant, "index.html"), asMerchant(preview));
    await writeFile(path.join(merchant, "dist/index.html"), asMerchant(appHtml));
  }
  await copyFile(path.join(root, "operations", "index.html"), path.join(output, "index.html"));
}
console.log(`Staged the Saathi ${target} site in .vercel-site/`);
