// Run with node --test live-tickets.test.cjs. No network or production data.
const test = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {sessionCookie} = require("./lib/operations-session");
const tickets = require("./api/tickets");
const origin = "https://saathi.test";
const store = require.resolve("./lib/shared-ticket-store.cjs");

test("live merchant and Operations queues", async t => {
  process.env.SAATHI_APP = "ops";
  process.env.SAATHI_SESSION_SECRET = randomUUID();
  delete process.env.VERCEL;
  let data = {tickets: [], messages: [], receipts: {}}, revision = 1;
  require.cache[store] = {exports: {
    readLedger: async () => ({ledger: structuredClone(data), etag: String(revision)}),
    commitLedger: async (ledger, etag) => {
      if (etag !== String(revision)) return false;
      data = structuredClone(ledger);
      revision++;
      return true;
    }
  }};
  function client(role, login) {
    const auth = role === "merchant" ? {"x-saathi-merchant":randomUUID()} :
      login ? {cookie:sessionCookie(role === "ops" ? "operator" : "demo",login)} : {};
    return async function request(body, status = 200, query = "") {
      const method = !body ? "GET" : body.action === "create" ? "POST" : "PATCH";
      const req = {method, url:"/api/tickets?role=" + role + query,
        headers:{...auth,origin,host:"saathi.test","content-type":"application/json"},
        body:body && {requestId:randomUUID(), ...body, role}};
      let result, code;
      await tickets(req,{setHeader(){}, status(n){code=n;return this;},json(obj){result=obj;}});
      assert.equal(code,status,JSON.stringify(result));
      return result;
    };
  }
  const merchant = client("merchant"), visitor = client("merchant"), admin = client("demo","admin@demo");
  const neha = client("demo","neha@demo"), amit = client("demo","amit@demo");
  const operator = client("ops",process.env.SAATHI_OPERATOR_EMAIL || "ops@demo");
  const create = {action:"create", merchant:"Sample store", city:"Mumbai", reason:"Amount short", liveDemo:true,
    note:"Sample only", settlement:{id:"DEMO-01",expected:450,net:400}, requestId:randomUUID()};
  const privateId = (await visitor({action:"create", merchant:"Private shop", reason:"Other"})).ticketId;
  const id = (await merchant(create)).ticketId;
  const patch = {ticketId:id, expectedVersion:1, status:"Checking",text:"We are reviewing this."};

  await t.test("the merchant and signed-in demo see one case, including after retries",async () => {
    assert.equal((await merchant(create)).ticketId,id);
    assert.equal((await merchant({...create,requestId:randomUUID()})).ticketId,id);
    await merchant({...create,requestId:randomUUID(),liveDemo:false},409);
    for (const read of [merchant,admin,neha]) {
      const {tickets} = await read();
      assert.deepEqual(tickets.map(x=>x.id),[id]);
      assert.equal(tickets[0].amount,50);
      assert.equal(tickets[0].owner,undefined);
    }
  });

  await t.test("private cases, unrelated shops, storage details and other agents stay separate",async () => {
    await client("demo")(undefined,401);
    await admin(undefined,403,"&storage=summary");
    assert.deepEqual((await operator()).tickets.map(x=>x.id),[privateId]);
    assert.deepEqual((await visitor()).tickets.map(x=>x.id),[privateId]);
    assert.deepEqual((await amit()).tickets,[]);
    await visitor(patch,404);
    await amit({...patch,actor:"Neha"},404);
    await admin({...patch,ticketId:privateId},404);
    await operator(patch,404);
    await neha({...patch,patch:{assignedTo:"Amit"}},403);
    await merchant({...patch,internal:true},403);
    await operator({...patch,ticketId:privateId});
    assert.equal((await visitor()).tickets[0].status,"Checking");
  });

  await t.test("replies sync both ways, notes stay internal, and stale actions fail",async () => {
    const update = {...patch, requestId:randomUUID()};
    await admin(update);
    await admin(update);
    await admin(patch,409);
    const inbox = await merchant();
    assert.equal(inbox.tickets[0].status,"Checking");
    assert.equal(inbox.messages.filter(m=>m.text===patch.text).length,1);
    await neha({...patch,expectedVersion:2,internal:true,text:"Team only"});
    assert.ok((await admin()).messages.some(m=>m.text==="Team only"));
    assert.ok(!(await merchant()).messages.some(m=>m.internal || m.text==="Team only"));
    await merchant({...patch,expectedVersion:3,appendOnly:true,text:"Thanks for checking."});
    assert.equal((await admin()).messages.at(-1).text,"Thanks for checking.");
    await admin({...patch,expectedVersion:4,text:"Refund approved.",patch:{refund:50}});
    assert.equal((await merchant()).tickets[0].settlement.net,400);
    await admin({...patch,expectedVersion:5,status:"Resolved",text:"Resolved."});
    assert.equal((await merchant()).tickets[0].settlement.net,450);
    await merchant({...patch,expectedVersion:6,status:"Closed",text:"Confirmed."});
    assert.equal((await admin()).tickets[0].status,"Closed");
    assert.equal((await admin()).messages.at(-1).text,"Confirmed.");
  });
});
