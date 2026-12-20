// Runs in a dedicated worker. Fetches contain only static model assets.
const runtimeURL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";
const modelId = "onnx-community/whisper-small";
const revision = "36050c46d777d46dc4b5f43f6d90574fc38f8732";
const supported = new Set(["en", "ta", "kn", "gu", "hi", "mr", "te", "bn", "pa"]);
let engine;
let retryAudio;
const lidBase = "https://huggingface.co/altslate/indic-spoken-lid-small/resolve/b775f8b7256590bedb29370ca03ce3f301f0dea3/";
const ortURL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.mjs";
const labels = ["hi", "bn", "mr", "ta", "te", "kn", "gu", "ml", "pa", "or", "as", "ur", "ne", "en"];

async function loadDetector() {
  const ort = await import(/* @vite-ignore */ ortURL);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL(".", ortURL).href;
  const url = lidBase + "model-int8.onnx";
  const cache = await self.caches?.open("saathi-language-models").catch(() => undefined);
  let response = await cache?.match(url);
  if (!response) {
    response = await fetch(url);
    if (!response.ok) throw Error("model");
    if (cache) await cache.put(url, response.clone()).catch(() => {});
  }
  const session = await ort.InferenceSession.create(await response.arrayBuffer(), { executionProviders: ["wasm"] });
  return async (features, length) => {
    // The detector uses the first four seconds of Whisper's 80-bin log-mel input.
    const frames = new Float32Array(80 * 400);
    const stride = features.dims[2];
    for (let i = 0; i < 80; i++) frames.set(features.data.subarray(i * stride, i * stride + 400), i * 400);
    const valid = Math.min(200, Math.max(1, Math.floor(length / 320)));
    const output = await session.run({
      input_features: new ort.Tensor("float32", frames, [1, 80, 400]),
      n_frames: new ort.Tensor("int64", BigInt64Array.of(BigInt(valid)), [1]),
    });
    const logits = output[session.outputNames[0]].data;
    return labels[logits.indexOf(Math.max(...logits))];
  };
}

async function load() {
  const { pipeline, env } = await import(/* @vite-ignore */ runtimeURL);
  env.allowLocalModels = false;
  env.backends.onnx.wasm.numThreads = 1;
  const files = new Map();
  let reported = -1;
  const asr = await pipeline("automatic-speech-recognition", modelId, {
    revision, device: "wasm", dtype: "q8",
    progress_callback(p) {
      if (p.status !== "progress" || !p.file.endsWith(".onnx")) return;
      files.set(p.file, p.loaded);
      const mb = Math.floor([...files.values()].reduce((a, b) => a + b, 0) / 1e6);
      if (mb !== reported) { reported = mb; self.postMessage({ progress: mb }); }
    },
  });
  return { asr, detect: await loadDetector() };
}

async function transcribe(audio, chosenLanguage) {
  const { asr, detect } = await (engine ??= load().catch(error => { engine = null; throw error; }));
  self.postMessage({ processing: true });
  const { model, tokenizer, processor } = asr;
  const { input_features } = await processor(audio);
  const language = chosenLanguage || await detect(input_features, audio.length);
  if (!supported.has(language)) { retryAudio = audio; throw Error("language"); }
  // Reuse the encoder output for transcription and translation.
  const inputs = await model._prepare_encoder_decoder_kwargs_for_generation({
    model_inputs: { input_features }, generation_config: model.generation_config,
  });
  const decode = async task => {
    const ids = await model.generate({ ...inputs, language, task, max_new_tokens: 96, num_beams: 1, return_timestamps: false });
    return tokenizer.batch_decode(ids, { skip_special_tokens: true })[0].trim();
  };
  const transcript = await decode("transcribe");
  if (!transcript || !/[\p{L}\p{N}]/u.test(transcript)) throw Error("inaudible");
  const question = ["en", "hi", "mr"].includes(language) ? transcript : await decode("translate");
  if (!question) throw Error("inaudible");
  return { language, transcript, question };
}

self.onmessage = async ({ data }) => {
  try {
    if (data.clear) {
      retryAudio = undefined;
    } else if (data.prepare) {
      await (engine ??= load().catch(error => { engine = null; throw error; }));
      self.postMessage({ ready: true });
    } else {
      const audio = data.audio || retryAudio;
      retryAudio = undefined;
      if (!audio) throw Error("inaudible");
      self.postMessage({ turn: await transcribe(audio, data.language) });
    }
  } catch (error) {
    self.postMessage({ error: ["language", "inaudible"].includes(error.message) ? error.message : "model" });
  }
};
