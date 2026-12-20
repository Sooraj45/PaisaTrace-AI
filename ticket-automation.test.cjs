const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, createHash } = require("node:crypto");
const { sessionCookie } = require("./lib/operations-session");
const tickets = require("./api/tickets");

test("automatic merchant support", async t => {
  process.env.SAATHI_APP = "ops";
  process.env.SAATHI_SESSION_SECRET = randomUUID();
  process.env.SAATHI_TICKET_AUTOMATION = "true";
  delete process.env.VERCEL; delete process.env.SAATHI_NETLIFY;
  delete process.env.SAATHI_SUPPORT_EVIDENCE_URL; delete process.env.SAATHI_SUPPORT_EVIDENCE_TOKEN;
  delete process.env.SAATHI_MERCHANT_CORRECTION_URL; delete process.env.SAATHI_MERCHANT_CORRECTION_TOKEN;
  let ledger = { tickets: [], messages: [], receipts: {} }, revision = 0;
  require.cache[require.resolve("./lib/shared-ticket-store.cjs")] = { exports: {
    readLedger: async () => ({ ledger: structuredClone(ledger), etag: String(revision) }),
    commitLedger: async (state, etag) => {
      if (etag !== String(revision)) return false;
      ledger = structuredClone(state); revision++; return true;
    },
  } };
  function client(role = "merchant", login = "admin@demo") {
    const owner = randomUUID();
    const call = async (body, status = 200) => {
      let code, result;
      await tickets({ method: body ? body.action === "create" ? "POST" : "PATCH" : "GET", url: "/api/tickets?role=" + role,
        headers: { origin: "https://saathi.test", host: "saathi.test", "content-type": "application/json",
          ...(role === "merchant" ? { "x-saathi-merchant": owner } : { cookie: sessionCookie(role === "ops" ? "operator" : "demo", login) }) },
        body: body && { role, requestId: randomUUID(), ...body } }, {
        setHeader() {}, status(n) { code = n; return this; }, json(data) { result = data; },
      });
      assert.equal(code, status, JSON.stringify(result)); return result;
    };
    call.owner = owner; return call;
  }
  const merchant = client(), unrelated = client(), admin = client("demo"), operator = client("ops", "ops@demo");
  const create = extra => ({ action: "create", liveDemo: true, merchant: "Sample store", city: "Demo city", reason: "Amount short", note: "Please explain the deductions.",
    settlement: { id: "S-" + randomUUID(), date: "2026-12-20", gross: 8450, expected: 8450, net: 8300, status: "Paid",
      breakdown: { mdr: 50, gst: 0, refunds: 100, chargebacks: 0, holds: 0, adjustment: 0 } }, ...extra });
  const get = (result, id) => result.tickets.find(t => t.id === id);
  await t.test("a high-value correction needs a scoped review and a separate completion receipt", async () => {
    const sample={action:"create",liveDemo:true,demoScenario:"high-value-approval"};
    const response=await merchant(sample), ticketId=response.ticketId;
    const pending=get(response,ticketId);
    assert.equal(pending.automation.payment.amountPaise,1250000);
    assert.equal(pending.status,"Received");
    const transcript=response.messages.filter(m=>m.ticketId===ticketId && !m.internal);
    assert.deepEqual(transcript.slice(-3).map(m=>m.kind),["saathi_auto_reply","expert_connection","expert_received"]);
    assert.match(transcript.at(-2).text,/connecting you with Neha/);
    assert.match(transcript.at(-1).text,/Neha.*support inbox/);
    assert.equal(get(await client("demo","neha@demo")(),ticketId).status,"Received");
    const review={action:"reviewCorrection",ticketId,expectedVersion:1,decision:"approve",checks:["identity","amount","bank"],text:"Reviewed the calculation."};
    await merchant(review,403);
    await client("demo","farah@demo")(review,404);
    await admin({...review,checks:["identity"]},400);
    await admin({ticketId,expectedVersion:1,status:"Resolved",text:"Resolve"},409);
    await admin({ticketId,expectedVersion:1,status:"Checking",text:"Refund",patch:{refund:12500}},409);
    const assigned=client("demo","neha@demo");
    const once={...review,requestId:randomUUID()};
    const approved=get(await assigned(once),ticketId);
    assert.equal(approved.automation.payment.status,"support_approved");
    assert.equal(approved.status,"Checking"); assert.equal(approved.settlement.net,17000);
    assert.equal(get(await assigned(once),ticketId).version,2);
    await admin(review,409);
    const complete={action:"reviewCorrection",ticketId,expectedVersion:2,decision:"complete",receiptChecked:true,text:"Demo correction recorded."};
    await admin(complete,400);
    await admin({...complete,receipt:"DEMO-CORRECTION",receiptChecked:false},400);
    const resolved=await assigned({...complete,receipt:"DEMO-CORRECTION"});
    assert.equal(get(resolved,ticketId).status,"Resolved");
    assert.equal(get(resolved,ticketId).settlement.net,17000);
    assert.equal(get(resolved,ticketId).automation.payment.reviewReceipt,"DEMO-CORRECTION");
    assert.deepEqual(resolved.messages.filter(m=>m.ticketId===ticketId && m.kind==="support_approval_review").map(m=>m.actor),["Neha","Neha"]);
    const visible=await merchant();
    assert.equal(visible.messages.some(m=>m.internal),false);
    assert.ok(visible.messages.some(m=>m.ticketId===ticketId && m.text.includes("DEMO-CORRECTION")));
    const second=await unrelated(sample);
    const declined=get(await admin({...review,ticketId:second.ticketId,decision:"decline",text:"The separate credit already accounts for this amount."}),second.ticketId);
    assert.equal(declined.status,"Resolved");assert.equal(declined.automation.payment.status,"support_declined");
    assert.equal(declined.refund,undefined);
  });
  await t.test("the public bank walkthrough has one simulated receipt and no private financial authority", async () => {
    const sample = {action:"create", liveDemo:true, demoScenario:"bank-credit-within-24h"};
    const response = await merchant({...sample, demoBankCredit:{amount:1,utr:"override"}});
    const ticket = get(await admin(),response.ticketId);
    assert.equal(ticket.demoBankCredit.amount,8300);
    assert.equal(ticket.demoBankCredit.utr,"DEMO-UTR-8300-20261220");
    assert.equal(ticket.demoBankCredit.settlementId,ticket.settlement.id);
    assert.equal(Date.parse(ticket.demoBankCredit.receivedAt)-Date.parse(ticket.payment.paidAt), (20*60+45)*60_000);
    assert.equal(ticket.verifiedTrace,undefined);
    assert.equal(ticket.automation.payment,undefined);
    assert.equal(get(await operator(),ticket.id),undefined);
    assert.equal((await merchant(sample)).ticketId,ticket.id);
    const lateSample = {...sample,demoScenario:"bank-credit-after-24h"};
    const lateResponse = await merchant(lateSample);
    const late = get(await admin(),lateResponse.ticketId);
    assert.notEqual(late.id,ticket.id);
    assert.equal(late.demoBankCredit.utr,"DEMO-UTR-8300-20261220-LATE");
    assert.equal(late.demoBankCredit.amount,8300);
    assert.equal(late.demoBankCredit.settlementId,late.settlement.id);
    assert.equal(Date.parse(late.demoBankCredit.receivedAt)-Date.parse(late.payment.paidAt), (26*60+30)*60_000);
    assert.equal(late.verifiedTrace,undefined);
    assert.equal(late.automation.payment,undefined);
    assert.equal(get(await operator(),late.id),undefined);
    assert.equal((await merchant(lateSample)).ticketId,late.id);
    await merchant({...lateSample,liveDemo:false},400);
    await merchant({...sample,demoScenario:"constructor"},400);
    await merchant({...sample,liveDemo:false},400);
    const normal = await merchant(create({demoBankCredit:ticket.demoBankCredit}));
    assert.equal(get(normal,normal.ticketId).demoBankCredit,undefined);
  });
  await t.test("tickets retain only the referenced payment fields and ignore client bank claims", async () => {
    const payment = {id:"TX-sample",amount:340,status:"Success",method:"UPI",createdAt:"2026-12-20",
      customerName:"private",accountNumber:"123456789",utr:"untrusted"};
    const response = await merchant(create({payment,referenceId:payment.id,settlement:undefined,verifiedTrace:{bankCredit:{amount:340}}}));
    const received = get(response,response.ticketId);
    assert.deepEqual(received.payment,{id:payment.id,amount:340,status:"Success",method:"UPI",createdAt:"2026-12-20"});
    assert.equal(received.verifiedTrace,undefined);
    await merchant(create({payment,referenceId:"TX-different"}),400);
  });
  const request = create({ requestId: randomUUID() });
  const result = await merchant(request), id = result.ticketId;

  await t.test("an exact shared demo deduction receives one labelled answer with no credit", async () => {
    const ticket = get(result, id);
    assert.equal(ticket.status, "Resolved"); assert.equal(ticket.version, 1);
    assert.equal(ticket.automation.state, "resolved"); assert.equal(ticket.automation.source, "submitted_demo");
    assert.equal(ticket.refund, undefined); assert.equal(ticket.adjusted, undefined);
    assert.equal(ticket.settlement.net, 8300);
    const message = result.messages.find(m => m.ticketId === id && m.automated);
    assert.match(message.text, /demo settlement/); assert.match(message.text, /₹150/);
    assert.match(message.text, /processing fees ₹50 \+ refunds ₹100/);
    assert.equal(result.messages.some(m => m.internal), false);
    assert.ok((await admin()).messages.some(m => m.ticketId === id && m.internal && m.kind === "saathi_auto_review"));
    const count = ledger.messages.length;
    assert.equal((await merchant(request)).ticketId, id); assert.equal(ledger.messages.length, count);
    assert.equal(get(await unrelated(), id), undefined);
    await unrelated({ action: "reopen", ticketId: id, expectedVersion: 1, text: "Review" }, 404);
  });
  await t.test("merchant can reopen, staff can reply, and confirmation still closes a case", async () => {
    const reopened = await merchant({ action: "reopen", ticketId: id, expectedVersion: 1, text: "I still need help." });
    assert.equal(get(reopened, id).status, "Received"); assert.equal(get(reopened, id).automation.state, "needs_review");
    await merchant({ action: "reopen", ticketId: id, expectedVersion: 1, text: "Again" }, 409);
    const staff = await admin({ ticketId: id, expectedVersion: 2, status: "Resolved", text: "Agent reviewed the original receipt." });
    assert.equal(get(staff, id).status, "Resolved");
    await merchant({ ticketId: id, expectedVersion: 3, status: "Closed", text: "Confirmed." });
    assert.equal(get(await admin(), id).status, "Closed");
    await merchant({ action: "reopen", ticketId: id, expectedVersion: 4, text: "Again" }, 409);
  });
  await t.test("disputes, incomplete evidence, holds and private submitted data go to support", async () => {
    for (const extra of [
      { note: "This fee is wrong. I do not agree." },
      { reason: "Missing payment" },
      { liveDemo: false },
      { settlement: { ...create().settlement, net: 8301 } },
      { settlement: { ...create().settlement, net: 8290, breakdown: { ...create().settlement.breakdown, holds: 10 } } },
      { settlement: { ...create().settlement, breakdown: undefined } },
    ]) {
      const response = await merchant(create(extra)), ticket = get(response, response.ticketId);
      assert.equal(ticket.status, "Received"); assert.equal(ticket.automation.state, "needs_review");
      assert.equal(ticket.refund, undefined); assert.equal(ticket.adjusted, undefined);
    }
    await merchant(create({ settlement: { ...create().settlement, breakdown: { mdr: 50 } } }), 400);
  });
  await t.test("eligible demo corrections up to ₹1,000 are credited, larger ones need approval", async () => {
    for (const correction of [1, 200, 1000]) {
      const response = await merchant(create({ settlement: { ...create().settlement, net: 8300 - correction } }));
      const ticket = get(response, response.ticketId);
      assert.equal(ticket.status, "Resolved");
      assert.equal(ticket.automation.payment.status, "demo_credited");
      assert.equal(ticket.adjusted, correction); assert.equal(ticket.refund, correction);
      assert.equal(ticket.settlement.net, 8300);
      assert.ok(response.messages.some(m => m.ticketId === ticket.id && /No real payment/.test(m.text)));
    }
    for (const correction of [1000.01, 2000]) {
      const response = await merchant(create({ settlement: { ...create().settlement, net: 8300 - correction } }));
      const ticket = get(response, response.ticketId);
      assert.equal(ticket.status, "Received"); assert.equal(ticket.automation.issue, "approval_limit");
      assert.equal(ticket.automation.payment.status, "needs_approval");
      assert.equal(ticket.refund, undefined); assert.equal(ticket.adjusted, undefined);
    }
  });
  await t.test("supported guidance is multilingual and mixed refund questions are not auto-resolved", async () => {
    for (const [language, note, pattern] of [["en", "How can I track my ticket status?", /track a case/], ["hi", "बैंक खाता कैसे बदलें?", /बैंक/], ["mr", "बँक खाते कसे बदलायचे?", /बँक/]]) {
      const response = await merchant(create({ settlement: undefined, reason: "Other", language, note }));
      assert.equal(get(response, response.ticketId).status, "Resolved");
      assert.match(response.messages.find(m => m.ticketId === response.ticketId && m.automated).text, pattern);
    }
    const response = await merchant(create({ settlement: undefined, reason: "Other", note: "How do I get a refund and change my bank account?" }));
    assert.equal(get(response, response.ticketId).status, "Received");
  });
  let fetches = 0;
  const originalFetch = global.fetch;
  try {
    process.env.SAATHI_SUPPORT_EVIDENCE_URL = "https://evidence.test/check";
    process.env.SAATHI_SUPPORT_EVIDENCE_TOKEN = "test-only-token";
    function evidence(ticket, overrides = {}) {
      return { scope: createHash("sha256").update(ticket.owner).digest("hex"), reference: ticket.referenceId || ticket.settlementId,
        complete: true, bankVerified: true, source: "gateway_and_settlement", currency: "INR", verifiedAt: new Date().toISOString(),
        settlement: { ...ticket.settlement, ...ticket.settlement.breakdown }, ...overrides };
    }
    await t.test("new private cases resolve only after fresh merchant-scoped gateway and bank evidence", async () => {
      const response = await merchant(create({ liveDemo: false, referenceId: "pay_SAMPLE" })), privateId = response.ticketId;
      const privateTicket = ledger.tickets.find(t => t.id === privateId);
      assert.equal(privateTicket.automation.state, "queued");
      assert.equal(get(await admin(), privateId), undefined);
      global.fetch = async (url, options) => { fetches++; assert.equal(new URL(url).hostname, "evidence.test");
        assert.equal(options.headers["X-Saathi-Merchant-Scope"], evidence(privateTicket).scope);
        return new Response(JSON.stringify(evidence(privateTicket))); };
      await tickets.processTicketAutomation();
      const checked = get(await merchant(), privateId);
      assert.equal(checked.status, "Resolved"); assert.equal(checked.automation.source, "verified_records");
      assert.equal(get(await operator(), privateId).status, "Resolved");
      assert.equal(checked.settlement.net, 8300); assert.equal(checked.refund, undefined);
      await tickets.processTicketAutomation(); assert.equal(fetches, 1);
    });
    await t.test("wrong merchant scope, stale proof and provider errors cannot resolve a private case", async () => {
      for (const overrides of [{ scope: "another-owner" }, { bankVerified: false }, { verifiedAt: "2020-01-01T00:00:00Z" }]) {
        const response = await merchant(create({ liveDemo: false })), privateId = response.ticketId;
        const target = ledger.tickets.find(t => t.id === privateId);
        global.fetch = async () => new Response(JSON.stringify(evidence(target, overrides)));
        await tickets.processTicketAutomation();
        const reviewed = get(await merchant(), privateId);
        assert.equal(reviewed.automation.state, "needs_review");
        assert.equal(reviewed.verifiedTrace, undefined);
      }
      const response = await merchant(create({ liveDemo: false }));
      global.fetch = async () => { throw Error("Provider offline"); };
      await tickets.processTicketAutomation();
      assert.equal(get(await merchant(), response.ticketId).automation.state, "needs_review");
    });
    await t.test("bank traces require a matching settlement and persist only masked receipt details", async () => {
      for (const variant of ["matches","short","different settlement"]) {
        const response = await merchant(create({liveDemo:false, referenceId:"TX-trace"}));
        const target = ledger.tickets.find(t=>t.id===response.ticketId);
        const receivedAt = new Date(Date.now()-60_000).toISOString();
        const paidAt = new Date(Date.parse(receivedAt)-86_400_000).toISOString();
        const bankCredit = {amount:variant==="short" ? 8299.99 : 8300,receivedAt,
          settlementId:variant==="different settlement" ? "another" : target.settlementId,utr:"utr-1",
          bankName:"Sample Bank",accountLast4:"2345",accountNumber:"not-stored"};
        global.fetch = async () => new Response(JSON.stringify(evidence(target,{bankCredit,payment:{
          id:"TX-trace",amount:340,status:"Success",paidAt,method:"UPI"}})));
        await tickets.processTicketAutomation();
        const checked = get(await operator(), target.id);
        assert.equal(checked.verifiedTrace.payment.paidAt,paidAt);
        assert.equal(checked.verifiedTrace.settlement.breakdown.mdr,50);
        assert.equal(checked.verifiedTrace.bankCredit?.accountNumber,undefined);
        if (variant==="different settlement") assert.equal(checked.verifiedTrace.bankCredit,undefined);
        else assert.equal(checked.verifiedTrace.bankCredit.accountLast4,"2345");
        assert.equal(checked.status,variant==="matches" ? "Resolved" : "Received");
      }
    });
    await t.test("a verified private correction waits for connection, then provider confirmation using one idempotency key", async () => {
      const response = await merchant(create({ liveDemo: false, referenceId: "pay_CORRECTION", settlement: { ...create().settlement, net: 7800 } }));
      const target = ledger.tickets.find(t => t.id === response.ticketId);
      global.fetch = async () => new Response(JSON.stringify(evidence(target, { correction: { eligible: true, id: "CORRECT-UNIQUE-1", amountPaise: 50000 } })));
      await tickets.processTicketAutomation();
      let current = get(await merchant(), target.id);
      assert.equal(current.status, "Checking");
      assert.equal(current.automation.state, "approved_payment");
      assert.equal(current.automation.payment.status, "awaiting_connection");
      assert.equal(current.adjusted, undefined); assert.equal(current.refund, undefined);
      await tickets.processAutomaticPayments();
      assert.equal(get(await merchant(), target.id).automation.payment.status, "awaiting_connection");
      process.env.SAATHI_MERCHANT_CORRECTION_URL = "https://payments.test/correct";
      process.env.SAATHI_MERCHANT_CORRECTION_TOKEN = "test-only-provider-token";
      const attempts = [];
      global.fetch = async (url, options) => {
        assert.equal(String(url), "https://payments.test/correct");
        const body = JSON.parse(options.body); attempts.push(body);
        assert.equal(options.headers["Idempotency-Key"], body.idempotencyKey);
        assert.equal(body.amountPaise, 50000); assert.equal(body.currency, "INR");
        assert.equal(body.operation, "merchant_correction");
        return new Response(JSON.stringify({ ...body, status: attempts.length === 1 ? "pending" : "succeeded", operationId: "PAYMENT-CHECK-1" }));
      };
      await tickets.processAutomaticPayments();
      current = get(await merchant(), target.id);
      assert.equal(current.status, "Checking"); assert.equal(current.automation.state, "payment_pending");
      assert.equal(current.automation.payment.status, "pending");
      await operator({ ticketId: target.id, expectedVersion: current.version, status: "Checking", text: "Another refund", patch: { refund: 500 } }, 409);
      await tickets.processAutomaticPayments();
      current = get(await merchant(), target.id);
      assert.equal(current.status, "Resolved"); assert.equal(current.automation.payment.status, "succeeded");
      assert.equal(current.automation.payment.operationId, "PAYMENT-CHECK-1");
      assert.equal(current.settlement.net, 7800, "A provider receipt does not rewrite a bank settlement");
      assert.equal(current.adjusted, undefined);
      await tickets.processAutomaticPayments(); assert.equal(attempts.length, 2);
      assert.equal(attempts[0].idempotencyKey, attempts[1].idempotencyKey);
      const duplicate = await merchant(create({ liveDemo: false, referenceId: "pay_SAME_CORRECTION", settlement: { ...create().settlement, net: 7800 } }));
      const other = ledger.tickets.find(t => t.id === duplicate.ticketId);
      global.fetch = async () => new Response(JSON.stringify(evidence(other, { correction: { eligible: true, id: "CORRECT-UNIQUE-1", amountPaise: 50000 } })));
      await tickets.processTicketAutomation();
      assert.equal(get(await merchant(), other.id).automation.issue, "correction_already_tracked");
      delete process.env.SAATHI_MERCHANT_CORRECTION_URL; delete process.env.SAATHI_MERCHANT_CORRECTION_TOKEN;
    });
    await t.test("a lost payment confirmation is retried with the same reference and then escalated", async () => {
      const response = await merchant(create({ liveDemo: false, referenceId: "pay_UNCONFIRMED", settlement: { ...create().settlement, net: 8000 } }));
      const target = ledger.tickets.find(t => t.id === response.ticketId);
      global.fetch = async () => new Response(JSON.stringify(evidence(target, { correction: { eligible: true, id: "CORRECT-UNKNOWN-1", amountPaise: 30000 } })));
      await tickets.processTicketAutomation();
      process.env.SAATHI_MERCHANT_CORRECTION_URL = "https://payments.test/correct";
      process.env.SAATHI_MERCHANT_CORRECTION_TOKEN = "test-only-provider-token";
      const keys = [];
      global.fetch = async (url, options) => { keys.push(options.headers["Idempotency-Key"]); throw Error("Confirmation was lost"); };
      for (let i = 0; i < 3; i++) await tickets.processAutomaticPayments();
      const current = get(await merchant(), target.id);
      assert.equal(current.status, "Received"); assert.equal(current.automation.state, "needs_review");
      assert.equal(current.automation.payment.status, "unconfirmed");
      assert.equal(current.adjusted, undefined); assert.equal(new Set(keys).size, 1);
      await tickets.processAutomaticPayments(); assert.equal(keys.length, 3);
      delete process.env.SAATHI_MERCHANT_CORRECTION_URL; delete process.env.SAATHI_MERCHANT_CORRECTION_TOKEN;
    });
    await t.test("background processing never overwrites a human action, closed case or history", async () => {
      const response = await merchant(create({ liveDemo: false })), privateId = response.ticketId;
      const target = ledger.tickets.find(t => t.id === privateId);
      global.fetch = async () => {
        const live = ledger.tickets.find(t => t.id === privateId); live.version++; live.status = "Closed"; revision++;
        return new Response(JSON.stringify(evidence(target)));
      };
      await tickets.processTicketAutomation(); assert.equal(get(await merchant(), privateId).status, "Closed");
      const second = await merchant(create({ liveDemo: false }));
      await merchant({ ticketId: second.ticketId, expectedVersion: 1, status: "Received", appendOnly: true, text: "The charges are disputed." });
      assert.equal(get(await merchant(), second.ticketId).automation.state, "needs_review");
      const before = JSON.stringify(ledger.tickets); await tickets.processTicketAutomation(); assert.equal(JSON.stringify(ledger.tickets), before);
    });
  } finally { global.fetch = originalFetch; }
  await t.test("automation can be disabled without changing the existing ticket workflow", async () => {
    process.env.SAATHI_TICKET_AUTOMATION = "false";
    const response = await merchant(create());
    assert.equal(get(response, response.ticketId).status, "Received");
    assert.equal(get(response, response.ticketId).automation, undefined);
    assert.equal(response.automation.enabled, false);
  });
});
