import { assistantRequest, reserveCall } from "../../lib/merchant-api.mjs";
import { validateVoice, planReply } from "../../lib/merchant-dialogue.mjs";
import { transcribe } from "../../lib/merchant-speech.mjs";

export const config = { path: "/api/voice", rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] } };

const retryMessage = {
  en: "I couldn’t check that just now. Please try again.",
  hi: "अभी इसकी जाँच नहीं हो पाई। कृपया फिर से कोशिश करें।",
  ta: "இப்போது சரிபார்க்க முடியவில்லை. மீண்டும் முயற்சி செய்யுங்கள்.",
  kn: "ಈಗ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  gu: "હમણાં તપાસ થઈ શકી નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
  mr: "आत्ता तपासता आले नाही. कृपया पुन्हा प्रयत्न करा.",
  te: "ఇప్పుడు తనిఖీ చేయలేకపోయాను. దయచేసి మళ్లీ ప్రయత్నించండి.",
  bn: "এখন যাচাই করতে পারিনি। অনুগ্রহ করে আবার চেষ্টা করুন।",
  pa: "ਹੁਣੇ ਜਾਂਚ ਨਹੀਂ ਹੋ ਸਕੀ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
};

export async function voiceReply(input, provider, send = fetch, reserve = reserveCall) {
  // Leave time for both network hops before the browser's 27-second timeout.
  const deadline = Date.now() + 23000;
  const speech = await transcribe(input.audio, provider, send).catch(error => {
    if (error.message === "credentials") throw error;
    return null;
  });
  if (!await reserve()) throw Error("limit");
  // The general audio model also handles languages unavailable to dedicated transcription.
  if (!speech) return { ...await planReply(input, provider, send), recognition: "audio" };
  const question = {
    mode: input.mode, history: input.history, question: speech.transcript, spokenLanguage: speech.language,
  };
  // Only the text plan can be retried. No re-recording, duplicate write, or extra audio upload.
  for (let attempt = 0; attempt < 2; attempt++) {
    let transient = true;
    try {
      const plan = await planReply(question, provider, async (url, options) => {
        const timeout = Math.max(1, Math.min(14000, deadline - Date.now()));
        const response = await send(url, { ...options, signal: AbortSignal.timeout(timeout) });
        transient = response.ok || response.status === 408 || response.status >= 500;
        return response;
      });
      return { ...plan, transcript: speech.transcript, recognition: "transcribe" };
    } catch (error) {
      if (!transient || ["credentials", "limit"].includes(error.message)) throw error;
      if (attempt === 0 && deadline - Date.now() > 2500) {
        await new Promise(resolve => setTimeout(resolve, 250));
        if (!await reserve()) throw Error("limit");
        continue;
      }
      // Preserve what was heard, but never infer a payment, order or ticket on failure.
      if (!retryMessage[speech.language]) throw error;
      return { ...speech, recognition: "transcribe", action: "conversation", intent: "unknown",
        query: "", reference: "", answer: retryMessage[speech.language] };
    }
  }
}

export default function voice(request) {
  // 25 seconds of 16 kHz mono PCM in base64, plus recent conversation context.
  return assistantRequest(request, { maxBytes: 1100000, validate: validateVoice, run: voiceReply, geminiOnly: true });
}
