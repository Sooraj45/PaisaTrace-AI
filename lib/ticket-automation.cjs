const { randomUUID, createHash } = require("node:crypto");
const paise = value => Math.round(value * 100);
const amount = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100000000 && Math.abs(value * 100 - paise(value)) < 0.00001;
const rupees = value => "₹" + (value / 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const active = ticket => ["Received", "Checking"].includes(ticket.status);
const enabled = () => process.env.SAATHI_TICKET_AUTOMATION !== "false";
const providerReady = () => !!process.env.SAATHI_SUPPORT_EVIDENCE_URL && !!process.env.SAATHI_SUPPORT_EVIDENCE_TOKEN;
const paymentReady = () => !!process.env.SAATHI_MERCHANT_CORRECTION_URL && !!process.env.SAATHI_MERCHANT_CORRECTION_TOKEN;
const paymentLimitPaise = 100000;
const parts = ["mdr", "gst", "refunds", "chargebacks", "holds", "adjustment"];
const disputes = /fraud|unauthori[sz]ed|double.?charg|duplicate.?charg|incorrect|wrong|disput|do not agree|don't agree|refund request|refund my|not received|haven.t received|गलत|धोख|फसव|चुकी|मिला नहीं|मिले नहीं|मिळाले नाही/i;
const say = (ticket, en, hi, mr) => ticket.language === "hi" ? hi : ticket.language === "mr" ? mr : en;
function decision(ticket, state, issue, summary, text, source, extra = {}) {
  return { state, issue, summary, text, source, ...extra };
}
function questionGuide(ticket) {
  if (ticket.settlement || ticket.reason !== "Other" || disputes.test(ticket.note) || /refund|chargeback|missing.*payment|रिफंड|परताव/i.test(ticket.note)) return null;
  if (/how|where|कसे|कसं|कैसे|कहाँ/.test(ticket.note.toLowerCase()) && /track.*ticket|ticket.*status|check.*ticket|टिकट.*स्थित|तक्रार.*स्थित/i.test(ticket.note))
    return decision(ticket, "resolved", "ticket_tracking", "Explained how to track a support case", say(ticket,
      "You can track a case in Tickets. Open its ticket ID to read replies and status updates. Saathi and support-team replies appear in the same conversation. This answer changes no payments or bank details.",
      "Tickets में शिकायत खोलकर उसकी स्थिति और सभी जवाब देखें। साथी और सहायता टीम के जवाब उसी बातचीत में दिखते हैं। इस जवाब से भुगतान या बैंक विवरण नहीं बदलते।",
      "Tickets मध्ये तक्रार उघडून तिची स्थिती आणि उत्तरे पाहा. साथी आणि मदत पथकाची उत्तरे त्याच संभाषणात दिसतात. या उत्तरामुळे पैसे किंवा बँक तपशील बदलत नाहीत."), "help_guide");
  if (/change|switch|update|बदल|बदलाय/i.test(ticket.note) && /bank|बैंक|बँक/i.test(ticket.note))
    return decision(ticket, "resolved", "bank_selection_help", "Explained where to select a bank account", say(ticket,
      "Open Payments or Bank Settlements, tap the bank account row, choose the account and save. The current Merchant App uses masked demo accounts. Saathi has not changed your bank account or transferred money.",
      "Payments या Bank Settlements में बैंक की पंक्ति पर टैप करें, खाता चुनें और सेव करें। वर्तमान ऐप में नमूना बैंक खाते हैं। साथी ने बैंक खाता नहीं बदला और पैसे नहीं भेजे हैं।",
      "Payments किंवा Bank Settlements मध्ये बँक खात्याच्या ओळीवर टॅप करा, खाते निवडा आणि सेव्ह करा. सध्याच्या अॅपमध्ये नमुना खाती आहेत. साथीने बँक खाते बदललेले किंवा पैसे पाठवलेले नाहीत."), "help_guide");
  return null;
}
function explain(ticket, evidence, source, correction) {
  const s = evidence;
  if (!s || !amount(s.gross) || !amount(s.net) || !parts.every(key => amount(s[key]))) return null;
  const deduction = parts.filter(key => key !== "adjustment").reduce((total, key) => total + paise(s[key]), 0);
  const expectedNet = paise(s.gross) - deduction + paise(s.adjustment);
  if (s.holds > 0 || s.chargebacks > 0 || disputes.test(ticket.note)) return null;
  if (!["Paid", "processed", "settled"].includes(s.status)) return null;
  if (ticket.settlement && (paise(ticket.settlement.net) !== paise(s.net) || paise(ticket.settlement.expected) !== paise(s.gross))) return null;
  if (!["Amount short", "Deduction unclear"].includes(ticket.reason)) return null;
  const shortfall = expectedNet - paise(s.net);
  if (shortfall > 0) {
    if (shortfall > paymentLimitPaise) return decision(ticket,"needs_review","approval_limit",
      "The recorded correction exceeds the ₹1,000 automatic approval limit", say(ticket,
        "The recorded breakdown leaves a correction of "+rupees(shortfall)+". This exceeds the ₹1,000 automatic approval limit. Support must review and approve it before any payment. No money has been sent.",
        "दर्ज विवरण के अनुसार "+rupees(shortfall)+" का समायोजन चाहिए। यह ₹1,000 की स्वचालित मंजूरी सीमा से अधिक है। भुगतान से पहले सहायता टीम की जाँच और मंजूरी जरूरी है। पैसे नहीं भेजे गए हैं।",
        "नोंदीनुसार "+rupees(shortfall)+" ची दुरुस्ती हवी आहे. ती ₹1,000 च्या स्वयंचलित मंजुरी मर्यादेपेक्षा जास्त आहे. पैसे पाठवण्यापूर्वी मदत पथकाची तपासणी आणि मंजुरी आवश्यक आहे. पैसे पाठवलेले नाहीत."),source,
      {payment:{amountPaise:shortfall,status:"needs_approval",limitPaise:paymentLimitPaise}});
    if (source === "submitted_demo") return decision(ticket,"resolved","demo_correction_credited",
      "An eligible demo correction within ₹1,000 was approved and credited to the demo settlement",say(ticket,
        "The demo breakdown leaves "+rupees(shortfall)+" unpaid after the listed deductions. This is within the ₹1,000 automatic approval limit, so Saathi approved and added "+rupees(shortfall)+" to the simulated settlement. The corrected demo net is "+rupees(expectedNet)+". No real payment was made. Confirm if this resolves your question, or choose Still need help.",
        "नमूना विवरण में दर्ज कटौतियों के बाद "+rupees(shortfall)+" कम हैं। यह ₹1,000 की सीमा के भीतर है, इसलिए साथी ने मंजूरी देकर नमूना सेटलमेंट में "+rupees(shortfall)+" जोड़े। नया नमूना नेट "+rupees(expectedNet)+" है। वास्तविक पैसे नहीं भेजे गए। सही लगे तो पुष्टि करें या Still need help चुनें।",
        "नमुना तपशीलात नोंदवलेल्या कपातींनंतर "+rupees(shortfall)+" कमी आहेत. ही रक्कम ₹1,000 मर्यादेत असल्यामुळे साथीने मंजुरी देऊन नमुना सेटलमेंटमध्ये "+rupees(shortfall)+" जोडले. सुधारित नमुना नेट "+rupees(expectedNet)+" आहे. खरे पैसे पाठवलेले नाहीत. पुष्टी करा किंवा Still need help निवडा."),source,
      {demoCreditPaise:shortfall,payment:{amountPaise:shortfall,status:"demo_credited",limitPaise:paymentLimitPaise}});
    if (!correction || correction.eligible !== true || correction.amountPaise !== shortfall || typeof correction.id !== "string" ||
      !/^[a-zA-Z0-9:_-]{1,100}$/.test(correction.id)) return null;
    const scope = createHash("sha256").update(ticket.owner).digest("hex");
    const payment = {amountPaise:shortfall,status:paymentReady()?"queued":"awaiting_connection",limitPaise:paymentLimitPaise,
      correctionId:correction.id,idempotencyKey:"saathi-correction-"+createHash("sha256").update(scope+"\n"+correction.id).digest("hex")};
    return decision(ticket,"approved_payment","correction_approved","Verified correction approved within the ₹1,000 limit",say(ticket,
      "Verified records support a correction of "+rupees(shortfall)+", within the ₹1,000 automatic approval limit. Saathi approved it. "+(paymentReady()?"The authorised payment provider will process it automatically. This ticket will update after provider confirmation.":"Payment is waiting for the owner's authorised payment connection. No money has been sent."),
      "सत्यापित रिकॉर्ड "+rupees(shortfall)+" के समायोजन की पुष्टि करते हैं। यह ₹1,000 की सीमा में है और साथी ने मंजूर किया है। "+(paymentReady()?"अधिकृत भुगतान सेवा इसे अपने आप प्रोसेस करेगी। पुष्टि के बाद यह शिकायत अपडेट होगी।":"भुगतान के लिए मालिक की अधिकृत सेवा का कनेक्शन चाहिए। पैसे नहीं भेजे गए हैं।"),
      "पडताळलेल्या नोंदीनुसार "+rupees(shortfall)+" ची दुरुस्ती योग्य आहे. ती ₹1,000 मर्यादेत आहे आणि साथीने मंजूर केली आहे. "+(paymentReady()?"अधिकृत पेमेंट सेवा आपोआप प्रक्रिया करेल. पुष्टीनंतर तक्रार अद्ययावत होईल.":"पैसे पाठवण्यासाठी मालकाच्या अधिकृत पेमेंट सेवेची जोडणी आवश्यक आहे. पैसे पाठवलेले नाहीत.")),source,{payment});
  }
  if (shortfall !== 0) return null;
  if (paise(s.gross) <= paise(s.net)) return null;
  const labels = ticket.language === "hi" ? ["प्रोसेसिंग शुल्क", "GST", "रिफंड", "चार्जबैक", "होल्ड", "समायोजन"] : ticket.language === "mr" ? ["प्रक्रिया शुल्क", "GST", "परतावा", "चार्जबॅक", "होल्ड", "समायोजन"] : ["processing fees", "GST", "refunds", "chargebacks", "holds", "adjustment"];
  const breakdown = parts.flatMap((key, i) => s[key] > 0 ? [labels[i] + " " + rupees(paise(s[key]))] : []).join(" + ");
  const prefix = source === "submitted_demo" ? say(ticket, "Using the demo settlement details shared with this ticket", "इस शिकायत के साथ साझा किए गए नमूना सेटलमेंट विवरण के अनुसार", "या तक्रारीसोबत दिलेल्या नमुना सेटलमेंट तपशीलांनुसार") : say(ticket, "Using the verified gateway and bank settlement records", "सत्यापित गेटवे और बैंक सेटलमेंट रिकॉर्ड के अनुसार", "पडताळलेल्या गेटवे आणि बँक सेटलमेंट नोंदींनुसार");
  const text = say(ticket,
    prefix + ": gross " + rupees(paise(s.gross)) + ", received " + rupees(paise(s.net)) + ". The difference is " + rupees(paise(s.gross) - paise(s.net)) + ". Breakdown: " + breakdown + ". The recorded deductions account for this difference. No refund or bank transfer was performed. Confirm if this answers your question, or choose Still need help for a support review.",
    prefix + ": कुल " + rupees(paise(s.gross)) + ", प्राप्त " + rupees(paise(s.net)) + ", अंतर " + rupees(paise(s.gross) - paise(s.net)) + "। विवरण: " + breakdown + "। दर्ज कटौतियाँ इस अंतर को समझाती हैं। कोई रिफंड या बैंक ट्रांसफर नहीं किया गया। जवाब सही लगे तो पुष्टि करें, या Still need help चुनें।",
    prefix + ": एकूण " + rupees(paise(s.gross)) + ", मिळालेले " + rupees(paise(s.net)) + ", फरक " + rupees(paise(s.gross) - paise(s.net)) + ". तपशील: " + breakdown + ". नोंदवलेल्या कपातींमुळे हा फरक आहे. परतावा किंवा बँक हस्तांतरण केलेले नाही. उत्तर पटल्यास पुष्टी करा किंवा Still need help निवडा.");
  return decision(ticket, "resolved", "deductions_explained", "The recorded deduction breakdown matches the reported difference exactly", text, source);
}
function review(ticket, issue = "evidence_required") {
  const s = ticket.settlement;
  const numbers = s ? say(ticket,
    "You reported an expected " + rupees(paise(s.expected)) + " and received " + rupees(paise(s.net)) + ", a difference of " + rupees(paise(s.expected) - paise(s.net)) + ". ",
    "आपके दिए विवरण में अपेक्षित " + rupees(paise(s.expected)) + ", प्राप्त " + rupees(paise(s.net)) + ", अंतर " + rupees(paise(s.expected) - paise(s.net)) + " है। ",
    "तुमच्या तपशीलांनुसार अपेक्षित " + rupees(paise(s.expected)) + ", मिळालेले " + rupees(paise(s.net)) + ", फरक " + rupees(paise(s.expected) - paise(s.net)) + " आहे. ") : "";
  return decision(ticket, s || ticket.referenceId ? "needs_review" : "waiting_details", issue,
    "The available evidence does not support automatic financial resolution", numbers + say(ticket,
      "I cannot confirm the cause from verified records yet. I have sent this case to support for review. Please add the transaction ID, payment date and amount in this ticket if available. No refund or settlement adjustment has been made.",
      "सत्यापित रिकॉर्ड के बिना कारण की पुष्टि नहीं हो सकती। यह शिकायत सहायता टीम को भेजी गई है। उपलब्ध हो तो इसी शिकायत में ट्रांजैक्शन ID, तारीख और राशि जोड़ें। रिफंड या सेटलमेंट समायोजन नहीं किया गया है।",
      "पडताळलेल्या नोंदींशिवाय कारण निश्चित करता येत नाही. ही तक्रार मदत पथकाकडे पाठवली आहे. उपलब्ध असल्यास व्यवहार ID, तारीख आणि रक्कम याच तक्रारीत जोडा. परतावा किंवा सेटलमेंट बदल केलेला नाही."), "submitted_details");
}
function connectExpert(ledger, ticket) {
  const agent = ticket.assignedTo;
  if (!agent || ticket.handoff) return;
  ticket.status = "Received";
  const entry = {ticketId:ticket.id, createdAt:ticket.updatedAt, internal:false};
  ledger.messages.push({...entry,id:randomUUID(),sender:"support",automated:true,kind:"expert_connection",
    text:say(ticket,"I’m connecting you with "+agent+", a support expert. Your question and my checks will be in the ticket.",
      "मैं आपकी शिकायत सहायता विशेषज्ञ "+agent+" को भेज रहा हूँ। आपके सवाल और मेरी जाँच का विवरण इसी टिकट में है।",
      "मी तुमची तक्रार मदत तज्ज्ञ "+agent+" यांच्याकडे पाठवत आहे. तुमचा प्रश्न आणि माझ्या तपासणीचा तपशील या तिकिटात आहे.")});
  ledger.messages.push({...entry,id:randomUUID(),sender:"system",kind:"expert_received",
    text:say(ticket,"Ticket received in "+agent+"’s support inbox.",agent+" की सहायता कतार में टिकट प्राप्त हुआ।",agent+" यांच्या मदत यादीत तिकीट मिळाले.")});
}
function apply(ledger, ticket, result, initial = false) {
  if (!active(ticket) || ticket.handoff) return false;
  ticket.updatedAt = Math.max(Date.now(), ticket.updatedAt + 1);
  if (!initial) ticket.version++;
  ticket.status = result.state === "resolved" ? "Resolved" : "Checking";
  if (result.verifiedTrace) ticket.verifiedTrace = result.verifiedTrace;
  ticket.automation = { ...ticket.automation, policy: "saathi-support-v1", state: result.state, issue: result.issue, source: result.source,
    summary: result.summary, checkedAt: ticket.updatedAt, ...(result.evidenceAt ? { evidenceAt: result.evidenceAt } : {}), ...(result.payment ? {payment:result.payment} : {}) };
  if (ticket.liveDemo && result.demoCreditPaise > 0 && result.demoCreditPaise <= paymentLimitPaise && !ticket.adjusted && !ticket.refund) {
    ticket.refund = result.demoCreditPaise / 100;
    ticket.adjusted = ticket.refund;
    ticket.settlement.net = (paise(ticket.settlement.net) + result.demoCreditPaise) / 100;
    ticket.settlement.adjustment = ticket.adjusted;
  }
  ledger.messages.push({ id: randomUUID(), ticketId: ticket.id, createdAt: ticket.updatedAt, sender: "support", automated: true,
    kind: "saathi_auto_reply", internal: false, text: result.text });
  if (["needs_review","waiting_details"].includes(result.state)) connectExpert(ledger,ticket);
  ledger.messages.push({ id: randomUUID(), ticketId: ticket.id, createdAt: ticket.updatedAt, sender: "system", automated: true,
    kind: "saathi_auto_review", internal: true, text: "Saathi automatic check · " + result.issue + " · " + result.source + " · " + result.summary });
  return true;
}
function start(ledger, ticket) {
  if (!enabled()) return;
  const guide = questionGuide(ticket);
  if (guide) { apply(ledger, ticket, guide, true); return; }
  if (ticket.liveDemo && ticket.settlement?.breakdown) {
    const result = explain(ticket, { ...ticket.settlement, ...ticket.settlement.breakdown }, "submitted_demo");
    if (result) { apply(ledger, ticket, result, true); return; }
  }
  if (!ticket.liveDemo && providerReady() && (ticket.referenceId || ticket.settlementId)) {
    ticket.automation = { policy: "saathi-support-v1", state: "queued", issue: "checking_records", source: "pending_verification", summary: "Waiting for an automatic check of authorised gateway and settlement records", attempts: 0 };
    ledger.messages.push({ id: randomUUID(), ticketId: ticket.id, createdAt: ticket.updatedAt, sender: "support", automated: true, kind: "saathi_auto_reply", internal: false,
      text: say(ticket, "Saathi has received your ticket and will check the linked payment and settlement records automatically. Your support agent can step in at any time.", "साथी को आपकी शिकायत मिल गई है। जुड़े भुगतान और सेटलमेंट रिकॉर्ड की अपने आप जाँच होगी। सहायता टीम भी इसे देख सकती है।", "साथीला तुमची तक्रार मिळाली आहे. संबंधित व्यवहार आणि सेटलमेंट नोंदींची आपोआप तपासणी होईल. मदत पथकही ही तक्रार पाहू शकते.") });
    return;
  }
  apply(ledger, ticket, review(ticket, disputes.test(ticket.note) ? "disputed_payment" : "evidence_required"), true);
}
async function verify(ticket) {
  if (!providerReady()) return review(ticket);
  const url = new URL(process.env.SAATHI_SUPPORT_EVIDENCE_URL);
  if (url.protocol !== "https:" || url.username || url.password) return review(ticket, "invalid_evidence_connection");
  const scope = createHash("sha256").update(ticket.owner).digest("hex");
  const reference = ticket.referenceId || ticket.settlementId;
  url.searchParams.set("reference", reference);
  const response = await fetch(url, { headers: { Authorization: "Bearer " + process.env.SAATHI_SUPPORT_EVIDENCE_TOKEN, "X-Saathi-Merchant-Scope": scope, Accept: "application/json" },
    signal: AbortSignal.timeout(4000), redirect: "error", cache: "no-store" });
  if (!response.ok) return review(ticket, "record_verification_failed");
  const raw = await response.text(); if (Buffer.byteLength(raw) > 32768) return review(ticket, "invalid_evidence_response");
  let proof; try { proof = JSON.parse(raw); } catch { return review(ticket, "invalid_evidence_response"); }
  const at = Date.parse(proof.verifiedAt);
  if (proof.scope !== scope || proof.reference !== reference || proof.currency !== "INR" || proof.complete !== true || proof.bankVerified !== true ||
      proof.source !== "gateway_and_settlement" || !Number.isFinite(at) || at < ticket.createdAt - 300000 || at > Date.now() + 60000)
    return review(ticket, "unverified_or_unscoped_records");
  const trace = require("./payment-trace.cjs").verifiedTrace(proof, ticket);
  if (!trace) return review(ticket, "records_need_agent_review");
  const conflictingCredit = proof.bankCredit != null && (!trace.bankCredit || paise(trace.bankCredit.amount) !== paise(trace.settlement.net));
  const conflictingPayment = proof.payment != null && (!trace.payment || !/^(success|successful|captured|succeeded|paid|settled|processed)$/i.test(trace.payment.status));
  const result = conflictingCredit ? review(ticket, "bank_credit_needs_review") :
    conflictingPayment ? review(ticket, "payment_needs_review") : explain(ticket, proof.settlement, "verified_records", proof.correction);
  return { ...(result || review(ticket, "records_need_agent_review")), verifiedTrace:trace, evidenceAt:proof.verifiedAt };
}
async function sendCorrection(ticket) {
  const payment=ticket.automation?.payment;
  if (!paymentReady() || !payment || payment.amountPaise<=0 || payment.amountPaise>paymentLimitPaise || ticket.liveDemo) throw Error("Payment connection or approval unavailable");
  const url=new URL(process.env.SAATHI_MERCHANT_CORRECTION_URL);
  if(url.protocol!=="https:" || url.username || url.password)throw Error("Payment endpoint must use HTTPS");
  const scope=createHash("sha256").update(ticket.owner).digest("hex");
  const response=await fetch(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
    headers:{Authorization:"Bearer "+process.env.SAATHI_MERCHANT_CORRECTION_TOKEN,"Content-Type":"application/json","Idempotency-Key":payment.idempotencyKey},
    body:JSON.stringify({operation:"merchant_correction",merchantScope:scope,reference:ticket.referenceId||ticket.settlementId,
      correctionId:payment.correctionId,amountPaise:payment.amountPaise,currency:"INR",idempotencyKey:payment.idempotencyKey})});
  if(!response.ok)throw Error("Payment confirmation unavailable");
  const raw=await response.text();if(Buffer.byteLength(raw)>16384)throw Error("Payment response too large");
  const receipt=JSON.parse(raw);
  if(receipt.merchantScope!==scope || receipt.correctionId!==payment.correctionId || receipt.amountPaise!==payment.amountPaise || receipt.currency!=="INR" ||
    receipt.idempotencyKey!==payment.idempotencyKey || !["succeeded","pending","failed"].includes(receipt.status) ||
    typeof receipt.operationId!=="string" || !/^[a-zA-Z0-9:_-]{1,160}$/.test(receipt.operationId))throw Error("Payment receipt could not be verified");
  return {status:receipt.status,operationId:receipt.operationId};
}
module.exports = { start, apply, verify, explain, review, connectExpert, enabled, providerReady, paymentReady, paymentLimitPaise, sendCorrection, active, rupees, say };
