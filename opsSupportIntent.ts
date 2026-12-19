// Match paraphrases locally. Examples describe intents, never ticket or customer records.
const examples = {
  queue: [
    "How busy are we right now?", "How much work is waiting?", "What is on our plate?",
    "How long is the line?", "Give me the current caseload", "Anything still outstanding?",
    "अभी कितना काम बाकी है", "कितना काम लंबित है", "सध्या किती काम बाकी आहे", "आजची कामांची स्थिती",
  ],
  urgency: [
    "What should I pick up next?", "What needs attention first?", "Which ones need attention now?",
    "What has been waiting the longest?", "Which issues are running behind schedule?", "Where are we falling behind?",
    "सबसे पहले क्या देखना चाहिए", "किस पर अभी ध्यान देना चाहिए", "सर्वात आधी काय पाहावे", "आधी कशाकडे लक्ष द्यावे",
  ],
  handoff: [
    "Did anyone pick up the transfer?", "Who still needs to acknowledge the transfer?",
    "Has the other person taken ownership?", "Who is waiting for someone to take over?",
    "Which transfers still need a response?", "किसने अभी तक जिम्मा नहीं लिया", "दूसरे साथी ने जिम्मा लिया",
    "कोणाची पोच बाकी आहे", "दुसऱ्या व्यक्तीने जबाबदारी घेतली का",
  ],
  workload: [
    "Who has room to help?", "Who has the most on their plate?", "Who is least busy?",
    "How is the work split between colleagues?", "Who is carrying the most work?",
    "सबसे ज्यादा काम किसके पास है", "किसके पास कम काम है", "सर्वात जास्त काम कोणाकडे आहे", "कोणाकडे कमी काम आहे",
  ],
  refund: [
    "Which reimbursements still need to go out?", "Has any money been returned to merchants?",
    "Which repayments are waiting to be posted?", "Show money returned to merchants",
    "कितने पैसे वापस हुए", "किसे पैसा वापस मिला", "पैसे परत मिळाले का", "दुकानदारांना पैसे परत मिळाले",
  ],
};

export type SupportIntent = keyof typeof examples;
const stopWords = new Set("a an the are is am was were be been do does did for from of on to in at by me my our we i you how what which who any it some please tell show दे मुझे क्या है हैं कितने का के की आहे आहेत काय मला किती".split(" "));
function terms(text: string) {
  const words = (text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\d]+/gu) || [])
    .filter(word => !stopWords.has(word));
  return [...new Set([...words, ...words.slice(1).map((word, i) => words[i] + "/" + word)])];
}

const samples = (Object.keys(examples) as SupportIntent[]).flatMap(intent =>
  examples[intent].map(example => ({intent, terms:terms(example)})));
const frequency = new Map<string, number>();
for (const sample of samples) {
  for (const term of sample.terms) frequency.set(term, (frequency.get(term) || 0) + 1);
}
function weight(term: string) {
  return 1 + Math.log((samples.length + 1) / (1 + (frequency.get(term) || 0)));
}
const documents = samples.map(sample => ({
  ...sample,
  length: Math.hypot(...sample.terms.map(weight)),
}));

export function inferSupportIntent(input: string): SupportIntent | undefined {
  const query = terms(input.slice(0,500));
  if (query.length < 2) return;
  const evidence = new Set(query);
  const length = Math.hypot(...query.map(weight));
  const scores = new Map<SupportIntent, number>();
  for (const sample of documents) {
    const matches = sample.terms.filter(term => evidence.has(term));
    if (matches.filter(term => !term.includes("/")).length < 2) continue;
    const cosine = matches.reduce((sum, term) => sum + weight(term) ** 2, 0) / (length * sample.length);
    scores.set(sample.intent, Math.max(scores.get(sample.intent) || 0, cosine));
  }
  const [best, second] = [...scores.entries()].sort((a,b) => b[1] - a[1]);
  if (best && best[1] >= .49 && best[1] - (second?.[1] || 0) >= .12) return best[0];
}
