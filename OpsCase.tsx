import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Banknote, Check, ChevronDown, Clock3, Flag, ListChecks, LockKeyhole, MessageCircle, MessageSquareText, ReceiptText, Send, Store, TicketCheck, UserRound } from "lucide-react";
import OpsPaymentFlow, {type CasePayment, type CaseSettlement, type DemoBankCredit, type VerifiedTrace} from "./OpsPaymentFlow";
import { handoffDueAt, useHandoffClock } from "./useHandoffDeadlines";
import "./OpsCase.css";
import {automationSource,automationState,automationPaymentState,isHighValueReview,type TicketAutomation} from "./ticketAutomation";
import OpsCorrectionReview from "./OpsCorrectionReview";
import {ticketConversation} from "./ticketConversation";
import {Bot} from "lucide-react";

type Ticket = {
  id: string; merchantId: string; merchant: string; city?: string; reason?: string; category?: string;
  automation?: TicketAutomation;
  note?: string; status: string; priority?: string; assignedTo?: string; settlementId?: string;
  amount: number; refund?: number; adjusted?: number; createdAt: number; updatedAt: number; slaDueAt?: number; demoSla?:boolean; version?:number;
  handoff?: {id:string; fromAgent:string; toAgent:string; backupAgent?:string; returnTo?:string; returnedFrom?:string; supervisorReview?:boolean; takenOver?:boolean; state:"pending"|"accepted"; createdAt:number; acceptDueAt?:number; acceptedAt?:number};
  settlement?: CaseSettlement; payment?:CasePayment; verifiedTrace?:VerifiedTrace; demoBankCredit?:DemoBankCredit; referenceId?:string; liveDemo?:boolean;
};
type Conversation = {id?: string; ticketId: string; createdAt: number; sender: string; text: string; internal?: boolean; visibility?: string; kind?:string;automated?:boolean};
type Props = {
  actor: string;
  superAdmin?: boolean;
  db: {
    agents: {id: string; name: string}[];
    messages: Conversation[];
    settlements: CaseSettlement[];
    transactions: {id: string; merchantId: string; settlementId?: string; createdAt: string; amount: number; method: string; status: string}[];
  };
  ticket?: Ticket;
  change: (ticket: Ticket, status: string, text: string, patch?: Record<string, unknown>, internal?: boolean, appendOnly?: boolean) => Promise<boolean>;
};
type CaseAction = "refund" | "request" | "resolve" | "escalate";
const currency = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR", minimumFractionDigits:0, maximumFractionDigits:2});
const timestamp = new Intl.DateTimeFormat("en-IN", {timeZone:"Asia/Kolkata", day:"numeric", month:"short", hour:"numeric", minute:"2-digit", hour12:true});
const at = (value: number) => Number.isFinite(value) ? timestamp.format(value) + " IST" : "Unavailable";
const demoTime = new Intl.DateTimeFormat("en-IN", {timeZone:"Asia/Kolkata", hour:"numeric", minute:"2-digit", second:"2-digit", hour12:true});
const isInternal = (m: Conversation) => m.internal || m.visibility === "internal" || m.sender === "internal";
const replyLimit = 1200;
const replyTemplates = {
  received: {
    label: "Acknowledge ticket",
    en: "We’ve received your message. We’ll check the details and reply here.",
    hi: "आपका संदेश मिल गया है। हम जानकारी जाँचकर इसी टिकट पर जवाब देंगे।",
    mr: "तुमचा संदेश मिळाला आहे. आम्ही तपशील तपासून याच तिकिटावर उत्तर देऊ."
  },
  payment: {
    label: "Request payment details",
    en: "Please share the payment date and amount so we can find the transaction.",
    hi: "कृपया भुगतान की तारीख और रकम बताएँ, ताकि हम लेनदेन ढूँढ सकें।",
    mr: "कृपया पैशांचा व्यवहार कोणत्या दिवशी झाला आणि रक्कम किती होती ते कळवा. त्यावरून आम्हाला व्यवहार शोधता येईल."
  },
  settlement: {
    label: "Check a deposit",
    en: "Please open your settlement details and tell us the amount you expected and the amount you received.",
    hi: "कृपया सेटलमेंट का विवरण खोलकर बताएँ कि कितनी रकम मिलनी थी और कितनी मिली।",
    mr: "कृपया सेटलमेंटचे तपशील उघडून किती रक्कम मिळणे अपेक्षित होते आणि प्रत्यक्षात किती मिळाली ते कळवा."
  }
};

function ReplyTemplates({draft, disabled, onInsert}: {draft:string; disabled:boolean; onInsert:(draft:string)=>void}) {
  const [language, setLanguage] = useState<"en" | "hi" | "mr">("en");
  const [purpose, setPurpose] = useState<keyof typeof replyTemplates>("received");
  const disclosure = useRef<HTMLDetailsElement>(null);
  const example = replyTemplates[purpose][language];
  const combined = draft.trim() ? draft + "\n\n" + example : example;
  const tooLong = combined.length > replyLimit;
  return <details className="oc-templates" ref={disclosure}>
    <summary><MessageSquareText size={15} aria-hidden="true"/> Reply templates <ChevronDown size={14} aria-hidden="true"/></summary>
    <div className="oc-template-panel">
      <div className="oc-template-fields">
        <label>Template language<select value={language} disabled={disabled} onChange={e=>setLanguage(e.target.value as typeof language)}>
          <option value="en" lang="en">English</option><option value="hi" lang="hi">हिन्दी</option><option value="mr" lang="mr">मराठी</option>
        </select></label>
        <label>Reply purpose<select value={purpose} disabled={disabled} onChange={e=>setPurpose(e.target.value as typeof purpose)}>
          {Object.entries(replyTemplates).map(([id, template])=><option key={id} value={id}>{template.label}</option>)}
        </select></label>
      </div>
      <p className="oc-template-preview" lang={language}>{example}</p>
      {tooLong && <p role="status">Shorten your draft to fit this template within {replyLimit.toLocaleString("en-IN")} characters.</p>}
      <button type="button" className="oc-soft" disabled={disabled || tooLong} onClick={()=>{
        if (disclosure.current) disclosure.current.open = false;
        onInsert(combined);
      }}>{draft.trim() ? "Append to reply" : "Insert template"}</button>
    </div>
  </details>;
}

export default function OpsCase({db, ticket, actor, change, superAdmin}:Props) {
  if (!ticket) return <div className="oc-root"><section className="oc-card"><h2>Ticket unavailable</h2><p>This ticket could not be found in the demo records.</p></section></div>;
  return <CaseDetail key={ticket.id + ":" + actor} db={db} ticket={ticket} actor={actor} change={change} superAdmin={superAdmin}/>;
}

function ReassignHandoff({ticket, agents, pending, reassign}:{
  ticket: Ticket; agents: Props["db"]["agents"]; pending: boolean;
  reassign: (snapshot:Ticket, recipient:string, reason:string)=>Promise<boolean>;
}) {
  const [snapshot, setSnapshot] = useState<Ticket | null>(null);
  const [recipient, setRecipient] = useState("");
  const [reason, setReason] = useState("");
  const handoff = ticket.handoff!;
  const eligible = agents.filter(agent => (handoff.supervisorReview || agent.name !== handoff.fromAgent) && agent.name !== handoff.toAgent);
  if (!snapshot) return <button type="button" className="oc-soft" disabled={pending || !eligible.length}
    onClick={()=>{setSnapshot(ticket);setRecipient("");setReason("");}}><ArrowUpRight size={15}/>{handoff.supervisorReview ? "Assign ticket" : "Reassign handoff"}</button>;
  const stale = ticket.version !== snapshot.version || ticket.updatedAt !== snapshot.updatedAt;
  return <form className="oc-reassign-form" onSubmit={async e=>{
    e.preventDefault();
    if (stale || pending || !eligible.some(agent=>agent.name === recipient) || !reason.trim()) return;
    if (await reassign(snapshot,recipient,reason.trim())) setSnapshot(null);
  }}>
    <label>Reassign to<select autoFocus required value={recipient} onChange={e=>setRecipient(e.target.value)}>
      <option value="">Choose another agent</option>{eligible.map(agent=><option key={agent.id} value={agent.name}>{agent.name}</option>)}
    </select></label>
    <label>Reassignment reason<textarea rows={2} maxLength={400} required value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <p>Only the team sees your reason.</p>
    {stale && <p role="alert">This case changed. Cancel and review it before reassigning.</p>}
    <div className="oc-actions"><button className="oc-primary" disabled={pending || stale || !recipient || !reason.trim()}>Confirm reassignment</button>
      <button type="button" className="oc-soft" disabled={pending} onClick={()=>setSnapshot(null)}>Cancel</button></div>
  </form>;
}

function CaseDetail({db, ticket, actor, change, superAdmin}: Props & {ticket:Ticket}) {
  const [owner, setOwner] = useState(ticket.assignedTo || "");
  const [messageMode, setMessageMode] = useState<"reply"|"note">("reply");
  const [drafts, setDrafts] = useState({reply:"", note:""});
  const composer = useRef<HTMLTextAreaElement>(null);
  const [task, setTask] = useState<{type:CaseAction; snapshot:Ticket} | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [handoffAgent, setHandoffAgent] = useState("");
  const [backupAgent, setBackupAgent] = useState("");
  const [, refreshDeadline] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {setOwner(ticket.assignedTo || "");},[ticket.assignedTo]);
  const open = ["Received","Checking"].includes(ticket.status);
  const handoff = ticket.handoff;
  const awaiting = open && handoff?.state === "pending";
  const acceptBy = awaiting && !handoff?.supervisorReview ? handoffDueAt(ticket) : 0;
  const now = useHandoffClock(acceptBy ? [acceptBy] : []);
  const lateHandoff = awaiting && acceptBy > 0 && now >= acceptBy;
  const backupDue = lateHandoff && Boolean(handoff?.backupAgent || handoff?.returnTo || handoff?.returnedFrom);
  const myCase = actor === ticket.assignedTo;
  const routineActions = actor !== "Supervisor" || (superAdmin && !handoff);
  const canWork = open && (handoff
    ? handoff.state === "accepted" && myCase && (actor !== "Supervisor" || handoff.takenOver)
    : superAdmin || myCase);
  const deadline = ticket.slaDueAt;
  const overdue = open && !!deadline && deadline < Date.now();
  useEffect(() => {
    if (!open || !deadline || overdue) return;
    const timer = window.setTimeout(() => refreshDeadline(i=>i+1), Math.max(1, deadline-Date.now()+1));
    return () => window.clearTimeout(timer);
  },[open,deadline,overdue]);
  const live = ticket.id.startsWith("TKT-L-");
  const settlement = live ? ticket.settlement : db.settlements.find(s => s.id && s.id === ticket.settlementId && (s.merchantId || "M0") === ticket.merchantId);
  const payments = live ? [] : db.transactions.filter(t => t.merchantId === ticket.merchantId &&
    (settlement?.id ? t.settlementId === settlement.id : t.id === ticket.referenceId));
  const messages = ticketConversation(ticket,db.messages,true);
  const high = ticket.priority === "High";
  const guidedReview = isHighValueReview(ticket);
  const refundEligible = !guidedReview && !!settlement && ticket.amount > 0 && !ticket.refund && !ticket.adjusted && !ticket.automation?.payment?.idempotencyKey;
  const formChanged = !!task && (ticket.version !== task.snapshot.version || ticket.updatedAt !== task.snapshot.updatedAt || ticket.status !== task.snapshot.status);
  const ask = (type:CaseAction) => {
    setError(""); setReason(""); setDetail(""); setHandoffAgent(""); setBackupAgent(""); setAmount(String(ticket.amount || "")); setTask({type, snapshot:ticket});
  };
  async function update(target:Ticket, status:string, text:string, patch:Record<string, unknown>={}, internal=false, appendOnly=false) {
    if (pending) return false;
    setPending(true); setError("");
    try {
      const ok = await change(target,status,text,patch,internal,appendOnly);
      if (!ok) setError("The change could not be saved. Check the latest case details and try again.");
      return ok;
    } catch (err) {
      setError(err instanceof Error ? err.message : "The change could not be saved. Check the latest case details and try again.");
      return false;
    } finally {setPending(false);}
  }
  async function submitTask(e:React.FormEvent) {
    e.preventDefault();
    if (!task || formChanged || !canWork) return;
    let ok = false;
    if (task.type === "refund") {
      const value = Number(amount);
      if (!refundEligible || !Number.isFinite(value) || value <= 0 || value > ticket.amount || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
        setError("Enter a positive amount within the disputed amount, with up to two decimal places.");
        return;
      }
      ok = await update(task.snapshot,"Checking","Refund approved · " + currency.format(value),{refund:value});
    } else if (task.type === "escalate" && overdue && handoffAgent && handoffAgent !== ticket.assignedTo && detail.trim()) {
      ok = await update(task.snapshot,task.snapshot.status,detail.trim(),{escalateTo:handoffAgent,...(backupAgent ? {backupAgent} : {})},true);
    } else if (task.type === "request" && detail.trim()) {
      ok = await update(task.snapshot,"Checking","Information requested · " + detail.trim());
    } else if (task.type === "resolve" && reason.trim() && detail.trim()) {
      ok = await update(task.snapshot,"Resolved",reason.trim() + " · " + detail.trim());
    }
    if (ok) setTask(null);
  }
  const facts = [
    {label:"Merchant", value:ticket.merchant, sub:ticket.city, Icon:Store},
    {label:"Disputed amount", value:currency.format(ticket.amount || 0), sub:ticket.category || "Uncategorised", Icon:Banknote},
    {label:"Response deadline", value:deadline ? at(deadline) : "No deadline", sub:[overdue ? "Overdue" : "",ticket.demoSla ? "1-minute demo deadline" : ""].filter(Boolean).join(" · "), Icon:Clock3},
  ];
  return <div className="oc-root">
    <section className="oc-card oc-summary">
      <div className="oc-summary-intro">
        <div className="oc-title"><h2>{ticket.reason || ticket.category || "Merchant enquiry"}</h2><div className="oc-statuses"><span className="oc-status">{ticket.status}</span>{high && <span className="oc-high"><Flag size={12}/>High priority</span>}</div></div>
      </div>
      <div className="oc-facts">{facts.map(({label,value,sub,Icon})=><div key={label}><Icon size={16}/><div><small>{label}</small><strong>{value}</strong>{sub && <span>{sub}</span>}</div></div>)}</div>
    </section>
    {ticket.status==="Received" && messages.some(m=>m.kind==="expert_received") && <section className="oc-card oc-review">
      <h2><Bot size={18}/>Saathi handed this case to support</h2>
      <p>{ticket.merchant} reported “{ticket.reason}”. {ticket.automation?.summary}. Assigned to {ticket.assignedTo}.</p>
      <div className="oc-actions"><button type="button" className="oc-soft" onClick={()=>document.getElementById("case-conversation")?.scrollIntoView({block:"start"})}>Read case conversation</button>
        {canWork && routineActions && <button type="button" className="oc-primary" disabled={pending} onClick={()=>update(ticket,"Checking",actor+" has started reviewing your ticket.")}>Start review</button>}</div>
    </section>}
    {guidedReview && ticket.automation?.payment && <OpsCorrectionReview key={ticket.id+":"+ticket.version} ticketId={ticket.id}
      settlementId={ticket.verifiedTrace?.settlement.id || ticket.settlementId} payment={ticket.automation.payment} demo={!!ticket.liveDemo}
      editable={canWork && !task} pending={pending} requestRecords={()=>{
        ask("request");setDetail("Please share the settlement statement, the bank credit reference and any earlier correction receipt for "+(ticket.settlementId || ticket.id)+".");
      }} submit={(correctionReview,note)=>update(ticket,ticket.status,note,{correctionReview})}/>}
    {(ticket.category==="Settlement" || settlement || ticket.referenceId || ticket.verifiedTrace || ticket.amount>0 || ["Amount short","Missing payment","Deduction unclear"].includes(ticket.reason || "")) &&
      <OpsPaymentFlow ticket={ticket} settlement={settlement} payments={payments} shared={live}
        requestEvidence={canWork && routineActions && !task && !pending ? ()=>{
          ask("request");
          setDetail("Please share the payment or settlement ID, payment date and amount, settlement deduction statement, and bank credit amount, date and UTR if available.");
        } : undefined}/>}
    {ticket.automation && <section className="oc-auto-check" aria-label="Saathi automatic check">
      <div className="oc-auto-head"><Bot size={19}/><b>Saathi AI check</b><span>{automationState(ticket.automation.state)}</span></div>
      <p>{ticket.automation.summary}</p><small>Source · {automationSource(ticket.automation.source)}{ticket.automation.checkedAt ? " · "+at(ticket.automation.checkedAt) : ""}</small>
      {ticket.automation.payment && <p><b>{currency.format(ticket.automation.payment.amountPaise/100)}</b> · {automationPaymentState(ticket.automation.payment.status)} · Approval limit ₹1,000{ticket.automation.payment.operationId ? " · "+ticket.automation.payment.operationId : ""}</p>}
      {ticket.status==="Resolved" && ticket.automation.state==="resolved" && (superAdmin || myCase) && <div><button type="button" disabled={pending} onClick={()=>update(ticket,"Checking","Support requested a review of the automated answer.",{reopenAuto:true})}>Reopen for review <ArrowUpRight size={14}/></button></div>}
    </section>}
    {error && <div role="alert" className="oc-error">{error}</div>}
    {awaiting && handoff && <section className={"oc-handoff-notice" + (lateHandoff ? " oc-handoff-late" : "")} aria-label="Pending handoff">
      <span className="oc-handoff-symbol"><ArrowUpRight size={19} aria-hidden="true"/></span>
      <div><h2>{handoff.supervisorReview ? "Supervisor assignment needed" : handoff.returnedFrom ? "Ticket returned" : backupDue ? "Backup transfer due" : lateHandoff ? "Handoff overdue" : "Awaiting acceptance"}</h2><p>{handoff.supervisorReview ? handoff.fromAgent + " missed the decision deadline. The supervisor can now assign this ticket." : handoff.returnedFrom ? handoff.returnedFrom + " missed the backup deadline. " + handoff.toAgent + " can take this ticket back or reassign it." : backupDue
        ? "The acceptance window has ended. Waiting for the shared case update." : myCase
        ? handoff.fromAgent + " handed this ticket to you. Accept it to reply or resolve it."
        : lateHandoff ? handoff.toAgent + " has yet to accept this ticket." : handoff.fromAgent + " handed this ticket to " + handoff.toAgent + "."}</p>
        {acceptBy > 0 && <small>{handoff.returnedFrom ? "Decision deadline" : "Acceptance deadline"} · {ticket.demoSla ? demoTime.format(acceptBy) + " IST" : at(acceptBy)}</small>}
        {handoff.backupAgent && <small>Backup agent · {handoff.backupAgent}</small>}</div>
      {myCase && !handoff.supervisorReview && !backupDue && <button type="button" className="oc-primary" disabled={pending}
        onClick={()=>void update(ticket,ticket.status,"",{acceptHandoff:true},true)}><Check size={15}/>{handoff.returnedFrom ? "Take ticket back" : "Accept handoff"}</button>}
      {actor === "Supervisor" && lateHandoff && handoff.fromAgent === actor && messages.some(m=>m.id===handoff.id && m.kind==="handoff_redirected") &&
        <button type="button" className="oc-primary" disabled={pending} onClick={()=>void update(ticket,ticket.status,"",{takeOver:true},true)}>Take over ticket</button>}
      {(handoff.supervisorReview ? actor === "Supervisor" : !backupDue && (handoff.returnedFrom || lateHandoff && !handoff.returnTo && !handoff.backupAgent) && actor === handoff.fromAgent) && <ReassignHandoff key={handoff.id} ticket={ticket} agents={db.agents} pending={pending}
        reassign={(snapshot,recipient,reason)=>update(snapshot,snapshot.status,reason,{redirectHandoffTo:recipient},true)}/>}
    </section>}
    <div className="oc-grid">
      <div className="oc-stack">
        <section className="oc-card" id="case-conversation">
          <h2><MessageCircle size={18} aria-hidden="true"/>Case conversation</h2>
          <ol className="oc-timeline">
            <li><span className="oc-eventicon"><ReceiptText size={14}/></span><div><div className="oc-eventhead"><strong>Ticket opened</strong><time>{at(ticket.createdAt)}</time></div><p>{ticket.merchant}</p></div></li>
            {messages.map((m,i)=>{
              const internal = isInternal(m);
              const handoffEvent = m.kind === "supervisor_takeover" ? "Supervisor took ownership" : m.kind === "supervisor_assignment_overdue" ? "Supervisor assignment overdue" : m.kind === "supervisor_review" ? "Supervisor notified" : m.kind === "supervisor_assigned" ? "Assigned by supervisor" : m.kind === "handoff_returned" ? "Ticket returned to sender" : m.kind === "handoff_backup_activated" ? "Backup assigned automatically" : m.kind === "handoff_redirected" ? "Handoff reassigned" : m.kind === "escalation" ? "Overdue escalation" : m.kind === "handoff_accepted" ? "Handoff accepted" : "";
              const merchant = m.sender === "merchant" && !internal;
              const speaker = handoffEvent || (m.automated ? "Saathi AI" : internal ? "Support team" : merchant ? "Merchant · "+ticket.merchant : m.sender==="system" ? "System" : "Merchant support");
              return <li key={m.id || i} className={merchant ? "oc-speaker-merchant" : m.automated && !internal ? "oc-speaker-bot" : undefined}>
                <span className={"oc-eventicon " + (internal ? "oc-private" : "")}>{internal ? <LockKeyhole size={14}/> : merchant ? <Store size={14}/> : m.automated ? <Bot size={14}/> : <MessageCircle size={14}/>}</span>
                <div><div className="oc-eventhead"><strong>{speaker}</strong>{(handoffEvent || internal) && <small>Team only</small>}<time>{at(m.createdAt)}</time></div><p>{m.text}</p></div></li>;
            })}
          </ol>
          {canWork && routineActions && !task && <form className="oc-compose" onSubmit={async e => {
            e.preventDefault(); const body = drafts[messageMode].trim(); if (!body) return;
            if (await update(ticket,ticket.status,body,{},messageMode === "note",true)) setDrafts(prev=>({...prev,[messageMode]:""}));
          }}>
            <div className="oc-switch"><button type="button" disabled={pending} aria-pressed={messageMode === "reply"} onClick={()=>setMessageMode("reply")}><MessageCircle size={14}/>Reply</button><button type="button" disabled={pending} aria-pressed={messageMode === "note"} onClick={()=>setMessageMode("note")}><LockKeyhole size={14}/>Internal note</button></div>
            {messageMode === "reply" && <ReplyTemplates draft={drafts.reply} disabled={pending} onInsert={reply=>{
              setDrafts(prev=>({...prev, reply}));
              composer.current?.focus();
            }}/>}
            <label>{messageMode === "note" ? "Note to team" : "Message to merchant"}<textarea required ref={composer} readOnly={pending} rows={3} maxLength={replyLimit} value={drafts[messageMode]} onChange={e=>setDrafts({...drafts,[messageMode]:e.target.value})}/></label>
            <button className="oc-primary" disabled={pending || !drafts[messageMode].trim()}><Send size={14}/>{messageMode === "note" ? "Add note" : "Send reply"}</button>
          </form>}
        </section>
      </div>
      <div className="oc-stack">
        <section className="oc-card">
          <h2><UserRound size={18}/>Case owner</h2>
          {canWork && !handoff ? <form onSubmit={async e=>{
            e.preventDefault(); if (!owner || owner === ticket.assignedTo) return;
            await update(ticket,ticket.status,"Assigned to " + owner,{assignedTo:owner},true);
          }}>
            <label>Assigned agent<select aria-label="Assigned agent" value={owner} onChange={e=>setOwner(e.target.value)}><option value="">Unassigned</option>{db.agents.map(a=><option value={a.name} key={a.id}>{a.name}</option>)}</select></label>
            <button className="oc-soft" disabled={pending || !owner || owner === ticket.assignedTo}>Assign agent</button>
          </form> : <div className="oc-owner-summary"><strong>{ticket.assignedTo || "Unassigned"}</strong>
            {handoff?.state === "accepted" && <small>Accepted handoff{handoff.acceptedAt ? " · " + at(handoff.acceptedAt) : ""}</small>}</div>}
        </section>
        {(!open || canWork) && <section className="oc-card">
          <h2><ListChecks size={18} aria-hidden="true"/>Case actions</h2>
          {!!ticket.refund && <p className="oc-refunded"><Check size={15}/>{currency.format(ticket.refund)} {ticket.adjusted ? "credited to settlement" : "refund approved"}</p>}
          {!open ? <p className="oc-muted">This case is {ticket.status.toLowerCase()}. Its conversation and settlement evidence are available to review.</p> : task ? <form className="oc-actionform" onSubmit={submitTask}>
            {task.type === "refund" ? <><label>Refund amount<input autoFocus type="number" required step="0.01" min="0.01" max={ticket.amount} value={amount} onChange={e=>setAmount(e.target.value)}/></label><p>The approved amount will be applied to {settlement?.id} when the ticket is resolved.</p></> :
              task.type === "escalate" ? <>
                <label>Escalate to<select autoFocus required value={handoffAgent} onChange={e=>{setHandoffAgent(e.target.value);setBackupAgent("");}}>
                  <option value="">Choose another agent</option>
                  {db.agents.filter(a=>a.name!==ticket.assignedTo).map(a=><option key={a.id} value={a.name}>{a.name}</option>)}
                </select></label>
                <label>Backup agent <select aria-label="Backup agent" value={backupAgent} disabled={!handoffAgent} onChange={e=>setBackupAgent(e.target.value)}>
                  <option value="">None · follow up manually</option>
                  {handoffAgent && db.agents.filter(a=>a.name!==handoffAgent && a.name!==ticket.assignedTo).map(a=><option key={a.id} value={a.name}>{a.name}</option>)}
                </select></label>
                {backupAgent && <p>{backupAgent} receives the ticket automatically if {handoffAgent} misses the {ticket.demoSla ? "1-minute demo" : "30-minute"} acceptance deadline. If the backup also misses the deadline, the ticket returns to you. You’ll get an alert.</p>}
                <label>Handoff reason<textarea required rows={3} maxLength={400} value={detail} onChange={e=>setDetail(e.target.value)}/></label><p>Only the team sees the reason.</p>
              </> :
              task.type === "resolve" ? <><label>Reason<input autoFocus required maxLength={180} value={reason} onChange={e=>setReason(e.target.value)}/></label><label>Resolution note<textarea required rows={3} value={detail} maxLength={1200} onChange={e=>setDetail(e.target.value)}/></label></> :
              <label>Information needed<textarea autoFocus required rows={3} maxLength={1200} value={detail} onChange={e=>setDetail(e.target.value)}/></label>}
            {formChanged && <p role="alert">This case changed. Cancel and review it before continuing.</p>}
            <div className="oc-actions"><button type="submit" className="oc-primary" disabled={pending || formChanged || (task.type === "resolve" && (!reason.trim() || !detail.trim())) || (task.type === "request" && !detail.trim()) || (task.type === "escalate" && (!overdue || !handoffAgent || !detail.trim()))}>{task.type === "escalate" ? "Confirm escalation" : task.type === "resolve" ? "Confirm resolution" : task.type === "refund" ? "Confirm refund" : "Send request"}</button><button type="button" className="oc-soft" disabled={pending} onClick={()=>{setTask(null);setError("");}}>Cancel</button></div>
          </form> : <div className="oc-actionlist">
            {!guidedReview && <button className="oc-primary" disabled={pending} onClick={()=>ask("resolve")}><TicketCheck size={15}/>Resolve ticket</button>}
            {routineActions && refundEligible && <button className="oc-soft" disabled={pending} onClick={()=>ask("refund")}><Banknote size={15}/>Approve refund</button>}
            {routineActions && <button className="oc-soft" disabled={pending} onClick={()=>ask("request")}><MessageSquareText size={15}/>Request more info</button>}
            {actor !== "Supervisor" && overdue && myCase && <button className="oc-soft oc-handoff" disabled={pending} onClick={()=>ask("escalate")}><ArrowUpRight size={15}/>Escalate overdue ticket</button>}
            {routineActions && !high && <button className="oc-soft" disabled={pending} onClick={()=>update(ticket,"Checking","Marked high priority",{priority:"High"},true)}><Flag size={14}/>Mark high priority</button>}
          </div>}
        </section>}
      </div>
    </div>
  </div>;
}
