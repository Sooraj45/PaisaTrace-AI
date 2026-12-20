import { languages } from "./merchant-dialogue.mjs";

const endpoint = "https://generativelanguage.googleapis.com/v1beta/interactions";
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const maxAudioBytes = 4 * 1024 * 1024;
const maxEncodedLength = Math.ceil(maxAudioBytes / 3) * 4;

export function validateSpeech(body) {
  if (typeof body?.language !== "string" || typeof body.text !== "string") return null;
  const language = body.language.trim();
  const text = body.text.trim();
  return languages.includes(language) && text.length > 0 && text.length <= 900 ? { language, text } : null;
}

function decodeWave(part) {
  const data = part?.data;
  if (typeof data !== "string" || data.length > maxEncodedLength || data.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw Error("provider");
  const bytes = Buffer.from(data, "base64");
  if (bytes.length < 44 || bytes.length > maxAudioBytes || bytes.toString("latin1", 0, 4) !== "RIFF" ||
      bytes.toString("latin1", 8, 12) !== "WAVE" || bytes.readUInt32LE(4) !== bytes.length - 8) throw Error("provider");

  let frameBytes = 0;
  let hasSamples = false;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const name = bytes.toString("latin1", offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + length;
    if (end > bytes.length) throw Error("provider");
    if (name === "fmt ") {
      if (length < 16 || bytes.readUInt16LE(start) !== 1) throw Error("provider");
      const channels = bytes.readUInt16LE(start + 2);
      const sampleRate = bytes.readUInt32LE(start + 4);
      const bitDepth = bytes.readUInt16LE(start + 14);
      frameBytes = bytes.readUInt16LE(start + 12);
      if (!channels || !sampleRate || !frameBytes || frameBytes * 8 !== channels * bitDepth ||
          bytes.readUInt32LE(start + 8) !== sampleRate * frameBytes) throw Error("provider");
    }
    if (name === "data") {
      if (!frameBytes || !length || length % frameBytes !== 0) throw Error("provider");
      hasSamples = true;
    }
    offset = end + (length % 2);
  }
  if (!hasSamples || offset !== bytes.length) throw Error("provider");
  return bytes;
}

export async function synthesizeSpeech(input, config, send = fetch) {
  const speech = validateSpeech(input);
  if (!speech) throw Error("invalid_request");
  if (config?.name !== "gemini" || !config.key) throw Error("credentials");
  let response;
  try {
    response = await send(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.key },
      body: JSON.stringify({
        model: "gemini-3.8-flash-lite-tts",
        store: false,
        input: [{ type: "user_input", content: [{
          type: "text",
          text: speech.text,
          annotations: [{ type: "speech_metadata", style: "Read clearly in " + languageNames.of(speech.language) + "." }],
        }] }],
        response_format: { type: "audio", mime_type: "audio/wav" },
        generation_config: { speech_config: [{ voice: "Kore" }] },
      }),
    });
  } catch { throw Error("provider"); }
  if (response.status === 429) throw Error("limit");
  if (response.status === 401 || response.status === 403) throw Error("credentials");
  if (!response.ok || Number(response.headers?.get?.("content-length")) > maxEncodedLength + 65536) throw Error("provider");
  try {
    const result = await response.json();
    if (result.status && result.status !== "completed") throw Error("provider");
    const audio = result.steps.filter(step => step.type === "model_output")
      .flatMap(step => step.content).findLast(part => part?.type === "audio");
    return decodeWave(audio);
  } catch { throw Error("provider"); }
}
