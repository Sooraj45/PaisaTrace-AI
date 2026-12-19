const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");

// Runs against an explicit Ops demo URL and creates one labelled synthetic customer.
async function run(site) {
  const origin = new URL(site).origin;
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || "msedge"});
  const position = {latitude:18.515632, longitude:73.853742, accuracy:8};
  const name = "GPS Demo " + new Date().toISOString().replace(/[-:]/g,"").slice(4,13);
  try {
    const session = await browser.newContext({geolocation:position,permissions:["geolocation"],viewport:{width:1280,height:960}});
    const page = await session.newPage();
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    async function openDirectory(p) {
      await p.goto(origin+"/#/ops/clients");
      await p.getByRole("button",{name:"Open demo workspace"}).click();
      await p.locator(".cl-list button").first().waitFor();
    }
    const byButton=(p,label)=>p.getByRole("button",{name:label,exact:true});
    await openDirectory(page);
    await byButton(page,"Add customer").click();
    await page.getByLabel("Customer name",{exact:true}).fill(name);
    await page.getByLabel("Shop name").fill("Demo stationery shop");
    await page.getByLabel("Street address").fill("Demo entrance, Sadashiv Peth");
    const sticker=page.getByRole("checkbox",{name:"UPI Sticker"});
    assert.ok(await sticker.isChecked());assert.ok(await sticker.isDisabled());
    assert.equal(await page.getByLabel("Registered city",{exact:true}).inputValue(),"Mumbai");
    await byButton(page,"Use current location").click();
    await page.getByText(/Estimated accuracy ±8 m/).waitFor();
    const lat=page.getByLabel("Latitude",{exact:true}), lng=page.getByLabel("Longitude",{exact:true});
    assert.equal(Number(await lat.inputValue()),position.latitude);
    assert.equal(Number(await lng.inputValue()),position.longitude);
    await byButton(page,"Use Pune").click();
    const marker=page.locator('.cl-map .cl-marker[title="Selected shop location"]');
    await marker.scrollIntoViewIfNeeded();
    const box=await marker.boundingBox();
    assert.ok(box);
    const x=box.x+10,y=box.y+10;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+38,y-32,{steps:10});await page.mouse.up();
    await page.getByText("Pin adjusted. Confirm the registered city for this location.").waitFor();
    const adjusted={lat:Number(await lat.inputValue()),lng:Number(await lng.inputValue())};
    assert.notEqual(adjusted.lat,position.latitude);assert.notEqual(adjusted.lng,position.longitude);
    assert.equal(await page.getByLabel("Confirm registered city").inputValue(),"");
    assert.equal(await page.locator(".cl-form").evaluate(form=>form.checkValidity()),false);
    await byButton(page,"Use Pune").click();
    if(process.env.SAATHI_TEST_EVIDENCE_DIR) await page.locator(".cl-form").screenshot({path:path.join(process.env.SAATHI_TEST_EVIDENCE_DIR,"Saathi-GPS-registration.png")});
    const [response]=await Promise.all([page.waitForResponse(r=>r.url().endsWith("/api/clients")&&r.request().method()==="PUT"),byButton(page,"Save customer in Pune").click()]);
    assert.ok(response.ok(),String(response.status()));
    const {customer}=await response.json();
    assert.ok(customer.products.includes("UPI Sticker"));assert.equal(customer.city,"Pune");assert.equal(customer.lat,adjusted.lat);assert.equal(customer.lng,adjusted.lng);
    const mobile=await browser.newContext({viewport:{width:390,height:844}});
    const phone=await mobile.newPage();
    const cdp=await mobile.newCDPSession(phone);
    await cdp.send("Browser.setPermission",{permission:{name:"geolocation"},setting:"denied",origin,browserContextId:(await cdp.send("Target.getTargetInfo")).targetInfo.browserContextId});
    await openDirectory(phone);
    assert.equal(await phone.locator(".cl-list button").filter({hasText:name}).count(),0);
    await phone.getByLabel("Location",{exact:true}).selectOption("Pune");
    await phone.locator(".cl-list button").filter({hasText:name}).click();
    await phone.getByText(adjusted.lat.toFixed(6)+", "+adjusted.lng.toFixed(6)).waitFor();
    await byButton(phone,"Edit").click();
    const prior=await phone.getByLabel("Latitude",{exact:true}).inputValue();
    await byButton(phone,"Use current location").click();
    await phone.getByText(/Location permission was denied/).waitFor();
    assert.equal(await phone.getByLabel("Latitude",{exact:true}).inputValue(),prior);
    await phone.getByLabel("Latitude",{exact:true}).fill("18.5");
    assert.equal(await phone.getByLabel("Latitude",{exact:true}).inputValue(),"18.5");
    await byButton(phone,"Cancel").click();
    assert.deepEqual(errors,[]);
    console.log("PASS live GPS capture, reported accuracy, draggable pin, city confirmation, saved adjusted coordinates, independent mobile read, denied permission and manual fallback.",customer.id,name,customer.city,adjusted);
  } finally { await browser.close(); }
}
run(process.argv[2]).catch(error=>{console.error(error);process.exitCode=1});
