import React, { useState } from "react";
import { ArrowUpRight, Inbox } from "lucide-react";
import { handoffDueAt, useHandoffClock } from "./useHandoffDeadlines";
import "./OpsInbox.css";

type Ticket = {
  id: string; assignedTo?: string; merchant: string; reason: string; status: string;
  priority?: string; updatedAt: number; slaDueAt?: number;
  demoSla?: boolean;
  handoff?: { state: string; fromAgent: string; toAgent: string; backupAgent?:string; returnTo?:string; returnedFrom?:string; supervisorReview?:boolean; createdAt:number; acceptDueAt?:number };
};
const filters = ["Open", "Awaiting acceptance", "Needs follow-up", "Completed"] as const;
type Filter = typeof filters[number];
const isOpen = (ticket:Ticket) => ticket.status === "Received" || ticket.status === "Checking";
const isPending = (ticket:Ticket) => isOpen(ticket) && ticket.handoff?.state === "pending";

export default function OpsMyTickets({agent,tickets,loading,openTicket}:{
  agent: string; tickets: Ticket[]; loading: boolean; openTicket: (id:string)=>void;
}) {
  const [filter,setFilter] = useState<Filter>("Open");
  const [limit,setLimit] = useState(20);
  const mine = tickets.filter(ticket => ticket.assignedTo === agent);
  const active = mine.filter(isOpen);
  const sent = tickets.filter(t => isPending(t) && t.handoff?.fromAgent === agent && !t.handoff.backupAgent && !t.handoff.returnTo && !t.handoff.returnedFrom && !t.handoff.supervisorReview && t.assignedTo === t.handoff.toAgent);
  const now = useHandoffClock(sent.map(handoffDueAt));
  const followUp = sent.filter(t => {const due = handoffDueAt(t); return due > 0 && due <= now;});
  const groups = {Open: active, "Awaiting acceptance": active.filter(isPending), "Needs follow-up":followUp, Completed: mine.filter(t => !isOpen(t))};
  const outgoing = filter === "Needs follow-up";
  const rows = groups[filter].sort((a,b) => Number(isPending(b)) - Number(isPending(a)) ||
    (outgoing ? handoffDueAt(a) - handoffDueAt(b) : filter === "Completed" ? 0 : (a.slaDueAt || Infinity) - (b.slaDueAt || Infinity)) ||
    b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
  return <section className="op-panel ops-mine" aria-label={"My tickets for "+agent}>
    <div className="ops-mine-head"><div className="ops-mine-avatar"><Inbox size={20}/></div>
      <div><h2>{outgoing ? "Handoffs sent by "+agent : "Assigned to "+agent}</h2><p>{outgoing
        ? followUp.length+" overdue for acceptance"
        : active.length+" open · "+groups["Awaiting acceptance"].length+" awaiting acceptance"}</p></div>
    </div>
    <div className="ops-mine-filters" role="group" aria-label="Filter my tickets">
      {filters.map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setLimit(20);}}>{f}{f==="Needs follow-up" && followUp.length>0 && <b className="ops-follow-up-count" aria-hidden="true">{followUp.length}</b>}</button>)}
    </div>
    {rows.length ? <ul>{rows.slice(0,limit).map(ticket=>{
      const handoff = ticket.handoff;
      return <li key={ticket.id}><button className="ops-mine-row" type="button" aria-label={"Open ticket "+ticket.id}
        onClick={()=>openTicket(ticket.id)}>
        <span className="ops-mine-name"><strong>{ticket.merchant}</strong><span>{ticket.reason}</span>
          <small>{ticket.id}{handoff ? (handoff.returnedFrom ? " · Returned from "+handoff.returnedFrom : outgoing ? " · Sent to "+handoff.toAgent : " · From "+handoff.fromAgent) : ""}</small></span>
        <span className="ops-mine-meta"><span className={isPending(ticket) ? "pending" : ""}>{handoff?.supervisorReview ? "Needs assignment" : handoff?.returnedFrom && isPending(ticket) ? "Your decision" : outgoing ? "Acceptance overdue" : isPending(ticket) ? "Awaiting acceptance" : ticket.status}</span>
          {ticket.priority==="High" && isOpen(ticket) && <small>High priority</small>}</span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button></li>;
    })}</ul> : <p className="ops-mine-empty" role="status"><Inbox size={22} aria-hidden="true"/>{loading ? "Loading shared tickets…" :
      outgoing ? "No overdue outgoing handoffs." : filter === "Awaiting acceptance" ? "No handoffs waiting for "+agent+"." :
      filter === "Completed" ? "No completed tickets for "+agent+"." : "No open tickets assigned to "+agent+"."}</p>}
    {rows.length>limit && <button className="op-textlink ops-mine-more" onClick={()=>setLimit(limit+20)}>Show more tickets</button>}
  </section>;
}
