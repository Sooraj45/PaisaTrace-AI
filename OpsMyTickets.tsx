import React, { useState } from "react";
import { ArrowUpRight, Inbox } from "lucide-react";

type Ticket = {
  id: string; assignedTo?: string; merchant: string; reason: string; status: string;
  priority?: string; updatedAt: number; slaDueAt?: number;
  handoff?: { state: string; fromAgent: string; toAgent: string };
};
const filters = ["Open", "Awaiting acceptance", "Completed"] as const;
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
  const groups = {Open: active, "Awaiting acceptance": active.filter(isPending), Completed: mine.filter(t => !isOpen(t))};
  const rows = groups[filter].sort((a,b) => Number(isPending(b)) - Number(isPending(a)) ||
    (filter === "Completed" ? 0 : (a.slaDueAt || Infinity) - (b.slaDueAt || Infinity)) ||
    b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
  return <section className="op-panel ops-mine" aria-label={"My tickets for "+agent}>
    <div className="ops-mine-head"><div className="ops-mine-avatar"><Inbox size={20}/></div>
      <div><h2>Assigned to {agent}</h2><p>{active.length} open · {groups["Awaiting acceptance"].length} awaiting acceptance</p></div>
    </div>
    <div className="ops-mine-filters" role="group" aria-label="Filter my tickets">
      {filters.map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setLimit(20);}}>{f}</button>)}
    </div>
    {rows.length ? <ul>{rows.slice(0,limit).map(ticket=>{
      const handoff = ticket.handoff;
      return <li key={ticket.id}><button className="ops-mine-row" type="button" aria-label={"Open ticket "+ticket.id}
        onClick={()=>openTicket(ticket.id)}>
        <span className="ops-mine-name"><strong>{ticket.merchant}</strong><span>{ticket.reason}</span>
          <small>{ticket.id}{handoff ? " · From "+handoff.fromAgent : ""}</small></span>
        <span className="ops-mine-meta"><span className={isPending(ticket) ? "pending" : ""}>{isPending(ticket) ? "Awaiting acceptance" : ticket.status}</span>
          {ticket.priority==="High" && isOpen(ticket) && <small>High priority</small>}</span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button></li>;
    })}</ul> : <p className="ops-mine-empty" role="status">{loading ? "Loading shared tickets…" :
      filter === "Awaiting acceptance" ? "No handoffs waiting for "+agent+"." :
      filter === "Completed" ? "No completed tickets for "+agent+"." : "No open tickets assigned to "+agent+"."}</p>}
    {rows.length>limit && <button className="op-textlink ops-mine-more" onClick={()=>setLimit(limit+20)}>Show more tickets</button>}
  </section>;
}
