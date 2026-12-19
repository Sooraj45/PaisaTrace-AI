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
  page.setDefaultTimeout(180000);
  const login = await page.request.post(origin + "/api/operations", {
    headers: { Origin: origin },
    data: { email: process.env.SAATHI_OPERATOR_EMAIL || "ops@demo", password: process.env.SAATHI_OPERATOR_PASSWORD }
  });
  assert.equal(login.status(), 200);
  await page.goto(directory, {waitUntil:"commit"});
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
      assert.equal(await row.locator(".cl-list-products").innerText(), c.products.join(" · "));
      assert.equal(await profile.getByRole("button", {name:"Scan QR sticker"}).count(), 0);
      const details = profile.locator(".cl-saved-equipment");
      if (c.upiSticker || c.soundBoxPhoto) {
        await details.locator("summary").click();
        if (c.upiSticker) {
          assert.equal(await details.getByAltText("Scanned UPI sticker").getAttribute("src"), c.upiSticker.photo);
          assert.equal(await details.locator(".cl-payee").innerText(), c.upiSticker.payee);
        }
        if (c.soundBoxPhoto) assert.equal(await details.getByAltText("Registered sound box").getAttribute("src"), c.soundBoxPhoto);
      } else assert.equal(await details.count(), 0);
      const photo = profile.locator(".cl-store-photo img");
      await photo.evaluate(async img => { await img.decode(); if (!img.naturalWidth) throw Error("Empty storefront"); });
      assert.equal(await profile.locator(".cl-store-photo figcaption").innerText(), c.storePhoto ? "Store photo" : c.products.includes("Sound Box") && c.products.includes("UPI Sticker") ? "Demo store photo · UPI QR stand and sound box" : "Demo store photo");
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
