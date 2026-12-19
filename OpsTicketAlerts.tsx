import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, CheckCheck, X } from "lucide-react";
import { handoffDueAt, useHandoffClock } from "./useHandoffDeadlines";

type Ticket = {
  id: string; merchant: string; reason: string; createdAt: number; assignedTo?: string; status: string;
  demoSla?:boolean;
  handoff?: { id:string; fromAgent:string; toAgent:string; backupAgent?:string; returnTo?:string; returnedFrom?:string; supervisorReview?:boolean; remindedAt?:number; state:string; createdAt:number; acceptDueAt?:number };
};
type Entry = { key: string; ticket: Ticket; read: boolean; at:number; title?:string; explicitRead?:boolean };
type CaseEvent = {id?:string; handoffId?:string; ticketId:string; kind?:string; internal?:boolean; createdAt:number; fromAgent?:string; toAgent?:string};
type Props = {
  agent:string;
  inbox: { tickets: Ticket[] } | null;
  tickets:Ticket[];
  messages:CaseEvent[];
  waiting:boolean;
  path: string;
  openTicket: (id: string) => void;
};
const displayTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

// A first visit starts with a quiet inbox. Subsequent visits can compare the
// shared ledger to that baseline even if the operator was away for a while.
function loadBaseline(tickets: Ticket[], agent:string) {
  const baselineKey = agent === "Neha" ? "saathi-ops-alerts-baseline-v1" : "saathi-ops-alerts-baseline-v1:"+agent;
  const current = tickets.map(ticket => ticket.id);
  try {
    const saved = JSON.parse(localStorage.getItem(baselineKey) || "null");
    if (Array.isArray(saved) && saved.every(id => typeof id === "string")) return new Set<string>(saved);
  } catch { /* A missing or unreadable baseline can be re-established. */ }
  try { localStorage.setItem(baselineKey, JSON.stringify(current)); }
  catch { /* The current session can still receive alerts. */ }
  return new Set(current);
}

export default function OpsTicketAlerts({ inbox, tickets, messages, waiting, agent, path, openTicket }: Props) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [arrival, setArrival] = useState<{ entry:Entry; count:number; title:string } | null>(null);
  const baseline = useRef<Set<string> | null>(null);
  const previous = useRef<Set<string> | null>(null);
  const read = useRef(new Set<string>());
  const control = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const readPrefix = agent === "Neha" ? "saathi-ops-alert-read-v1:" : "saathi-ops-agent-read-v2:"+agent+":";
  const now = useHandoffClock(tickets.filter(t=>t.handoff?.state==="pending" && !t.handoff.backupAgent && !t.handoff.returnTo && !t.handoff.returnedFrom && !t.handoff.supervisorReview && t.handoff.fromAgent===agent).map(handoffDueAt));

  useEffect(() => {
    if (waiting) return;
    if (inbox && !baseline.current) baseline.current = loadBaseline(inbox.tickets,agent);
    const next:Entry[] = [];
    function record(entry:Entry) {
      try { if (localStorage.getItem(readPrefix + entry.key)) read.current.add(entry.key); }
      catch { /* Retain this tab's read state when storage is unavailable. */ }
      next.push({...entry, read:entry.read || read.current.has(entry.key)});
    }
    for (const ticket of inbox?.tickets || []) {
      if (!baseline.current?.has(ticket.id)) record({key:ticket.id,ticket,read:false,at:ticket.createdAt});
    }
    for (const ticket of tickets) {
      const handoff = ticket.handoff;
      if (handoff && !handoff.supervisorReview && !handoff.returnedFrom && ticket.assignedTo === agent && handoff.toAgent === agent) {
        record({key:"handoff:"+handoff.id,ticket,at:handoff.createdAt,title:"Handoff from "+handoff.fromAgent,
          read:handoff.state !== "pending" || !["Received","Checking"].includes(ticket.status)});
      }
      if (handoff?.state === "pending" && !handoff.remindedAt && !handoff.backupAgent && !handoff.supervisorReview && !handoff.returnedFrom && !handoff.returnTo && handoff.fromAgent === agent && ticket.assignedTo === handoff.toAgent &&
          ["Received","Checking"].includes(ticket.status)) {
        const due = handoffDueAt(ticket);
        if (due > 0 && due <= now) record({key:"overdue:"+handoff.id,ticket,at:due,
          title:"Handoff overdue · "+handoff.toAgent,explicitRead:true,read:false});
      }
    }
    // The original sender can be offline until after the backup has resolved
    // the case. Build that notification from its durable, private event.
    const ticketsById = new Map(tickets.map(ticket=>[ticket.id,ticket]));
    for (const message of messages) {
      if (message.kind === "supervisor_assignment_overdue" && message.internal && message.fromAgent === agent && message.handoffId) {
        const ticket = ticketsById.get(message.ticketId);
        if (ticket) record({key:"overdue:"+message.handoffId,ticket,at:message.createdAt,title:"Handoff overdue · "+message.toAgent,explicitRead:true,read:false});
        continue;
      }
      if (message.kind === "supervisor_review" && message.internal && message.toAgent === agent && message.id) {
        const ticket = ticketsById.get(message.ticketId);
        if (ticket) record({key:"review:"+message.id,ticket,at:message.createdAt,title:"Supervisor assignment needed",explicitRead:true,read:false});
        continue;
      }
      if ((message.kind !== "handoff_backup_activated" && message.kind !== "handoff_returned") || !message.internal || message.fromAgent !== agent || !message.id) continue;
      const ticket = ticketsById.get(message.ticketId);
      if (ticket) record({key:"backup:"+message.id, ticket, at:message.createdAt,
        title:message.kind === "handoff_returned" ? "Ticket returned to you" : "Backup assigned · "+message.toAgent, explicitRead:true, read:false});
    }
    next.sort((a,b)=>b.at-a.at || a.key.localeCompare(b.key));
    const fresh = next.filter(entry => {
      if (entry.read || previous.current?.has(entry.key)) return false;
      if (!entry.title) return previous.current !== null;
      // A handoff can already be waiting on this agent's first visit.
      const announced = readPrefix+"shown:"+entry.key;
      try {
        if (sessionStorage.getItem(announced)) return false;
        sessionStorage.setItem(announced,"1");
      } catch { /* Event IDs still suppress repeats until the next visit. */ }
      return true;
    });
    if (fresh.length) {
      const entry = fresh[0];
      const title = fresh.length === 1 ? (entry.title || "New merchant ticket") :
        fresh.length + (fresh.some(row=>row.title) ? " new ticket alerts" : " new merchant tickets");
      setArrival({entry,count:fresh.length,title});
    } else {
      setArrival(current => current && next.some(e=>e.key===current.entry.key && !e.read) ? current : null);
    }
    previous.current = new Set(next.map(entry=>entry.key));
    setEntries(next);
  }, [inbox,tickets,messages,waiting,agent,readPrefix,now]);

  useEffect(() => {
    const syncRead = (event: StorageEvent) => {
      if (!event.key?.startsWith(readPrefix) || !event.newValue) return;
      const id = event.key.slice(readPrefix.length);
      read.current.add(id);
      setEntries(rows => rows.map(row => row.key === id ? { ...row, read: true } : row));
      setArrival(notice => notice?.entry.key === id ? null : notice);
    };
    window.addEventListener("storage", syncRead);
    return () => window.removeEventListener("storage", syncRead);
  }, [readPrefix]);

  function markRead(ids: string[]) {
    for (const id of ids) {
      read.current.add(id);
      // One key per case preserves simultaneous reads in different tabs.
      try { localStorage.setItem(readPrefix + id, "1"); } catch { /* Stored in memory. */ }
    }
    setEntries(rows => rows.map(row => read.current.has(row.key) ? { ...row, read: true } : row));
    setArrival(current => current && ids.includes(current.entry.key) ? null : current);
  }

  useEffect(() => {
    const id = path.split("/").pop();
    const viewed = entries.filter(row=>!row.read && !row.explicitRead && row.ticket.id===id);
    if (viewed.length) markRead(viewed.map(row=>row.key));
  }, [entries, path]);

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!arrival) return;
    const timer = window.setTimeout(() => setArrival(null), 12000);
    return () => window.clearTimeout(timer);
  }, [arrival]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); control.current?.focus(); }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function view(entry: Entry) { markRead([entry.key]); setOpen(false); openTicket(entry.ticket.id); }
  const unread = entries.filter(row => !row.read);
  return <div className="ops-alerts" ref={wrapper}>
    <button ref={control} className="ops-alert-toggle" aria-label="Ticket alerts" title="Ticket alerts"
      aria-expanded={open} aria-controls={open ? "ops-ticket-alerts" : undefined}
      aria-describedby="ops-alert-count" onClick={() => { setOpen(!open); setArrival(null); }}>
      <Bell size={18} aria-hidden="true"/>
      {unread.length > 0 && <b aria-hidden="true">{unread.length > 99 ? "99+" : unread.length}</b>}
    </button>
    <span id="ops-alert-count" className="ops-alert-sr">{unread.length} unread</span>
    <span className="ops-alert-sr" role="status" aria-live="polite">{arrival && (arrival.title +
      (arrival.count === 1 ? " · "+arrival.entry.ticket.merchant+" · "+arrival.entry.ticket.id : ""))}</span>
    {open && <section className="ops-alert-panel" id="ops-ticket-alerts" aria-label="Ticket alerts">
      <div className="ops-alert-head"><div><h2>Ticket alerts</h2><small>{unread.length} unread</small></div>
        {!!unread.length && <button className="op-textlink" onClick={() => markRead(unread.map(row => row.key))}>
          <CheckCheck size={15}/>Mark all read</button>}</div>
      {entries.length ? <ul>{entries.map(entry => <li key={entry.key}>
        <button className={"ops-alert-row" + (entry.read ? "" : " unread")} onClick={() => view(entry)}>
          <span className="ops-alert-dot" aria-hidden="true"/><span className="ops-alert-detail">
            <strong>{entry.title || entry.ticket.merchant}</strong>
            <span>{entry.title ? entry.ticket.merchant+" · " : ""}{entry.ticket.reason}</span>
            <small>{entry.ticket.id} · {displayTime.format(entry.at)} IST</small>
            {!entry.read && <span className="ops-alert-sr">Unread</span>}
          </span><ArrowUpRight size={14} aria-hidden="true"/>
        </button></li>)}</ul>
      : <p>{waiting ? "Waiting for the shared ticket feed…" : "No new merchant tickets"}</p>}
    </section>}
    {!open && arrival && <div className="ops-alert-toast">
      <Bell size={19} aria-hidden="true"/><div>
        <strong>{arrival.title}</strong>
        {arrival.count === 1 && <small>{arrival.entry.ticket.merchant} · {arrival.entry.ticket.reason}</small>}
        <button className="op-textlink" onClick={() => {
          if (arrival.count === 1) view(arrival.entry);
          else { setOpen(true); setArrival(null); control.current?.focus(); }
        }}>{arrival.count === 1 ? "Open ticket" : "View alerts"} <ArrowUpRight size={14}/></button>
      </div><button className="ops-alert-dismiss" aria-label="Dismiss ticket notification" onClick={() => setArrival(null)}><X size={15}/></button>
    </div>}
  </div>;
}
