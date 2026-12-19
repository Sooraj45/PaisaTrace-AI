const assert = require("node:assert/strict");
const { mkdir, writeFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright-core");

const origin = "https://saathi-operations.netlify.app";
const directory = origin + "/operations#/ops/clients";
const cities = ["Mumbai", "Pune", "Delhi", "Hyderabad"];

// Run after deployment: node operations/verify-storefronts.cjs <local-output-directory>
// Set BROWSER_CHANNEL to an installed Chrome/Edge channel, or install Playwright Chromium.
async function captureDirectory(browser, output) {
  assert.ok(process.env.SAATHI_OPERATOR_PASSWORD, "Set the Operations operator password in the process environment.");
  const page = await browser.newPage({ viewport: { width: 1200, height: 960 }, deviceScaleFactor: 1 });
  await page.goto(directory, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email address").fill(process.env.SAATHI_OPERATOR_EMAIL || "ops@demo");
  await page.locator("#password").fill(process.env.SAATHI_OPERATOR_PASSWORD);
  await page.getByRole("button", { name: /^Sign in to workspace/ }).click();
  await page.locator(".cl-list button").first().waitFor();

  const response = await page.request.get(origin + "/api/clients");
  assert.ok(response.ok(), "Ops customer API failed: " + response.status());
  const { customers, supportsStorePhoto } = await response.json();
  assert.equal(supportsStorePhoto, true, "Store photo support is pending on the production Ops API");
  assert.ok(customers.length >= 8, "Expected at least the eight demo customers");
  assert.equal(new Set(customers.map(c => c.id)).size, customers.length);

  assert.equal(new URL(page.url()).origin, origin);
  const images = new Map();
  let verified = 0;
  for (const city of cities) {
    const expected = customers.filter(c => c.city === city);
    assert.ok(expected.length, "No registered customers in " + city);
    await page.getByLabel("Location", { exact: true }).selectOption(city);
    const rows = page.locator(".cl-list button");
    assert.equal(await rows.count(), expected.length, city + " customer count");
    const shots = [];
    for (const c of expected) {
      const row = rows.filter({ has: page.getByText(c.name, { exact: true }) })
        .filter({ has: page.getByText(c.shop, { exact: true }) });
      await row.click();
      const profile = page.locator(".cl-detail article").filter({ has: page.locator(".cl-profile") });
      assert.equal(await profile.locator("h2").innerText(), c.name);
      assert.equal(await profile.locator(".cl-profile p").innerText(), c.shop);
      assert.equal(await profile.locator(".cl-address").innerText(), c.address + ", " + city);
      const labels = (await profile.locator(".cl-products span").allTextContents()).map(s => s.trim());
      assert.deepEqual(labels.sort(), [...c.products].sort(), c.id + " assigned products");
      const photos = new Map([
        ["UPI Sticker", c.upiSticker ? ["Scanned UPI sticker", c.upiSticker.photo] : ["Demo UPI QR sticker"]],
        ["Sound Box", c.soundBoxPhoto ? ["Registered sound box", c.soundBoxPhoto] : ["Demo payment sound box"]]
      ]);
      for (const product of c.products) {
        const [alt, savedPhoto] = photos.get(product);
        const productPhoto = profile.getByAltText(alt, {exact:true});
        assert.ok(await productPhoto.isVisible(), c.id + " missing " + alt);
        await productPhoto.evaluate(async image => { await image.decode(); if (!image.naturalWidth) throw Error("Empty product photo"); });
        if (savedPhoto) assert.equal(await productPhoto.getAttribute("src"), savedPhoto);
      }
      assert.ok(await profile.getByRole("button", { name: "Scan QR sticker" }).isVisible());
      const photo = profile.locator(".cl-store-photo img");
      await photo.evaluate(async img => { await img.decode(); if (!img.naturalWidth) throw Error("Empty storefront"); });
      assert.equal(await profile.locator(".cl-store-photo figcaption").innerText(), c.storePhoto ? "Store photo" : "Demo store photo");
      if (c.storePhoto) assert.equal(await photo.getAttribute("src"), c.storePhoto);
      shots.push((await profile.screenshot()).toString("base64"));
      verified++;
    }
    images.set(city, shots);
  }
  assert.equal(verified, customers.length, "Some customer profiles were missed");

  // Keep the original profile pixels and stack the captures into one readable PNG per city.
  const sheet = await browser.newPage();
  await mkdir(output, { recursive: true });
  for (const [city, shots] of images) {
    const png = await sheet.evaluate(async shots => {
      const cards = await Promise.all(shots.map(async value => {
        const img = new Image();
        img.src = "data:image/png;base64," + value;
        await img.decode();
        return img;
      }));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(...cards.map(img => img.width));
      canvas.height = cards.reduce((height, img) => height + img.height, 0) + (cards.length - 1) * 12;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#f2f6f8";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      let y = 0;
      for (const img of cards) { ctx.drawImage(img, 0, y); y += img.height + 12; }
      return canvas.toDataURL("image/png").split(",")[1];
    }, shots);
    await writeFile(path.join(output, city + ".png"), Buffer.from(png, "base64"));
    console.log(city + ": " + shots.length + " verified profiles");
  }
  console.log(directory + " — " + verified + " verified");
}

async function main() {
  const output = process.argv[2];
  assert.ok(output, "Supply a local output directory for city screenshots.");
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
  try { await captureDirectory(browser, output); }
  finally { await browser.close(); }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { captureDirectory };
