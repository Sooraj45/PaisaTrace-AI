import React, { useEffect, useState } from "react";
import { Banknote, Check, Clock3, Flag, Landmark, LockKeyhole, MessageCircle, ReceiptText, Send, Store, UserRound } from "lucide-react";
import "./OpsCase.css";

type Ticket = {
  id: string; merchantId: string; merchant: string; city?: string; reason?: string; category?: string;
  note?: string; status: string; priority?: string; assignedTo?: string; settlementId?: string;
  amount: number; refund?: number; adjusted?: number; createdAt: number; updatedAt: number; slaDueAt?: number;
  settlement?: {id:string; merchantId:string; date:string; gross:number; net:number; status:string};
};
type Conversation = {id?: string; ticketId: string; createdAt: number; sender: string; text: string; internal?: boolean; visibility?: string};
type Props = {
  db: {
    agents: {id: string; name: string}[];
    messages: Conversation[];
    settlements: {id: string; merchantId?: string; date: string; net: number; gross: number; status: string}[];
    transactions: {id: string; merchantId: string; settlementId?: string; createdAt: string; amount: number; method: string; status: string}[];
  };
  ticket?: Ticket;
  change: (ticket: Ticket, status: string, text: string, patch?: Record<string, unknown>, internal?: boolean, appendOnly?: boolean) => Promise<boolean>;
};
type CaseAction = "refund" | "request" | "resolve";
const currency = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR", minimumFractionDigits:0, maximumFractionDigits:2});
const timestamp = new Intl.DateTimeFormat("en-IN", {timeZone:"Asia/Kolkata", day:"numeric", month:"short", hour:"numeric", minute:"2-digit", hour12:true});
const at = (value: number) => Number.isFinite(value) ? timestamp.format(value) + " IST" : "Unavailable";
const isInternal = (m: Conversation) => m.internal || m.visibility === "internal" || m.sender === "internal";

export default function OpsCase({db, ticket, change}:Props) {
  if (!ticket) return <div className="oc-root"><section className="oc-card"><h2>Ticket unavailable</h2><p>This ticket could not be found in the demo records.</p></section></div>;
  return <CaseDetail key={ticket.id} db={db} ticket={ticket} change={change}/>;
}

function CaseDetail({db, ticket, change}: Props & {ticket:Ticket}) {
  const [owner, setOwner] = useState(ticket.assignedTo || "");
  const [messageMode, setMessageMode] = useState<"reply"|"note">("reply");
  const [drafts, setDrafts] = useState({reply:"", note:""});
  const [task, setTask] = useState<{type:CaseAction; snapshot:Ticket} | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {setOwner(ticket.assignedTo || "");},[ticket.assignedTo]);
  const open = ["Received","Checking"].includes(ticket.status);
  const live = ticket.id.startsWith("TKT-L-");
  const settlement = live ? ticket.settlement : db.settlements.find(s => s.id === ticket.settlementId && (s.merchantId || "M0") === ticket.merchantId);
  const payments = settlement && !live ? db.transactions.filter(t => t.merchantId === ticket.merchantId && t.settlementId === settlement.id) : [];
  const messages = db.messages.filter(m => m.ticketId === ticket.id).sort((a,b)=>a.createdAt-b.createdAt);
  const high = ticket.priority === "High";
  const refundEligible = !!settlement && ticket.amount > 0 && !ticket.refund && !ticket.adjusted;
  const formChanged = !!task && (ticket.updatedAt !== task.snapshot.updatedAt || ticket.status !== task.snapshot.status);
  const ask = (type:CaseAction) => {
    setError(""); setReason(""); setDetail(""); setAmount(String(ticket.amount || "")); setTask({type, snapshot:ticket});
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
    if (!task || formChanged || !open) return;
    let ok = false;
    if (task.type === "refund") {
      const value = Number(amount);
      if (!refundEligible || !Number.isFinite(value) || value <= 0 || value > ticket.amount || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
        setError("Enter a positive amount within the disputed amount, with up to two decimal places.");
        return;
      }
      ok = await update(task.snapshot,"Checking","Refund approved · " + currency.format(value),{refund:value});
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
    {label:"Response deadline", value:ticket.slaDueAt ? at(ticket.slaDueAt) : "No deadline", sub:open && ticket.slaDueAt && ticket.slaDueAt < Date.now() ? "Overdue" : "", Icon:Clock3},
  ];
  return <div className="oc-root">
    <section className="oc-card oc-summary">
      <div className="oc-title"><h2>{ticket.reason || ticket.category || "Merchant enquiry"}</h2><span className="oc-status">{ticket.status}</span>{high && <span className="oc-high"><Flag size={12}/>High priority</span>}</div>
      {ticket.note && <p className="oc-original-note">{ticket.note}</p>}
      <div className="oc-facts">{facts.map(({label,value,sub,Icon})=><div key={label}><Icon size={16}/><div><small>{label}</small><strong>{value}</strong>{sub && <span>{sub}</span>}</div></div>)}</div>
    </section>
    {error && <div role="alert" className="oc-error">{error}</div>}
    <div className="oc-grid">
      <div className="oc-stack">
        <section className="oc-card">
          <h2>Case conversation</h2>
          <ol className="oc-timeline">
            <li><span className="oc-eventicon"><ReceiptText size={14}/></span><div><div className="oc-eventhead"><strong>Ticket opened</strong><time>{at(ticket.createdAt)}</time></div><p>{ticket.merchant}</p></div></li>
            {messages.map((m,i)=>{
              const internal = isInternal(m);
              return <li key={m.id || i}><span className={"oc-eventicon " + (internal ? "oc-private" : "")}>{internal ? <LockKeyhole size={14}/> : <MessageCircle size={14}/>}</span><div><div className="oc-eventhead"><strong>{internal ? "Team only" : m.sender === "merchant" ? "Merchant" : "Merchant support"}</strong><time>{at(m.createdAt)}</time></div><p>{m.text}</p></div></li>;
            })}
          </ol>
          {open && !task && <form className="oc-compose" onSubmit={async e => {
            e.preventDefault(); const body = drafts[messageMode].trim(); if (!body) return;
            if (await update(ticket,ticket.status,body,{},messageMode === "note",true)) setDrafts(prev=>({...prev,[messageMode]:""}));
          }}>
            <div className="oc-switch"><button type="button" aria-pressed={messageMode === "reply"} onClick={()=>setMessageMode("reply")}><MessageCircle size={14}/>Reply</button><button type="button" aria-pressed={messageMode === "note"} onClick={()=>setMessageMode("note")}><LockKeyhole size={14}/>Internal note</button></div>
            <label>{messageMode === "note" ? "Note to team" : "Message to merchant"}<textarea required rows={3} maxLength={1200} value={drafts[messageMode]} onChange={e=>setDrafts({...drafts,[messageMode]:e.target.value})}/></label>
            <button className="oc-primary" disabled={pending || !drafts[messageMode].trim()}><Send size={14}/>{messageMode === "note" ? "Add note" : "Send reply"}</button>
          </form>}
        </section>
        <section className="oc-card">
          <h2><Landmark size={18}/>Settlement evidence</h2>
          {settlement ? <>
            <div className="oc-settle"><div><small>Settlement</small><b>{settlement.id}</b></div><div><small>Gross</small><b>{currency.format(settlement.gross)}</b></div><div><small>Net deposit</small><b>{currency.format(settlement.net)}</b></div></div>
            {!live && <details className="oc-evidence"><summary>Linked payments ({payments.length})</summary>
              {payments.length ? <ul>{payments.map(x=><li key={x.id}><span><b>{x.id}</b><small>{x.createdAt} · {x.method}</small></span><span>{currency.format(x.amount)}<small>{x.status}</small></span></li>)}</ul> : <p>No payments link to this settlement.</p>}
            </details>}
          </> : <p className="oc-muted">No settlement is linked to this merchant’s ticket.</p>}
        </section>
      </div>
      <div className="oc-stack">
        <section className="oc-card">
          <h2><UserRound size={18}/>Case owner</h2>
          {open ? <form onSubmit={async e=>{
            e.preventDefault(); if (!owner || owner === ticket.assignedTo) return;
            await update(ticket,ticket.status,"Assigned to " + owner,{assignedTo:owner},true);
          }}>
            <label>Assigned agent<select aria-label="Assigned agent" value={owner} onChange={e=>setOwner(e.target.value)}><option value="">Unassigned</option>{db.agents.map(a=><option value={a.name} key={a.id}>{a.name}</option>)}</select></label>
            <button className="oc-soft" disabled={pending || !owner || owner === ticket.assignedTo}>Assign agent</button>
          </form> : <p className="oc-muted">{ticket.assignedTo || "Unassigned"}</p>}
        </section>
        <section className="oc-card">
          <h2>Case actions</h2>
          {!!ticket.refund && <p className="oc-refunded"><Check size={15}/>{currency.format(ticket.refund)} {ticket.adjusted ? "credited to settlement" : "refund approved"}</p>}
          {!open ? <p className="oc-muted">This case is {ticket.status.toLowerCase()}. Its conversation and settlement evidence are available to review.</p> : task ? <form className="oc-actionform" onSubmit={submitTask}>
            {task.type === "refund" ? <><label>Refund amount<input autoFocus type="number" required step="0.01" min="0.01" max={ticket.amount} value={amount} onChange={e=>setAmount(e.target.value)}/></label><p>The approved amount will be applied to {settlement?.id} when the ticket is resolved.</p></> :
              task.type === "resolve" ? <><label>Reason<input autoFocus required maxLength={180} value={reason} onChange={e=>setReason(e.target.value)}/></label><label>Resolution note<textarea required rows={3} value={detail} maxLength={1200} onChange={e=>setDetail(e.target.value)}/></label></> :
              <label>Information needed<textarea autoFocus required rows={3} maxLength={1200} value={detail} onChange={e=>setDetail(e.target.value)}/></label>}
            {formChanged && <p role="alert">This case changed. Cancel and review it before continuing.</p>}
            <div className="oc-actions"><button type="submit" className="oc-primary" disabled={pending || formChanged || (task.type === "resolve" && (!reason.trim() || !detail.trim())) || (task.type === "request" && !detail.trim())}>{task.type === "resolve" ? "Confirm resolution" : task.type === "refund" ? "Confirm refund" : "Send request"}</button><button type="button" className="oc-soft" disabled={pending} onClick={()=>{setTask(null);setError("");}}>Cancel</button></div>
          </form> : <div className="oc-actionlist">
            <button className="oc-primary" disabled={pending} onClick={()=>ask("resolve")}><Check size={15}/>Resolve ticket</button>
            {refundEligible && <button className="oc-soft" disabled={pending} onClick={()=>ask("refund")}>Approve refund</button>}
            <button className="oc-soft" disabled={pending} onClick={()=>ask("request")}>Request more info</button>
            <button className="oc-soft" disabled={pending || high} onClick={()=>update(ticket,"Checking","Escalated to high priority",{priority:"High"},true)}><Flag size={14}/>Escalate</button>
          </div>}
        </section>
      </div>
    </div>
  </div>;
}
