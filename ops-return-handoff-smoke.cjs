const assert = require("node:assert/strict");
const {setTimeout:wait} = require("node:timers/promises");
const runHandoff = require("./ops-handoff-timeout-smoke.cjs");

const [merchantSite, opsSite, choice] = process.argv.slice(2);
assert.ok(["take","reassign","supervisor","supervisor-reassign","supervisor-takeover"].includes(choice), "Choose take, reassign or supervisor");
runHandoff(merchantSite, opsSite, async ({
  neha, amit, diya, frame, first, ticketId, opsCaseUrl, merchantCaseUrl, button, bell,
  alertRow, capture, caseRecord, events, mutate, merchant, phone, agentSession,
}) => {
  const supervisor = choice.startsWith("supervisor") ? await agentSession("Supervisor") : undefined;
  const clients = [neha, amit, diya, frame];
  if (supervisor) clients.push(supervisor);
  await Promise.all(clients.map(p=>p.goto("about:blank")));
  assert.ok(Date.now() < first.acceptDueAt);
  console.log("Disconnected before the handoff deadlines", ticketId);
  await wait(Math.max(0,first.acceptDueAt + (supervisor ? 150000 : 85000) - Date.now()));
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
  assert.equal(caseRecord(state).assignedTo,supervisor ? "Supervisor" : "Neha");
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
  if (supervisor) {
    const alerts = events(state,"supervisor_review");
    assert.equal(alerts.length,1);
    assert.equal(alerts[0].processedBy,"scheduler");
    assert.equal(alerts[0].previousHandoffId,returned[0].id);
    assert.ok(alerts[0].createdAt >= returned[0].createdAt + 60000 && alerts[0].createdAt <= resumed);
    assert.equal(await button(neha,"Take ticket back").count(),0);
    assert.equal(await button(neha,"Reassign handoff").count(),0);
    await supervisor.goto(opsCaseUrl);
    await bell(supervisor,true);
    const review=alertRow(supervisor,"Supervisor assignment needed");
    await review.waitFor();
    await capture(supervisor,"supervisor-alert");
    await review.click();
    await button(supervisor,"Assign ticket").click();
    await supervisor.getByLabel("Reassign to").selectOption("Amit");
    await supervisor.getByLabel("Reassignment reason").fill("Demo supervisor review");
    const assigned=await mutate(supervisor,"PATCH",()=>button(supervisor,"Confirm reassignment").click());
    assert.equal(events(assigned,"supervisor_assigned").length,1);
    assert.equal(caseRecord(assigned).handoff.fromAgent,"Supervisor");
    await amit.reload();
    await bell(amit,true);
    await alertRow(amit,"Handoff from Supervisor").click();
    if(choice==="supervisor-reassign" || choice==="supervisor-takeover"){
      const firstAssignment=caseRecord(assigned).handoff;
      await Promise.all(clients.map(p=>p.goto("about:blank")));
      assert.ok(Date.now()<firstAssignment.acceptDueAt);
      console.log("Waiting for supervisor assignment deadline",ticketId,new Date(firstAssignment.acceptDueAt).toISOString());
      await wait(Math.max(0,firstAssignment.acceptDueAt + 20000 - Date.now()));
      const reopened=Date.now();
      const [snapshot]=await Promise.all([
        supervisor.waitForResponse(r=>new URL(r.url()).pathname==="/api/tickets" && r.ok() && r.request().method()==="GET"),
        supervisor.goto(opsCaseUrl),
      ]);
      const overdue=events(await snapshot.json(),"supervisor_assignment_overdue");
      assert.equal(overdue.length,1);
      assert.equal(overdue[0].handoffId,firstAssignment.id);
      assert.equal(overdue[0].processedBy,"scheduler");
      assert.ok(overdue[0].createdAt >= firstAssignment.acceptDueAt && overdue[0].createdAt<=reopened);
      await bell(supervisor,true);
      const notice=alertRow(supervisor,"Handoff overdue · Amit");
      assert.equal(await notice.count(),1);
      await capture(supervisor,"supervisor-overdue-amit");
      await notice.click();
      await button(supervisor,"Reassign handoff").click();
      await supervisor.getByLabel("Reassign to").selectOption("Diya");
      await supervisor.getByLabel("Reassignment reason").fill("Demo supervisor follow-up");
      const redirected=await mutate(supervisor,"PATCH",()=>button(supervisor,"Confirm reassignment").click());
      assert.equal(caseRecord(redirected).handoff.toAgent,"Diya");
      assert.equal(caseRecord(redirected).handoff.acceptDueAt-caseRecord(redirected).handoff.createdAt,60000);
      await Promise.all([amit.goto(opsCaseUrl),diya.goto(opsCaseUrl),frame.goto(merchantCaseUrl)]);
      await amit.getByText("Handoff reassigned",{exact:true}).waitFor();
      assert.equal(await button(amit,"Accept handoff").count(),0);
      await bell(diya,true);
      await alertRow(diya,"Handoff from Supervisor").click();
      if(choice==="supervisor-takeover"){
        const second=caseRecord(redirected).handoff;
        assert.equal(await button(supervisor,"Take over ticket").count(),0);
        await Promise.all(clients.map(p=>p.goto("about:blank")));
        assert.ok(Date.now()<second.acceptDueAt);
        console.log("Waiting for Diya's deadline",ticketId);
        await wait(Math.max(0,second.acceptDueAt+18000-Date.now()));
        const resumed=Date.now();
        const [response]=await Promise.all([
          supervisor.waitForResponse(r=>new URL(r.url()).pathname==="/api/tickets" && r.ok() && r.request().method()==="GET"),supervisor.goto(opsCaseUrl)]);
        const reminders=events(await response.json(),"supervisor_assignment_overdue").filter(m=>m.handoffId===second.id);
        assert.equal(reminders.length,1);assert.equal(reminders[0].processedBy,"scheduler");
        assert.ok(reminders[0].createdAt>=second.acceptDueAt && reminders[0].createdAt<=resumed);
        await bell(supervisor,true);
        await alertRow(supervisor,"Handoff overdue · Diya").click();
        const owned=await mutate(supervisor,"PATCH",()=>button(supervisor,"Take over ticket").click());
        assert.equal(caseRecord(owned).assignedTo,"Supervisor");
        assert.equal(events(owned,"supervisor_takeover").length,1);
        await Promise.all([diya.goto(opsCaseUrl),frame.goto(merchantCaseUrl)]);
        await diya.getByText("Supervisor took ownership",{exact:true}).waitFor();
        assert.equal(await button(diya,"Accept handoff").count(),0);
        await capture(supervisor,"supervisor-takeover");
        operator=supervisor;
      } else {
        await mutate(diya,"PATCH",()=>button(diya,"Accept handoff").click());
        operator=diya;
      }
    } else {
      await mutate(amit,"PATCH",()=>button(amit,"Accept handoff").click());
      operator=amit;
    }
  } else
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
