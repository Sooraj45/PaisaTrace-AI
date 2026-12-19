const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { writeFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright-core");

// Exercise four independent sessions with real one-minute demo deadlines.
// node ops-handoff-timeout-smoke.cjs <merchant-site> <operations-site>
async function run(merchantSite, opsSite, automaticBackup) {
  assert.ok(merchantSite && opsSite, "Pass both site URLs.");
  assert.notEqual(new URL(merchantSite).origin, new URL(opsSite).origin);
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  const stamp = randomUUID().slice(0, 8);
  const note = (automaticBackup ? "Demo unattended backup " : "Demo timed handoff ") + stamp;
  const reason = "Demo private escalation " + stamp;
  const redirectReason = "Demo private coverage request " + stamp;
  const publicReply = "Demo review " + stamp + " is complete. Your settlement amount is unchanged.";
  const errors = [];
  let ticketId, merchantPage, merchantCaseUrl, opsCaseUrl;

  const button = (scope, name) => scope.getByRole("button", { name, exact: true });
  const bellPanel = page => page.getByRole("region", {name:"Ticket alerts",exact:true});
  const queue = (page, agent) => page.getByRole("region", {name:"My tickets for " + agent});
  const row = (page, agent) => button(queue(page, agent), "Open ticket " + ticketId);
  const caseRecord = snapshot => snapshot.tickets.find(t => t.id === ticketId);
  const events = (snapshot, kind) => snapshot.messages.filter(m => m.ticketId === ticketId && m.kind === kind);
  const alertRow = (page, title) => bellPanel(page).getByRole("button").filter({hasText:ticketId}).filter({hasText:title});
  const unavailable = async control => assert.ok(!await control.isVisible() || !await control.isEnabled());
  const capture = async (page, name) => {
    if (process.env.SAATHI_TEST_EVIDENCE_DIR) {
      await page.screenshot({path:path.join(process.env.SAATHI_TEST_EVIDENCE_DIR, ticketId + "-" + name + ".png")});
    }
  };
  async function session(root, mobile = false) {
    const context = await browser.newContext({locale:"en-IN",viewport:{width:mobile ? 390 : 1440,height:920}});
    context.setDefaultTimeout(50000);
    context.setDefaultNavigationTimeout(90000);
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(root);
    return page;
  }
  async function showMine(page) {
    const menu = button(page, "Open navigation");
    if (await menu.isVisible()) await menu.click();
    await button(page.getByRole("navigation", {name:"Operations navigation"}), "My tickets").click();
    await page.getByRole("heading", {name:"My tickets",exact:true}).waitFor();
  }
  async function agentSession(name, mobile) {
    const page = await session(opsSite, mobile);
    await button(page, "Open demo workspace").click();
    await page.getByText("Shared demo tickets", {exact:true}).waitFor();
    const picker = page.getByRole("combobox", {name:"Demo agent"});
    if (await picker.inputValue() === name) await showMine(page);
    else await picker.selectOption(name);
    await queue(page,name).waitFor();
    return page;
  }
  async function mutate(page, method, action) {
    const [response] = await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname === "/api/tickets" &&
        r.request().method() === method && r.status() < 500),
      action(),
    ]);
    const data = await response.json();
    assert.ok(response.ok(), "Ticket update returned " + response.status() + " " + (data.error || ""));
    return data;
  }
  async function bell(page, open) {
    if (await bellPanel(page).isVisible() !== open) await button(page, "Ticket alerts").click();
    await bellPanel(page).waitFor({state:open ? "visible" : "hidden"});
  }
  async function reassignManually(neha, amit, diya, first) {
    // Leave Amit's case open. Observe the new sender alert with no page reload or manual refresh.
    await neha.bringToFront();
    await bell(neha,true);
    const timeoutTitle = "Handoff overdue · Amit";
    const reminder = alertRow(neha,timeoutTitle);
    if (Date.now() < first.acceptDueAt) assert.equal(await reminder.count(),0);
    await reminder.waitFor({timeout:100000});
    assert.ok(Date.now() >= first.acceptDueAt);
    assert.equal(await reminder.count(),1);
    await row(neha,"Neha").waitFor();
    await capture(neha,"overdue-handoff-alert");
    for (const other of [amit,diya]) {
      await bell(other,true);
      assert.equal(await alertRow(other,timeoutTitle).count(),0);
      await bell(other,false);
    }
    await reminder.click();
    await neha.waitForURL(url => url.hash === "#/ops/" + ticketId);
    await button(neha,"Reassign handoff").click();
    const target = neha.getByRole("combobox",{name:"Reassign to",exact:true});
    assert.equal(await target.locator('option[value="Neha"]:enabled,option[value="Amit"]:enabled').count(),0);
    await target.selectOption("Diya");
    await neha.getByLabel("Reassignment reason",{exact:true}).fill(redirectReason);
    const moved = await mutate(neha,"PATCH",()=>button(neha,"Confirm reassignment").click());
    const next = caseRecord(moved);
    const redirects = events(moved,"handoff_redirected");
    assert.equal(redirects.length,1);
    const redirected = redirects[0];
    assert.ok(redirected.internal);
    assert.equal(redirected.previousHandoffId, first.id);
    assert.equal(redirected.previousAgent,"Amit");
    assert.equal(redirected.reason,redirectReason);
    assert.equal(next.handoff.id,redirected.id);
    assert.notEqual(next.handoff.id,first.id);
    assert.equal(next.handoff.fromAgent,"Neha");
    assert.equal(next.handoff.toAgent,"Diya");
    assert.equal(next.handoff.state,"pending");
    assert.equal(next.handoff.acceptDueAt-next.handoff.createdAt,60000);
    await neha.locator(".oc-timeline").getByText("Handoff reassigned",{exact:true}).waitFor();
    await capture(neha,"reassigned-to-diya");
    await showMine(neha);
    await button(queue(neha,"Neha"),"Needs follow-up").click();
    await row(neha,"Neha").waitFor({state:"hidden"});
    await bell(neha,true);
    assert.equal(await reminder.count(),0);
    await bell(neha,false);
    console.log("PASS Neha alone received the overdue reminder; reassignment cleared her follow-up and gave Diya a new deadline.");
    return next;
  }
  try {
    const [merchant, neha, amit, diya] = await Promise.all([
      session(merchantSite), agentSession("Neha"), agentSession("Amit"), agentSession("Diya", true),
    ]);
    merchantPage = merchant;
    const phone = merchant.frameLocator('iframe[title="Saathi by Paytm (Prototype)"]');
    await button(phone, "Skip").click();
    await button(phone, "Check deposit").click();
    await phone.getByRole("button", {name:/Difference ₹150/}).click();
    const frame = merchant.frames().find(f => f.url().includes("#/settlements/S0"));
    assert.ok(frame);
    await button(phone, "This is wrong").click();
    await phone.getByRole("combobox", {name:/^Reason/}).selectOption("Amount short");
    await phone.getByLabel("Note", {exact:true}).fill(note);
    await phone.getByText("Demo timing", {exact:true}).click();
    await phone.getByRole("checkbox", {name:"Use a 1-minute demo deadline"}).check();
    const created = await mutate(merchant,"POST",()=>button(phone,"Raise ticket").click());
    ticketId = created.ticketId;
    assert.match(ticketId,/^TKT-L-/);
    const ticket = caseRecord(created);
    assert.equal(ticket.slaDueAt - ticket.createdAt,60000);
    await frame.waitForURL(url => url.hash === "#/tickets/" + ticketId);
    merchantCaseUrl = frame.url();
    console.log("CREATED",ticketId,"merchant response due",new Date(ticket.slaDueAt).toISOString());

    await neha.bringToFront();
    await row(neha,"Neha").click();
    await neha.waitForURL(url => url.hash === "#/ops/" + ticketId);
    opsCaseUrl = neha.url();
    await button(neha,"Escalate overdue ticket").click({timeout:100000});
    await neha.getByRole("combobox",{name:"Escalate to",exact:true}).selectOption("Amit");
    if (automaticBackup) {
      const backup = neha.getByRole("combobox", {name:"Backup agent",exact:true});
      assert.equal(await backup.inputValue(),"");
      assert.equal(await backup.locator('option[value="Neha"]:enabled,option[value="Amit"]:enabled').count(),0);
      await backup.selectOption("Diya");
    }
    await neha.getByLabel("Handoff reason",{exact:true}).fill(reason);
    const sent = await mutate(neha,"PATCH",()=>button(neha,"Confirm escalation").click());
    const first = caseRecord(sent).handoff;
    assert.equal(first.toAgent,"Amit");
    assert.equal(first.acceptDueAt - first.createdAt,60000);
    await unavailable(button(neha,"Reassign handoff"));
    console.log("ESCALATED",ticketId,"Amit acceptance due",new Date(first.acceptDueAt).toISOString());
    await showMine(neha);
    await button(queue(neha,"Neha"),"Needs follow-up").click();
    await amit.bringToFront();
    await row(amit,"Amit").click();
    await button(amit,"Accept handoff").waitFor();
    await unavailable(button(amit,"Reassign handoff"));

    const next = automaticBackup
      ? await automaticBackup({neha,amit,diya,frame,first,ticketId,opsCaseUrl,merchantCaseUrl,button,bell,alertRow,capture,caseRecord,events,mutate,merchant,phone,agentSession})
      : await reassignManually(neha,amit,diya,first);

    if (automaticBackup && next === undefined) { assert.deepEqual(errors,[]); return; }
    await amit.bringToFront();
    await button(amit,"Accept handoff").waitFor({state:"hidden"});
    await unavailable(button(amit,"Resolve ticket"));
    await showMine(amit);
    await row(amit,"Amit").waitFor({state:"hidden"});
    await diya.bringToFront();
    await bell(diya,true);
    await alertRow(diya,"Handoff from Neha").click();
    await diya.waitForURL(url => url.hash === "#/ops/" + ticketId);
    const accepted = await mutate(diya,"PATCH",()=>button(diya,"Accept handoff").click());
    assert.equal(caseRecord(accepted).handoff.state,"accepted");
    assert.equal(caseRecord(accepted).handoff.id,next.handoff.id);
    assert.equal(events(accepted,"handoff_accepted").length,1);
    assert.equal(events(accepted,"handoff_accepted")[0].toAgent,"Diya");
    await diya.reload();
    await button(diya,"Resolve ticket").waitFor();
    await diya.locator(".oc-timeline").getByText(automaticBackup ? "Backup assigned automatically" : "Handoff reassigned",{exact:true}).waitFor();
    await diya.locator(".oc-timeline").getByText("Handoff accepted",{exact:true}).waitFor();
    assert.equal(await diya.locator(".oc-owner-summary strong").innerText(),"Diya");

    await button(diya,"Resolve ticket").click();
    await diya.getByLabel("Reason",{exact:true}).fill("Demo review complete");
    await diya.getByLabel("Resolution note").fill(publicReply);
    await mutate(diya,"PATCH",()=>button(diya,"Confirm resolution").click());
    await merchant.bringToFront();
    await phone.locator(".badge.Resolved").waitFor();
    await phone.getByText(publicReply,{exact:false}).first().waitFor();
    const closed = await mutate(merchant,"PATCH",()=>button(phone,"Confirm").click());
    assert.equal(caseRecord(closed).status,"Closed");
    assert.equal(caseRecord(closed).handoff,undefined);
    assert.ok(!closed.messages.some(m => m.ticketId === ticketId && m.internal));
    for (const secret of [reason, redirectReason]) {
      assert.ok(!JSON.stringify(closed).includes(secret));
      assert.equal(await phone.getByText(secret,{exact:false}).count(),0);
    }
    await diya.bringToFront();
    await diya.locator(".oc-status").filter({hasText:/^Closed$/}).waitFor();
    await showMine(diya);
    await button(queue(diya,"Diya"),"Completed").click();
    await row(diya,"Diya").waitFor();
    await capture(diya,automaticBackup ? "backup-completed" : "diya-completed");
    assert.deepEqual(errors,[]);
    console.log("PASS Amit lost acceptance; Diya accepted and resolved; the merchant saw only the public resolution and confirmed closure.",opsCaseUrl);
  } catch (error) {
    console.error("Failed run",stamp,ticketId || "(no ticket)");
    if (ticketId && process.env.SAATHI_TEST_RETRY_DIR) {
      const recovery = {ticketId,merchantCaseUrl,opsCaseUrl,note,reason,redirectReason,publicReply,
        merchantState:await merchantPage.context().storageState()};
      await writeFile(path.join(process.env.SAATHI_TEST_RETRY_DIR,ticketId+".json"),JSON.stringify(recovery),{mode:0o600,flag:"wx"});
    }
    throw error;
  } finally { await browser.close(); }
}

module.exports = run;
if (require.main === module) {
  run(process.argv[2],process.argv[3]).catch(error=>{console.error(error.stack || error.message);process.exitCode=1;});
}
