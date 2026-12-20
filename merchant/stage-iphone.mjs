import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const source = new URL("../.vercel-site/dist/index.html", import.meta.url);
const destination = new URL("../.vercel-site/iphone/", import.meta.url);
const page = await readFile(source, "utf8");
const appleHead = [
  '<title>Saathi Merchant</title>',
  '<link rel="manifest" href="/iphone/manifest.webmanifest">',
  '<link rel="apple-touch-icon" sizes="180x180" href="/iphone/apple-touch-icon.png">',
  '<meta name="apple-mobile-web-app-title" content="Saathi Merchant">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
  '<meta name="theme-color" content="#F2F7FC">',
].join("\n");

// Vite emits the shared bundle under /dist/. Only the iPhone entry needs install metadata.
if (!/<title>[^<]*<\/title>/i.test(page)) throw new Error("Missing merchant document title");
const iphonePage = page.replace(/<title>[^<]*<\/title>/i, appleHead)
  .replace('href="./saathi-icon.png"', 'href="/dist/saathi-icon.png"');
await mkdir(destination, { recursive: true });
await writeFile(new URL("index.html", destination), iphonePage);
for (const file of ["manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]) {
  await copyFile(new URL(file, import.meta.url), new URL(file, destination));
}
