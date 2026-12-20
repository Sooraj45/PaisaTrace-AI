import { phrase, renderPhrase, type Phrase } from "./voicePhrases";
import { date } from "./data";
import { pilotFigures } from "./pilot";
import type { Intent } from "./semantic";

type Row = Record<string, any>;
type Say = (en: Phrase, hi: string, mr: string) => string;
type Answer = { text: string; source: string; path?: string };

const money = (value: number) =>
  "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const total = (rows: Row[], field = "amount") =>
  rows.reduce((n, r) => n + (Number(r[field]) || 0), 0);
const largestFirst = (a: Row, b: Row) => b.amount - a.amount;
const result = (text: string, source = "Saathi", path?: string): Answer => ({
  text,
  source,
  path,
});
const lower = (s: string) => s.normalize("NFKC").toLowerCase().trim();
const matchWord = (q: string, term: string) =>
  (" " + q.replace(/[^\p{L}\p{M}\p{N}-]+/gu, " ") + " ").includes(
    " " + lower(term) + " ",
  );

function period(q: string, weekly: boolean, say: Say) {
  const exact = q.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (exact) return { from: exact, to: exact, label: exact };
  if (/yesterday|कल|काल|\bkal\b/.test(q))
    return {
      from: date(-1),
      to: date(-1),
      label: say("Yesterday", "कल", "काल"),
    };
  if (
    /week|seven days|7 days|हफ्त|सप्ताह|आठवड|सात दिन|सात दिवस|७ दिवस|७ दिन|hafte|hafta|athavd/.test(
      q,
    ) ||
    (weekly && !/today|aaj|आज/.test(q))
  ) {
    return {
      from: date(-6),
      to: date(),
      label: say("Last 7 days", "पिछले 7 दिन", "मागील 7 दिवस"),
    };
  }
  return { from: date(), to: date(), label: say("Today", "आज", "आज") };
}

const displayNames: Record<string, [string, string, string]> = {
  "Cash-in-khata": ["Cash in khata", "खाते में दर्ज नकद", "खात्यातील रोख"],
  Card: ["Card", "कार्ड", "कार्ड"],
  UPI: ["UPI", "यूपीआई", "यूपीआय"],
  Electricity: ["Electricity", "बिजली", "वीज"],
  Phone: ["Phone", "मोबाइल", "मोबाइल"],
  Gas: ["Gas", "गैस", "गॅस"],
  DTH: ["DTH", "डीटीएच", "डीटीएच"],
  "New fridge": ["New fridge", "नया फ्रिज", "नवा फ्रिज"],
  "School fees": ["School fees", "स्कूल की फीस", "शाळेची फी"],
  Offered: ["Offered", "ऑफ़र उपलब्ध", "ऑफर उपलब्ध"],
  "Sent to partner lender": [
    "Sent to partner lender",
    "साझेदार ऋणदाता को भेजा गया",
    "भागीदार कर्जदात्याकडे पाठवले",
  ],
  Received: ["Received", "दर्ज हुई", "नोंद झाली"],
  Checking: ["Under review", "जाँच जारी है", "तपासणी सुरू आहे"],
  Closed: ["Closed", "बंद", "बंद"],
  Resolved: ["Resolved", "हल हो गई", "निकाली निघाली"],
  Escalated: ["Escalated", "आगे भेजी गई", "वरिष्ठांकडे पाठवली"],
  Paid: ["Paid", "भुगतान हुआ", "भरले"],
  Due: ["Due", "बाकी", "बाकी"],
  "On hold": ["On hold", "रोका हुआ", "स्थगित"],
  Processing: ["Processing", "प्रक्रिया जारी", "प्रक्रिया सुरू"],
};
const display = (name: string, say: Say) =>
  displayNames[name] ? say(...displayNames[name]) : name;
const methodWords: Record<string, RegExp> = {
  UPI: /\bupi\b|यूपीआई|यूपीआय|युपीआय|युपीआई/,
  Card: /\bcards?\b|कार्ड|कारड/,
  "Cash-in-khata": /\bcash\b|नकद|रोख/,
};
const billWords: Record<string, RegExp> = {
  Electricity:
    /electric|power bill|light bill|bijli|बिजली|लाइट|लाईट|लाइट|वीज|विजे/,
  Phone: /phone|mobile|jio|मोबाइल|मोबाईल|फोन|जियो/,
  Gas: /\bgas\b|गॅस|गैस/,
  DTH: /dth|television|dish|टीवी|डीटीएच|डिश/,
};
const namedCustomer = (q: string, c: Row) => {
  const alias: Record<string, RegExp> = {
    anita: /अनि[तथ]ा|अनीता/,
    vijay: /विजय/,
    meena: /मीना/,
    arjun: /अर्जुन/,
    kiran: /किरण|किरन/,
  };
  return String(c.name)
    .split(/\s+/)
    .some(
      (part) =>
        part.length > 1 && (matchWord(q, part) || alias[lower(part)]?.test(q)),
    );
};
function missingCustomer(q: string, say: Say) {
  // A named lookup must never silently turn into a total for every customer.
  const direct = q.match(
    /\b(?:does|did|has)\s+([a-z]+)(?:\s+[a-z]+)?\s+(?:owe|pay|send|paid)\b|\b(?:from|for)\s+([a-z]+)(?:'s)?\s+(?:balance|khata|account)\b/i,
  );
  const person = direct?.[1] || direct?.[2] || "";
  const named =
    person &&
    ![
      "my",
      "a",
      "the",
      "this",
      "each",
      "any",
      "customers",
      "customer",
      "i",
      "we",
      "they",
      "you",
      "people",
      "someone",
      "anyone",
    ].includes(person);
  return named
    ? say(
        "I couldn’t match that customer in your khata. Use the name shown in the customer list.",
        "आपके खाते में यह ग्राहक नहीं मिला। ग्राहक सूची में दर्ज नाम बताइए।",
        "तुमच्या खात्यात हा ग्राहक सापडला नाही. ग्राहकांच्या यादीतील नाव सांगा.",
      )
    : "";
}

function collections(
  db: Row,
  u: Row,
  q: string,
  methods: boolean,
  say: Say,
): Answer {
  const { from, to, label } = period(q, methods, say);
  const range = (start: string, end: string) =>
    db.transactions.filter(
      (x: Row) =>
        x.merchantId === u.id && x.createdAt >= start && x.createdAt <= end,
    );
  const named = db.customers.filter(
    (c: Row) => c.merchantId === u.id && namedCustomer(q, c),
  );
  const interest = Object.keys(methodWords).filter((name) =>
    methodWords[name].test(q),
  );
  const showMix =
    methods ||
    (interest.length > 0 &&
      /%|percent|share|fraction|प्रतिशत|हिस्सा|टक्के|वाटा/.test(q));
  const inScope = (r: Row) =>
    (!named.length || named.some((c: Row) => c.id === r.customerId)) &&
    (!interest.length || interest.includes(r.method));
  const rows = range(from, to).filter(inScope);
  const paid = rows.filter((r: Row) => r.status === "Success");
  const source = "Transactions";
  const path = methods ? "paymentmix" : "transactions";
  const answer = (s: string) => result(s, source, path);
  if (/\bqr\b|क्यू\s*आर|क्यु\s*आर|क्यूआर|क्युआर/.test(q)) {
    return answer(
      say(
        "The demo records each payment as UPI, card or cash in khata. There is no QR-scan field, so I can’t measure QR payments separately. Ask for the UPI or cash share.",
        "डेमो में हर भुगतान यूपीआई, कार्ड या खाते में नकद के रूप में दर्ज है। क्यूआर स्कैन अलग से दर्ज नहीं है, इसलिए उसका हिस्सा नहीं निकाल सकता। यूपीआई या नकद का हिस्सा पूछ सकते हैं।",
        "डेमोमध्ये प्रत्येक व्यवहार यूपीआय, कार्ड किंवा खात्यातील रोख म्हणून नोंदवला आहे. क्यूआर स्कॅनची स्वतंत्र नोंद नसल्यामुळे त्याचा वाटा मोजता येत नाही. यूपीआय किंवा रोख व्यवहारांचा वाटा विचारा.",
      ),
    );
  }
  const missing = !named.length && missingCustomer(q, say);
  if (missing) return answer(missing);
  const prefix = [
    named.map((c: Row) => c.name).join(", "),
    !showMix && interest.map((n) => display(n, say)).join(", "),
    label,
  ]
    .filter(Boolean)
    .join(" · ");
  const detailId = q.match(/\btx\d+\b/i)?.[0];
  if (detailId) {
    const r = db.transactions.find(
      (x: Row) => x.merchantId === u.id && lower(x.id) === detailId,
    );
    const status: Record<string, string> = {
      Success: say("Received", "प्राप्त", "मिळाले"),
      Pending: say("Pending", "लंबित", "प्रलंबित"),
      Refunded: say("Refunded", "रकम वापस हुई", "रक्कम परत केली"),
      Chargeback: say("Chargeback", "चार्जबैक", "चार्जबॅक"),
    };
    return answer(
      r
        ? [
            r.id,
            r.createdAt,
            display(r.method, say),
            money(r.amount),
            status[r.status] || r.status,
          ].join(" · ")
        : say(
            "No matching transaction in your records.",
            "आपके रिकॉर्ड में यह लेनदेन नहीं मिला।",
            "तुमच्या नोंदीत हा व्यवहार सापडला नाही.",
          ),
    );
  }
  if (/yesterday|कल|काल|\bkal\b/.test(q) && /today|aaj|आज/.test(q)) {
    const get = (n: number) =>
      money(
        total(
          range(date(n), date(n)).filter(
            (r: Row) => inScope(r) && r.status === "Success",
          ),
        ),
      );
    return answer(
      say(
        phrase`Successful collections were ${get(0)} today and ${get(-1)} yesterday.`,
        `सफल भुगतानों से आज ${get(0)} और कल ${get(-1)} मिले।`,
        `यशस्वी व्यवहारांतून आज ${get(0)} आणि काल ${get(-1)} मिळाले.`,
      ),
    );
  }
  const statuses = [
    [
      "Pending",
      /pending|awaiting|अटक|लंबित|प्रलंबित|अडक/,
      say("pending", "लंबित", "प्रलंबित"),
    ],
    [
      "Refunded",
      /refund|वापस|परताव|रिफंड/,
      say("refunded", "वापस किए गए", "परत केलेले"),
    ],
    [
      "Chargeback",
      /chargeback|चार्जबैक|चार्जबॅक/,
      say("chargeback", "चार्जबैक", "चार्जबॅक"),
    ],
  ] as const;
  const status = statuses.find(([, test]) => test.test(q));
  if (status) {
    const matches = rows.filter((r: Row) => r.status === status[0]);
    return answer(
      say(
        phrase`${prefix} · ${matches.length} ${status[2]} payments totalling ${money(total(matches))}.`,
        `${prefix} · ${status[2]} भुगतान: ${matches.length}। कुल रकम ${money(total(matches))}।`,
        `${prefix} · ${status[2]} व्यवहार: ${matches.length}. एकूण रक्कम ${money(total(matches))}.`,
      ),
    );
  }
  if (showMix) {
    const allPaid = range(from, to).filter(
      (r: Row) =>
        r.status === "Success" &&
        (!named.length || named.some((c: Row) => c.id === r.customerId)),
    );
    const denom = total(allPaid);
    if (!denom)
      return answer(
        say(
          phrase`${prefix} · No successful payments in these records.`,
          `${prefix} · रिकॉर्ड में कोई सफल भुगतान नहीं है।`,
          `${prefix} · नोंदीत यशस्वी व्यवहार नाहीत.`,
        ),
      );
    const allMethods = [
      ...new Set<string>([
        ...Object.keys(methodWords),
        ...allPaid.map((r: Row) => r.method),
      ]),
    ];
    const byMethod = (interest.length ? interest : allMethods).map((name) => {
      const matches = allPaid.filter((r: Row) => r.method === name);
      return { name, amount: total(matches), count: matches.length };
    });
    const byCount =
      /most (?:often|used|frequently)|(?:used|use) (?:the )?most|highest (?:number|count)|ज्यादा बार|ज़्यादा बार|सबसे अधिक बार|जास्त वेळा/.test(
        q,
      );
    byMethod.sort(
      byCount
        ? (a, b) => b.count - a.count || largestFirst(a, b)
        : largestFirst,
    );
    const describe = (m: Row) => {
      const byValue = Math.round((100 * m.amount) / denom) + "%";
      const byNumber = ((100 * m.count) / allPaid.length).toFixed(1) + "%";
      return `${display(m.name, say)} · ${money(m.amount)} (${say(phrase`${byValue} of value`, "कुल रकम का " + byValue, "एकूण रकमेच्या " + byValue)}) · ${say(
        phrase`${m.count}/${allPaid.length} payments (${byNumber} by count)`,
        m.count + "/" + allPaid.length + " भुगतान (संख्या का " + byNumber + ")",
        m.count + "/" + allPaid.length + " व्यवहार (संख्येच्या " + byNumber + ")",
      )}`;
    };
    return answer(
      `${prefix} · ${describe(byMethod[0])}\n${byMethod.slice(1).map(describe).join("\n")}`.trim(),
    );
  }
  const amount = money(total(paid));
  const pending = rows.filter((r: Row) => r.status === "Pending").length;
  if (!rows.length)
    return answer(
      say(
        phrase`${prefix} · No matching payments in your demo records.`,
        `${prefix} · आपके डेमो रिकॉर्ड में ऐसा भुगतान नहीं है।`,
        `${prefix} · तुमच्या डेमो नोंदीत असा व्यवहार नाही.`,
      ),
    );
  if (
    /who paid|which customer|किस ग्राहक|किसने|कोणत्या ग्राहक|कोणी|कोणाकडून/.test(
      q,
    ) &&
    /most|highest|largest|सबसे|सर्वाधिक|जास्त/.test(q) &&
    paid.length
  ) {
    const groups = new Map<string, number>();
    for (const r of paid)
      groups.set(
        r.customerId,
        (groups.get(r.customerId) || 0) + Number(r.amount),
      );
    const highest = Math.max(...groups.values());
    const names = Array.from(groups)
      .filter(([, amount]) => amount === highest)
      .map(
        ([id]) =>
          db.customers.find((c: Row) => c.id === id && c.merchantId === u.id)
            ?.name || say("Unnamed customer", "नाम दर्ज नहीं", "नाव नोंदलेले नाही"),
      );
    return answer(`${prefix} · ${names.join(", ")} · ${money(highest)}`);
  }
  if (/average|औसत|सरासरी/.test(q) && paid.length)
    return answer(
      say(
        phrase`${prefix} · Average successful payment: ${money(total(paid) / paid.length)}.`,
        `${prefix} · सफल भुगतान की औसत रकम ${money(total(paid) / paid.length)} है।`,
        `${prefix} · यशस्वी व्यवहाराची सरासरी रक्कम ${money(total(paid) / paid.length)} आहे.`,
      ),
    );
  if (
    /biggest|highest|largest|smallest|lowest|सबसे (बड़|छोट)|सर्वात (मोठ|कमी)/.test(
      q,
    ) &&
    paid.length
  ) {
    const sorted = [...paid].sort(largestFirst);
    const x = /smallest|lowest|छोट|कमी/.test(q)
      ? sorted[sorted.length - 1]
      : sorted[0];
    return answer(
      `${prefix} · ${money(x.amount)} · ${display(x.method, say)} · ${x.id}`,
    );
  }
  return answer(
    say(
      phrase`${prefix} · You received ${amount} from ${paid.length} successful payments. Pending: ${pending}.`,
      `${prefix} · ${paid.length} सफल भुगतानों से ${amount} मिले। लंबित भुगतान: ${pending}।`,
      `${prefix} · ${paid.length} यशस्वी व्यवहारांतून ${amount} मिळाले. प्रलंबित व्यवहार: ${pending}.`,
    ),
  );
}

function settlementAnswer(db: Row, u: Row, q: string, say: Say) {
  // The original seed omitted merchantId on M0's settlements.
  const own = db.settlements.filter(
    (r: Row) => (r.merchantId ?? "M0") === u.id,
  );
  const { from, to } = period(q, false, say);
  const specific = q.match(/\bs\d+\b/)?.[0];
  const dated =
    /today|yesterday|week|aaj|kal|आज|कल|काल|आठवड|हफ्त|सप्ताह|\d{4}-\d{2}-\d{2}/.test(
      q,
    );
  const rows = specific
    ? own.filter((r: Row) => lower(r.id) === specific)
    : dated
      ? own.filter((r: Row) => r.date >= from && r.date <= to)
      : [...own]
          .sort((a: Row, b: Row) => b.date.localeCompare(a.date))
          .slice(0, 1);
  if (!rows.length)
    return result(
      say(
        "There is no matching settlement in your demo records.",
        "आपके डेमो रिकॉर्ड में यह सेटलमेंट नहीं मिला।",
        "तुमच्या डेमो नोंदीत हे सेटलमेंट सापडले नाही.",
      ),
      "Settlements",
      "settlements",
    );
  const net = money(total(rows, "net")),
    gross = money(total(rows, "gross")),
    gap = money(total(rows, "expected") - total(rows, "net"));
  const names: Record<string, string> = {
    mdr: say("processing fees (MDR)", "प्रोसेसिंग शुल्क (MDR)", "प्रक्रिया शुल्क (MDR)"),
    gst: "GST",
    refunds: say("refunds", "रिफंड", "परतावा"),
    chargebacks: say("chargebacks", "चार्जबैक", "चार्जबॅक"),
    holds: say("on hold", "रोक", "रोखलेली रक्कम"),
    adjustment: say("support adjustment", "सपोर्ट समायोजन", "सपोर्ट समायोजन"),
  };
  const costs = Object.keys(names)
    .filter((k) => total(rows, k) !== 0)
    .map((k) => `${names[k]} ${money(total(rows, k))}`);
  const label =
    rows.length === 1
      ? `${rows[0].date} · ${display(rows[0].status, say)}`
      : `${from} – ${to}`;
  return result(
    [
      say(
        phrase`Gross ${gross}, net settlement ${net}. Difference: ${gap}.`,
        `कुल रकम ${gross}, शुद्ध सेटलमेंट ${net}। अंतर ${gap} है।`,
        `एकूण रक्कम ${gross}, निव्वळ सेटलमेंट ${net}. फरक ${gap} आहे.`,
      ),
      costs.join(" · "),
      label,
    ]
      .filter(Boolean)
      .join("\n"),
    "Settlements",
    rows.length === 1 ? "settlements/" + rows[0].id : "settlements",
  );
}

function billAnswer(db: Row, u: Row, q: string, say: Say) {
  const own = db.bills.filter((r: Row) => r.merchantId === u.id);
  const types = Object.keys(billWords).filter((k) => billWords[k].test(q));
  const providers = own
    .filter((r: Row) => r.provider && matchWord(q, r.provider))
    .map((r: Row) => r.provider);
  const id = q.match(/\bb\d+\b/)?.[0];
  const named = Boolean(types.length || providers.length || id);
  const paid =
    !/unpaid|not paid|नहीं भर|न भरले/.test(q) &&
    /\bpaid\b|already paid|चुकाय|चुका दि|भुगतान हो|भरा हुआ|भर चुका|भरे हुए|भरले|भरलं|भरला|भरली/.test(
      q,
    );
  let bills = own.filter(
    (b: Row) =>
      (!types.length || types.includes(b.type)) &&
      (!providers.length || providers.includes(b.provider)) &&
      (!id || lower(b.id) === id),
  );
  const unknownService =
    /\b(?:water|internet|broadband|rent|insurance)\b|पानी|पाणी|ब्रॉडबैंड|ब्रॉडबँड|किराया|भाडे/.test(
      q,
    );
  if (!named && unknownService) bills = [];
  if (!named || /\bonly\b|सिर्फ|फक्त/.test(q))
    bills = bills.filter((b: Row) => b.status === (paid ? "Paid" : "Due"));
  if (/overdue|past due|अतिदेय|थकीत/.test(q))
    bills = bills.filter((b: Row) => b.status === "Due" && b.dueDate < date());
  bills.sort((a: Row, b: Row) => a.dueDate.localeCompare(b.dueDate));
  if (/\bnext\b|soonest|सबसे पहले|अगला|अगली|पहिले|पुढील|पुढच/.test(q))
    bills = bills.filter((b: Row) => b.status === "Due").slice(0, 1);
  if (!bills.length)
    return result(
      say(
        "There are no matching bills in your demo records.",
        "आपके डेमो रिकॉर्ड में ऐसा कोई बिल नहीं है।",
        "तुमच्या डेमो नोंदीत असे बिल नाही.",
      ),
      "Bills",
      "bills",
    );
  const lines = bills.map(
    (b: Row) =>
      `${display(b.type, say)} (${b.provider}) · ${money(b.amount)} · ${display(b.status, say)} · ${say("due date", "देय तारीख", "देय तारीख")} ${b.dueDate}`,
  );
  const amount = money(total(bills));
  if (bills.length > 1)
    lines.unshift(
      say(
        phrase`${bills.length} matching bills totalling ${amount}.`,
        `इन ${bills.length} बिलों की कुल रकम ${amount} है।`,
        `या ${bills.length} बिलांची एकूण रक्कम ${amount} आहे.`,
      ),
    );
  return result(lines.join("\n"), "Bills", "bills");
}

function ledgerAnswer(db: Row, u: Row, q: string, overdue: boolean, say: Say) {
  const own = db.customers.filter((c: Row) => c.merchantId === u.id);
  const named = own.filter((c: Row) => namedCustomer(q, c));
  const missing = !named.length && missingCustomer(q, say);
  if (missing) return result(missing, "Khata", "khata");
  const account = (c: Row) => {
    const entries = db.entries.filter(
      (e: Row) => e.customerId === c.id && e.type === "Credit",
    );
    return {
      name: c.name,
      id: c.id,
      amount: total(entries),
      late: entries.some((e: Row) => e.date < date(-3)),
    };
  };
  const rows = (named.length ? named : own)
    .map(account)
    .filter((r: Row) => (r.amount > 0 || named.length) && (!overdue || r.late))
    .sort(largestFirst);
  if (!rows.length)
    return result(
      say(
        "No outstanding balance matches these khata records.",
        "इन खाता रिकॉर्ड में ऐसा कोई बकाया नहीं है।",
        "या खातेनोंदीत अशी थकबाकी नाही.",
      ),
      "Khata",
      "khata",
    );
  const amount = money(total(rows));
  if (/most|highest|largest|सबसे|सर्वाधिक|सर्वात जास्त/.test(q) && rows.length) {
    const highest = rows.filter((r: Row) => r.amount === rows[0].amount);
    return result(
      highest.map((r: Row) => `${r.name} · ${money(r.amount)}`).join("\n"),
      "Khata",
      highest.length === 1 ? "khata/" + highest[0].id : "khata",
    );
  }
  const summary = overdue
    ? say(
        phrase`${rows.length} customers have unpaid khata entries older than three days.`,
        `${rows.length} ग्राहकों की उधारी तीन दिन से ज़्यादा पुरानी है।`,
        `${rows.length} ग्राहकांची उधारी तीन दिवसांपेक्षा जुनी आहे.`,
      )
    : say(
        phrase`Outstanding khata balance: ${amount}.`,
        `खाते में कुल बकाया ${amount} है।`,
        `खात्यात एकूण ${amount} येणे आहे.`,
      );
  const lines = rows.map((r: Row) => `${r.name} · ${money(r.amount)}`);
  return result(
    [summary, ...lines].join("\n"),
    "Khata",
    rows.length === 1 ? "khata/" + rows[0].id : "khata",
  );
}

function savingAnswer(db: Row, u: Row, q: string, say: Say) {
  const own = db.savings.filter((g: Row) => g.userId === u.id);
  const fridge = /fridge|refrigerator|फ्रिज|फ़्रिज/.test(q);
  const fees = /school|tuition|fees|स्कूल|शाळ|फीस/.test(q);
  const named = own.filter(
    (g: Row) =>
      matchWord(q, g.name) ||
      (fridge && g.name === "New fridge") ||
      (fees && g.name === "School fees"),
  );
  const goals = named.length || fridge || fees ? named : own;
  const lines = goals.map((g: Row) => {
    const name = display(g.name, say),
      saved = money(Number(g.saved)),
      target = money(Number(g.target)),
      remaining = money(Math.max(0, g.target - g.saved));
    return say(
      phrase`${name}: ${saved} saved toward ${target}; ${remaining} left. Target date ${g.deadline}.`,
      `${name} के लिए ${target} में से ${saved} जमा हैं। ${remaining} और चाहिए। लक्ष्य तारीख ${g.deadline}।`,
      `${name}साठी ${target} पैकी ${saved} जमा झाले आहेत. आणखी ${remaining} हवे आहेत. लक्ष्य तारीख ${g.deadline}.`,
    );
  });
  return result(
    lines.join("\n") ||
      say(
        "No matching savings goals in your demo records.",
        "आपके डेमो रिकॉर्ड में ऐसा बचत लक्ष्य नहीं है।",
        "तुमच्या डेमो नोंदीत असे बचतीचे ध्येय नाही.",
      ),
    "Savings",
    "savings",
  );
}

function ticketAnswer(db: Row, u: Row, q: string, say: Say) {
  const id = q.match(/\btkt[-\s]?(\d+)\b/)?.[1];
  let rows = db.tickets.filter(
    (r: Row) => r.merchantId === u.id && (!id || lower(r.id) === "tkt-" + id),
  );
  if (/\bopen\b|pending|unresolved|लंबित|प्रलंबित|खुली/.test(q))
    rows = rows.filter((r: Row) => ["Received", "Checking"].includes(r.status));
  else if (/\bclosed\b|बंद/.test(q))
    rows = rows.filter((r: Row) => r.status === "Closed");
  else if (/\bresolved\b|सुलझ|निकाली/.test(q))
    rows = rows.filter((r: Row) => r.status === "Resolved");
  const lines = rows.map((r: Row) => `${r.id} · ${display(r.status, say)}`);
  if (lines.length > 1)
    lines.unshift(
      say(
        phrase`${rows.length} matching support tickets.`,
        `आपकी ${rows.length} शिकायतें मिलीं।`,
        `तुमच्या ${rows.length} तक्रारी सापडल्या.`,
      ),
    );
  return result(
    lines.join("\n") ||
      say(
        "No matching support tickets in your demo records.",
        "आपके डेमो रिकॉर्ड में ऐसी कोई शिकायत नहीं है।",
        "तुमच्या डेमो नोंदीत अशी तक्रार नाही.",
      ),
    "Tickets",
    rows.length === 1 ? "tickets/" + rows[0].id : "tickets",
  );
}

function pilotAnswer(db: Row, q: string, say: Say) {
  if (!db.pilot || !Array.isArray(db.pilot.rows))
    return result(
      say(
        "The pilot has no demo results yet.",
        "पायलट के डेमो परिणाम अभी उपलब्ध नहीं हैं।",
        "पायलटचे डेमो निकाल अजून उपलब्ध नाहीत.",
      ),
    );
  const {
    before,
    after,
    paired,
    users,
    mature,
    returned,
    total: volume,
  } = pilotFigures(db.pilot);
  const beforePct = ((100 * before.pay) / volume(before)).toFixed(1) + "%";
  const afterPct = ((100 * after.pay) / volume(after)).toFixed(1) + "%";
  const share = paired.length
    ? say(
        phrase`Saathi payment share went from ${beforePct} to ${afterPct} for ${paired.length} matched merchants.`,
        `${paired.length} व्यापारियों के भुगतान की कुल रकम में साथी का हिस्सा ${beforePct} से ${afterPct} हुआ।`,
        `${paired.length} व्यापाऱ्यांच्या एकूण व्यवहार रकमेत साथीचा वाटा ${beforePct} वरून ${afterPct} झाला.`,
      )
    : say(
        "Payment share is pending until a matched merchant completes both periods.",
        "व्यापारी की दोनों अवधियों का डेटा पूरा होने पर भुगतान का हिस्सा मिलेगा।",
        "व्यापाऱ्याच्या दोन्ही कालावधींच्या नोंदी पूर्ण झाल्यावर व्यवहारांचा वाटा मिळेल.",
      );
  const completed = users.filter((u) => u.bill !== null).length,
    repeat = mature.filter(returned).length;
  const first = say(
    phrase`First bill completed: ${completed} of ${users.length} first-time users.`,
    `पहला बिल भरने वाले नए उपयोगकर्ता: ${users.length} में से ${completed}।`,
    `पहिले बिल भरलेले नवीन वापरकर्ते: ${users.length} पैकी ${completed}.`,
  );
  const returns = mature.length
    ? say(
        phrase`Week 4 returns: ${repeat} of ${mature.length} eligible participants (${((100 * repeat) / mature.length).toFixed(1)}%).`,
        `चौथे हफ्ते में ${mature.length} पात्र प्रतिभागियों में से ${repeat} वापस आए (${((100 * repeat) / mature.length).toFixed(1)}%)।`,
        `चौथ्या आठवड्यात ${mature.length} पात्र सहभागींपैकी ${repeat} परत आले (${((100 * repeat) / mature.length).toFixed(1)}%).`,
      )
    : say(
        "Week 4 returns are pending until the observation window closes.",
        "चौथे हफ्ते की अवधि पूरी होने पर वापसी का आँकड़ा मिलेगा।",
        "चौथ्या आठवड्याचा कालावधी पूर्ण झाल्यावर परत आलेल्यांचा आकडा मिळेल.",
      );
  const shops = db.pilot.rows.filter(
    (member: Row) => member.kind === "Merchant",
  ).length;
  const enrollment = say(
    phrase`${shops} merchants enrolled. ${paired.length} have comparable before-and-after payment records.`,
    `${shops} व्यापारी पायलट में जुड़े। इनमें से ${paired.length} के लिए पहले और बाद के भुगतान रिकॉर्ड की तुलना की जा सकती है।`,
    `${shops} व्यापाऱ्यांनी पायलटमध्ये नोंदणी केली. त्यापैकी ${paired.length} व्यापाऱ्यांच्या आधीच्या आणि नंतरच्या व्यवहारांची तुलना करता येते.`,
  );
  const lines = [
    [share, /share|before|baseline|हिस्सा|हिस्से|वाटा|आधी/],
    [first, /first bill|पहला बिल|पहले बिल|पहिल[े्यंा]+ बिल|पहिल्या बिल/],
    [returns, /return|retention|came back|come back|वापस|लौट|परत/],
  ] as const;
  const relevant = lines.filter(([, r]) => r.test(q)).map(([s]) => s);
  if (
    /merchant|shop|seller|व्यापारी|दुकान/.test(q) &&
    /how many|enrol|join|participat|कितने|शामिल|जुड़|किती|सामील|नोंदणी|सहभाग/.test(
      q,
    )
  )
    relevant.unshift(enrollment);
  return result(
    say("Demo pilot data", "पायलट का डेमो डेटा", "पायलटची डेमो आकडेवारी") +
      " · " +
      (relevant.length ? relevant : lines.map(([s]) => s)).join("\n"),
    "Operations",
    "ops/pilot",
  );
}

function ashaFirstBill(db: Row, u: Row, say: Say): Answer {
  const isAsha =
    u.businessType === "Just paying bills" &&
    /^asha(?:\s|$)|^आशा/iu.test(u.name);
  const participant = db.pilot?.rows?.find(
    (r: Row) =>
      r.id === "active-user" &&
      r.label === "Walkthrough bill payer" &&
      r.kind === "First-time user",
  );
  if (!participant && !isAsha)
    return result(
      say(
        "This demo session has no individual first-bill record for Asha. The judge walkthrough follows her bill payment.",
        "इस डेमो सत्र में आशा के पहले बिल का व्यक्तिगत रिकॉर्ड उपलब्ध नहीं है। जज वॉकथ्रू में उसका भुगतान देख सकते हैं।",
        "या डेमो सत्रात आशाच्या पहिल्या बिलाची वैयक्तिक नोंद उपलब्ध नाही. जज वॉकथ्रूमध्ये तिचे बिल भरण्याचे प्रात्यक्षिक पाहता येते.",
      ),
    );
  const electricity = isAsha
    ? db.bills.find(
        (b: Row) =>
          b.id === "B0" && b.merchantId === u.id && b.type === "Electricity",
      )
    : undefined;
  if (electricity?.status === "Paid") {
    const amount = money(Number(electricity.amount));
    return result(
      say(
        phrase`Yes. Asha’s demo electricity bill of ${amount} is marked paid.`,
        `हाँ। आशा का ${amount} का डेमो बिजली बिल चुकाया हुआ दर्ज है।`,
        `हो. आशाचे ${amount} चे डेमो वीजबिल भरल्याची नोंद आहे.`,
      ),
      "Bills",
      "bills",
    );
  }
  if (typeof participant?.bill === "number")
    return result(
      say(
        phrase`Yes. The demo pilot recorded Asha’s first bill payment on day ${participant.bill}.`,
        `हाँ। डेमो पायलट में आशा ने दिन ${participant.bill} पर पहला बिल चुकाया।`,
        `हो. डेमो पायलटच्या दिवस ${participant.bill} ला आशाने पहिले बिल भरल्याची नोंद आहे.`,
      ),
      "Operations",
      "ops/pilot",
    );
  return result(
    say(
      "Asha’s first bill payment hasn’t been recorded in this demo yet.",
      "इस डेमो में आशा का पहला बिल भुगतान अभी दर्ज नहीं हुआ है।",
      "या डेमोमध्ये आशाने पहिले बिल भरल्याची नोंद अजून झालेली नाही.",
    ),
    isAsha ? "Bills" : "Saathi",
    isAsha ? "bills" : undefined,
  );
}

export function answerLive(
  db: Row,
  question: string,
  intent: Intent,
  lang: string,
): Answer {
  const say: Say = (en, hi, mr) =>
    lang === "hi" ? hi : lang === "mr" ? mr : renderPhrase(en, lang);
  const q = lower(question),
    u = db.users[0];
  const personal = u.businessType === "Just paying bills";
  if (/(?:\basha\b|आशा)/.test(q) && /bill|बिल|बील/.test(q)) {
    if (
      /first|पहला|पहले|पहिल/.test(q) ||
      (billWords.Electricity.test(q) && /pay|paid|भुगतान|भर|चुक/.test(q))
    )
      return ashaFirstBill(db, u, say);
    if (personal && /^asha(?:\s|$)|^आशा/iu.test(u.name))
      return billAnswer(db, u, q, say);
    return result(
      say(
        "Asha’s individual bills are available in her walkthrough profile.",
        "आशा के व्यक्तिगत बिल उसकी वॉकथ्रू प्रोफ़ाइल में उपलब्ध हैं।",
        "आशाची वैयक्तिक बिले तिच्या वॉकथ्रू प्रोफाइलमध्ये पाहता येतात.",
      ),
    );
  }
  if (
    personal &&
    [
      "transactions",
      "methods",
      "settlements",
      "late",
      "khata",
      "credit",
    ].includes(intent)
  )
    return result(
      say(
        "This is the bill-payer profile. Ask about a bill or a savings goal.",
        "यह बिल भरने वाली प्रोफ़ाइल है। आप बिल या बचत लक्ष्य के बारे में पूछ सकते हैं।",
        "हे बिल भरणाऱ्याचे प्रोफाइल आहे. बिल किंवा बचतीच्या ध्येयाबद्दल विचारा.",
      ),
      "Profile",
      "profile",
    );
  const permission = ["transactions", "methods", "settlements"].includes(intent)
    ? "sales"
    : ["khata", "late"].includes(intent)
      ? "khata"
      : intent === "credit"
        ? "offers"
        : null;
  if (permission && !u[permission])
    return result(
      say(
        "Permission to use these records is off. You can review it in Profile.",
        "इन रिकॉर्ड का उपयोग करने की अनुमति बंद है। इसे प्रोफ़ाइल में देख सकते हैं।",
        "या नोंदी वापरण्याची परवानगी बंद आहे. प्रोफाइलमध्ये ती पाहू शकता.",
      ),
      "Profile",
      "profile",
    );
  if (["transactions", "methods", "settlements"].includes(intent)) {
    if (
      /\b(profit|margin|forecast|predict|inventory|stock)\b|मुनाफ|लाभ|नफा|अंदाज|अनुमान|स्टॉक|भविष्य/.test(
        q,
      )
    )
      return result(
        say(
          "The demo has payment records. It has no profit, inventory or forecast figures.",
          "डेमो में भुगतान के रिकॉर्ड हैं। इसमें मुनाफे, स्टॉक या अनुमान के आँकड़े नहीं हैं।",
          "डेमोमध्ये व्यवहारांच्या नोंदी आहेत. नफा, साठा किंवा भविष्यातील विक्रीचे आकडे उपलब्ध नाहीत.",
        ),
      );
    const unsupportedPeriod =
      /tomorrow|next week|year|quarter|fortnight|ago|all time|ever|month|previous week|last calendar week|परसों|अगले|आने वाले|उद्या|परवा|पुढील|पुढच्या|महीन|महिन|साल|वर्ष|पिछले साल|मागील वर्ष|जनवरी|जानेवारी|दिसंबर|डिसेंबर|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d|\d+\/\d+/.test(
        q,
      );
    const days = q.match(/(\d+)\s*(days?|दिवस|दिन)/)?.[1];
    const dates: string[] = q.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
    if (
      unsupportedPeriod ||
      (days && days !== "7") ||
      dates.length > 1 ||
      dates.some((d) => d > date() || Number.isNaN(Date.parse(d)))
    )
      return result(
        say(
          "I can check today, yesterday, the last seven days, or a recorded date in YYYY-MM-DD format. Which would you like?",
          "मैं आज, कल, पिछले सात दिन या YYYY-MM-DD में दी गई किसी दर्ज तारीख का हिसाब बता सकता हूँ। कौन सी अवधि देखें?",
          "मी आज, काल, मागील सात दिवस किंवा YYYY-MM-DD या स्वरूपातील नोंद असलेल्या तारखेचा हिशोब सांगू शकतो. कोणता कालावधी पाहायचा?",
        ),
      );
  }
  switch (intent) {
    case "transactions":
    case "methods":
      return collections(db, u, q, intent === "methods", say);
    case "settlements":
      return settlementAnswer(db, u, q, say);
    case "bills":
      return billAnswer(db, u, q, say);
    case "late":
    case "khata":
      return ledgerAnswer(db, u, q, intent === "late", say);
    case "savings":
      return savingAnswer(db, u, q, say);
    case "tickets":
      return ticketAnswer(db, u, q, say);
    case "credit": {
      const offers = db.credit.filter((r: Row) => r.userId === u.id);
      return result(
        offers
          .map((o: Row) =>
            say(
              phrase`Demo credit offer: ${money(Number(o.amount))} for ${o.tenureMonths} months. ${o.rateNote}. Status: ${display(o.status, say)}.`,
              `डेमो लोन ऑफ़र: ${money(Number(o.amount))}, अवधि ${o.tenureMonths} महीने। दर: ${o.rateNote}। स्थिति: ${display(o.status, say)}।`,
              `डेमो कर्ज ऑफर: ${money(Number(o.amount))}, मुदत ${o.tenureMonths} महिने. दर: ${o.rateNote}. स्थिती: ${display(o.status, say)}.`,
            ),
          )
          .join("\n") ||
          say(
            "No credit offer is recorded.",
            "कोई लोन ऑफ़र दर्ज नहीं है।",
            "कर्जाची ऑफर नोंदलेली नाही.",
          ),
        "Credit",
        "credit",
      );
    }
    case "pilot":
      return pilotAnswer(db, q, say);
    default:
      return result(
        say(
          "I couldn’t find an answer to that in the demo records. Try asking how much is due on your electricity bill or how much you have saved.",
          "डेमो रिकॉर्ड में इसका जवाब नहीं मिला। बिजली बिल की रकम या अपनी बचत के बारे में पूछ सकते हैं।",
          "डेमो नोंदीत याचे उत्तर सापडले नाही. वीजबिलाची रक्कम किंवा तुमची बचत याबद्दल विचारा.",
        ),
      );
  }
}
