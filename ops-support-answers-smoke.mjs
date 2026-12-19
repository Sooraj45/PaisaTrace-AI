import assert from "node:assert/strict";
import {createServer} from "vite";

// No browser, networks, shared storage or external AI service is needed.
const vite = await createServer({configFile:false, optimizeDeps:{noDiscovery:true}, server:{middlewareMode:true, hmr:false, watch:null}});
try {
  const {answerOpsQuestion:ask} = await vite.ssrLoadModule("/opsSupportAnswers.ts");
  const now=Date.now();
  const db = {
    tickets:[
      {id:"TKT-100",status:"Checking",merchant:"Shop A",priority:"High",amount:175,assignedTo:"Amit",slaDueAt:now-90000,refund:40,settlementId:"S1",
        handoff:{fromAgent:"Neha",toAgent:"Amit",state:"pending",acceptDueAt:now-9000}},
      {id:"TKT-101",status:"Received",merchant:"Shop B",amount:50,slaDueAt:now+3600000},
      {id:"TKT-102",status:"Closed",assignedTo:"Neha",refund:25,adjusted:25,settlementId:"S2",slaDueAt:now-86400000},
    ],
    agents:[{name:"Amit",team:"Payments"},{name:"Neha",team:"Device support"}],
  };
  const ctx={db,agent:"Amit",locale:"en"};
  const before=JSON.stringify(db);
  const test=(q,extra={})=>ask(q,{...ctx,...extra});
  assert.match(test("How many tickets are open?").text,/Open tickets: 2 of 3. Overdue: 1. Unassigned: 1/);
  assert.match(test("Which tickets are overdue?").links[0].route,/scope=overdue/);
  assert.ok(test("Which tickets are overdue?").links.some(l=>l.route==="ops/TKT-100"));
  assert.ok(!test("Which tickets are overdue?").links.some(l=>l.route==="ops/TKT-102"));
  assert.equal(test("What is my workload?").links[0].route,"ops/my-tickets");
  assert.equal(test("Unassigned tickets").links[0].route,"ops/queue?scope=open&agent=Unassigned");
  assert.match(test("What is Neha's workload?").text,/Neha.*0 open/);
  assert.match(test("Which handoffs need a response?").text,/1 pending handoffs.*1 past/);
  assert.match(test("Check tkt-100 refund").text,/Payments.*\nDisputed amount · ₹175/);
  assert.match(test("Check tkt-100 refund").text,/Awaiting credit · Approved ₹40 · Credited ₹0/);
  assert.match(test("Check tkt-100 refund").text,/Neha can review the handoff/);
  assert.match(test("Refund report").text,/2 refund records.*1 awaiting credit \(₹40\).*₹25 has been credited/);
  assert.match(test("TKT-404").text,/couldn't find TKT-404/);
  assert.match(test("Please close TKT-100").text,/confirm the action there/);
  assert.equal(test("Please close TKT-100").links[0].route,"ops/TKT-100");
  assert.match(test("कितने टिकट खुले हैं?",{locale:"hi"}).text,/टिकट खुले/);
  assert.match(test("कोणत्या तिकिटांची मुदत संपली आहे?",{locale:"mr"}).text,/मुदत संपली/);
  assert.match(test("किन हैंडऑफ़ का जवाब बाकी है?",{locale:"hi"}).text,/हस्तांतरण लंबित/);
  assert.match(test("कोणत्या हँडऑफला उत्तर द्यायचे आहे?",{locale:"mr"}).text,/हस्तांतरणे प्रलंबित/);
  assert.equal(test("My cases",{inboxLoading:true}).pending,"inbox");
  assert.equal(test("Which shops are in Pune?",{directoryState:"loading"}).pending,"directory");
  assert.equal(test("Which shops are in Pune?",{directoryState:"unavailable"}).pending,undefined);
  assert.match(test("Tickets",{inboxUnavailable:true}).text,/feed is unavailable/);
  assert.match(test("Which team does Amit belong to?").text,/Amit · Payments/);
  assert.match(test("Refunds last week").text,/historical snapshot/);
  assert.match(test("How tall is Everest?").text,/I can check the current queue/);
  assert.equal(JSON.stringify(db),before,"Answers must never mutate the supplied records");
  console.log("PASS operations answers, source links, scope, handoff deadlines, refunds, languages and availability");
} finally {
  await vite.close();
}
