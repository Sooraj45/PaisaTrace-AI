const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

// Run: node ops-smoke.cjs [static-site-root]. All writes use an isolated demo session.
async function run(base) {
  if (!base.endsWith("/")) base += "/";
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: "en-IN" });
    context.setDefaultTimeout(12000);
    context.setDefaultNavigationTimeout(90000);
    context.on("page", p => p.on("pageerror", e => errors.push(e.message)));
    const page = await context.newPage();
    const merchant = await context.newPage();
    const app = new URL("dist/index.html?preview", base).href;
    const id = "TKT-24816";
    const button = (label) => page.getByRole("button", { name: label, exact: true });
    const heading = (name) => page.getByRole("heading", {name, exact: true}).first().waitFor();
    const screen = async (route, title) => {
      await page.goto(app + "#/ops" + route);
      await heading(title);
    };
    const noOverflow = async (label) => {
      const width = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }));
      assert.ok(width.document <= width.viewport + 1, label + " overflows: " + JSON.stringify(width));
    };
    const readDB = () => page.evaluate(() => JSON.parse(localStorage.getItem("saathi-v1")));
    await merchant.goto(app + "#/tickets/" + id);
    await merchant.getByText(id, {exact: false}).first().waitFor();
    await page.goto(new URL("?ops", base).href);
    const open = button("Open demo workspace");
    await open.click();
    await heading("Operations overview");
    await page.reload();
    await heading("Operations overview");

    await button("Log out").click();
    await open.waitFor();
    await page.getByText("Sign in with demo credentials", {exact:true}).click();
    await page.getByLabel(/email/i).fill("ops@demo");
    await page.getByLabel(/password/i).fill("wrong");
    await button("Sign in").click();
    await page.getByRole("alert").filter({hasText:/check the demo email and password/i}).waitFor();
    await page.getByLabel(/password/i).fill("demo");
    await button("Sign in").click();
    await heading("Operations overview");
    await noOverflow("Desktop overview");
    await page.getByLabel("Chart date range").selectOption("30");
    await page.getByRole("button", {name:/Open tickets/i}).click();
    await heading("Ticket queue");
    const views = page.getByRole("group", {name:"Ticket views"});
    assert.equal(await views.getByRole("button", {name:/^Open \d/}).getAttribute("aria-pressed"), "true");
    await views.getByRole("button", {name:/^All tickets /}).click();
    console.log("PASS demo entry, credential sign-in and session persistence");

    const search = page.getByRole("searchbox", {name:"Search tickets"});
    await search.fill("missing-ticket-xyz");
    assert.equal(await page.getByText(id, {exact: true}).count(), 0);
    await search.fill(id);
    await button("Filters").click();
    await page.getByLabel("Filter by priority").selectOption("High");
    await page.getByRole("heading",{name:"No matching tickets"}).waitFor();
    await page.getByLabel("Filter by priority").selectOption("");
    await page.getByLabel("Select " + id,{exact:true}).check();
    await page.getByLabel("Assign to agent",{exact:true}).selectOption("Diya");
    await button("Assign").click();
    await page.getByRole("row").filter({hasText:id}).getByText("Diya",{exact:true}).waitFor();
    await page.getByText(id, {exact: true}).click();
    await page.waitForURL(url => url.hash === "#/ops/" + id);
    await page.goBack();
    await heading("Ticket queue");
    await search.fill(id);
    await page.getByText(id, {exact: true}).click();
    await page.waitForURL(url => url.hash === "#/ops/" + id);

    // Keep a merchant ticket open in another tab while the operator works.
    const note = "Demo operator reconciliation note";
    const reply = "Demo update for the merchant";
    await page.getByLabel("Assigned agent", {exact:true}).selectOption({label:"Amit"});
    await button("Assign agent").click();
    await page.waitForFunction(id => JSON.parse(localStorage.getItem("saathi-v1")).tickets.find(t => t.id === id).assignedTo === "Amit", id);
    await button("Internal note").click();
    await page.getByLabel("Note to team", {exact:true}).fill(note);
    await button("Add note").click();
    await page.getByText(note, {exact: false}).first().waitFor();
    assert.equal(await merchant.getByText(note, {exact: false}).count(), 0, "Internal note must stay in Ops");
    await button("Reply").click();
    await page.getByLabel("Message to merchant", {exact:true}).fill(reply);
    await button("Send reply").click();
    await merchant.getByText(reply, {exact: false}).waitFor();

    const before = (await readDB()).settlements.find(s => s.id === "S1").net;
    await button("Approve refund").click();
    await page.getByLabel("Refund amount", {exact:true}).fill("25");
    await button("Confirm refund").click();
    await page.waitForFunction(id => JSON.parse(localStorage.getItem("saathi-v1")).tickets.find(t => t.id === id).refund === 25, id);
    assert.equal((await readDB()).settlements.find(s => s.id === "S1").net, before);
    await button("Resolve ticket").click();
    await page.getByLabel(/reason/i).fill("Reconciliation complete");
    await page.getByLabel(/note/i).fill("Demo case resolved");
    await button("Confirm resolution").click();
    await merchant.locator(".badge.Resolved").waitFor();
    const state = await readDB();
    assert.equal(state.tickets.find(t => t.id === id).status, "Resolved");
    assert.equal(state.settlements.find(s => s.id === "S1").net, before + 25);
    assert.equal(state.alerts.filter(a => a.id === id).length, 1);
    assert.equal(await merchant.getByText(note, {exact: false}).count(), 0);
    await page.reload();
    await heading("Ticket details");
    assert.equal((await readDB()).settlements.find(s => s.id === "S1").net, before + 25);
    await screen("/TKT-24812", "Ticket details");
    assert.equal(await button("Approve refund").count(), 0, "Another merchant's ticket cannot adjust our settlement");
    console.log("PASS case resolution, private notes and merchant synchronization");

    await screen("/pilot", "Pilot results");
    const results = await page.locator(".judgeResults").innerText();
    assert.match(results, /38\.9%/);
    assert.match(results, /50\.0%/);
    assert.match(results, /1 of 2 first-time users/i);
    assert.match(results, /2 of 4 eligible participants/i);
    await screen("/activity", "Activity log");
    await page.getByLabel("Search activity").fill("Resolved");
    await page.locator("summary").filter({hasText:/resolv/i}).first().click();
    await page.getByText("tickets", {exact:true}).last().waitFor();
    await page.reload();
    await heading("Activity log");
    await screen("/team", "Team workload");
    await page.getByRole("heading", {name:"Amit",exact:true}).locator("../..").locator("..").getByRole("button", {name:"View assigned tickets"}).click();
    await heading("Ticket queue");
    assert.ok((await page.getByRole("table",{name:"Tickets"}).innerText()).includes("Amit"));
    await page.setViewportSize({width: 390, height: 844});
    for (const [route, title] of [["", "Operations overview"], ["/queue", "Ticket queue"], ["/pilot", "Pilot results"], ["/activity", "Activity log"]]) {
      await screen(route, title);
      await noOverflow("Mobile " + title);
    }
    await button("Open navigation").click();
    await page.getByRole("navigation",{name:"Operations navigation"}).getByRole("button",{name:"Overview",exact:true}).click();
    await heading("Operations overview");
    assert.deepEqual(errors, []);
    console.log("PASS pilot figures, audit activity, mobile layout and browser errors");
  } finally {
    await browser.close();
  }
}

run(process.argv[2] || process.env.BASE || "https://sooraj45.github.io/PaisaTrace-AI/").catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
