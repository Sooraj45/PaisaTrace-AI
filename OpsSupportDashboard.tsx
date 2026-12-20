import React from "react";
import { ArrowRight, ArrowUpRight, CheckCheck, Clock3, Headphones, Inbox, MessageSquare, Repeat2, Sparkles, Store } from "lucide-react";
import { buildSupportDashboard, supportPending, type SupportFilter, type SupportMessage, type SupportTicket } from "./supportDashboard";
import { handoffDueAt, useHandoffClock } from "./useHandoffDeadlines";
import "./OpsSupportDashboard.css";

type Props = {
  agent: string; tickets: SupportTicket[]; messages: SupportMessage[]; loading?: boolean;
  openTickets: (filter: SupportFilter) => void; openTicket: (id: string) => void; openAssistant: () => void;
};
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
const at = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
function deadline(ticket: SupportTicket, now: number) {
  if (ticket.slaDueAt && ticket.slaDueAt <= now) return "Overdue";
  if (supportPending(ticket)) return "Awaiting acceptance";
  if (!ticket.slaDueAt) return "No response deadline";
  const left = ticket.slaDueAt - now;
  if (left <= 0) return "Overdue";
  if (left < 3_600_000) return "Due in " + Math.max(1, Math.ceil(left / 60_000)) + " min";
  return "Due in " + Math.ceil(left / 3_600_000) + "h";
}

export default function OpsSupportDashboard({ agent, tickets, messages, loading, openTickets, openTicket, openAssistant }: Props) {
  const midnight = (Math.floor((Date.now() + 19_800_000) / 86_400_000) + 1) * 86_400_000 - 19_800_000;
  const now = useHandoffClock([midnight, ...tickets.flatMap(ticket => [ticket.slaDueAt || 0, handoffDueAt(ticket)])]);
  const { groups, attention, week, activity } = buildSupportDashboard(tickets, messages, agent, now);
  const metrics = [
    { label: "Open tickets", view: "Open", icon: Inbox, hint: "Assigned to you", tone: "blue" },
    { label: "Overdue", view: "Overdue", icon: Clock3, hint: "Past the response deadline", tone: "amber" },
    { label: "Awaiting acceptance", view: "Awaiting acceptance", icon: Repeat2, hint: "Incoming handoffs", tone: "cyan" },
    { label: "Completed today", view: "Completed today", icon: CheckCheck, hint: "Resolved or closed · IST", tone: "green" },
  ] as const;
  const max = Math.max(1, ...week.map(day => day.count));
  const raised = week.reduce((total, day) => total + day.count, 0);
  return <div className="sd-root" aria-label={"Support dashboard for " + agent}>
    <div className="sd-welcome">
      <div className="sd-welcome-icon"><Headphones size={27} aria-hidden="true" /></div>
      <div><span className="sd-eyebrow">YOUR SUPPORT WORKSPACE</span><h2>Ready to help, {agent}?</h2>
        <p>{loading ? "Checking for live merchant tickets…" : groups.Overdue.length
          ? groups.Overdue.length + " overdue " + (groups.Overdue.length === 1 ? "case needs" : "cases need") + " your attention. Start with the oldest deadline."
          : groups.Open.length ? "Your queue is ready. Pick up a case and keep merchants informed."
          : "Your open queue is clear. New assignments will appear here."}</p></div>
      <button type="button" onClick={() => openTickets("Open")}>Open my tickets <ArrowRight size={16} /></button>
    </div>

    <div className="sd-metrics" aria-label="My ticket summary">
      {metrics.map(({ label, view, icon: Icon, hint, tone }) => <button className={"sd-metric sd-" + tone} key={view}
        type="button" onClick={() => openTickets(view)} aria-label={label + ", " + groups[view].length + ". Open matching tickets"}>
        <span className="sd-metric-heading"><span className="sd-metric-icon"><Icon size={18} /></span>{label}<ArrowUpRight className="sd-metric-arrow" size={16} /></span>
        <strong>{groups[view].length}</strong><small>{hint}</small>
      </button>)}
    </div>

    <div className="sd-main-grid">
      <section className="sd-panel sd-next">
        <div className="sd-panel-head"><div><h2>Your next cases</h2><p>Overdue cases first, then handoffs and high-priority work.</p></div>
          <button className="sd-text-button" type="button" onClick={() => openTickets("Open")}>View all <ArrowRight size={15} /></button></div>
        {attention.length ? <ul className="sd-case-list">{attention.slice(0, 5).map(ticket => {
          const overdue = !!ticket.slaDueAt && ticket.slaDueAt <= now;
          return <li key={ticket.id}><button type="button" className="sd-case" onClick={() => openTicket(ticket.id)} aria-label={"Open ticket " + ticket.id}>
            <span className="sd-store"><Store size={18} /></span><span className="sd-case-copy"><strong>{ticket.merchant}</strong>
              <span>{ticket.reason}</span><small>{ticket.id}{ticket.city ? " · " + ticket.city : ""}</small></span>
            <span className="sd-case-meta"><span className={"sd-status " + (overdue ? "sd-late" : supportPending(ticket) ? "sd-waiting" : "")}>{deadline(ticket, now)}</span>
              <small>{supportPending(ticket) ? "Awaiting acceptance" : ticket.status}{ticket.priority === "High" ? " · High priority" : ""}</small></span><ArrowUpRight size={16} />
          </button></li>;
        })}</ul> : <div className="sd-empty"><CheckCheck size={28} /><h3>{loading ? "Checking your assignments" : "You’re all caught up"}</h3><p>{loading ? "Saved cases remain available while live tickets load." : "New tickets assigned to you will appear here."}</p></div>}
      </section>

      <div className="sd-side">
        <section className="sd-panel sd-handoffs"><div className="sd-panel-head"><div><span className="sd-kicker">KEEP CASES MOVING</span><h2>Handoff desk</h2></div><Repeat2 size={21} /></div>
          <button type="button" className="sd-handoff-action" onClick={() => openTickets("Awaiting acceptance")}><span className="sd-action-icon"><Inbox size={18} /></span><span><strong>Accept incoming handoffs</strong><small>Review the case before taking ownership</small></span><b>{groups["Awaiting acceptance"].length}</b><ArrowRight size={15} /></button>
          <button type="button" className="sd-handoff-action" onClick={() => openTickets("Needs follow-up")}><span className="sd-action-icon sd-amber"><Clock3 size={18} /></span><span><strong>Follow up on sent handoffs</strong><small>Acceptance deadlines that have passed</small></span><b>{groups["Needs follow-up"].length}</b><ArrowRight size={15} /></button>
        </section>
        <section className="sd-assistant"><span className="sd-assistant-icon"><Sparkles size={23} /></span><div><h2>A little help from Saathi</h2><p>Ask which of your cases need attention or check a handoff.</p></div><button type="button" onClick={openAssistant}>Ask Saathi <ArrowUpRight size={15} /></button></section>
      </div>
    </div>

    <div className="sd-bottom-grid">
      <section className="sd-panel sd-chart"><div className="sd-panel-head"><div><h2>Raised in the last 7 days</h2><p>Cases currently assigned to you, by date raised · IST.</p></div><span className="sd-period">{raised} {raised === 1 ? "case" : "cases"}</span></div>
        <div className="sd-bars" role="img" aria-label={week.map(day => date.format(day.start) + ", " + day.count + " cases").join("; ")}>
          {week.map((day, index) => <div className={"sd-day" + (index === 6 ? " sd-today" : "")} key={day.start} aria-hidden="true"><span className="sd-bar-count">{day.count}</span><div className="sd-bar-track"><i style={{ height: (day.count / max * 100) + "%" }} /></div><span>{weekday.format(day.start)}</span><small>{date.format(day.start)}</small></div>)}
        </div>
        {!raised && <p className="sd-chart-empty">No assigned cases were raised during this period.</p>}
      </section>

      <section className="sd-panel sd-activity"><div className="sd-panel-head"><div><h2>Recent case activity</h2><p>Latest messages on your assigned cases.</p></div><MessageSquare size={19} /></div>
        {activity.length ? <ul>{activity.map(message => <li key={message.id}><button type="button" onClick={() => openTicket(message.ticketId)} aria-label={"Read activity on " + message.ticketId}>
          <i className={message.sender === "merchant" ? "sd-merchant-dot" : ""} /><span><strong>{message.ticket.merchant}</strong><span className="sd-activity-text">{message.text}</span><small>{message.internal ? "Team note" : message.sender === "merchant" ? "Merchant message" : message.sender === "system" ? "Ticket update" : "Support reply"} · {at.format(message.createdAt)} IST</small></span><ArrowUpRight size={14} /></button></li>)}</ul>
          : <div className="sd-activity-empty"><MessageSquare size={23} /><p>{loading ? "Loading recent ticket messages…" : "Replies and updates on your cases will appear here."}</p></div>}
      </section>
    </div>
    <p className="sd-footnote">Showing your assigned work. Pending handoffs you sent appear in the handoff desk.</p>
  </div>;
}
