import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

// Isolated rendering and calculation checks. No live accounts or shared writes.
const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null } });
try {
  const { buildSupportDashboard, supportFilter } = await vite.ssrLoadModule("/supportDashboard.ts");
  const { default: Dashboard } = await vite.ssrLoadModule("/OpsSupportDashboard.tsx");
  const now = Date.UTC(2026, 11, 20, 8);
  const midnight = Date.UTC(2026, 11, 19, 18, 30);
  const ticket = (id, more = {}) => ({ id, assignedTo: "Neha", merchant: "Sample " + id,
    reason: "Missing payment", status: "Checking", createdAt: now - 3600000, updatedAt: now,
    slaDueAt: now + 3600000, ...more });
  const tickets = [
    ticket("late", { slaDueAt: now - 1 }),
    ticket("incoming", { handoff: { fromAgent: "Amit", toAgent: "Neha", state: "pending", createdAt: now - 1000 } }),
    ticket("done", { status: "Resolved" }),
    ticket("withdrawn", { status: "Withdrawn" }),
    ticket("yesterday", { status: "Closed", updatedAt: midnight - 1 }),
    ticket("at-midnight", { status: "Closed", updatedAt: midnight }),
    ticket("unrelated", { assignedTo: "Amit", merchant: "Unrelated private shop" }),
    ticket("sent", { assignedTo: "Amit", handoff: { fromAgent: "Neha", toAgent: "Amit", state: "pending", createdAt: now - 2000000 } }),
  ];
  const messages = [
    { id: "m1", ticketId: "late", text: "Sample merchant reply", sender: "merchant", createdAt: now },
    { id: "m2", ticketId: "unrelated", text: "Unrelated agent conversation", sender: "support", createdAt: now + 1 },
  ];
  const before = JSON.stringify({ tickets, messages });
  const model = buildSupportDashboard(tickets, messages, "Neha", now);
  assert.equal(model.groups.Open.length, 2);
  assert.deepEqual(model.groups.Overdue.map(t => t.id), ["late"]);
  assert.deepEqual(model.groups["Awaiting acceptance"].map(t => t.id), ["incoming"]);
  assert.deepEqual(model.groups["Needs follow-up"].map(t => t.id), ["sent"]);
  assert.deepEqual(model.groups["Completed today"].map(t => t.id), ["done", "at-midnight"]);
  assert.equal(model.groups.Completed.length, 4, "The existing completed inbox retains withdrawn cases");
  assert.deepEqual(model.attention.map(t => t.id), ["late", "incoming"]);
  assert.equal(model.week.reduce((sum, day) => sum + day.count, 0), 6);
  assert.deepEqual(model.activity.map(message => message.id), ["m1"]);
  assert.equal(JSON.stringify({ tickets, messages }), before, "Dashboard must not mutate ticket records");
  assert.equal(supportFilter("Overdue"), "Overdue");
  assert.equal(supportFilter("unknown"), "Open");
  assert.equal(buildSupportDashboard(tickets, messages, "Farah", now).mine.length, 0);
  console.log("PASS assigned counts, prioritisation, incoming and outgoing handoffs, IST day boundaries and agent isolation");

  const html = renderToStaticMarkup(React.createElement(Dashboard, { agent: "Neha", tickets, messages,
    openTickets() {}, openTicket() {}, openAssistant() {} }));
  for (const label of ["Support dashboard for Neha", "Your next cases", "Handoff desk", "Recent case activity", "Raised in the last 7 days"]) assert.ok(html.includes(label), label);
  assert.ok(!html.includes("Unrelated private shop"));
  assert.ok(!html.includes("Unrelated agent conversation"));
  const empty = renderToStaticMarkup(React.createElement(Dashboard, { agent: "Farah", tickets, messages,
    openTickets() {}, openTicket() {}, openAssistant() {} }));
  assert.ok(empty.includes("You’re all caught up"));
  assert.ok(!empty.includes("Sample merchant reply"));
  console.log("PASS dashboard rendering, empty state and no unrelated case or message exposure");
} finally { await vite.close(); }
