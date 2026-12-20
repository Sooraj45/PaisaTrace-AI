import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {syncOrder,merchantOrder,updateOrderEvent,processCustomer,requestQueue,changeRequest,authorized} from "./lib/customer-commerce.mjs";
import {planReply,providerConfig,validateInput} from "./lib/merchant-dialogue.mjs";

function memoryStore(){
  const rows=new Map();
  return {
    async get(k){return rows.get(k)?.data ?? null;},
    async getWithMetadata(k){return rows.get(k) ?? null;},
    async setJSON(k,data,options){
      if(options.onlyIfNew ? rows.has(k) : rows.get(k)?.etag !== options.onlyIfMatch) return {modified:false};
      rows.set(k,{etag:randomUUID(),data:structuredClone(data)}); return {modified:true};
    },
    async list({prefix}){return {blobs:[...rows.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))};}
  };
}
test("receipt authorizes one order; repeated and out-of-order payment and delivery events converge",async()=>{
  const store=memoryStore(), access=randomUUID();
  const input={access,orderId:"TEST-41",updatedAt:"2026-03-01T12:00:00Z",totalPaise:830000,receivedPaise:0,paymentStatus:"pending",deliveryStatus:"processing"};
  const order=await syncOrder(store,input);
  assert.deepEqual(await syncOrder(store,input),order);
  await assert.rejects(syncOrder(store,{...input,access:randomUUID()}),{message:"order_exists"});
  await assert.rejects(syncOrder(store,{...input,orderId:"TEST-42"}),{message:"receipt_in_use"});
  const delivered={type:"delivery",orderId:input.orderId,updatedAt:"2026-03-03T10:00:00Z",deliveryStatus:"shipped",trackingId:"TEST-TRACK"};
  await updateOrderEvent(store,delivered);
  await updateOrderEvent(store,{type:"payment",orderId:input.orderId,updatedAt:"2026-03-02T10:00:00Z",paymentStatus:"paid",receivedPaise:830000});
  await updateOrderEvent(store,{...delivered,updatedAt:"2026-03-02T12:00:00Z",deliveryStatus:"packed"});
  const seen=await processCustomer(store,{scope:"receipt",action:"order"},access);
  assert.equal(seen.order.receivedPaise,830000);assert.equal(seen.order.deliveryStatus,"shipped");
  assert.deepEqual(await merchantOrder(store,"test-41"),seen.order);assert.ok(!("owner" in seen.order));
  assert.deepEqual(await updateOrderEvent(store,delivered),seen.order);
  await assert.rejects(updateOrderEvent(store,{...delivered,deliveryStatus:"delivered"}),{message:"version_conflict"});
  assert.equal((await processCustomer(store,{scope:"receipt",action:"order",reference:"TEST-42"},access)).result,"receipt_needed");
  assert.equal((await processCustomer(store,{scope:"guest",action:"payment"},access)).result,"receipt_needed");
  await assert.rejects(processCustomer(store,{scope:"receipt",action:"payment"},randomUUID()),{message:"no_receipt"});
});
test("complaints and order requests are idempotent, scoped and visible in the seller queue",async()=>{
  const store=memoryStore(),access=randomUUID();
  for(const action of ["complaint","order_request"]){
    const input={scope:"guest",action,message:"Example request",requestId:randomUUID()};
    const result=await processCustomer(store,input,access);
    assert.deepEqual(await processCustomer(store,input,access),result);
    const {requests}=await requestQueue(store);
    const record=requests.find(t=>t.id===result.record.id);
    await changeRequest(store,{key:record.key,status:"checking"});
    const lookup={scope:"guest",action:"case_status",reference:record.id};
    assert.equal((await processCustomer(store,lookup,access)).record.status,"checking");
    assert.equal((await processCustomer(store,lookup,randomUUID())).result,"case_unknown");
  }
  assert.equal((await requestQueue(store)).requests.length,2);
  assert.equal(authorized("Bearer example","different"),false);
  assert.equal(authorized("Bearer example","example"),true);
  assert.equal(authorized(null,undefined),false);
});
test("all provider adapters send the selected thread and return validated plans",async()=>{
  const input=validateInput({mode:"customer",question:"અને હવે?",spokenLanguage:"gu",history:[{question:"મારો ઓર્ડર ક્યાં છે?",answer:"પેક થયું",language:"gu"}]});
  const plan={language:"gu",action:"delivery",intent:"unknown",reference:"",query:"Where is my order now?",answer:"તપાસું છું."};
  for(const [provider,env] of [["openai",{OPENAI_API_KEY:"test"}],["anthropic",{ANTHROPIC_API_KEY:"test"}],["gemini",{GEMINI_API_KEY:"test"}]]){
    const config=providerConfig(env);
    const result=await planReply(input,config,async(url,options)=>{
      assert.ok(!url.includes("test"));assert.ok(options.body.includes("મારો ઓર્ડર ક્યાં છે?"));assert.ok(!options.body.includes('"test"'));
      const value=provider==="openai"?{output:[{content:[{type:"output_text",text:JSON.stringify(plan)}]}]}:
        provider==="gemini"?{candidates:[{content:{parts:[{text:JSON.stringify(plan)}]}}]}:{content:[{type:"tool_use",name:"reply_to_customer",input:plan}]};
      return Response.json(value);
    });
    assert.deepEqual(result,plan);
  }
  assert.equal(validateInput({...input,history:Array(9).fill({})}),null);
  assert.equal(providerConfig({}),null);
  assert.equal(providerConfig({GEMINI_API_KEY:"gateway",NETLIFY_AI_GATEWAY_KEY:"gateway"}),null);
  await assert.rejects(planReply(input,{name:"gemini",key:"test",model:"test"},async()=>new Response("",{status:429})),{message:"limit"});
});
