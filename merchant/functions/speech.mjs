import { assistantRequest } from "../../lib/merchant-api.mjs";
import { renderSpeech } from "../../lib/merchant-playback.mjs";
import { validateSpeech } from "../../lib/merchant-speech.mjs";

export const config = { path: "/api/speech", rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ["ip", "domain"] } };

export default function speech(request) {
  return assistantRequest(request, {
    maxBytes: 6000,
    validate: validateSpeech,
    geminiOnly: true,
    async run(input, provider) {
      const { audio, engine } = await renderSpeech(input, provider);
      return new Response(audio, { headers: {
        "Content-Type": "audio/wav", "Cache-Control": "private, no-store", "X-Saathi-Voice": engine,
      } });
    },
  });
}
