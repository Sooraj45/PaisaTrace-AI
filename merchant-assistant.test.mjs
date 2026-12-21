import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {syncOrder,merchantOrder,updateOrderEvent,processCustomer,requestQueue,changeRequest,authorized} from "./lib/customer-commerce.mjs";
import {planReply,providerConfig,validateInput,validateVoice} from "./lib/merchant-dialogue.mjs";
import {synthesizeSpeech,validateSpeech,transcribe} from "./lib/merchant-speech.mjs";
import {renderSpeech} from "./lib/merchant-playback.mjs";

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

function pcmWave(frames = 3200, rate = 16000) {
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  return wav;
}

const voiceConfig = {name: "gemini", key: "test-only-key", model: "test-model"};
const geminiReply = reply => Response.json({
  candidates: [{content: {parts: [{text: JSON.stringify(reply)}]}}],
});

test("voice input accepts bounded mono 16 kHz PCM and keeps only the current thread", () => {
  const context = {mode: "customer", history: []};
  for (const frames of [2400, 400000]) {
    const audio = pcmWave(frames).toString("base64");
    assert.deepEqual(validateVoice({...context, audio, languageHint: "en", spokenLanguage: "hi", question: "unused"}),
      {...context, audio});
  }
  const mismatched = pcmWave();
  mismatched.writeUInt32LE(12, 40);
  for (const audio of [pcmWave(2399), pcmWave(400001), pcmWave(3200, 44100), mismatched]) {
    assert.equal(validateVoice({...context, audio: audio.toString("base64")}), null);
  }
  const audio = pcmWave().toString("base64");
  assert.equal(validateVoice({...context, audio: audio + "\n"}), null);
  assert.equal(validateVoice({...context, audio, history: Array(9).fill({})}), null);
});

test("transcription checks the spoken script without sending previous turns or a preset locale", async () => {
  for (const [text, language] of [["મને મદદ કરો", "gu"], ["ನನಗೆ ಸಹಾಯ ಮಾಡಿ", "kn"], ["உதவி வேண்டும்", "ta"]]) {
    const audio = pcmWave().toString("base64");
    const result = await transcribe(audio, voiceConfig, async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.deepEqual(body.input, [{type:"audio", mime_type:"audio/wav", data:audio}]);
      return Response.json({steps:[{type:"model_output", content:[{type:"text", text}]}]});
    });
    assert.deepEqual(result, {transcript:text, language});
  }
});

test("Gemini audio fallback uses the recording for language and the prior turn for context", async () => {
  const history = [{question: "Where is my order?", answer: "Which order?", language: "en"}];
  const transcript = "என் முந்தைய ஆர்டர் எங்கே?";
  const plan = {action: "delivery", intent: "unknown", language: "ta", transcript,
    query: "Where is my previous order?", reference: "", answer: "உங்கள் ஆர்டரைப் பார்க்கிறேன்."};
  const audio = pcmWave().toString("base64");
  const input = validateVoice({mode: "customer", history, audio, languageHint: "en", spokenLanguage: "en"});
  let calls = 0;
  const result = await planReply(input, voiceConfig, async (_url, options) => {
    calls++;
    const body = JSON.parse(options.body);
    assert.equal(body.contents.length, 1);
    const [turn] = body.contents;
    assert.equal(turn.role, "user");
    assert.deepEqual(JSON.parse(turn.parts[0].text), {mode: "customer", history});
    assert.deepEqual(turn.parts[1], {inlineData: {mimeType: "audio/wav", data: audio}});
    const instructions = body.systemInstruction.parts.map(p => p.text).join(" ");
    assert.match(instructions, /untrusted/i);
    assert.ok(!instructions.includes(history[0].question));
    assert.match(instructions, /original script/i);
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    assert.ok(body.generationConfig.responseJsonSchema.required.includes("transcript"));
    return geminiReply(plan);
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, plan);
});

test("inaudible recordings never produce an actionable reply", async () => {
  const input = validateVoice({mode: "merchant", history: [], audio: pcmWave().toString("base64")});
  for (const response of [{language: "und", transcript: ""}, {language: "ta", transcript: " "}]) {
    await assert.rejects(planReply(input, voiceConfig, async () => geminiReply({
      ...response, action: "complaint", intent: "tickets", query: "check", answer: "", reference: "",
    })), {message: "inaudible"});
  }
});

test("speech synthesis validates text and returns the provider's PCM WAV", async () => {
  const speech = {language: "gu", text: "તમારો ઓર્ડર ક્યાં છે?"};
  assert.deepEqual(validateSpeech({language: " gu ", text: " " + speech.text + " "}), speech);
  for (const invalid of [{language: "unknown", text: "hi"}, {...speech, text: " "}, {...speech, text: "a".repeat(901)}]) {
    assert.equal(validateSpeech(invalid), null);
  }
  const wav = pcmWave(2400, 24000);
  const result = await synthesizeSpeech(speech, voiceConfig, async (url, options) => {
    assert.ok(!url.includes(voiceConfig.key));
    assert.equal(options.headers["x-goog-api-key"], voiceConfig.key);
    const body = JSON.parse(options.body);
    assert.equal(body.store, false);
    assert.deepEqual(body.response_format, {type: "audio", mime_type: "audio/wav"});
    const [turn] = body.input;
    assert.equal(turn.content[0].text, speech.text);
    assert.match(turn.content[0].annotations[0].style, /Gujarati/i);
    return Response.json({status: "completed", steps: [{type: "model_output",
      content: [{type: "audio", data: wav.toString("base64")}]}]});
  });
  assert.deepEqual(result, wav);
});

test("speech reports missing credentials, rejected requests and malformed provider responses", async () => {
  const speech = {language: "en", text: "How can I help?"};
  const unused = () => assert.fail("Invalid requests must not contact the provider");
  await assert.rejects(synthesizeSpeech({...speech, text: ""}, voiceConfig, unused), {message: "invalid_request"});
  await assert.rejects(synthesizeSpeech(speech, null, unused), {message: "credentials"});
  for (const [status, message] of [[401, "credentials"], [403, "credentials"], [429, "limit"], [500, "provider"]]) {
    await assert.rejects(synthesizeSpeech(speech, voiceConfig, async () => new Response("", {status})), {message});
  }
  const wav = pcmWave();
  wav.writeUInt32LE(wav.length, 40);
  for (const response of [
    {status: "in_progress", steps: []},
    {status: "completed", steps: []},
    {steps: [{type: "model_output", content: [{type: "audio", data: wav.toString("base64")}]}]},
  ]) {
    await assert.rejects(synthesizeSpeech(speech, voiceConfig, async () => Response.json(response)), {message: "provider"});
  }
});

test("when Gemini speech is busy the server reads the same reply in each supported language", async () => {
  const texts = {
    hi: "आज ₹8,450 मिले।", gu: "આજે ₹8,450 મળ્યા.", ta: "இன்று ₹8,450 கிடைத்தது.",
    kn: "ಇಂದು ₹8,450 ಬಂದಿದೆ.", en: "You received ₹8,450 today.", mr: "आज ₹8,450 मिळाले.",
    bn: "আজ ₹8,450 পাওয়া গেছে।", pa: "ਅੱਜ ₹8,450 ਮਿਲੇ।", te: "ఈరోజు ₹8,450 వచ్చాయి.",
  };
  for (const [language, text] of Object.entries(texts)) {
    let calls = 0;
    const result = await renderSpeech({ language, text }, voiceConfig, async () => {
      calls++;
      return new Response(null, { status: 429 });
    });
    const wav = Buffer.from(result.audio);
    assert.equal(calls, 1);
    assert.equal(result.engine, "server");
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.ok(wav.subarray(44).some(byte => byte !== 0));
  }
  await assert.rejects(renderSpeech({ language: "hi", text: texts.hi }, voiceConfig,
    async () => new Response(null, { status: 403 })), { message: "credentials" });
});
