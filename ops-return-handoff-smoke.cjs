const assert = require("node:assert/strict");
const {setTimeout:wait} = require("node:timers/promises");
const runHandoff = require("./ops-handoff-timeout-smoke.cjs");

const [merchantSite, opsSite, choice] = process.argv.slice(2);
assert.ok(["take","reassign"].includes(choice), "Choose take or reassign");
runHandoff(merchantSite, opsSite, async ({
  neha, amit, diya, frame, first, ticketId, opsCaseUrl, merchantCaseUrl, button, bell,
  alertRow, capture, caseRecord, events, mutate, merchant, phone,
}) => {
  await Promise.all([neha, amit, diya, frame].map(p=>p.goto("about:blank")));
  assert.ok(Date.now() < first.acceptDueAt);
  console.log("Disconnected before both deadlines", ticketId);
  await wait(Math.max(0,first.acceptDueAt + 85000 - Date.now()));
  const resumed = Date.now();
  const [response] = await Promise.all([
    neha.waitForResponse(r=>new URL(r.url()).pathname === "/api/tickets" && r.ok() && r.request().method()==="GET"),
    neha.goto(opsCaseUrl),
  ]);
  const state = await response.json();
  const backup = events(state,"handoff_backup_activated");
  const returned = events(state,"handoff_returned");
  assert.equal(backup.length,1);
  assert.equal(returned.length,1);
  assert.equal(backup[0].processedBy,"scheduler");
  assert.equal(returned[0].processedBy,"scheduler");
  assert.equal(returned[0].previousHandoffId,backup[0].id);
  assert.ok(returned[0].createdAt >= backup[0].createdAt+60000 && returned[0].createdAt <= resumed);
  assert.equal(caseRecord(state).assignedTo,"Neha");
  console.log("Returned by scheduler",ticketId, new Date(returned[0].createdAt).toISOString());
  await Promise.all([amit.goto(opsCaseUrl),diya.goto(opsCaseUrl),frame.goto(merchantCaseUrl)]);
  await bell(neha,true);
  const alert=alertRow(neha,"Ticket returned to you");
  await alert.waitFor();
  await capture(neha,"returned-alert");
  await alert.click();
  for(const page of [amit,diya]){
    await page.getByText("Ticket returned to sender",{exact:true}).waitFor();
    assert.equal(await button(page,"Take ticket back").count(),0);
    assert.equal(await button(page,"Accept handoff").count(),0);
  }
  let operator = neha;
  if(choice==="take"){
    await mutate(neha,"PATCH",()=>button(neha,"Take ticket back").click());
  } else {
    await button(neha,"Reassign handoff").click();
    await neha.getByLabel("Reassign to").selectOption("Amit");
    await neha.getByLabel("Reassignment reason").fill("Demo second review");
    const assigned=await mutate(neha,"PATCH",()=>button(neha,"Confirm reassignment").click());
    assert.equal(caseRecord(assigned).handoff.toAgent,"Amit");
    await amit.reload();
    await mutate(amit,"PATCH",()=>button(amit,"Accept handoff").click());
    operator=amit;
  }
  await button(operator,"Resolve ticket").click();
  await operator.getByLabel("Reason",{exact:true}).fill("Demo review complete");
  await operator.getByLabel("Resolution note").fill("The demo settlement review is complete.");
  await mutate(operator,"PATCH",()=>button(operator,"Confirm resolution").click());
  const closed=await mutate(merchant,"PATCH",()=>button(phone,"Confirm").click());
  assert.equal(caseRecord(closed).status,"Closed");
  assert.equal(caseRecord(closed).handoff,undefined);
  assert.ok(!closed.messages.some(m=>m.ticketId===ticketId && m.internal));
  console.log("PASS",choice,ticketId,opsCaseUrl);
}).catch(error=>{console.error(error);process.exitCode=1});
