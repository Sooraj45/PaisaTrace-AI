const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { buildSync } = require("esbuild");

const source = buildSync({
  entryPoints: ["merchantVoice.ts"], bundle: true, format: "cjs", write: false,
}).outputFiles[0].text;

function voiceClient(fetch, voices = []) {
  const played = [], spoken = [], errors = [], entry = { exports: {} };
  class AudioContext {
    state = "running";
    decodeAudioData(data) { return data; }
    createBufferSource() {
      return { playbackRate: {}, connect() {}, stop() {}, start() { played.push(this.buffer); } };
    }
  }
  const window = {
    setTimeout, clearTimeout, SpeechSynthesisUtterance: class {},
    speechSynthesis: { cancel() {}, getVoices: () => voices, speak: u => spoken.push(u.lang) },
  };
  vm.runInNewContext(source, { module: entry, window, AudioContext, fetch, AbortController,
    SpeechSynthesisUtterance: window.SpeechSynthesisUtterance });
  return {
    play: (language = "hi") => entry.exports.speakReply("Saathi", language, 1, busy => errors.push(busy), true),
    clear: () => entry.exports.stopSpeaking(true),
    played, spoken, errors,
  };
}

test("replay shares pending and decoded speech only for the same language and session", async () => {
  let requests = 0;
  const client = voiceClient(async () => ({ ok: true, arrayBuffer: () => ++requests }));
  await Promise.all([client.play(), client.play()]);
  await client.play();
  await client.play("ta");
  client.clear();
  await client.play("ta");
  assert.equal(requests, 3);
  assert.deepEqual(client.played, [1, 1, 2, 3]);
  assert.deepEqual(client.errors, []);
});

test("speech rate limits use only a matching device voice and pause cloud attempts", async () => {
  let requests = 0;
  const client = voiceClient(async () => {
    requests++;
    return { ok: false, status: 429 };
  }, [{ lang: "en-US" }, { lang: "hi-IN" }]);
  await client.play();
  await client.play();
  await client.play("kn");
  assert.equal(requests, 1);
  assert.deepEqual(client.spoken, ["hi-IN", "hi-IN"]);
  assert.deepEqual(client.errors, [true]);
});

test("ending a chat while speech loads prevents old playback and reuse", async () => {
  let requests = 0;
  const client = voiceClient(async () => ({ ok: true, arrayBuffer: () => ++requests }));
  const pending = client.play();
  client.clear();
  await pending;
  await client.play();
  assert.deepEqual(client.played, [2]);
});
