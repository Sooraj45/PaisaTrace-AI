import { assistantRequest } from "../../lib/merchant-api.mjs";
import { validateVoice, planReply } from "../../lib/merchant-dialogue.mjs";

export const config = { path: "/api/voice", rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] } };

export default function voice(request) {
  // 25 seconds of 16 kHz mono PCM in base64, plus recent conversation context.
  return assistantRequest(request, { maxBytes: 1100000, validate: validateVoice, run: planReply, geminiOnly: true });
}
