import { validateInput, planReply } from "../../lib/merchant-dialogue.mjs";
import { assistantRequest } from "../../lib/merchant-api.mjs";

export const config = { path: "/api/assistant", rateLimit: { windowLimit: 16, windowSize: 60, aggregateBy: ["ip", "domain"] } };

export default function assistant(request) {
  return assistantRequest(request, { maxBytes: 32000, validate: validateInput, run: planReply });
}
