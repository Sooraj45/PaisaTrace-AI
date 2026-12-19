import type { Intent } from "./semantic";

export type ReplyLanguage = "en" | "hi" | "mr";

const hindi = new Set(`है हैं था थे थी कितना कितनी कितने क्या क्यों कौन किस किसने किससे मेरी मेरे मेरा मुझे में से पर
  हुआ हुई हुए गया गए गई आयी आता आया पड़ा हुईं बताओ बताएं बताइए दिखाओ सबसे ज्यादा ज़्यादा मिला किए
  पिछला पिछले पिछली बिक्री बकाया हफ्ते वापस बिजली कमाई खरीदार भुगतान
  hai hain tha thi kitna kitne kitni kya kyon kyun kaun konse kis kisne mera mere meri mujhe mein par
  hua hui huye gaya aaye aaya mile pichhle pichle batao dikhao bika bikri udhaar sabse zyada paisa mila`.split(/\s+/));
const marathi = new Set(`आहे आहेत होता होती होते किती काय कोण कोणता कोणती कोणत्या कोणाकडे कोणाकडून कोणाचे
  माझा माझी माझे माझ्या मला मध्ये वर झाली झाले झाला मिळाले मिळाली मिळाला आली आले आजची आजचा आजचे
  कालची कालचे कालचा मागील मागच्या आठवड्यात आठवड्याचा आठवड्यातील चौथ्या परत सर्वाधिक जास्त दाखव
  दाखवा सांगा विक्री बिलाची बिले ग्राहकांनी बाकीची थकबाकी भरले भरायचे रुपये दुकानात व्यवहार
  ahe aahe ahet aahet hota hoti kiti kay kon konache konti kontya majha majhi maje mala madhe zhali jhali jhale
  zala zali zale milale milali aajchi aajcha kalchi magchya athavdyat dakhav sanga vikri udhari jast parat`.split(/\s+/));

export function replyLanguage(question: string, selected: string): ReplyLanguage {
  const text = question.normalize("NFKC").toLowerCase();
  if (/(?:in marathi|marathi madhe|मराठीत|मराठीमध्ये|मराठी में)/u.test(text)) return "mr";
  if (/(?:in hindi|hindi mein|हिंदी में|हिन्दी में|हिंदीत|हिन्दीत)/u.test(text)) return "hi";
  if (/(?:in english|इंग्रजीत|अंग्रेज़?ी में)/u.test(text)) return "en";
  const tokens: string[] = text.match(/[\p{L}\p{M}]+/gu) || [];
  const score = (words: Set<string>) => tokens.reduce((n, token) => n + Number(words.has(token)), 0);
  const hi = score(hindi), mr = score(marathi);
  if (hi !== mr) return hi > mr ? "hi" : "mr";
  if (/[\u0900-\u097f]/u.test(text)) return selected === "mr" ? "mr" : "hi";
  if (/\b(?:how|what|who|when|which|can|did|does|show|were|are|my|the|today|yesterday|sales|bill|payments)\b/i.test(text)) return "en";
  if (tokens.length > 1 && tokens.every(word => /^[a-z]+$/i.test(word))) return "en";
  return selected === "mr" ? "mr" : selected === "hi" || selected === "mix" ? "hi" : "en";
}

const dayScope = /(?:\b\d{4}-\d{2}-\d{2}\b|\btoday\b|\byesterday\b|\b(?:this|last|past) (?:week|seven days|7 days)\b|\baaj\b|\bkal\b|आज(?:च्या|ची|चा|चे)?|कल|काल(?:च्या|ची|चा|चे)?|(?:इस|पिछले|मागील|या|गेल्या) (?:हफ्ते|आठवड्यात|सात दिन|सात दिवस))/giu;
const followupPeriod = /^(?:(?:and|what about|how about|for|और|फिर|आणि|मग|aur|aani)\s+)*(?:yesterday|today|(?:last|this|past) (?:week|seven days|7 days)|आज(?:ची|चा|चे)?|कल|काल(?:ची|चा|चे)?|(?:या|गेल्या) आठवड्यात|(?:इस|पिछले) हफ्ते|aaj|kal)(?:\s+(?:then|का|की|के|चं|किती|का क्या))*$/iu;
const followupMethod = /^(?:(?:and|what about|how about|by|via|through|from|और|आणि|मग)\s+)*(?:upi|card|cash|यूपीआई|यूपीआय|कार्ड|रोख|नकद)(?:\s+(?:से|ने|द्वारे|का|का क्या|चे|ची))?$/iu;

/** A short follow-up may inherit only its own thread's last visible topic. */
export function resolveFollowup(question: string, classified: Intent, previous?: {intent?: Intent; s?: string; contextQuestion?: string}) {
  const text = question.trim().replace(/[\s?.!।]+$/u, "");
  const prior = previous?.intent;
  const context = previous?.contextQuestion || previous?.s || "";
  if (prior && ["transactions", "methods", "settlements"].includes(prior) && followupPeriod.test(text)) {
    const subject = context.replace(dayScope, "").trim().slice(0, 350);
    return {intent: prior, question: subject + " " + text};
  }
  if (prior && ["transactions", "methods"].includes(prior) && followupMethod.test(text)) {
    const subject = context.replace(/\b(?:card|cards|upi|cash)\b|यूपीआई|यूपीआय|कार्ड|रोख|नकद/giu, "").slice(0, 350);
    const defaultPeriod = !subject.match(dayScope) && prior === "transactions" ? " today" : "";
    return {intent: "methods" as Intent, question: subject + " " + text + defaultPeriod};
  }
  if (prior === "bills" && /^(?:when is (?:it|that) due|how much is (?:it|that)|is (?:it|that) paid|कब भरना है|कधी भरायचं|किती भरायचे)$/iu.test(text)) {
    return {intent: prior, question: context.slice(0,350) + " " + text};
  }
  return {intent: classified, question};
}
