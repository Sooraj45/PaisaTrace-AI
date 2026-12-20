const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs/promises");
const { chromium } = require("playwright-core");
const { signInOps } = require("./ops-test-signin.cjs");

// Run with two explicit site roots. This creates and closes one labelled demo case.
// node cross-project-smoke.cjs https://merchant.example/ https://ops.example/
async function run(merchantRoot, opsRoot) {
  if (!merchantRoot || !opsRoot) throw new Error("Pass both the merchant and Operations site URLs.");
  if (!process.env.SAATHI_OPERATOR_PASSWORD) throw new Error("Set SAATHI_OPERATOR_PASSWORD for the Operations test account.");
  assert.notEqual(new URL(merchantRoot).origin, new URL(opsRoot).origin, "Use two distinct origins.");
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  const stamp = randomUUID().slice(0, 8);
  const note = "Synthetic integration test " + stamp + " · demo settlement discrepancy";
  const reply = "Demo support reply " + stamp + " · we checked your settlement.";
  const privateNote = "Demo internal review " + stamp;
  const refund = 25;
  const money = n => "₹" + n.toLocaleString("en-IN");
  const button = (scope, name) => scope.getByRole("button", { name, exact: true });
  const heading = (scope, name) => scope.getByRole("heading", { name, exact: true });
  const errors = [];
  let ticketId, merchantContext;

  try {
    merchantContext = await browser.newContext({ locale: "en-IN" });
    const opsContext = await browser.newContext({ locale: "en-IN", viewport: { width: 1440, height: 960 } });
    const merchantResponses = [];
    merchantContext.on("response", response => {
      if (response.ok() && new URL(response.url()).pathname === "/api/tickets") {
        merchantResponses.push(response.text().then(body => body.includes(privateNote)).catch(() => false));
      }
    });
    for (const context of [merchantContext, opsContext]) {
      context.setDefaultTimeout(45000);
      context.setDefaultNavigationTimeout(90000);
      context.on("page", p => p.on("pageerror", e => errors.push(e.message)));
    }
    const merchantPage = await merchantContext.newPage();
    const ops = await opsContext.newPage();
    const commitAction = async (name) => {
      const [response] = await Promise.all([
        ops.waitForResponse(r => new URL(r.url()).pathname === "/api/tickets" && r.request().method() === "PATCH"),
        button(ops, name).click(),
      ]);
      const result = await response.json();
      assert.ok(response.ok(), name + " returned HTTP " + response.status() + " · " + (result.error || "Unknown error"));
    };
    await Promise.all([merchantPage.goto(merchantRoot), ops.goto(opsRoot)]);
    const merchant = merchantPage.frameLocator('iframe[title="Saathi (Prototype)"]');
    await button(merchant, "Check deposit").click();
    await merchant.getByRole("button", { name: /Recorded deductions ₹150/ }).click();
    await merchant.getByText(/^S0 · /).waitFor();
    const baseline = Number((await merchant.locator("section h1").innerText()).replace(/[^\d.]/g, ""));
    assert.ok(baseline > 0, "Expected a positive demo settlement");
    // Capture the actual settlement and ticket routes from the merchant iframe.
    const merchantFrame = merchantPage.frames().find(f => f.url().includes("#/settlements/S0"));
    assert.ok(merchantFrame, "Expected the S0 settlement detail in the phone");
    const settlementUrl = merchantFrame.url();

    await signInOps(ops, process.env.SAATHI_OPERATOR_EMAIL || "ops@demo", process.env.SAATHI_OPERATOR_PASSWORD);
    await ops.getByRole("button", { name: /^Ticket queue/ }).click();
    const search = ops.getByRole("searchbox", { name: "Search tickets" });
    await search.waitFor();
    await button(merchant, "This is wrong").click();
    await merchant.getByRole("combobox", { name: /^Reason/ }).selectOption("Amount short");
    await merchant.getByLabel("Note", { exact: true }).fill(note);
    await button(merchant, "Raise ticket").click();
    await merchantFrame.waitForURL(url => /^#\/tickets\/TKT-/.test(url.hash));
    const ticketUrl = merchantFrame.url();
    ticketId = decodeURIComponent(new URL(ticketUrl).hash.split("/").pop());
    assert.match(ticketId, /^TKT-L-/, "Merchant must receive a shared live ticket ID");
    console.log("Merchant created", ticketId, "for synthetic run", stamp);
    await ops.bringToFront();
    await search.fill(ticketId);
    await ops.getByText(ticketId, { exact: true }).click();
    await ops.getByText(note, { exact: true }).first().waitFor();
    console.log("PASS independent Ops session received the merchant ticket");

    await button(ops, "Internal note").click();
    await ops.getByLabel("Note to team").fill(privateNote);
    await commitAction("Add note");
    await ops.locator(".oc-timeline").getByText(privateNote, { exact: true }).waitFor();
    await button(ops, "Reply").click();
    await ops.getByLabel("Message to merchant").fill(reply);
    await commitAction("Send reply");
    await merchantPage.bringToFront();
    await merchant.getByText(reply, { exact: false }).first().waitFor();
    assert.equal(await merchant.getByText(privateNote, { exact: false }).count(), 0);
    console.log("PASS operator reply appeared in the merchant app; team note stayed private");

    await ops.bringToFront();
    await button(ops, "Approve refund").click();
    await ops.getByLabel("Refund amount").fill(String(refund));
    await commitAction("Confirm refund");
    await ops.getByText(money(refund) + " refund approved", { exact: true }).waitFor();
    const deposit = await merchantContext.newPage();
    await deposit.goto(settlementUrl);
    await heading(deposit, money(baseline)).waitFor();
    await ops.bringToFront();
    await button(ops, "Resolve ticket").click();
    await ops.getByLabel("Reason", { exact: true }).fill("Reconciliation complete");
    await ops.getByLabel("Resolution note").fill("Synthetic test " + stamp + " · demo credit applied.");
    await commitAction("Confirm resolution");
    await merchantPage.bringToFront();
    await merchant.locator(".badge.Resolved").waitFor();
    await heading(deposit, money(baseline + refund)).waitFor();
    await deposit.getByText("Support adjustment +" + money(refund), { exact: true }).waitFor();
    await Promise.all([deposit.reload(), ops.reload(), merchantFrame.goto(ticketUrl)]);
    await heading(deposit, money(baseline + refund)).waitFor();
    await merchant.locator(".badge.Resolved").waitFor();
    await ops.getByText(money(refund) + " credited to settlement", { exact: true }).waitFor();
    assert.equal(await button(ops, "Approve refund").count(), 0);
    assert.equal(await merchant.getByText(privateNote, { exact: false }).count(), 0);
    await button(merchant, "Confirm").click();
    await merchant.locator(".badge.Closed").waitFor();
    await ops.bringToFront();
    await ops.locator(".oc-status").filter({ hasText: /^Closed$/ }).waitFor();
    await deposit.reload();
    await heading(deposit, money(baseline + refund)).waitFor();
    assert.ok(merchantResponses.length > 0, "Merchant must receive live ticket responses");
    assert.ok(!(await Promise.all(merchantResponses)).includes(true), "Team note leaked in a merchant API response");
    assert.deepEqual(errors, []);
    console.log("PASS", ticketId, "closed on both sites; settlement went from", money(baseline), "to", money(baseline + refund), "and stayed there after reload.");
    console.log("Operations case:", ops.url());
    if (process.env.SAATHI_TEST_EVIDENCE_DIR) {
      const evidence = process.env.SAATHI_TEST_EVIDENCE_DIR;
      await ops.locator(".oc-status").scrollIntoViewIfNeeded();
      await ops.screenshot({ path: path.join(evidence, ticketId + "-operations.png") });
      await merchant.locator(".badge.Closed").scrollIntoViewIfNeeded();
      await merchantPage.locator("main > section").screenshot({ path: path.join(evidence, ticketId + "-merchant.png") });
    }
  } catch (error) {
    console.error("Failed synthetic run", stamp, ticketId || "(ticket ID not available yet)");
    // An optional private scratch directory lets the tester resume this exact demo merchant.
    if (merchantContext && ticketId && process.env.SAATHI_TEST_RETRY_DIR) {
      const filename = path.join(process.env.SAATHI_TEST_RETRY_DIR, ticketId + ".json");
      await fs.writeFile(filename, JSON.stringify(await merchantContext.storageState()), { flag: "wx", mode: 0o600 });
    }
    throw error;
  } finally {
    await browser.close();
  }
}

run(process.argv[2], process.argv[3]).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
