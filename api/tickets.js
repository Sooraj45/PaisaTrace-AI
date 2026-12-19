const { randomUUID } = require("node:crypto");
const { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } = require("@vercel/blob");

// Shared by the two Vercel projects. Only synthetic tickets raised in the live
// demo go here. Browser fixtures and real payment systems are never imported.
const ledgerPath = "saathi-demo/v1/shared-tickets.json";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const active = status => status === "Received" || status === "Checking";
const agents = ["Neha", "Amit", "Diya"];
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
  // Use the object metadata's ETag for the write precondition. A private
  // download may have a representation-specific HTTP ETag (e.g. compression).
  // Read the metadata BEFORE the body: an intervening write then fails our
  // conditional put, even if the body already includes that intervening write.
  let etag = null;
  if (willWrite) {
    try {
      etag = (await head(ledgerPath)).etag;
      if (!etag) throw new Error("Shared store did not supply a metadata ETag");
    } catch (error) {
      if (!(error instanceof BlobNotFoundError)) throw error;
    }
  }
  const result = await get(ledgerPath, { access: "private", useCache: false });
  if (!result) return { ledger: { tickets: [], messages: [], receipts: {} }, etag: null };
  return { ledger: await new Response(result.stream).json(), etag };
}
function snapshot(ledger, role, owner) {
  const selected = ledger.tickets.filter(t => role === "ops" || t.owner === owner);
  const ids = new Set(selected.map(t => t.id));
  return {
    tickets: selected.map(({ owner: hidden, handoff, ...ticket }) =>
      role === "ops" && handoff ? { ...ticket, handoff: {...handoff, acceptDueAt: acceptanceDeadline(ticket, handoff)} } : ticket),
    messages: ledger.messages.filter(m => ids.has(m.ticketId) && (role === "ops" || !m.internal)),
  };
}
function addMessage(ledger, ticket, sender, text, internal = false) {
  ledger.messages.push({ id: randomUUID(), ticketId: ticket.id, createdAt: ticket.updatedAt, sender, internal, text });
}
function createTicket(ledger, body, owner) {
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
    if (duplicate) return duplicate.id;
    const expected = amount(s.expected, "expected settlement");
    const net = amount(s.net, "net settlement");
    settlement = { id, expected, net, merchantId, gross: amount(s.gross ?? expected, "gross settlement"),
      date: string(s.date, "settlement date", 24, true), status: string(s.status || "Paid", "settlement status", 40) };
  }
  const now = Date.now();
  const ticket = {
    id: "TKT-L-" + randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase(),
    version: 1, owner, merchantId, merchant, city, category: settlement ? "Settlement" : "Other",
    reason, note, settlementId: settlement?.id, settlement,
    amount: settlement ? money(Math.max(0, paise(settlement.expected) - paise(settlement.net))) : 0,
    status: "Received", priority: "Normal", assignedTo: "Neha", createdAt: now, updatedAt: now,
    slaDueAt: now + (body.demoSla ? 60000 : 86400000), ...(body.demoSla ? {demoSla: true} : {}),
  };
  ledger.tickets.unshift(ticket);
  addMessage(ledger, ticket, "system", "Received");
  return ticket.id;
}
function updateTicket(ledger, body, role, owner) {
  const ticket = ledger.tickets.find(t => t.id === body.ticketId && (role === "ops" || t.owner === owner));
  check(ticket, "Ticket unavailable.", 404);
  check(Number.isSafeInteger(body.expectedVersion) && body.expectedVersion > 0, "Check the ticket version.");
  if (body.expectedVersion > ticket.version) throw new RequestError(409, "Waiting for the latest ticket version.", "read_behind");
  const handoff = ticket.handoff;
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
      toAgent: body.actor, text: body.actor + " accepted the handoff from " + handoff.fromAgent + "." });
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
      check(agents.includes(body.actor) && body.actor === handoff.fromAgent, "Only the sending agent can reassign this handoff.", 403);
      check(Date.now() >= acceptanceDeadline(ticket, handoff), "The acceptance deadline has not passed.", 409);
    } else {
      check(active(ticket.status) && Number.isFinite(ticket.slaDueAt) && ticket.slaDueAt < Date.now(),
        "Only open tickets past their response deadline can be escalated.", 409);
      check(agents.includes(body.actor) && body.actor === ticket.assignedTo, "Only the assigned agent can escalate this ticket.", 403);
    }
    const next = body.assignedTo;
    check(agents.includes(next) && next !== ticket.assignedTo && next !== body.actor, "Choose a different receiving agent.");
    const reason = string(body.reason, "handoff reason", 400);
    ticket.assignedTo = next;
    ticket.priority = "High";
    ticket.version++;
    ticket.updatedAt = Math.max(Date.now(), ticket.updatedAt + 1);
    ticket.handoff = {id: randomUUID(), state: "pending", fromAgent: body.actor, toAgent: next, createdAt: ticket.updatedAt,
      acceptDueAt: ticket.updatedAt + acceptanceWindow(ticket)};
    ledger.messages.push({id: ticket.handoff.id, ticketId: ticket.id, createdAt: ticket.updatedAt,
      internal: true, sender: "support", kind: redirect ? "handoff_redirected" : "escalation", fromAgent: body.actor, toAgent: next, reason,
      ...(redirect ? {previousHandoffId: handoff.id, previousAgent: handoff.toAgent} : {}),
      text: redirect ? body.actor + " reassigned the unaccepted handoff from " + handoff.toAgent + " to " + next + ". " + reason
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
  const role = method === "GET" ? new URL(req.url, "http://local").searchParams.get("role") : body.role;
  check(role === "merchant" || role === "ops", "Choose a demo role.");
  const owner = req.headers["x-saathi-merchant"];
  if (role === "ops") check(process.env.SAATHI_APP === "ops", "Open the separate Operations portal.", 403);
  else check(typeof owner === "string" && uuidPattern.test(owner), "Merchant demo session required.", 401);
  if (method === "POST") check(role === "merchant" && body.action === "create", "Only merchants can raise tickets.", 403);
  if (method !== "GET") check(typeof body.requestId === "string" && uuidPattern.test(body.requestId), "Request identifier required.");
  if (role === "ops" && body.actor !== undefined) check(agents.includes(body.actor), "Choose a current demo agent.");
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 80 * 2 ** (attempt - 1) + Math.random() * 50));
    const {ledger, etag} = await readLedger(method !== "GET");
    if (method === "GET") return snapshot(ledger, role, owner);
    const receiptKey = (role === "merchant" ? owner : body.actor ? "ops:" + body.actor : "ops") + ":" + body.requestId;
    if (ledger.receipts[receiptKey]) return { ...snapshot(ledger, role, owner), ticketId: ledger.receipts[receiptKey] };
    let ticketId;
    try {
      ticketId = method === "POST" ? createTicket(ledger, body, owner) : updateTicket(ledger, body, role, owner);
    } catch (error) {
      if (error.code === "read_behind" && attempt < 5) continue;
      throw error;
    }
    ledger.receipts[receiptKey] = ticketId;
    const content = JSON.stringify(ledger);
    check(Buffer.byteLength(content) <= 3500000, "The shared demo store has reached its workspace limit.", 507);
    try {
      await put(ledgerPath, content, { access: "private", contentType: "application/json",
        addRandomSuffix: false, allowOverwrite: !!etag, ...(etag ? { ifMatch: etag } : {}) });
      return { ...snapshot(ledger, role, owner), ticketId };
    } catch (error) {
      // Two first writers can race to create the ledger, just as two later
      // writers can race to replace it. Re-read before retrying either case.
      if (!(error instanceof BlobPreconditionFailedError) && !(!etag && /already exists|allowOverwrite|overwrite existing/i.test(error.message))) throw error;
    }
  }
  throw new RequestError(409, "The queue changed. Refresh and try again.", "queue_changed");
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!["GET", "POST", "PATCH"].includes(req.method)) res.setHeader("Allow", "GET, POST, PATCH");
  try {
    return res.status(200).json(await serve(req));
  } catch (error) {
    if (error instanceof RequestError) return res.status(error.status).json({ error: error.message, code: error.code });
    console.error("Saathi private ticket store unavailable", error.name);
    return res.status(503).json({ error: "The shared ticket service is unavailable. Please try again." });
  }
};
