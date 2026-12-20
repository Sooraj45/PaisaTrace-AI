import { replyLanguage } from "./chatQuestion";
import type { Intent } from "./semantic";

export type Action = "conversation"|"merchant_records"|"order"|"payment"|"delivery"|"complaint"|"order_request"|"case_status";
export interface Plan {
  provider: "openai"|"anthropic"|"gemini"; action: Action; language: string; intent: Intent; query: string; answer: string; reference: string;
}
export interface Exchange { s: string; answer: string; language: string; source?: string; caseId?: string; voiceTurn?: boolean }
export function languageHint(question: string, previous = "en") {
  const scripts = [[/\p{Script=Tamil}/u,"ta"],[/\p{Script=Kannada}/u,"kn"],[/\p{Script=Gujarati}/u,"gu"],
    [/\p{Script=Telugu}/u,"te"],[/\p{Script=Bengali}/u,"bn"],[/\p{Script=Gurmukhi}/u,"pa"]] as const;
  const matching = scripts.find(([re]) => re.test(question));
  if (matching) return matching[1];
  if (/^\s*(?:[\d\W]+|(?:ok|yes|no|and|hmm)[?.! ]*)$/i.test(question)) return previous;
  return replyLanguage(question, previous);
}
export function chatHistory(mode: "customer"|"merchant", history: Exchange[]) {
  return history.slice(-6).map(m => ({
    question: m.s.slice(0,550), language: m.language,
    // Context for ledger follow-ups needs the subject. Financial details stay on the device.
    answer: mode === "merchant" && m.source !== "Saathi" ? "" : m.answer.slice(0,620),
  }));
}
export async function chatPlan(mode: "customer"|"merchant", question: string, history: Exchange[], language: string, spokenLanguage?: string) {
  const response = await fetch("/api/assistant", {
    method: "POST", headers: { "Content-Type":"application/json" }, cache:"no-store",
    body: JSON.stringify({ mode, question: question.slice(0,1000), history:chatHistory(mode, history), languageHint:language, spokenLanguage }),
    signal: AbortSignal.timeout(26000),
  });
  if (!response.ok) return null;
  return await response.json() as Plan;
}
export const languageOrder = ["en","hi","mr","ta","kn","gu","te","bn","pa"];
const copy = {
  hello: "How can I help with your order, payment or delivery?|आपके ऑर्डर, भुगतान या डिलीवरी में कैसे मदद करूँ?|ऑर्डर, पेमेंट किंवा डिलिव्हरीबद्दल कशी मदत करू?|உங்கள் ஆர்டர், பணம் அல்லது விநியோகம் பற்றி எப்படி உதவலாம்?|ನಿಮ್ಮ ಆರ್ಡರ್, ಪಾವತಿ ಅಥವಾ ವಿತರಣೆಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?|તમારા ઓર્ડર, ચુકવણી કે ડિલિવરીમાં કેવી મદદ કરું?|మీ ఆర్డర్, చెల్లింపు లేదా డెలివరీపై ఎలా సహాయపడగలను?|অর্ডার, পেমেন্ট বা ডেলিভারি নিয়ে কীভাবে সাহায্য করব?|ਆਰਡਰ, ਭੁਗਤਾਨ ਜਾਂ ਡਿਲੀਵਰੀ ਬਾਰੇ ਕਿਵੇਂ ਮਦਦ ਕਰਾਂ?",
  needReceipt: "Open the private support link on your shop receipt so I can check this order.|यह ऑर्डर जाँचने के लिए अपनी रसीद का निजी सहायता लिंक खोलें।|ही ऑर्डर तपासण्यासाठी पावतीवरील खास मदत लिंक उघडा.|இந்த ஆர்டரைச் சரிபார்க்க ரசீதில் உள்ள தனிப்பட்ட உதவி இணைப்பைத் திறக்கவும்.|ಈ ಆರ್ಡರ್ ಪರಿಶೀಲಿಸಲು ರಸೀದಿಯಲ್ಲಿರುವ ಖಾಸಗಿ ಸಹಾಯ ಲಿಂಕ್ ತೆರೆಯಿರಿ.|આ ઓર્ડર તપાસવા તમારી રસીદની ખાનગી સહાય લિંક ખોલો.|ఈ ఆర్డర్ చూడటానికి రసీదులోని వ్యక్తిగత సహాయ లింక్ తెరవండి.|এই অর্ডার দেখতে রসিদের ব্যক্তিগত সহায়তা লিঙ্ক খুলুন।|ਇਹ ਆਰਡਰ ਵੇਖਣ ਲਈ ਰਸੀਦ ਦਾ ਨਿੱਜੀ ਸਹਾਇਤਾ ਲਿੰਕ ਖੋਲ੍ਹੋ।",
  supportLink: "Customer support|ग्राहक सहायता|ग्राहक सेवा|வாடிக்கையாளர் உதவி|ಗ್ರಾಹಕ ಸಹಾಯ|ગ્રાહક સહાય|కస్టమర్ సహాయం|গ্রাহক সহায়তা|ਗਾਹਕ ਸਹਾਇਤਾ",
  order: "Order|ऑर्डर|ऑर्डर|ஆர்டர்|ಆರ್ಡರ್|ઓર્ડર|ఆర్డర్|অর্ডার|ਆਰਡਰ",
  payment: "Payment|भुगतान|पेमेंट|கட்டணம்|ಪಾವತಿ|ચુકવણી|చెల్లింపు|পেমেন্ট|ਭੁਗਤਾਨ",
  total: "Order total|कुल राशि|एकूण रक्कम|மொத்தத் தொகை|ಒಟ್ಟು ಮೊತ್ತ|કુલ રકમ|మొత్తం|মোট|ਕੁੱਲ ਰਕਮ",
  received: "Amount received|प्राप्त राशि|मिळालेली रक्कम|பெற்ற தொகை|ಸ್ವೀಕರಿಸಿದ ಮೊತ್ತ|મળેલી રકમ|అందిన మొత్తం|প্রাপ্ত টাকা|ਮਿਲੀ ਰਕਮ",
  delivery: "Delivery|डिलीवरी|डिलिव्हरी|விநியோகம்|ವಿತರಣೆ|ડિલિવરી|డెలివరీ|ডেলিভারি|ਡਿਲੀਵਰੀ",
  tracking: "Tracking|ट्रैकिंग|ट्रॅकिंग|கண்காணிப்பு|ಟ್ರ್ಯಾಕಿಂಗ್|ટ્રેકિંગ|ట్రాకింగ్|ট্র্যাকিং|ਟਰੈਕਿੰਗ",
  eta: "Estimated delivery|संभावित डिलीवरी|अंदाजे डिलिव्हरी|எதிர்பார்க்கும் விநியோகம்|ಅಂದಾಜು ವಿತರಣೆ|અંદાજિત ડિલિવરી|అంచనా డెలివరీ|সম্ভাব্য ডেলিভারি|ਅਨੁਮਾਨਿਤ ਡਿਲੀਵਰੀ",
  updated: "Last update|आखिरी अपडेट|शेवटची नोंद|கடைசி புதுப்பிப்பு|ಕೊನೆಯ ನವೀಕರಣ|છેલ્લી અપડેટ|చివరి నవీకరణ|শেষ আপডেট|ਆਖਰੀ ਅੱਪਡੇਟ",
  complaint: "Your complaint has been recorded.|आपकी शिकायत दर्ज हो गई है।|तुमची तक्रार नोंदवली आहे.|உங்கள் புகார் பதிவு செய்யப்பட்டது.|ನಿಮ್ಮ ದೂರು ದಾಖಲಾಗಿದೆ.|તમારી ફરિયાદ નોંધાઈ છે.|మీ ఫిర్యాదు నమోదైంది.|আপনার অভিযোগ নথিভুক্ত হয়েছে।|ਤੁਹਾਡੀ ਸ਼ਿਕਾਇਤ ਦਰਜ ਹੋ ਗਈ ਹੈ।",
  order_request: "Your order request has been sent to the shop for confirmation.|आपका ऑर्डर अनुरोध पुष्टि के लिए दुकान को भेजा गया है।|ऑर्डरची विनंती पुष्टीसाठी दुकानाकडे पाठवली आहे.|உங்கள் ஆர்டர் கோரிக்கை கடையின் உறுதிப்படுத்தலுக்காகப் பதிவானது.|ದೃಢೀಕರಣಕ್ಕಾಗಿ ನಿಮ್ಮ ಆರ್ಡರ್ ವಿನಂತಿ ಅಂಗಡಿಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ.|પુષ્ટિ માટે તમારી ઓર્ડર વિનંતી દુકાનને મોકલાઈ છે.|నిర్ధారణ కోసం మీ ఆర్డర్ అభ్యర్థన దుకాణానికి పంపబడింది.|নিশ্চিত করার জন্য আপনার অর্ডারের অনুরোধ দোকানে জমা হয়েছে।|ਪੁਸ਼ਟੀ ਲਈ ਤੁਹਾਡੀ ਆਰਡਰ ਬੇਨਤੀ ਦੁਕਾਨ ਨੂੰ ਭੇਜੀ ਗਈ ਹੈ।",
  needCase: "Please share the REQ reference from your support conversation.|कृपया चैट में मिला REQ नंबर बताइए।|चॅटमधला REQ क्रमांक सांगा.|உதவி உரையாடலில் உள்ள REQ எண்ணைச் சொல்லுங்கள்.|ಚಾಟ್‌ನ REQ ಸಂಖ್ಯೆ ತಿಳಿಸಿ.|ચેટનો REQ નંબર જણાવો.|చాట్‌లోని REQ సంఖ్య చెప్పండి.|চ্যাটের REQ নম্বর দিন।|ਚੈਟ ਦਾ REQ ਨੰਬਰ ਦੱਸੋ।",
  missing: "I couldn’t find that record in this conversation.|इस बातचीत में वह रिकॉर्ड नहीं मिला।|या संभाषणात ती नोंद सापडली नाही.|இந்த உரையாடலில் அந்தப் பதிவு கிடைக்கவில்லை.|ಈ ಸಂಭಾಷಣೆಯಲ್ಲಿ ಆ ದಾಖಲೆ ಸಿಗಲಿಲ್ಲ.|આ વાતચીતમાં એ નોંધ મળી નથી.|ఈ సంభాషణలో ఆ రికార్డు కనిపించలేదు.|এই কথোপকথনে ওই রেকর্ড পাওয়া যায়নি।|ਇਸ ਗੱਲਬਾਤ ਵਿੱਚ ਉਹ ਰਿਕਾਰਡ ਨਹੀਂ ਮਿਲਿਆ।",
  error: "I couldn’t confirm that with the shop. Please try again.|दुकान से पुष्टि नहीं हो पाई। फिर कोशिश करें।|दुकानाकडून पुष्टी मिळाली नाही. पुन्हा प्रयत्न करा.|கடையிடம் உறுதிப்படுத்த முடியவில்லை. மீண்டும் முயலுங்கள்.|ಅಂಗಡಿಯಿಂದ ಖಚಿತಪಡಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.|દુકાનમાંથી પુષ્ટિ મળી નથી. ફરી પ્રયાસ કરો.|దుకాణం నుంచి నిర్ధారణ రాలేదు. మళ్లీ ప్రయత్నించండి.|দোকান থেকে নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।|ਦੁਕਾਨ ਤੋਂ ਪੁਸ਼ਟੀ ਨਹੀਂ ਹੋਈ। ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
  offline: "AI chat is unavailable. I can still check an order, payment or delivery using your receipt link.|अभी AI चैट उपलब्ध नहीं है। आपके रसीद लिंक से ऑर्डर, भुगतान या डिलीवरी जाँच सकता हूँ।|AI चॅट सध्या उपलब्ध नाही. पावतीच्या लिंकवरून ऑर्डर, पेमेंट किंवा डिलिव्हरी तपासू शकतो.|AI உரையாடல் இப்போது கிடைக்கவில்லை. ரசீது இணைப்பில் ஆர்டர், கட்டணம் அல்லது விநியோகத்தைப் பார்க்கலாம்.|ಈಗ AI ಚಾಟ್ ಲಭ್ಯವಿಲ್ಲ. ರಸೀದಿ ಲಿಂಕ್ ಮೂಲಕ ಆರ್ಡರ್, ಪಾವತಿ ಅಥವಾ ವಿತರಣೆ ಪರಿಶೀಲಿಸಬಹುದು.|હાલ AI ચેટ ઉપલબ્ધ નથી. રસીદની લિંક વડે ઓર્ડર, ચુકવણી કે ડિલિવરી તપાસી શકાય.|ప్రస్తుతం AI చాట్ అందుబాటులో లేదు. రసీదు లింకుతో ఆర్డర్, చెల్లింపు లేదా డెలివరీ చూడవచ్చు.|এখন AI চ্যাট পাওয়া যাচ্ছে না। রসিদের লিঙ্ক দিয়ে অর্ডার, পেমেন্ট বা ডেলিভারি দেখা যাবে।|ਇਸ ਵੇਲੇ AI ਚੈਟ ਉਪਲਬਧ ਨਹੀਂ। ਰਸੀਦ ਦੇ ਲਿੰਕ ਨਾਲ ਆਰਡਰ, ਭੁਗਤਾਨ ਜਾਂ ਡਿਲੀਵਰੀ ਵੇਖ ਸਕਦੇ ਹੋ।",
  pending:"Pending|लंबित|प्रलंबित|நிலுவை|ಬಾಕಿ|બાકી|పెండింగ్|অপেক্ষাধীন|ਬਕਾਇਆ",
  paid:"Paid|भुगतान हुआ|भरले|செலுத்தப்பட்டது|ಪಾವತಿಸಲಾಗಿದೆ|ચૂકવ્યું|చెల్లించారు|পরিশোধিত|ਭੁਗਤਾਨ ਹੋਇਆ",
  partially_paid:"Partially paid|आंशिक भुगतान|अंशतः भरले|பகுதி செலுத்தப்பட்டது|ಭಾಗಶಃ ಪಾವತಿ|આંશિક ચુકવણી|పాక్షిక చెల్లింపు|আংশিক পরিশোধিত|ਅੰਸ਼ਕ ਭੁਗਤਾਨ",
  refunded:"Refunded|वापस किया गया|परतावा झाला|திருப்பியளிக்கப்பட்டது|ಮರುಪಾವತಿಸಲಾಗಿದೆ|પરત ચૂકવ્યું|తిరిగి చెల్లించారు|ফেরত দেওয়া হয়েছে|ਵਾਪਸ ਕੀਤਾ",
  failed:"Failed|विफल|अयशस्वी|தோல்வி|ವಿಫಲ|નિષ્ફળ|విఫలమైంది|ব্যর্থ|ਅਸਫਲ",
  processing:"Processing|प्रक्रिया जारी|प्रक्रिया सुरू|செயலாக்கத்தில்|ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ|પ્રક્રિયામાં|ప్రక్రియలో|প্রক্রিয়া চলছে|ਕਾਰਵਾਈ ਜਾਰੀ",
  packed:"Packed|पैक हुआ|पॅक झाले|பொதியிடப்பட்டது|ಪ್ಯಾಕ್ ಮಾಡಲಾಗಿದೆ|પેક થયું|ప్యాక్ అయింది|প্যাক করা হয়েছে|ਪੈਕ ਹੋਇਆ",
  shipped:"Shipped|भेज दिया गया|पाठवले|அனுப்பப்பட்டது|ರವಾನಿಸಲಾಗಿದೆ|મોકલ્યું|పంపారు|পাঠানো হয়েছে|ਭੇਜਿਆ ਗਿਆ",
  out_for_delivery:"Out for delivery|डिलीवरी के लिए निकला|डिलिव्हरीसाठी रवाना|விநியோகத்திற்குப் புறப்பட்டது|ವಿತರಣೆಗೆ ಹೊರಟಿದೆ|ડિલિવરી માટે નીકળ્યું|డెలివరీకి బయలుదేరింది|ডেলিভারির জন্য বেরিয়েছে|ਡਿਲੀਵਰੀ ਲਈ ਰਵਾਨਾ",
  delivered:"Delivered|पहुंच गया|पोहोचले|வழங்கப்பட்டது|ತಲುಪಿದೆ|પહોંચ્યું|అందించారు|পৌঁছেছে|ਪਹੁੰਚ ਗਿਆ",
  cancelled:"Cancelled|रद्द|रद्द|ரத்து|ರದ್ದಾಗಿದೆ|રદ|రద్దు|বাতিল|ਰੱਦ",
  checking:"Under review|जाँच जारी|तपासणी सुरू|பரிசீலனையில்|ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ|તપાસ ચાલુ|పరిశీలనలో|পর্যালোচনাধীন|ਜਾਂਚ ਜਾਰੀ",
  resolved:"Resolved|हल हुआ|निकाली निघाले|தீர்க்கப்பட்டது|ಪರಿಹರಿಸಲಾಗಿದೆ|ઉકેલાયું|పరిష్కరించారు|সমাধান হয়েছে|ਹੱਲ ਹੋਇਆ",
  filed:"Received|दर्ज हुई|नोंद झाली|பதிவானது|ದಾಖಲಾಗಿದೆ|નોંધાયું|నమోదైంది|নথিভুক্ত|ਦਰਜ ਹੋਈ",
};
export function localCopy(key: string, language: string): string {
  const row = copy[key as keyof typeof copy];
  return row?.split("|")[Math.max(0,languageOrder.indexOf(language))] || key;
}
export function formatRecord(data: any, lang: string, action: Action) {
  const t = (s:string) => localCopy(s,lang);
  if (data.result === "receipt_needed") return t("needReceipt");
  if (data.result === "need_case_id") return t("needCase");
  if (data.result === "case_unknown") return t("missing");
  if (data.result === "created") return t(data.record.kind) + "\n" + data.record.id;
  if (data.result === "case") return data.record.id + " · " + t(data.record.status === "received" ? "filed" : data.record.status);
  if (data.result !== "order") return t("error");
  const order = data.order;
  const rupees = (p:number) => new Intl.NumberFormat(lang+"-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(p/100);
  const date = (s:string) => new Intl.DateTimeFormat(lang+"-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(s)) + " IST";
  const lines = [t("order") + " " + order.orderId];
  if (action !== "delivery") lines.push(t("payment")+" · "+t(order.paymentStatus),t("total")+" · "+rupees(order.totalPaise),t("received")+" · "+rupees(order.receivedPaise));
  if (action !== "payment") {
    lines.push(t("delivery")+" · "+t(order.deliveryStatus));
    if (order.carrier || order.trackingId) lines.push(t("tracking")+" · "+[order.carrier, order.trackingId].filter(Boolean).join(" · "));
    if (order.expectedDelivery) lines.push(t("eta")+" · "+date(order.expectedDelivery));
  }
  lines.push(t("updated")+" · "+date(order.updatedAt));
  return lines.join("\n");
}
