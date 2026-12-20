import { assistantRequest, reserveCall } from "../../lib/merchant-api.mjs";
import { validateVoice, planReply } from "../../lib/merchant-dialogue.mjs";
import { transcribe } from "../../lib/merchant-speech.mjs";

export const config = { path: "/api/voice", rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] } };

async function voiceReply(input, provider) {
  const speech = await transcribe(input.audio, provider).catch(error => {
    if (error.message === "credentials") throw error;
    return null;
  });
  if (!await reserveCall()) throw Error("limit");
  // The general audio model also handles languages unavailable to dedicated transcription.
  if (!speech) return { ...await planReply(input, provider), recognition: "audio" };
  const plan = await planReply({
    mode: input.mode, history: input.history, question: speech.transcript, spokenLanguage: speech.language,
  }, provider);
  return { ...plan, transcript: speech.transcript, recognition: "transcribe" };
}

export default function voice(request) {
  // 25 seconds of 16 kHz mono PCM in base64, plus recent conversation context.
  return assistantRequest(request, { maxBytes: 1100000, validate: validateVoice, run: voiceReply, geminiOnly: true });
}
