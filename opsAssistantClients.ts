import type { OpsAnswer, OpsAssistantContext } from "./opsSupportAnswers";
import directory from "./client-directory.json";

const cityNames: Record<string, readonly string[]> = {
  Mumbai: ["mumbai", "bombay", "मुंबई", "मुम्बई"],
  Pune: ["pune", "poona", "पुणे", "पुण्या", "पुण्य", "पुणेकर"],
  Delhi: ["delhi", "दिल्ली", "दिल्लीत"],
  Hyderabad: ["hyderabad", "हैदराबाद"],
};
const names: Record<string, string> = {
  ramesh:"रमेश", meera:"मीरा", sunanda:"सुनंदा", imran:"इमरान", lakshmi:"लक्ष्मी", tejas:"तेजस",
};
const cityLabel: Record<string, string> = { Mumbai:"मुंबई", Pune:"पुणे", Delhi:"दिल्ली", Hyderabad:"हैदराबाद" };
const directoryIntent = /\b(?:clients?|customers?|shops?|merchants?|directory|equipment|devices?|products?|shopkeepers?|storefronts?|stores?)\b|दुकान|दुकाण|ग्राहक|व्यापार[ी्]|उपकरण|उत्पाद|दुकानदार/i;
const ticketIntent = /\b(?:tickets?|cases?|queue|refunds?|handoffs?|overdue|payments?|sales|bills?|pilot|settlements?|team|late|workload|agents?|alerts?|activity|pending|transactions?|complaints?)\b|टिकट|तिक[ीि]ट|परताव|रिफंड|पेमेंट|तक्रार|शिकायत|प्रलंबित|वसूल|थकबाकी|विक्री|बिक्री|एजंट|एजेंट|पायलट/i;
const soundBox = /sound\s*[- ]?box|speaker|साउं?ड\s*ब[ॉोा]क्स|साउंडबॉक्स|स्पीकर/i;
const sticker = /\b(?:sticker|upi|qr)(?:s|code)?\b|स्टिकर|स्टीकर|यूपीआ[ईइ]|युपीआ[ईइ]|क्यू\s*आर/i;
const normalized = (s:string) => s.normalize("NFKC").toLowerCase().replace(/[’']/g," ").replace(/[^\p{L}\p{M}\p{N}]+/gu," ").trim();

export function answerClientQuestion(question:string, ctx:OpsAssistantContext):OpsAnswer|null {
  const q = normalized(question);
  if (!q || ticketIntent.test(q)) return null;
  const phrase = (v:string) => (" "+q+" ").includes(" "+normalized(v)+" ");
  const rows = ctx.clients ?? [];
  const requestedCities = Object.keys(directory.cities).filter(city =>
    cityNames[city]?.some(alias => /[a-z]/.test(alias) ? phrase(alias) : q.includes(alias)));
  const wantedProducts = [...(soundBox.test(q)?["Sound Box"]:[]), ...(sticker.test(q)?["UPI Sticker"]:[])];
  const matchesPerson = (name:string) => {
    const first=normalized(name).split(" ")[0];
    return phrase(name) || (first.length>=3 && (phrase(first) || Boolean(names[first] && q.includes(names[first]))));
  };
  const exact = rows.filter(c => phrase(c.shop) || phrase(c.name));
  const named = exact.length ? exact : rows.filter(c => matchesPerson(c.name));
  if (!directoryIntent.test(q) && !wantedProducts.length && !named.length) return null;
  const say = (en:string,hi:string,mr:string)=>ctx.locale==="hi"?hi:ctx.locale==="mr"?mr:en;
  const label = say("Client directory","ग्राहक निर्देशिका","ग्राहक निर्देशिका");
  const answer = (text:string,city=requestedCities.length===1?requestedCities[0]:"",shop=""):OpsAnswer=>{
    const query=new URLSearchParams();
    if(city) query.set("city",city);
    if(city && shop) query.set("shop",shop);
    return {text,links:[{label,route:"ops/clients"+(query.size?"?"+query:"")}],source:label};
  };
  if (ctx.directoryState==="loading") return {
    ...answer(say("Loading the customer directory. Your answer will appear here.","ग्राहक सूची लोड हो रही है। आपका जवाब यहीं दिखाई देगा।","ग्राहक यादी लोड होत आहे. उत्तर इथेच दिसेल.")),
    pending:"directory",
  };
  if (ctx.directoryState==="unavailable" || !ctx.clients) return answer(say("I couldn’t read the customer directory. Open it to check the current records.","ग्राहक सूची अभी उपलब्ध नहीं है। मौजूदा रिकॉर्ड देखने के लिए निर्देशिका खोलें।","ग्राहक यादी सध्या उपलब्ध नाही. नोंदी पाहण्यासाठी निर्देशिका उघडा."));
  if (/\b(?:when|yesterday|today|last week|last month|phone|address|latitude|photo|camera|pin|serial|gps|offline|online|broken|working)\b|कल |आज|कब|कधी|पत्ता|पता|फोटो|सीरियल|खराब/.test(q)) {
    return answer(say("I can check registered shops and assigned products. Open the shop profile for its saved details.","मैं पंजीकृत दुकानें और आवंटित उपकरण देख सकता हूँ। बाकी विवरण के लिए दुकान की प्रोफ़ाइल खोलें।","मी नोंदणीकृत दुकाने आणि नेमून दिलेली उपकरणे पाहू शकतो. इतर माहितीसाठी दुकानाचे प्रोफाइल उघडा."));
  }
  const localCity = (city:string) => ctx.locale==="en" ? city : cityLabel[city] || city;
  const productLabel = (p:string) => p==="Sound Box"?say(p,"साउंड बॉक्स","साउंड बॉक्स"):p==="UPI Sticker"?say(p,"यूपीआई स्टिकर","यूपीआय स्टिकर"):p;
  const scope = requestedCities.length ? requestedCities.map(localCity).join(", ") : say("All cities","सभी शहर","सर्व शहरे");
  const inCities = rows.filter(c=>!requestedCities.length || requestedCities.includes(c.city));
  const without = /\b(?:without|missing|no|lack|lacking|don t have|do not have)\b|बिना|नहीं|नाही|नसलेल|नस[तण]/.test(q);
  const either = /\bor\b| या | किंवा /.test(q);
  const matchProducts = (products:string[]) => {
    if (!wantedProducts.length) return true;
    const has = (product:string) => without ? !products.includes(product) : products.includes(product);
    return either ? wantedProducts.some(has) : wantedProducts.every(has);
  };
  const candidates = named.length ? inCities.filter(c=>named.includes(c)) : inCities;
  if (named.length) {
    if (!candidates.length) return answer(say(`No matching shop in ${scope}.`,`${scope} में ऐसी दुकान दर्ज नहीं है।`,`${scope} येथे अशी नोंद नाही.`));
    if (candidates.length>1) return answer(say("Several shops match. Enter the full shop name or select it in the directory.","एक से अधिक दुकानें मिलीं। पूरा दुकान नाम लिखें या निर्देशिका में चुनें।","एकापेक्षा जास्त दुकाने सापडली. दुकानाचे पूर्ण नाव लिहा किंवा निर्देशिकेत निवडा."));
    const customer=candidates[0];
    const owner = /\b(owner|owns|registered to|whose)\b|मालिक|मालक/.test(q);
    const detail = owner ? customer.name : customer.products.map(productLabel).join(", ") || say("No assigned products","कोई उपकरण आवंटित नहीं","उपकरणे नेमलेली नाहीत");
    return answer(`${customer.shop} · ${localCity(customer.city)}\n${owner?say("Registered customer","पंजीकृत ग्राहक","नोंदणीकृत ग्राहक"):say("Assigned products","आवंटित उपकरण","नेमून दिलेली उपकरणे")} · ${detail}`,customer.city,customer.shop);
  }

  const grouped = /\b(?:by city|per city|each city|which cit(?:y|ies)|most|fewest|city wise)\b|शहरवार|शहरानुसार|हर शहर|प्रत्येक शहर|किस शहर|कोणत्या शहर|सबसे|सर्वाधिक/.test(q) || requestedCities.length>1;
  const unknownPlace = !requestedCities.length && !grouped &&
    /\b(?:in|from|at)\s+(?!total\b|all\b|the directory\b|our directory\b|the portal\b|the system\b|this directory\b|our system\b|the database\b)[a-z]/.test(q);
  const unidentifiedSingle = /^(?:does|has|is)\s(?!there\b|every\b|any\b)/.test(q) ||
    /\b(?:named|belongs to|owned by)\b/.test(q);
  if (unknownPlace || unidentifiedSingle) return answer(say("Enter the registered shop name or choose Mumbai, Pune, Delhi or Hyderabad.","दुकान का पंजीकृत नाम लिखें या मुंबई, पुणे, दिल्ली या हैदराबाद चुनें।","दुकानाचे नोंदणीकृत नाव लिहा किंवा मुंबई, पुणे, दिल्ली किंवा हैदराबाद निवडा."));

  if (!grouped && !wantedProducts.length && /equipment|device|product|उपकरण|उत्पाद/.test(q)) {
    return answer(scope+"\n"+directory.products.map(p=>productLabel(p)+" · "+inCities.filter(c=>c.products.includes(p)).length).join("\n"));
  }
  const filtered = inCities.filter(c=>matchProducts(c.products));
  const productText=wantedProducts.map(productLabel).join(either?say(" or "," या "," किंवा "):say(" and "," और "," आणि "));
  const subject = productText
    ? (without?say("Shops without "+productText,productText+" के बिना दुकानें",productText+" नसलेली दुकाने"):say("Shops with "+productText,productText+" वाली दुकानें",productText+" असलेली दुकाने"))
    : say("Registered shops","पंजीकृत दुकानें","नोंदणीकृत दुकाने");
  if (grouped) {
    const ascending=/\bfewest\b|सबसे कम|सर्वात कमी/.test(q);
    const cities=requestedCities.length?requestedCities:Object.keys(directory.cities);
    const counts=cities.map(city=>({city,count:filtered.filter(c=>c.city===city).length})).sort((a,b)=>ascending?a.count-b.count:b.count-a.count);
    return answer(subject+"\n"+counts.map(c=>localCity(c.city)+" · "+c.count).join("\n"));
  }
  const wantsList=/\b(?:list|which|who|whose|show|names)\b|कौन|कोण|यादी|सूची|दिखा|दाखव/.test(q);
  const shopExamples=wantsList?filtered.slice(0,3).map(c=>c.shop).join(", "):"";
  return answer(`${scope}\n${subject} · ${filtered.length}`+
    (shopExamples?"\n"+shopExamples+(filtered.length>3?say(" and more in the directory."," और अन्य दुकानें निर्देशिका में देखें।"," आणि इतर दुकाने निर्देशिकेत पाहा."):""):""));
}
