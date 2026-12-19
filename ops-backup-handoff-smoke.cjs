const assert = require("node:assert/strict");
const { setTimeout: wait } = require("node:timers/promises");
const runHandoff = require("./ops-handoff-timeout-smoke.cjs");

// Run with explicit merchant and Ops site URLs. Creates and closes one labelled demo ticket.
async function run(merchantSite, opsSite) {
  const grace = Number(process.env.SAATHI_BACKUP_SETTLE_MS ?? 25000);
  assert.ok(Number.isFinite(grace) && grace >= 0 && grace <= 600000, "Invalid scheduler wait.");
  let proof;
  await runHandoff(merchantSite, opsSite, async ({
    neha, amit, diya, frame, first, ticketId, opsCaseUrl, merchantCaseUrl,
    button, bell, alertRow, capture, caseRecord, events,
  }) => {
    assert.equal(first.backupAgent, "Diya");
    const queueUrl = new URL(opsCaseUrl);
    queueUrl.hash = "/ops/my-tickets";
    // Preserve the four independent sessions while unloading every polling application.
    await Promise.all([frame, neha, amit, diya].map(client => client.goto("about:blank")));
    for (const client of [frame, neha, amit, diya]) assert.equal(client.url(), "about:blank");
    const parkedAt = Date.now();
    assert.ok(parkedAt < first.acceptDueAt, "All four clients must leave before the deadline.");
    console.log("PARKED", ticketId, "merchant and all three operator applications disconnected.");
    await wait(Math.max(0, first.acceptDueAt + grace - Date.now()));
    const resumedAt = Date.now();
    const [response] = await Promise.all([
      neha.waitForResponse(async r => {
        if (new URL(r.url()).pathname !== "/api/tickets" || !r.ok() || r.request().method() !== "GET") return false;
        return events(await r.json(),"handoff_backup_activated").length > 0;
      }),
      neha.goto(queueUrl.href),
    ]);
    const snapshot = await response.json();
    const next = caseRecord(snapshot);
    const activations = events(snapshot,"handoff_backup_activated");
    assert.equal(activations.length, 1);
    const event = activations[0];
    assert.equal(event.internal, true);
    assert.equal(event.previousHandoffId, first.id);
    assert.equal(event.fromAgent, "Neha");
    assert.equal(event.previousAgent, "Amit");
    assert.equal(event.toAgent, "Diya");
    assert.equal(next.assignedTo, "Diya");
    assert.equal(next.handoff.id, event.id);
    assert.notEqual(next.handoff.id, first.id);
    assert.equal(next.handoff.state, "pending");
    assert.ok(!next.handoff.backupAgent, "The replacement must not trigger another automatic transfer.");
    assert.equal(events(snapshot,"handoff_redirected").length, 0);
    proof = {processor:event.processedBy, processedAt:event.createdAt, parkedAt, resumedAt, due:first.acceptDueAt};
    console.log("ACTIVATED", ticketId, event.processedBy, new Date(event.createdAt).toISOString());
    // Bring the observer profiles back only after inspecting the first Ops snapshot.
    await Promise.all([amit.goto(opsCaseUrl), diya.goto(queueUrl.href), frame.goto(merchantCaseUrl)]);
    await Promise.all([neha,amit,diya].map(page => page.getByText("Shared demo tickets",{exact:true}).waitFor()));
    const title = "Backup assigned · Diya";
    await bell(neha,true);
    const notification = alertRow(neha,title);
    await notification.waitFor();
    assert.equal(await notification.count(),1);
    assert.equal(await alertRow(neha,"Handoff overdue · Amit").count(),0);
    await capture(neha,"automatic-backup-alert");
    await notification.click();
    await neha.locator(".oc-timeline").getByText("Backup assigned automatically",{exact:true}).waitFor();
    await capture(neha,"automatic-backup-timeline");
    await bell(neha,true);
    assert.equal(await notification.getByText("Unread",{exact:true}).count(),0);
    await bell(neha,false);
    for (const page of [amit,diya]) {
      await bell(page,true);
      assert.equal(await alertRow(page,title).count(),0);
      await bell(page,false);
    }
    await bell(diya,true);
    await alertRow(diya,"Handoff from Neha").waitFor();
    await capture(diya,"backup-recipient-alert");
    await bell(diya,false);
    await button(amit,"Accept handoff").waitFor({state:"hidden"});
    return next;
  });
  // Check delivery provenance after completing the case, even if fallback reconciliation ran.
  assert.equal(proof.processor,"scheduler","The case transferred, but scheduler delivery was not demonstrated.");
  assert.ok(proof.processedAt >= proof.due && proof.processedAt >= proof.parkedAt && proof.processedAt <= proof.resumedAt,
    "The scheduled transfer must happen during the disconnected interval.");
  console.log("PASS scheduled activation while every test client was disconnected.");
}
run(process.argv[2],process.argv[3]).catch(error => {console.error(error.stack || error.message);process.exitCode=1;});
