import test from "node:test";
import assert from "node:assert/strict";
import { voiceReply } from "./merchant/functions/voice.mjs";

const provider = { name: "gemini", key: "test", model: "test" };
const transcript = "இன்று என் கடையில் மொத்தம் எவ்வளவு பணம் வந்தது?";
const input = { mode: "merchant", history: [{ question: "Hello", answer: "Hi" }], audio: "test" };

function simulate(statuses, budget = 2) {
  let transcriptions = 0, reservations = 0;
  const plans = [];
  const send = async (url, options) => {
    if (url.endsWith("/interactions")) {
      transcriptions++;
      return Response.json({steps: [{type: "model_output", content: [{type: "text", text: transcript}]}]});
    }
    const parts = JSON.parse(options.body).contents[0].parts;
    plans.push(parts);
    const status = statuses[plans.length - 1];
    if (status !== 200) return new Response(null, {status});
    const reply = { action: "merchant_records", language: "en", intent: "transactions",
      query: "How much was received today?", answer: "", reference: "" };
    return Response.json({candidates: [{content: {parts: [{text: JSON.stringify(reply)}]}}]});
  };
  return {
    run: () => voiceReply(input, provider, send, async () => ++reservations <= budget),
    verify: (count, reserved = count) => {
      assert.equal(transcriptions, 1);
      assert.equal(reservations, reserved);
      assert.equal(plans.length, count);
      for (const parts of plans) {
        assert.equal(parts.length, 1);
        assert.deepEqual(JSON.parse(parts[0].text), {
          mode: input.mode, history: input.history, question: transcript, spokenLanguage: "ta",
        });
      }
    },
  };
}

test("one transient planning failure retries just the recognized text, preserving Tamil and context", async () => {
  const api = simulate([503, 200]);
  const reply = await api.run();
  api.verify(2);
  assert.equal(reply.transcript, transcript);
  assert.equal(reply.language, "ta");
  assert.equal(reply.action, "merchant_records");
});

test("persistent planner outage retains the transcript without generating an actionable request", async () => {
  const api = simulate([500, 503]);
  const reply = await api.run();
  api.verify(2);
  assert.equal(reply.transcript, transcript);
  assert.equal(reply.language, "ta");
  assert.equal(reply.action, "conversation");
  assert.equal(reply.intent, "unknown");
  assert.match(reply.answer, /\p{Script=Tamil}/u);
  assert.doesNotMatch(reply.answer, /₹|\d/u);
});

test("no retries on invalid credentials, rejected requests, quota or exhausted daily allowance", async () => {
  for (const [status, message] of [[401, "credentials"], [400, "provider"], [429, "limit"]]) {
    const api = simulate([status]);
    await assert.rejects(api.run(), {message});
    api.verify(1);
  }
  const capped = simulate([503], 1);
  await assert.rejects(capped.run(), {message: "limit"});
  capped.verify(1, 2);
});
