const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { writeFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright-core");

// Run with two explicit site roots. Creates one labelled demo ticket with a real one-minute deadline.
async function run(merchantRoot, opsRoot) {
  assert.ok(merchantRoot && opsRoot, "Pass the merchant URL followed by the Operations URL.");
  assert.notEqual(new URL(merchantRoot).origin, new URL(opsRoot).origin);
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  const stamp = randomUUID().slice(0, 8);
  const note = "Synthetic live alert and handoff test " + stamp;
  const reason = "Demo handoff " + stamp + " · please review the overdue settlement.";
  const publicReply = "Demo review " + stamp + " complete. No settlement adjustment was required.";
  const errors = [];
  const button = (scope, name) => scope.getByRole("button", { name, exact: true });
  const ticketAPI = (r, method) => new URL(r.url()).pathname === "/api/tickets" && r.request().method() === method;
  const context = async (width = 1440) => {
    const c = await browser.newContext({ locale: "en-IN", viewport: { width, height: 920 } });
    c.setDefaultTimeout(45000);
    c.setDefaultNavigationTimeout(90000);
    c.on("page", page => page.on("pageerror", e => errors.push(e.message)));
    return c;
  };
  const commit = async (page, method, action) => {
    const [response] = await Promise.all([
      page.waitForResponse(r => ticketAPI(r, method) && (r.status() < 500)),
      action(),
    ]);
    const data = await response.json();
    assert.ok(response.ok(), "Ticket action returned " + response.status() + ": " + data.error);
    return data;
  };
  const evidence = process.env.SAATHI_TEST_EVIDENCE_DIR;
  const signIn = async page => {
    await button(page, "Open demo workspace").click();
    await page.getByText("Shared demo tickets", { exact: true }).waitFor();
  };
  let merchantContext, ticketId, merchantUrl, opsUrl;
  try {
    merchantContext = await context();
    const merchantPage = await merchantContext.newPage();
    const ops = await (await context()).newPage();
    await Promise.all([merchantPage.goto(merchantRoot), ops.goto(opsRoot)]);
    await signIn(ops);
    const bell = button(ops, "Ticket alerts");
    const panel = ops.getByRole("region", { name: "Ticket alerts", exact: true });
    await bell.click();
    await panel.getByText("No new merchant tickets", { exact: true }).waitFor();
    await bell.click();

    const merchant = merchantPage.frameLocator('iframe[title="Saathi by Paytm (Prototype)"]');
    await button(merchant, "Check deposit").click();
    await merchant.getByRole("button", { name: /Difference ₹150/ }).click();
    const frame = merchantPage.frames().find(f => f.url().includes("#/settlements/S0"));
    assert.ok(frame, "Expected the phone mockup to open the sample settlement.");
    await button(merchant, "This is wrong").click();
    await merchant.getByRole("combobox", { name: /^Reason/ }).selectOption("Amount short");
    await merchant.getByLabel("Note", { exact: true }).fill(note);
    await merchant.getByText("Demo timing", { exact: true }).click();
    const timing = merchant.getByRole("checkbox", { name: "Use a 1-minute demo deadline" });
    assert.equal(await timing.isChecked(), false);
    await timing.check();
    const created = await commit(merchantPage, "POST", () => button(merchant, "Raise ticket").click());
    ticketId = created.ticketId;
    assert.match(ticketId, /^TKT-L-/);
    const ticket = created.tickets.find(t => t.id === ticketId);
    assert.equal(ticket.slaDueAt - ticket.createdAt, 60000);
    assert.equal(ticket.assignedTo, "Neha");
    await frame.waitForURL(url => url.hash === "#/tickets/" + ticketId);
    merchantUrl = frame.url();
    console.log("CREATED", ticketId, "deadline", new Date(ticket.slaDueAt).toISOString());

    await ops.bringToFront();
    await ops.locator(".ops-alert-toast strong").filter({ hasText: /^New merchant ticket$|^\d+ new merchant tickets$/i }).waitFor();
    await bell.click();
    const row = panel.getByRole("button").filter({ hasText: ticketId });
    await row.waitFor();
    assert.equal(await row.count(), 1);
    if (evidence) await ops.screenshot({ path: path.join(evidence, ticketId + "-alert.png") });
    await row.click();
    await ops.waitForURL(url => url.hash === "#/ops/" + ticketId);
    await ops.getByText(note, { exact: true }).first().waitFor();
    opsUrl = ops.url();
    console.log("PASS new ticket alert arrived and opened the matching case without a page reload.");

    const escalate = button(ops, "Escalate overdue ticket");
    if (Date.now() < ticket.slaDueAt - 1000) {
      assert.equal(await escalate.isEnabled({ timeout: 1500 }).catch(() => false), false);
    }
    const target = ops.getByRole("combobox", { name: "Escalate to", exact: true });
    await escalate.click({ timeout: 95000 });
    assert.ok(Date.now() >= ticket.slaDueAt, "Escalation must wait for the actual deadline.");
    assert.equal(await target.locator('option[value="Neha"]:enabled').count(), 0);
    await target.selectOption("Amit");
    const confirmEscalation = button(ops, "Confirm escalation");
    assert.equal(await confirmEscalation.isEnabled(), false);
    await ops.getByLabel("Handoff reason", { exact: true }).fill(reason);
    const handoff = await commit(ops, "PATCH", () => confirmEscalation.click());
    const next = handoff.tickets.find(t => t.id === ticketId);
    assert.equal(next.assignedTo, "Amit");
    assert.equal(next.priority, "High");
    const events = handoff.messages.filter(m => m.ticketId === ticketId && m.text.includes(reason));
    assert.equal(events.length, 1);
    assert.equal(events[0].internal, true);
    assert.equal(events[0].kind, "escalation");
    assert.equal(events[0].fromAgent, "Neha");
    assert.equal(events[0].toAgent, "Amit");
    const eventText = events[0].text;
    assert.ok(eventText.includes("Neha") && eventText.includes("Amit"));
    await ops.locator(".oc-timeline").getByText(eventText, { exact: true }).waitFor();
    if (evidence) await ops.screenshot({ path: path.join(evidence, ticketId + "-handoff.png") });
    await ops.reload();
    await ops.locator(".oc-timeline").getByText(eventText, { exact: true }).waitFor();
    assert.equal(await ops.getByLabel("Assigned agent", { exact: true }).inputValue(), "Amit");
    await bell.click();
    assert.equal(await row.count(), 1);
    assert.equal(await row.getByText("Unread", { exact: true }).count(), 0);
    await bell.click();
    console.log("PASS genuine deadline expired, private handoff moved Neha → Amit; audit and alert survived reload.");

    const receiver = await (await context(390)).newPage();
    await receiver.goto(opsRoot);
    await signIn(receiver);
    await receiver.goto(opsUrl);
    await receiver.locator(".oc-timeline").getByText(eventText, { exact: true }).waitFor();
    assert.equal(await receiver.getByLabel("Assigned agent", { exact: true }).inputValue(), "Amit");
    assert.ok(await receiver.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await merchantPage.bringToFront();
    const [merchantResponse] = await Promise.all([
      merchantPage.waitForResponse(async r => ticketAPI(r, "GET") && r.ok() &&
        (await r.json()).tickets.some(t => t.id === ticketId && t.version >= next.version)),
      frame.goto(merchantUrl),
    ]);
    const merchantSnapshot = await merchantResponse.json();
    assert.ok(!JSON.stringify(merchantSnapshot).includes(reason), "Private handoff reason reached merchant API.");
    assert.equal(await merchant.getByText(reason, { exact: false }).count(), 0);

    await button(receiver, "Resolve ticket").click();
    await receiver.getByLabel("Reason", { exact: true }).fill("Demo settlement review complete");
    await receiver.getByLabel("Resolution note").fill(publicReply);
    await commit(receiver, "PATCH", () => button(receiver, "Confirm resolution").click());
    await merchantPage.bringToFront();
    await merchant.locator(".badge.Resolved").waitFor();
    await merchant.getByText(publicReply, { exact: false }).first().waitFor();
    await commit(merchantPage, "PATCH", () => button(merchant, "Confirm").click());
    await merchant.locator(".badge.Closed").waitFor();
    await ops.bringToFront();
    await ops.locator(".oc-status").filter({ hasText: /^Closed$/ }).waitFor();
    assert.equal(await escalate.count(), 0);
    assert.deepEqual(errors, []);
    console.log("PASS second operator saw the new owner on mobile; merchant saw the resolution and confirmed closure.", opsUrl);
  } catch (error) {
    console.error("Failed run", stamp, ticketId || "(no shared ticket yet)");
    if (ticketId && process.env.SAATHI_TEST_RETRY_DIR) {
      const retry = { ticketId, merchantUrl, opsUrl, note, reason, publicReply, merchantState: await merchantContext.storageState() };
      await writeFile(path.join(process.env.SAATHI_TEST_RETRY_DIR, ticketId + ".json"), JSON.stringify(retry), { mode: 0o600, flag: "wx" });
    }
    throw error;
  } finally {
    await browser.close();
  }
}

run(process.argv[2], process.argv[3]).catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
