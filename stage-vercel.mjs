import { access, copyFile, cp, lstat, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const target = process.argv[2] ?? process.env.SAATHI_APP ?? "merchant";
if (process.argv.length > 3 || !["merchant", "ops"].includes(target)) {
  throw new Error("Choose merchant or ops using node stage-vercel.mjs [merchant|ops] or SAATHI_APP.");
}

const root = fileURLToPath(new URL(".", import.meta.url));
const output = path.resolve(root, ".vercel-site");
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
  cp(path.join(root, "dist"), path.join(output, "dist"), { recursive: true }),
  ...publicFiles.map(file => copyFile(path.join(root, file), path.join(output, file))),
]);

if (target === "merchant") {
  await copyFile(path.join(output, "preview.html"), path.join(output, "index.html"));
} else {
  // Stay on this origin so the operator and linked merchant view share demo records.
  const entry = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Saathi Operations</title>
  <script>
    const params = new URLSearchParams(location.search);
    const chatPreview = params.has("chat") && !params.has("judge") && !location.hash;
    const page = new URL(chatPreview ? "preview.html" : "dist/index.html", location.href);
    page.search = location.search;
    if (!chatPreview) {
      if (!page.searchParams.has("preview")) page.searchParams.set("preview", "");
      page.hash = location.hash || (params.has("judge") ? "/paymentmix" : "/ops");
    }
    location.replace(page.href);
  </script>
</head>
<body><a href="dist/index.html?preview#/ops">Open Saathi Operations</a></body>
</html>
`;
  await writeFile(path.join(output, "index.html"), entry);
}
console.log(`Staged the Saathi ${target} site in .vercel-site/`);
