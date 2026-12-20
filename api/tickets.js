const { randomUUID } = require("node:crypto");
const { readIdentity } = require("../lib/operations-session");
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const active = status => status === "Received" || status === "Checking";
const agents = require("../ops-team.json").map(member=>member.name);
const supervisor = "Supervisor";
const acceptanceWindow = ticket => ticket.demoSla ? 60000 : 1800000;
const acceptanceDeadline = (ticket, handoff) => handoff.acceptDueAt ?? handoff.createdAt + acceptanceWindow(ticket);
const money = paise => paise / 100;
const paise = amount => Math.round(amount * 100);

class RequestError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
function check(valid, message, status = 400) {
  if (!valid) throw new RequestError(status, message);
}
function string(value, label, limit, optional = false) {
  if (optional && value == null) return "";
  check(typeof value === "string" && value.length <= limit && (optional || value.trim()), "Check " + label + ".");
  return value.trim();
}
function amount(value, label) {
  check(typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100000000 &&
    Math.abs(value * 100 - paise(value)) < 0.00001, "Check " + label + ".");
  return value;
}

async function readLedger(willWrite) {
  return require("../lib/shared-ticket-store.cjs").readLedger(willWrite);
}
// A demo sign-in only grants access to cases explicitly submitted to the public demo.
function canRead(ticket, audience, ledger) {
  if (audience.role === "merchant") return ticket.owner === audience.owner;
  if ((ticket.liveDemo === true) !== audience.demo) return false;
  if (audience.access === "super-admin" || ticket.assignedTo === audience.actor) return true;
  const h = ticket.handoff;
  if (h?.state === "pending" && [h.fromAgent,h.toAgent,h.returnTo,h.backupAgent].includes(audience.actor)) return true;
  return ledger.messages.some(m => m.ticketId === ticket.id && m.internal && m.fromAgent === audience.actor &&
    ["handoff_backup_activated", "handoff_returned"].includes(m.kind));
}
function snapshot(ledger, audience) {
  const {role} = audience;
  const selected = ledger.tickets.filter(t => canRead(t, audience, ledger));
  const ids = new Set(selected.map(t => t.id));
  return {
    tickets: selected.map(({ owner: hidden, handoff, ...ticket }) =>
      role === "ops" && handoff ? { ...ticket, handoff: {...handoff, acceptDueAt: handoff.supervisorReview ? undefined : acceptanceDeadline(ticket, handoff)} } : role === "merchant" && ticket.assignedTo === supervisor ? {...ticket, assignedTo: undefined} : ticket),
    messages: ledger.messages.filter(m => ids.has(m.ticketId) && (role === "ops" || !m.internal)),
  };
}
function addMessage(ledger, ticket, sender, text, internal = false) {
  ledger.messages.push({ id: randomUUID(), ticketId: ticket.id, createdAt: ticket.updatedAt, sender, internal, text });
}
function needsSupervisorReminder(handoff) {
  return handoff.fromAgent === supervisor && agents.includes(handoff.toAgent) && !handoff.remindedAt;
}
function backupIsDue(ticket, now) {
  const handoff = ticket.handoff;
  return active(ticket.status) && handoff?.state === "pending" && ticket.assignedTo === handoff.toAgent &&
    (needsSupervisorReminder(handoff) || handoff.returnedFrom || handoff.returnTo === handoff.fromAgent && agents.includes(handoff.returnTo) || agents.includes(handoff.backupAgent) && handoff.backupAgent !== handoff.toAgent &&
    handoff.backupAgent !== handoff.fromAgent) && now >= acceptanceDeadline(ticket, handoff);
}
async function activateBackup(ledger, ticket, processedBy, now) {
  const previous = ticket.handoff;
  if (needsSupervisorReminder(previous)) {
    previous.remindedAt = now;
    ticket.updatedAt = Math.max(now, ticket.updatedAt + 1);
    ticket.version++;
    ledger.messages.push({id:randomUUID(), ticketId:ticket.id, createdAt:now, sender:"system", internal:true,
      kind:"supervisor_assignment_overdue", handoffId:previous.id, fromAgent:supervisor, toAgent:previous.toAgent, processedBy,
      text:previous.toAgent + " missed the acceptance deadline. The supervisor can reassign this handoff."});
    return;
  }
  const review = Boolean(previous.returnedFrom);
  const returning = Boolean(previous.returnTo);
  ticket.assignedTo = review ? supervisor : previous.returnTo || previous.backupAgent;
  ticket.updatedAt = Math.max(now, ticket.updatedAt + 1);
  ticket.version++;
  // A backup transfer is single-use. The new recipient gets a full window
  // from the committed transfer, including when a scheduled check was late.
  ticket.handoff = { id: randomUUID(), state: "pending", fromAgent: previous.fromAgent,
    toAgent: ticket.assignedTo, createdAt: ticket.updatedAt, ...(review ? {supervisorReview:true} : returning ? {returnedFrom: previous.toAgent, acceptDueAt:ticket.updatedAt + acceptanceWindow(ticket)} : {returnTo: previous.fromAgent, acceptDueAt: ticket.updatedAt + acceptanceWindow(ticket)}) };
  if (!review) await require("../backup-queue.cjs").scheduleBackup(ticket.id, ticket.handoff);
  ledger.messages.push({id: ticket.handoff.id, ticketId: ticket.id, createdAt: ticket.updatedAt,
    internal: true, sender: "system", kind: review ? "supervisor_review" : returning ? "handoff_returned" : "handoff_backup_activated", processedBy,
    fromAgent: previous.fromAgent, previousHandoffId: previous.id, previousAgent: previous.toAgent,
    toAgent: ticket.assignedTo, text: review ? previous.toAgent + " missed the decision deadline. A supervisor must assign the ticket." : returning ? previous.toAgent + " missed the backup deadline. The ticket returned to " + ticket.assignedTo + " for a decision." : previous.toAgent + " missed the acceptance deadline. The ticket went automatically to " +
      ticket.assignedTo + ", the backup selected by " + previous.fromAgent + "."});
}
function createTicket(ledger, body, owner) {
  check(body.liveDemo === undefined || typeof body.liveDemo === "boolean", "Choose a ticket destination.");
  check(body.demoSla === undefined || typeof body.demoSla === "boolean", "Check the demo deadline.");
  const merchant = string(body.merchant, "store name", 150);
  const city = string(body.city, "city", 120, true);
  const reason = string(body.reason, "reason", 180);
  const note = string(body.note, "note", 1500, true);
  const merchantId = string(body.merchantId ?? "M0", "merchant ID", 100);
  let settlement;
  if (body.settlement != null) {
    const s = body.settlement;
    const id = string(s.id, "settlement ID", 80);
    const duplicate = ledger.tickets.find(t => t.owner === owner && t.merchantId === merchantId &&
      t.settlementId === id && (active(t.status) || t.status === "Resolved"));
    if (duplicate) {
      check((duplicate.liveDemo === true) === (body.liveDemo === true), "This settlement already has a ticket in another queue. Refresh your tickets.", 409);
      return duplicate.id;
    }
    const expected = amount(s.expected, "expected settlement");
    const net = amount(s.net, "net settlement");
    settlement = { id, expected, net, merchantId, gross: amount(s.gross ?? expected, "gross settlement"),
      date: string(s.date, "settlement date", 24, true), status: string(s.status || "Paid", "settlement status", 40) };
  }
  const now = Date.now();
  const ticket = {
    id: "TKT-L-" + randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase(),
    version: 1, owner, ...(body.liveDemo === true ? {liveDemo: true} : {}), merchantId, merchant, city, category: settlement ? "Settlement" : "Other",
    reason, note, settlementId: settlement?.id, settlement,
    amount: settlement ? money(Math.max(0, paise(settlement.expected) - paise(settlement.net))) : 0,
    status: "Received", priority: "Normal", assignedTo: "Neha", createdAt: now, updatedAt: now,
    slaDueAt: now + (body.demoSla ? 60000 : 86400000), ...(body.demoSla ? {demoSla: true} : {}),
  };
  ledger.tickets.unshift(ticket);
  addMessage(ledger, ticket, "system", "Received");
  return ticket.id;
}
function updateTicket(ledger, body, audience, handoffId) {
  const {role} = audience;
  const ticket = ledger.tickets.find(t => t.id === body.ticketId && canRead(t, audience, ledger));
  check(ticket, "Ticket unavailable.", 404);
  if (audience.access === "agent") {
    check(ticket.assignedTo === audience.actor || (body.action === "redirectHandoff" && ticket.handoff?.fromAgent === audience.actor),
      "Only the assigned agent can change this ticket.", 403);
    check(body.patch?.assignedTo === undefined, "Only a supervisor can assign a ticket.", 403);
  }
  check(Number.isSafeInteger(body.expectedVersion) && body.expectedVersion > 0, "Check the ticket version.");
  if (body.expectedVersion > ticket.version) throw new RequestError(409, "Waiting for the latest ticket version.", "read_behind");
  const handoff = ticket.handoff;
  if (backupIsDue(ticket, Date.now())) throw new RequestError(409, "The acceptance deadline has passed.", "backup_due");
  if (body.action === "takeOver") {
    check(role === "ops" && body.actor === supervisor, "Only the supervisor can take over.", 403);
    check(body.expectedVersion === ticket.version && active(ticket.status) && handoff?.state === "pending" &&
      ticket.assignedTo === handoff.toAgent && handoff.fromAgent === supervisor && Date.now() >= acceptanceDeadline(ticket,handoff) &&
      ledger.messages.some(m=>m.ticketId===ticket.id && m.id===handoff.id && m.kind==="handoff_redirected"),
      "Only an overdue supervisor reassignment can be taken over.",409);
    ticket.version++;
    ticket.updatedAt = Math.max(Date.now(),ticket.updatedAt+1);
    ticket.assignedTo = supervisor;
    ticket.handoff = {id:randomUUID(),fromAgent:handoff.toAgent,toAgent:supervisor,state:"accepted",takenOver:true,
      createdAt:ticket.updatedAt,acceptedAt:ticket.updatedAt};
    ledger.messages.push({id:ticket.handoff.id,ticketId:ticket.id,createdAt:ticket.updatedAt,internal:true,sender:"support",
      kind:"supervisor_takeover",previousHandoffId:handoff.id,fromAgent:handoff.toAgent,toAgent:supervisor,
      text:"Supervisor took over the overdue handoff from " + handoff.toAgent + "."});
    return ticket.id;
  }
  const resolvingOwnCase = role === "ops" && handoff?.takenOver && ticket.assignedTo === supervisor &&
    body.status === "Resolved" && !body.appendOnly && !body.internal && !Object.keys(body.patch || {}).length;
  if (role === "ops" && body.actor === supervisor && handoff) {
    check(body.action === "redirectHandoff" || resolvingOwnCase, "This handoff requires action from its assigned agent.", 403);
  }
  if (body.action === "acceptHandoff") {
    check(role === "ops", "This action requires the Operations portal.", 403);
    check(body.expectedVersion === ticket.version, "This ticket changed. Review the latest details and try again.", 409);
    check(active(ticket.status) && handoff?.state === "pending", "This ticket has no handoff awaiting acceptance.", 409);
    check(body.actor === handoff.toAgent && body.actor === ticket.assignedTo, "Only the receiving agent can accept this handoff.", 403);
    ticket.updatedAt = Math.max(Date.now(), ticket.updatedAt + 1);
    ticket.version++;
    handoff.state = "accepted";
    handoff.acceptedAt = ticket.updatedAt;
    ledger.messages.push({ id: randomUUID(), ticketId: ticket.id, createdAt: ticket.updatedAt, internal: true,
      sender: "support", kind: "handoff_accepted", handoffId: handoff.id, fromAgent: handoff.fromAgent,
      toAgent: body.actor, text: handoff.returnedFrom ? body.actor + " took back the ticket." : body.actor + " accepted the handoff from " + handoff.fromAgent + "." });
    return ticket.id;
  }
  const redirect = body.action === "redirectHandoff";
  if (!redirect && role === "ops" && handoff && active(ticket.status)) {
    check(handoff.state === "accepted", "The receiving agent must accept this handoff first.", 409);
    check(body.actor === ticket.assignedTo, "Only the assigned agent can update this handed-off ticket.", 403);
    check(body.patch?.assignedTo === undefined, "To move this case again, escalate it to another agent.", 409);
  }
  if (redirect || body.action === "escalate") {
    check(role === "ops", "This action requires the Operations portal.", 403);
    check(body.expectedVersion === ticket.version, "This ticket changed. Review the latest details and try again.", 409);
    if (redirect) {
      check(active(ticket.status) && handoff?.state === "pending" && ticket.assignedTo === handoff.toAgent,
        "This handoff is no longer awaiting acceptance.", 409);
      check(handoff.supervisorReview ? body.actor === supervisor : body.actor === handoff.fromAgent, "Only the sending agent can reassign this handoff.", 403);
      check(handoff.supervisorReview || handoff.returnedFrom || Date.now() >= acceptanceDeadline(ticket, handoff), "The acceptance deadline has not passed.", 409);
    } else {
      check(active(ticket.status) && Number.isFinite(ticket.slaDueAt) && ticket.slaDueAt < Date.now(),
        "Only open tickets past their response deadline can be escalated.", 409);
      check(agents.includes(body.actor) && body.actor === ticket.assignedTo, "Only the assigned agent can escalate this ticket.", 403);
    }
    const next = body.assignedTo;
    check(agents.includes(next) && next !== ticket.assignedTo && next !== body.actor, "Choose a different receiving agent.");
    const backup = body.backupAgent;
    if (backup !== undefined) check(!redirect && agents.includes(backup) && backup !== next && backup !== body.actor,
      "Choose a backup agent different from the sender and recipient.");
    const reason = string(body.reason, "handoff reason", 400);
    ticket.assignedTo = next;
    ticket.priority = "High";
    ticket.version++;
    ticket.updatedAt = Math.max(Date.now(), ticket.updatedAt + 1);
    ticket.handoff = {id: handoffId, state: "pending", fromAgent: body.actor, toAgent: next, createdAt: ticket.updatedAt,
      acceptDueAt: ticket.updatedAt + acceptanceWindow(ticket), ...(backup ? {backupAgent:backup} : {})};
    ledger.messages.push({id: ticket.handoff.id, ticketId: ticket.id, createdAt: ticket.updatedAt,
      internal: true, sender: "support", kind: redirect && handoff.supervisorReview ? "supervisor_assigned" : redirect ? "handoff_redirected" : "escalation", fromAgent: body.actor, toAgent: next, reason,
      ...(backup ? {backupAgent:backup} : {}),
      ...(redirect ? {previousHandoffId: handoff.id, previousAgent: handoff.toAgent} : {}),
      text: redirect && handoff.supervisorReview ? "Supervisor assigned the ticket to " + next + ". " + reason : redirect ? body.actor + " reassigned the unaccepted handoff from " + handoff.toAgent + " to " + next + ". " + reason
        : "Overdue escalation · " + body.actor + " → " + next + " · " + reason});
    return ticket.id;
  }
  const patch = body.patch ?? {};
  check(typeof patch === "object" && !Array.isArray(patch) &&
    Object.keys(patch).every(key => ["refund","assignedTo","priority"].includes(key)), "Unsupported ticket update.");
  const append = body.appendOnly === true;
  if (append) check(active(body.status) && active(ticket.status) && !Object.keys(patch).length,
    "You can only append a message to an open ticket.", 409);
  if (!append && body.expectedVersion !== ticket.version)
    throw new RequestError(409, "This ticket changed. Review the latest details and try again.", "ticket_changed");
  const status = append ? ticket.status : body.status;
  const text = string(body.text, "message", 1600);
  const internal = body.internal ?? false;
  check(typeof internal === "boolean", "Check message visibility.");
  if (role === "merchant") {
    check(!internal && Object.keys(patch).length === 0, "This action requires the Operations portal.", 403);
    const canReply = active(ticket.status) && (status === ticket.status || status === "Withdrawn");
    check(canReply || (ticket.status === "Resolved" && status === "Closed"), "This action is unavailable for this ticket.", 409);
  } else {
    check(active(ticket.status) && [ticket.status, "Checking", "Resolved"].includes(status),
      "This ticket is no longer open for that action.", 409);
    if (patch.assignedTo !== undefined) {
      check(agents.includes(patch.assignedTo), "Choose a current agent.");
      ticket.assignedTo = patch.assignedTo;
    }
    if (patch.priority !== undefined) {
      check(patch.priority === "High", "Choose a valid priority.");
      ticket.priority = patch.priority;
    }
    if (patch.refund !== undefined) {
      const refund = amount(patch.refund, "refund amount");
      check(!internal && status === "Checking" && ticket.settlement && refund > 0 && refund <= ticket.amount,
        "The refund must be within the linked settlement dispute.");
      check(!ticket.refund && !ticket.adjusted, "A refund has already been approved.", 409);
      ticket.refund = refund;
    }
    if (status === "Resolved") {
      check(!internal, "The resolution must be visible to the merchant.");
      if (ticket.refund && !ticket.adjusted) {
        ticket.adjusted = ticket.refund;
        ticket.settlement.net = money(paise(ticket.settlement.net) + paise(ticket.adjusted));
        ticket.settlement.adjustment = ticket.adjusted;
      }
    }
  }
  ticket.status = status;
  if (status === "Withdrawn" && handoff?.state === "pending") delete ticket.handoff;
  ticket.updatedAt = Math.max(Date.now(), ticket.updatedAt + 1);
  ticket.version++;
  addMessage(ledger, ticket, role === "ops" ? "support" : "merchant", text, internal);
  return ticket.id;
}

async function commitLedger(ledger, etag) {
  check(Buffer.byteLength(JSON.stringify(ledger)) <= 3500000, "The shared demo store has reached its workspace limit.", 507);
  return require("../lib/shared-ticket-store.cjs").commitLedger(ledger, etag);
}

async function serve(req) {
  const method = req.method;
  check(["GET","POST","PATCH"].includes(method), "Unsupported method.", 405);
  let body = {};
  if (method !== "GET") {
    check(/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""), "Send a JSON request.", 415);
    try { body = typeof req.body === "string" ? JSON.parse(req.body) : req.body; }
    catch { throw new RequestError(400, "Invalid JSON."); }
    check(body && typeof body === "object" && !Array.isArray(body), "Send an object.");
    check(Buffer.byteLength(JSON.stringify(body)) <= 16384, "Ticket request is too large.", 413);
  }
  const channel = method === "GET" ? new URL(req.url, "http://local").searchParams.get("role") : body.role;
  const demo = channel === "demo";
  const role = demo ? "ops" : channel;
  check(role === "merchant" || role === "ops", "Choose a ticket queue.");
  const owner = req.headers["x-saathi-merchant"];
  const audience = {role, owner, demo};
  if (role === "ops") {
    check(process.env.SAATHI_APP === "ops", "Open the separate Operations portal.", 403);
    const identity = readIdentity(req);
    check(identity?.role === (demo ? "demo" : "operator"), "Sign in to the matching Operations workspace.", 401);
    audience.access = identity.access;
    audience.actor = identity.actor;
    if (method !== "GET") {
      check(req.headers.origin === `https://${req.headers.host}`, "Use the Operations portal to update tickets.", 403);
      body = { ...body, actor: identity.actor };
    }
  }
  else check(typeof owner === "string" && uuidPattern.test(owner), "Merchant demo session required.", 401);
  if (method === "GET" && new URL(req.url, "http://local").searchParams.get("storage") === "summary") {
    check(channel === "ops" && process.env.SAATHI_NETLIFY === "1", "Operator sign-in required.", 403);
    return { storage: await require("../lib/shared-ticket-store.cjs").readStorageSummary() };
  }
  if (method === "POST") check(role === "merchant" && body.action === "create", "Only merchants can raise tickets.", 403);
  if (method !== "GET") check(typeof body.requestId === "string" && uuidPattern.test(body.requestId), "Request identifier required.");
  const handoffId = body.action === "escalate" || body.action === "redirectHandoff" ? randomUUID() : undefined;
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 80 * 2 ** (attempt - 1) + Math.random() * 50));
    let {ledger, etag} = await readLedger(method !== "GET");
    // Reads leave time for the scheduled function, then catch up after missed delivery.
    // A mutation always uses the actual deadline before checking its version.
    const grace = method === "GET" ? 30000 : 0;
    if (method === "GET" && ledger.tickets.some(ticket => backupIsDue(ticket, Date.now() - grace))) {
      ({ledger, etag} = await readLedger(true));
    }
    const now = Date.now();
    const due = method !== "GET" || etag ? ledger.tickets.filter(ticket => backupIsDue(ticket, now - grace)) : [];
    if (due.length) {
      for (const ticket of due) await activateBackup(ledger, ticket, "request", now);
      if (!await commitLedger(ledger, etag)) continue;
      // The transition must persist even when a stale mutation is subsequently
      // rejected. Re-read its new revision before applying a user change.
      if (method !== "GET") continue;
    }
    if (method === "GET") return snapshot(ledger, audience);
    const receiptKey = (role === "merchant" ? owner : channel + ":" + audience.actor) + ":" + body.requestId;
    if (ledger.receipts[receiptKey]) {
      const ticketId = ledger.receipts[receiptKey];
      if (method === "PATCH") check(ticketId === body.ticketId, "Request identifier already used.", 409);
      return { ...snapshot(ledger, audience), ticketId };
    }
    let ticketId;
    try {
      ticketId = method === "POST" ? createTicket(ledger, body, owner) : updateTicket(ledger, body, audience, handoffId);
    } catch (error) {
      if ((error.code === "read_behind" || error.code === "backup_due") && attempt < 5) continue;
      throw error;
    }
    ledger.receipts[receiptKey] = ticketId;
    if ((body.action === "escalate" && body.backupAgent) || (body.action === "redirectHandoff" && body.actor === supervisor)) {
      const handoff = ledger.tickets.find(ticket => ticket.id === ticketId).handoff;
      // Schedule before persisting: never confirm a handoff with no deadline
      // job. An orphaned delivery is harmless because the worker matches IDs.
      await require("../backup-queue.cjs").scheduleBackup(ticketId, handoff);
    }
    if (await commitLedger(ledger, etag)) return { ...snapshot(ledger, audience), ticketId };
  }
  throw new RequestError(409, "The queue changed. Refresh and try again.", "queue_changed");
}

async function forwardLegacyMerchant(req, res) {
  check(process.env.VERCEL_ENV === "production", "Use the production merchant site for shared tickets.", 403);
  check(!process.env.SAATHI_APP || process.env.SAATHI_APP === "merchant",
    "Open https://saathi-operations.netlify.app/operations and sign in to manage tickets.", 410);
  const { default: merchantTickets } = await import("../merchant/functions/tickets.mjs");
  const headers = new Headers();
  for (const name of ["content-type", "content-length", "x-saathi-merchant"]) {
    if (req.headers[name]) headers.set(name, req.headers[name]);
  }
  const body = !["GET", "HEAD"].includes(req.method) && req.body !== undefined
    ? (typeof req.body === "string" || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body)) : undefined;
  const upstream = await merchantTickets(new Request(new URL(req.url, "https://paisatrace-ai.vercel.app"), {
    method: req.method, headers, body,
  }));
  for (const [name, value] of upstream.headers) res.setHeader(name, value);
  return res.status(upstream.status).end(await upstream.text());
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!["GET", "POST", "PATCH"].includes(req.method)) res.setHeader("Allow", "GET, POST, PATCH");
  try {
    if (process.env.VERCEL && !process.env.SAATHI_NETLIFY) return await forwardLegacyMerchant(req, res);
    return res.status(200).json(await serve(req));
  } catch (error) {
    if (error instanceof RequestError) return res.status(error.status).json({ error: error.message, code: error.code });
    if (error.status === 507) return res.status(507).json({ error: "The shared demo store has reached its workspace limit." });
    console.error("Saathi private ticket store unavailable", error.name);
    return res.status(503).json({ error: "The shared ticket service is unavailable. Please try again." });
  }
};

// Called by the Netlify scheduled function even when all demo sessions are closed.
module.exports.processBackupDeadline = async function processBackupDeadline(ticketId, handoffId) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const {ledger, etag} = await readLedger(true);
    const ticket = ledger.tickets.find(t => t.id === ticketId);
    if (!ticket || !active(ticket.status) || ticket.handoff?.id !== handoffId ||
        ticket.handoff.state !== "pending" || !(needsSupervisorReminder(ticket.handoff) || ticket.handoff.backupAgent || ticket.handoff.returnTo || ticket.handoff.returnedFrom)) return;
    const now = Date.now();
    if (!backupIsDue(ticket, now)) throw new Error("Backup handoff is not due");
    await activateBackup(ledger, ticket, "scheduler", now);
    if (await commitLedger(ledger, etag)) return;
  }
  throw new Error("Shared ticket changed during backup processing");
};

module.exports.processDueHandoffs = async function processDueHandoffs() {
  const {ledger} = await readLedger(false);
  const due = ledger.tickets.filter(ticket => backupIsDue(ticket, Date.now()));
  for (const ticket of due) await module.exports.processBackupDeadline(ticket.id, ticket.handoff.id);
};
