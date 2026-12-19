import {answerClientQuestion} from "./opsAssistantClients";
import {refundRows, type RefundTicket} from "./opsRefundRows";
import {handoffDueAt} from "./useHandoffDeadlines";
import {inferSupportIntent} from "./opsSupportIntent";

export type OpsLocale = "en"|"hi"|"mr";
type Say = (en:string,hi:string,mr:string)=>string;
export type OpsAnswer = {text:string; links:{label:string;route:string}[]; source:string; pending?:"directory"|"inbox"};
type Handoff = {state:string; fromAgent:string; toAgent:string; backupAgent?:string; returnTo?:string; returnedFrom?:string; supervisorReview?:boolean; createdAt?:number; acceptDueAt?:number};
type Ticket = RefundTicket & {reason?:string; category?:string; priority?:string; amount?:number; assignedTo?:string; slaDueAt?:number; handoff?:Handoff; demoSla?:boolean};
type Agent = {name:string;team?:string};
export type OpsAssistantContext = {
  db:{tickets?:readonly Ticket[]; agents?:readonly Agent[]};
  agent:string; locale:OpsLocale;
  clients?:readonly {name:string;shop:string;city:string;products:string[]}[];
  directoryState?:"ready"|"loading"|"unavailable";
  inboxLoading?:boolean;
  inboxUnavailable?:boolean;
};
const isOpen = (t:Ticket)=>t.status==="Received" || t.status==="Checking";
const late = (t:Ticket,now:number)=>isOpen(t) && !!t.slaDueAt && t.slaDueAt<now;
const pending = (t:Ticket)=>isOpen(t) && t.handoff?.state==="pending";
const aliases:Record<string,string[]> = {
  Neha:["नेहा"],Amit:["अमित"],Diya:["दिया","दीया"],Kavita:["कविता"],Rohan:["रोहन"],Farah:["फराह"],Supervisor:["सुपरवाइज़र","सुपरवाइजर","पर्यवेक्षक"],
};
const terms:Record<string,[string,string]> = {
  Received:["प्राप्त","प्राप्त"],Checking:["जाँच जारी","तपासणी सुरू"],Resolved:["हल किया गया","निकाली काढले"],Closed:["बंद","बंद"],Withdrawn:["वापस लिया","मागे घेतले"],
  Payments:["भुगतान","पेमेंट"],"Merchant support":["व्यापारी सहायता","व्यापारी सहाय्य"],"Device support":["उपकरण सहायता","उपकरण सहाय्य"],Settlements:["सेटलमेंट","सेटलमेंट"],
  "Awaiting credit":["जमा का इंतज़ार","जमा होणे बाकी"],Credited:["जमा हुआ","जमा झाले"],"Needs review":["समीक्षा आवश्यक","तपासणी आवश्यक"],"No credit posted":["जमा दर्ज नहीं","जमा नोंदलेली नाही"],
};
const urgencyQuery = /overdue|past due|missed|late\b|urgent|priority|sla|breach|focus|first\b|triage|अतिदेय|समय सीमा|देरी|प्राथमिक|प्राधान्य|तातडी|तत्काल|मुदत|उशीर|प्रथम|पहले|आधी/i;
const handoffQuery = /hand[ -]?off|accept|escalat|backup|reassign|transfer|हैंडऑफ|हँडऑफ|हस्तांतरण|स्वीकार|सौंप|सोपव|बैकअप|बॅकअप/i;
const refundQuery = /refund|credit(?:ed|s)?\b|रिफंड|रिफन्ड|वापसी|परताव|जमा/i;
const workloadQuery = /workload|work load|team|busiest|agent|assign|owner|responsib|कामाचा भार|कार्यभार|टीम|एजेंट|एजंट|जबाबदार|जिम्मेदार|काम किती/i;
const rosterQuery = /which team|who (works|handles|covers|is responsible)|team members|कौन सी टीम|किस टीम|कौन संभाल|कोणत्या टीम|कोणती टीम|कोण सांभाळ/;
const queueQuery = /backlog|queue|open\b|ticket|case|dashboard|summary|overview|कतार|क्यू|टिकट|तिकिट|तिकीट|प्रकरण|खुले|खुली|खुल्या|सारांश|संक्षेप/i;
const ownQuery = /\b(my|mine|me)\b|मेरे|मेरा|मेरी|मुझे|माझ|मला/;
const unassignedQuery = /unassigned|without (?:an? )?(?:agent|owner)|बिना एजेंट|नहीं सौंप|असाइन नहीं|नियुक्त नाही|न नेमले|न सोपव|अनअसाइन/;
const actionCommand = /^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:close|resolve|assign|reassign|escalate|accept|take over|approve|issue|send|delete|register|create|withdraw|restore|replace|change)\b|\b(?:please )?mark [\w -]+(?:as )?(?:resolved|closed)\b|(?:बंद|हल|नियुक्त|मंजूर|स्वीकार|असाइन|रिफंड|परतावा|दर्ज|हटाना|हस्तांतरित)\s*(?:करो|करें|करा|करावे|दे दो|द्या)|(?:भेज|सौंप)\s*(?:दो|दें)|(?:निराकरण|नियुक्ती)\s*करा/i;

function nextStep(ticket:Ticket, now:number, s:Say):string {
  const h=ticket.handoff;
  if (!isOpen(ticket)) return s("The case is no longer open. Its timeline is available for review.","यह केस बंद हो चुका है। इसका घटनाक्रम देख सकते हैं।","हे प्रकरण आता खुले नाही. याचा घटनाक्रम पाहता येईल.");
  if (pending(ticket) && h) {
    if (h.supervisorReview) return s("The supervisor needs to assign an agent.","पर्यवेक्षक को एजेंट नियुक्त करना है।","पर्यवेक्षकाने एजंट नेमणे आवश्यक आहे.");
    const due=handoffDueAt(ticket);
    if (due>0 && now>=due && (h.backupAgent||h.returnTo||h.returnedFrom))
      return s("The acceptance window has ended. Check the case for its updated owner.","स्वीकार करने का समय समाप्त हो गया है। केस में नया ज़िम्मेदार एजेंट देखें।","स्वीकारण्याची मुदत संपली. प्रकरणात सध्याचा जबाबदार एजंट तपासा.");
    if (h.returnedFrom) return s(`${h.toAgent} can take the returned case back or reassign it.`,`${h.toAgent} लौटे हुए केस को वापस ले सकते हैं या दूसरे एजेंट को दे सकते हैं।`,`${h.toAgent} परत आलेले प्रकरण घेऊ शकतात किंवा दुसऱ्या एजंटला देऊ शकतात.`);
    if (due>0 && now>=due) return s(`${h.toAgent} has not accepted in time. ${h.fromAgent} can review the handoff and reassign it.`,`${h.toAgent} ने समय पर स्वीकार नहीं किया। ${h.fromAgent} हस्तांतरण की जाँच करके नया एजेंट चुन सकते हैं।`,`${h.toAgent} यांनी वेळेत स्वीकारले नाही. ${h.fromAgent} हस्तांतरण पाहून दुसरा एजंट नेमू शकतात.`);
    return s(`${h.toAgent} needs to accept the handoff from ${h.fromAgent}.`,`${h.toAgent} को ${h.fromAgent} का हस्तांतरण स्वीकार करना है।`,`${h.toAgent} यांनी ${h.fromAgent} यांच्याकडून आलेले प्रकरण स्वीकारणे आवश्यक आहे.`);
  }
  if (!ticket.assignedTo) return s("Assign an owner from the case screen.","केस खोलकर ज़िम्मेदार एजेंट चुनें।","प्रकरण उघडून जबाबदार एजंट नेमा.");
  return s(`${ticket.assignedTo} can review the conversation and choose the next case action.`,`${ticket.assignedTo} बातचीत देखकर अगली कार्रवाई चुन सकते हैं।`,`${ticket.assignedTo} संवाद पाहून पुढील कृती निवडू शकतात.`);
}

export function answerOpsQuestion(question:string,ctx:OpsAssistantContext):OpsAnswer {
  const {locale,agent}=ctx;
  const s:Say=(en,hi,mr)=> locale==="hi"?hi:locale==="mr"?mr:en;
  const label=(word:string)=>terms[word]?s(word,...terms[word]):word;
  const n=(value:number)=>value.toLocaleString(locale+"-IN");
  const money=(value:number)=>new Intl.NumberFormat(locale+"-IN",{style:"currency",currency:"INR",maximumFractionDigits:2,minimumFractionDigits:0}).format(value);
  const date=(time:number)=>new Intl.DateTimeFormat(locale+"-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"}).format(time)+" IST";
  const queue=s("Ticket queue","टिकट कतार","तिकीट यादी"), team=s("Team workload","टीम का कार्यभार","टीमचा कार्यभार");
  const register=s("Refund register","रिफंड रजिस्टर","परतावा नोंदवही");
  const myTickets=s("My tickets","मेरे टिकट","माझी तिकिटे");
  const unassigned=s("Unassigned","एजेंट तय नहीं","एजंट नेमलेला नाही");
  const nav=(text:string,source=queue,route="ops/queue"):OpsAnswer=>({text,source,links:[{label:source,route}]});
  const caseLink=(t:Ticket)=>({label:t.id,route:"ops/"+encodeURIComponent(t.id)});
  const q=question.normalize("NFKC").trim().toLowerCase();
  const tickets=ctx.db.tickets??[], agents=ctx.db.agents??[], now=Date.now();
  const agentNames=[...new Set([...agents.map(a=>a.name),...tickets.map(t=>t.assignedTo).filter((v):v is string=>!!v),agent])];
  const agentName=agentNames.find(name=>q.split(/[^\p{L}\p{N}\p{M}]+/u).includes(name.toLowerCase()) || aliases[name]?.some(word=>q.includes(word)));
  const scope=agentName || (ownQuery.test(q)?agent:"");
  const mine=!!scope && scope===agent;
  const nobody=unassignedQuery.test(q);
  const scoped=tickets.filter(t=>nobody ? !t.assignedTo : !scope || t.assignedTo===scope);
  const active=scoped.filter(isOpen);
  const caseId=q.match(/\btkt-(?:l-)?[a-z0-9]+(?:-[a-z0-9]+)*/i)?.[0];
  const explicitRefund=refundQuery.test(q), explicitHandoff=handoffQuery.test(q), explicitUrgency=urgencyQuery.test(q), explicitWork=workloadQuery.test(q);
  const inferred=explicitRefund||explicitHandoff||explicitUrgency||explicitWork ? undefined : inferSupportIntent(q);
  if (actionCommand.test(q)) {
    const answer=nav(s("I can look up records. To make a change, open the relevant screen and confirm the action there.","मैं रिकॉर्ड देख सकता हूँ। बदलाव करने के लिए संबंधित स्क्रीन खोलें और वहाँ पुष्टि करें।","मी नोंदी पाहू शकतो. बदल करण्यासाठी संबंधित पान उघडून तिथे पुष्टी करा."));
    const ticket=caseId && tickets.find(t=>t.id.toLowerCase()===caseId);
    if (ticket) answer.links=[caseLink(ticket)];
    else if (refundQuery.test(q)) answer.links=[{label:register,route:"ops/refunds"}];
    return answer;
  }
  if (!caseId && rosterQuery.test(q) && agents.length) {
    const namedTeam=agents.find(a=>a.team && [a.team.toLowerCase(),...(terms[a.team]||[])].some(word=>q.includes(word)))?.team;
    const members=agents.filter(a=>agentName?a.name===agentName:!namedTeam||a.team===namedTeam);
    return nav(s("Team assignments in the roster","सूची के अनुसार टीम की ज़िम्मेदारियाँ","नोंदीनुसार टीम वाटप")+"\n"+members.map(a=>a.name+" · "+(a.team?label(a.team):s("Team not listed","टीम दर्ज नहीं","टीम नोंदलेली नाही"))).join("\n"),team,"ops/team");
  }
  if (!caseId && !inferred) {
    const directory=answerClientQuestion(question,ctx);
    if (directory) return directory;
  }
  if (ctx.inboxLoading && !ctx.inboxUnavailable) return {
    ...nav(s("Loading ticket records. Your answer will appear here.","टिकट लोड हो रहे हैं। आपका जवाब यहीं दिखाई देगा।","तिकिटे लोड होत आहेत. उत्तर इथेच दिसेल.")),
    pending:"inbox",
  };
  if (ctx.inboxUnavailable || !Array.isArray(ctx.db.tickets)) return nav(s("The shared ticket feed is unavailable. Open the queue to check its connection before relying on totals.","साझा टिकट सूची उपलब्ध नहीं है। आँकड़े देखने से पहले टिकट कतार में कनेक्शन जाँचें।","सामायिक तिकीट यादी उपलब्ध नाही. आकडे तपासण्यापूर्वी यादीतील जोडणी तपासा."));
  if (caseId) {
    const t=tickets.find(row=>row.id.toLowerCase()===caseId.toLowerCase());
    if (!t) return nav(s(`I couldn't find ${caseId.toUpperCase()} in this workspace. Check the ticket ID.`,`इस वर्कस्पेस में ${caseId.toUpperCase()} नहीं मिला। टिकट नंबर जाँचें।`,`या कार्यक्षेत्रात ${caseId.toUpperCase()} सापडले नाही. तिकीट क्रमांक तपासा.`));
    const owner=t.assignedTo || unassigned, group=agents.find(a=>a.name===t.assignedTo)?.team;
    const details=[t.merchant,label(t.status),group?owner+" · "+label(group):owner].filter(Boolean).join(" · ");
    const lines=[t.id+" — "+details];
    if (Number.isFinite(t.amount)) lines.push(s("Disputed amount","विवादित राशि","विवादित रक्कम")+" · "+money(t.amount!));
    if (isOpen(t) && t.slaDueAt) lines.push(s("Response deadline","जवाब की समय सीमा","प्रतिसादाची मुदत")+" · "+date(t.slaDueAt)+(late(t,now)?" · "+s("Overdue","समय बीत गया","मुदत संपली"):""));
    if (pending(t) && !t.handoff?.supervisorReview && handoffDueAt(t)) lines.push(s("Handoff deadline","हस्तांतरण की समय सीमा","हस्तांतरणाची मुदत")+" · "+date(handoffDueAt(t)));
    if (refundQuery.test(q)) {
      const record=refundRows([t])[0];
      lines.push(record ? [label(record.status),s("Approved","स्वीकृत","मंजूर")+" "+money(record.approved/100),s("Credited","जमा","जमा")+" "+money(record.credited/100)].join(" · ")
        : s("No refund is recorded for this ticket.","इस टिकट पर रिफंड दर्ज नहीं है।","या तिकिटावर परतावा नोंदलेला नाही."));
    }
    lines.push(nextStep(t,now,s));
    return {text:lines.join("\n"),source:queue,links:[caseLink(t)]};
  }
  if (/yesterday|last (week|month|year)|tomorrow|forecast|predict|पिछले|बीते महीने|मागील|गेल्या|उद्या|अंदाज|कल के/.test(q)) {
    return nav(s("I can report the current queue. I don’t have a historical snapshot or a forecast for that period.","मैं मौजूदा कतार बता सकता हूँ। उस अवधि के पुराने आँकड़े या भविष्य का अनुमान उपलब्ध नहीं हैं।","मी सध्याची यादी दाखवू शकतो. त्या कालावधीची जुनी नोंद किंवा अंदाज उपलब्ध नाही."));
  }
  if (explicitRefund || inferred==="refund") {
    const rows=refundRows(scoped), waiting=rows.filter(r=>r.status==="Awaiting credit");
    const due=waiting.reduce((sum,r)=>sum+r.approved,0)/100,posted=rows.reduce((sum,r)=>sum+r.credited,0)/100;
    const text=s(`${n(rows.length)} refund records. ${n(waiting.length)} awaiting credit (${money(due)}). ${money(posted)} has been credited.`,`रिफंड की ${n(rows.length)} प्रविष्टियाँ हैं। ${n(waiting.length)} का जमा बाकी है (${money(due)})। ${money(posted)} जमा हो चुके हैं।`,`परताव्याच्या ${n(rows.length)} नोंदी आहेत. ${n(waiting.length)} प्रकरणांत जमा होणे बाकी आहे (${money(due)}). ${money(posted)} जमा झाले आहेत.`);
    return nav([scope,text].filter(Boolean).join(" · "),register,"ops/refunds");
  }
  if (explicitHandoff || inferred==="handoff") {
    const sent=/sent|from|भेजे|भेजा|पाठव/.test(q);
    const handoffs=(scope && sent?tickets.filter(t=>t.handoff?.fromAgent===scope):scoped).filter(pending);
    const expired=(t:Ticket)=> !t.handoff?.supervisorReview && handoffDueAt(t)>0 && handoffDueAt(t)<=now;
    const onlyLate=urgencyQuery.test(q), hits=(onlyLate?handoffs.filter(expired):handoffs).sort((a,b)=>(handoffDueAt(a)||Infinity)-(handoffDueAt(b)||Infinity));
    const counts=s(`${n(handoffs.length)} pending handoffs. ${n(handoffs.filter(expired).length)} past their acceptance deadline.`,`${n(handoffs.length)} हस्तांतरण लंबित हैं। ${n(handoffs.filter(expired).length)} की स्वीकृति सीमा बीत गई है।`,`${n(handoffs.length)} हस्तांतरणे प्रलंबित आहेत. ${n(handoffs.filter(expired).length)} प्रकरणांची स्वीकारण्याची मुदत संपली आहे.`);
    const text=[scope,counts].filter(Boolean).join(" · ")+(hits.length?"\n"+hits.slice(0,3).map(t=>t.id+" · "+nextStep(t,now,s)).join("\n"):"");
    const result=mine?nav(text,myTickets,"ops/my-tickets"):nav(text);
    result.links.push(...hits.slice(0,3).map(caseLink));return result;
  }
  if (explicitUrgency || inferred==="urgency") {
    const overdue=active.filter(t=>late(t,now)).sort((a,b)=>a.slaDueAt!-b.slaDueAt!);
    const high=active.filter(t=>t.priority==="High");
    const specificDeadline=/overdue|past due|late\b|sla|atidey|अतिदेय|समय सीमा|देरी|मुदत|उशीर/.test(q);
    const specificPriority=/high priority|उच्च प्राथमिक|उच्च प्राधान्य/.test(q);
    const ranked=specificDeadline?overdue:specificPriority?high:[...overdue,...high.filter(t=>!late(t,now))];
    const stats=s(`${n(overdue.length)} open tickets are overdue. ${n(high.length)} open tickets have high priority.`,`${n(overdue.length)} खुले टिकट समय सीमा पार कर चुके हैं। ${n(high.length)} खुले टिकट उच्च प्राथमिकता के हैं।`,`${n(overdue.length)} खुल्या तिकिटांची मुदत संपली आहे. ${n(high.length)} खुल्या तिकिटांना उच्च प्राधान्य आहे.`);
    const lines=ranked.slice(0,3).map(t=>t.id+" · "+(t.assignedTo||unassigned)+" · "+(late(t,now)?date(t.slaDueAt!):s("High priority","उच्च प्राथमिकता","उच्च प्राधान्य")));
    const filters=new URLSearchParams({scope:specificDeadline?"overdue":"open"});
    if (nobody || scope) filters.set("agent",nobody?"Unassigned":scope);
    const result=nav([[scope,stats].filter(Boolean).join(" · "),...lines].join("\n"),queue,"ops/queue?"+filters);result.links.push(...ranked.slice(0,3).map(caseLink));return result;
  }
  if (nobody || scope && (queueQuery.test(q)||explicitWork||ownQuery.test(q)||inferred==="workload"||inferred==="queue")) {
    const owner=nobody?unassigned:scope;
    const result=nav(owner+" · "+s(`${n(active.length)} open tickets, ${n(active.filter(t=>late(t,now)).length)} overdue.`,`${n(active.length)} खुले टिकट, ${n(active.filter(t=>late(t,now)).length)} समय सीमा पार।`,`${n(active.length)} खुली तिकिटे, ${n(active.filter(t=>late(t,now)).length)} मुदतीबाहेर.`),mine&&!nobody?myTickets:queue,mine&&!nobody?"ops/my-tickets":"ops/queue?scope=open&agent="+encodeURIComponent(nobody?"Unassigned":scope));
    result.links.push(...active.slice(0,3).map(caseLink));return result;
  }
  if (explicitWork || inferred==="workload") {
    const counts=agentNames.map(name=>({name,count:active.filter(t=>t.assignedTo===name).length})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
    return nav(s("Open tickets by owner","एजेंट के अनुसार खुले टिकट","एजंटनुसार खुली तिकिटे")+"\n"+[...counts.map(a=>a.name+" · "+n(a.count)),unassigned+" · "+n(active.filter(t=>!t.assignedTo).length)].join("\n"),team,"ops/team");
  }
  if (queueQuery.test(q) || inferred==="queue") return nav(s(`Open tickets: ${n(active.length)} of ${n(tickets.length)}. Overdue: ${n(active.filter(t=>late(t,now)).length)}. Unassigned: ${n(active.filter(t=>!t.assignedTo).length)}.`,`कुल ${n(tickets.length)} में से ${n(active.length)} टिकट खुले हैं। ${n(active.filter(t=>late(t,now)).length)} की समय सीमा बीत गई है और ${n(active.filter(t=>!t.assignedTo).length)} का एजेंट तय नहीं है।`,`एकूण ${n(tickets.length)} पैकी ${n(active.length)} तिकिटे खुली आहेत. ${n(active.filter(t=>late(t,now)).length)} तिकिटांची मुदत संपली आहे आणि ${n(active.filter(t=>!t.assignedTo).length)} तिकिटांना एजंट नेमलेला नाही.`),queue,"ops/queue?scope=open");
  return nav(s("I can check the current queue, handoffs, agent workload, refunds and shops. For one case, include its full ticket ID.","मैं मौजूदा टिकट, हस्तांतरण, एजेंट का कार्यभार, रिफंड और दुकानें देख सकता हूँ। किसी खास केस के लिए पूरा टिकट नंबर दें।","मी सध्याची तिकीट यादी, हस्तांतरणे, एजंटचा कार्यभार, परतावे आणि दुकाने तपासू शकतो. एखाद्या प्रकरणासाठी पूर्ण तिकीट क्रमांक द्या."));
}
