import examples from "./semantic-corpus.json";
import projection from "./semantic-projection.json";

export type Intent = keyof typeof examples;
type Features = Map<string, number>;
const topics = Object.keys(examples) as Intent[];
const neighbours = new Map<string, { topic: Intent; affinity: number }>();
for (const topic of topics) {
  for (const [word, score] of Object.entries(projection[topic])) {
    const existing = neighbours.get(word);
    if (!existing || score / 100 > existing.affinity) neighbours.set(word, { topic, affinity: score / 100 });
  }
}

// A context word such as "today" should carry less evidence than "turnover".
// Fit on labelled questions, and downweight features shared across topics.
function words(text: string): string[] {
  return text.normalize("NFKC").toLocaleLowerCase("en").match(/[\p{L}\p{M}\d]+/gu) || [];
}
const ignore = new Set(words(
  "a an the it its to of me my mine as did do does how what which who whose why where when will am is are were was " +
  "much many any for and from tell show give got get on in at i we please about has have left just more our also there " +
  "का की के से को क्या मेरी मेरा मेरे हैं है कितनी कितना कितने मुझे और भी लिए बताओ मुझे कौन सा रही हुए हुई हुआ " +
  "काय किती आहे आहेत मी माझ्या माझी माझा मला होईल केली झाले झाली आहे या सांगा दाखवा कोणते आणि " +
  "kya hai hain ka ki ke se ko meri mera mujhe kitni kitna kitne batao se kya hai " +
  "kiti aahe ahe aahet majhi mazi majhe maze mala kay aahe jhali jhale konti",
));
function wordFeatures(word: string): string[] {
  if (/^[a-z]+$/.test(word)) {
    // Vowel length in Roman-script questions varies by writer.
    const short = word.replace(/([aeiou])\1+/g, "$1");
    const stem = short.length > 5 ? short.replace(/(?:ing|ed|s)$/, "") : short;
    return [short, stem];
  }
  // Common case markers attach directly to Marathi nouns (e.g. कार्डवर).
  const stem = word.replace(/(?:मध्ये|मधून|साठी|कडून|वरून|ावर|ातून|वर|च्या|ची|चे|चा|ने|ला|तून)$/, "");
  return [word, stem.length >= 3 ? stem : word];
}
function features(tokens: string[]): Features {
  const result: Features = new Map();
  const terms = tokens.filter(word => !ignore.has(word));
  for (const [index, word] of terms.entries()) {
    const [canonical, stem] = wordFeatures(word);
    result.set("w:" + canonical, 2.2);
    result.set("r:" + stem, 1.55);
    if (index) result.set("b:" + terms[index - 1] + "/" + word, 1);
    const padded = "^" + word + "$";
    for (let i = 0; i + 3 <= padded.length; i++) result.set("g:" + padded.slice(i, i + 3), 0.57);
  }
  return result;
}
const documents = topics.flatMap(topic =>
  examples[topic].map(example => ({ topic, vector: features(words(example)) })),
);
const frequencies = new Map<string, Set<Intent>>();
for (const {topic, vector} of documents) {
  for (const term of vector.keys()) {
    if (!frequencies.has(term)) frequencies.set(term, new Set());
    frequencies.get(term)!.add(topic);
  }
}
function normalize(vector: Features): Features {
  let squareSum = 0;
  for (const [term, count] of vector) {
    const frequency = frequencies.get(term)?.size;
    const weight = count * (frequency ? Math.log((topics.length + 1) / (frequency + 0.5)) + 0.12 : 1.35);
    vector.set(term, weight);
    squareSum += weight * weight;
  }
  const norm = Math.sqrt(squareSum) || 1;
  for (const [term, value] of vector) vector.set(term, value / norm);
  return vector;
}
for (const document of documents) normalize(document.vector);

// These questions require data or actions outside the read-only demo.
// A strong match on a word such as "sales" cannot make a product inventory
// query answerable from a ledger of successful payment amounts.
function outsideDemo(question: string): boolean {
  if (/\b(?:(?:phone|mobile|account|routing|aadhaar|aadhar|pan) numbers?|bank details|passwords?|otp|pin codes?|after (?:paying|deducting) (?:staff|rent|salaries)|football|ipl|wickets)\b|(?:फोन|मोबाइल|मोबाईल|खाता|आधार|बैंक खाता|बँक खाते)\s*(?:नंबर|नम्बर|क्रमांक)|पासवर्ड|ओटीपी/i.test(question)) return true;
  if (/^(?:what (?:is|are) (?:a|an) |who invented |how (?:does|do) .* work\b)/i.test(question.trim())) return true;
  if (/\b(?:cricket|football|tennis|hockey) match|\bmatch (?:get|got|was|is|score)\b|बंद कर दो|बंद कर द्या|मिटा दो|डिलीट कर|हटवा|पैसे भेज दो|पैसे पाठवा/i.test(question)) return true;
  if (/\b(?:stock market|bitcoin|cryptocurrenc\w*|crypto|weather|recipe|cricket|inventory|sku|suppliers?|profits?|payroll|wages?|tax rate|top.sell(?:er|ing)|(?:which|selling|sold|sell) products?|product.specific|units sold)\b|मौसम|हवामान|पाऊस|शेयर बाजार|शेअर बाजार|शेअरमार्केट|बिटकॉइन|क्रिप्टो|दुकानाचा खर्च|दुकान का खर्च|मुनाफा|मुनाफ़ा|नफा/i.test(question)) return true;
  if (/\b(?:shop|store|we|i)\s+(?:buy|bought|purchase[ds]?|spend|spent)\b|\b(?:forecast|predict)\w*\b.*\b(?:sale|earning|income|payment)|\b(?:electricity|power)\b.*\b(?:generated|made|invented|discovered)\b/i.test(question)) return true;
  const units = question.match(/\bhow many ([a-z]+)(?: [a-z]+){0,5} (?:sell|sold)\b/i);
  if (units && !/^(?:rupees|payments|transactions|orders|sales)$/i.test(units[1])) return true;
  return /^(?:(?:can|could|will) you\s+|please\s+)?(?:pay (?:my|the|this|that) .*bill|transfer .* (?:to|from)|(?:close|cancel|delete) (?:my |the |this |that |all )?(?:ticket|loan|account|transaction|payment|bill)s?|(?:make|send) (?:a|this) payment)\b/i.test(question.trim());
}

export function classifyIntent(question: string): Intent {
  if (outsideDemo(question.slice(0, 500))) return "unknown";
  const tokens = words(question.slice(0, 500));
  const query = normalize(features(tokens));
  if (!query.size) return "unknown";
  const scores = new Map<Intent, number[]>();
  for (const {topic, vector} of documents) {
    let similarity = 0;
    for (const [term, weight] of query) similarity += weight * (vector.get(term) || 0);
    const hits = scores.get(topic) || [];
    hits.push(similarity);
    scores.set(topic, hits);
  }
  const semanticEvidence = new Map<Intent, number>();
  for (const token of new Set(tokens)) {
    const hit = neighbours.get(token);
    if (hit && !ignore.has(token)) {
      semanticEvidence.set(hit.topic, Math.max(semanticEvidence.get(hit.topic) || 0, hit.affinity));
    }
  }
  const ranked = topics.map(topic => {
    const hits = scores.get(topic)!.sort((a, b) => b - a);
    const lexical = 0.82 * hits[0] + 0.18 * hits[1];
    const semantic = semanticEvidence.get(topic) || 0;
    return {topic, score: lexical + 0.16 * semantic, lexical};
  }).sort((a, b) => b.score - a.score);
  const [best, next] = ranked;
  // Reject out-of-domain questions and ambiguous fragments instead of guessing.
  if (best.score < 0.25 || best.lexical < 0.12 || best.score - next.score < 0.03) return "unknown";
  return best.topic;
}
