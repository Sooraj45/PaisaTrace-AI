import React, { useState } from "react";
import { ArrowUpRight, Inbox } from "lucide-react";
import { handoffDueAt, useHandoffClock } from "./useHandoffDeadlines";
import "./OpsInbox.css";

import { supportFilters as filters, supportGroups, supportOpen as isOpen, supportPending as isPending, type SupportFilter as Filter, type SupportTicket as Ticket } from "./supportDashboard";

export default function OpsMyTickets({agent,tickets,loading,openTicket,filter="Open",onFilter}:{
  agent: string; tickets: Ticket[]; loading: boolean; openTicket: (id:string)=>void;
  filter?: Filter; onFilter: (filter:Filter)=>void;
}) {
  const [limit,setLimit] = useState(20);
  const midnight = (Math.floor((Date.now()+19_800_000)/86_400_000)+1)*86_400_000-19_800_000;
  const watched = tickets.filter(ticket=>ticket.assignedTo===agent || ticket.handoff?.fromAgent===agent);
  const now = useHandoffClock([midnight,...watched.flatMap(ticket=>[ticket.slaDueAt||0,handoffDueAt(ticket)])]);
  const groups = supportGroups(tickets,agent,now);
  const active = groups.Open;
  const followUp = groups["Needs follow-up"];
  const outgoing = filter === "Needs follow-up";
  const rows = groups[filter].sort((a,b) => Number(isPending(b)) - Number(isPending(a)) ||
    (outgoing ? handoffDueAt(a) - handoffDueAt(b) : filter.startsWith("Completed") ? 0 : (a.slaDueAt || Infinity) - (b.slaDueAt || Infinity)) ||
    b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
  return <section className="op-panel ops-mine" aria-label={"My tickets for "+agent}>
    <div className="ops-mine-head"><div className="ops-mine-avatar"><Inbox size={20}/></div>
      <div><h2>{outgoing ? "Handoffs sent by "+agent : "Assigned to "+agent}</h2><p>{outgoing
        ? followUp.length+" overdue for acceptance"
        : active.length+" open · "+groups["Awaiting acceptance"].length+" awaiting acceptance"}</p></div>
    </div>
    <div className="ops-mine-filters" role="group" aria-label="Filter my tickets">
      {filters.map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>{onFilter(f);setLimit(20);}}>{f}{f==="Needs follow-up" && followUp.length>0 && <b className="ops-follow-up-count" aria-hidden="true">{followUp.length}</b>}</button>)}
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
      filter === "Received" ? "No newly received tickets for "+agent+"." :
      filter === "Overdue" ? "No overdue tickets assigned to "+agent+"." :
      filter === "Completed today" ? "No tickets completed today for "+agent+"." :
      filter === "Completed" ? "No completed tickets for "+agent+"." : "No open tickets assigned to "+agent+"."}</p>}
    {rows.length>limit && <button className="op-textlink ops-mine-more" onClick={()=>setLimit(limit+20)}>Show more tickets</button>}
  </section>;
}
