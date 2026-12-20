import React, { useId, useState } from "react";
import {
  ArrowRight, CheckCheck, ChevronDown, ChevronRight, Clock3,
  Inbox, Repeat2, Store,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { pilotFigures, seedPilot } from "./pilot";
import { isPaymentFollowUp, type OpsQueueScope } from "./OpsQueue";
import "./OpsOverview.css";

type Ticket = {
  id: string;
  merchant: string;
  city?: string;
  reason?: string;
  category?: string;
  amount: number;
  status: string;
  priority?: string;
  createdAt: number;
  updatedAt: number;
  slaDueAt?: number;
};

type Props = {
  db: { tickets: Ticket[]; pilot?: ReturnType<typeof seedPilot> };
  openQueue: (scope?: OpsQueueScope) => void;
  openTicket: (id: string) => void;
  openPilot: () => void;
};

const rupees = new Intl.NumberFormat("en-IN", {
  currency: "INR", style: "currency", maximumFractionDigits: 2, minimumFractionDigits: 0,
});
const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const isOpen = (ticket: Ticket) => ticket.status === "Received" || ticket.status === "Checking";
const dayMs = 86_400_000;
const istOffset = 19_800_000;
const istDay = (time: number) => Math.floor((time + istOffset) / dayMs);

function getActivity(tickets: Ticket[], now: number, range: number) {
  const first = istDay(now) - range + 1;
  const period = tickets.filter(ticket => istDay(ticket.createdAt) >= first && ticket.createdAt <= now);
  const counts = new Map<number, { total: number; high: number }>();
  const reasons = new Map<string, number>();
  for (const ticket of period) {
    const key = istDay(ticket.createdAt);
    const count = counts.get(key) || { total: 0, high: 0 };
    count.total++;
    if (ticket.priority === "High") count.high++;
    counts.set(key, count);
    const reason = ticket.reason?.trim() || "Unspecified";
    reasons.set(reason, (reasons.get(reason) || 0) + 1);
  }
  const days = Array.from({ length: range }, (_, i) => {
    const day = first + i;
    const count = counts.get(day) || { total: 0, high: 0 };
    return { date: dayLabel.format(day * dayMs - istOffset), ...count };
  });
  const ranked = [...reasons].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = ranked.slice(0, 3);
  if (ranked.length > 3) top.push(["Other reasons", ranked.slice(3).reduce((n, x) => n + x[1], 0)]);
  return { days, reasons: top, count: period.length };
}

function deadline(due: number | undefined, now: number) {
  if (!due) return { text: "No deadline", tone: "muted" };
  const minutes = Math.ceil(Math.abs(due - now) / 60_000);
  const time = minutes < 60 ? minutes + "m" : Math.floor(minutes / 60) + "h";
  return due < now
    ? { text: time + " overdue", tone: "late" }
    : { text: "Due in " + time, tone: due - now <= 4 * 3_600_000 ? "soon" : "normal" };
}

export default function OpsOverview({ db, openQueue, openTicket, openPilot }: Props) {
  const [range, setRange] = useState(7);
  const gradient = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const now = Date.now();
  const active = db.tickets.filter(isOpen);
  const overdue = active.filter(ticket => ticket.slaDueAt && ticket.slaDueAt < now);
  const resolved = db.tickets.filter(ticket => ["Closed", "Resolved"].includes(ticket.status) &&
    istDay(ticket.updatedAt) === istDay(now));
  const durations = resolved.filter(ticket => Number.isFinite(ticket.createdAt) && ticket.updatedAt >= ticket.createdAt);
  const avgHours = durations.length ? durations.reduce((n, t) => n + t.updatedAt - t.createdAt, 0) / durations.length / 3_600_000 : 0;
  const { mature, returned } = pilotFigures(db.pilot || seedPilot());
  const returns = mature.filter(returned).length;
  const priority = active.filter(isPaymentFollowUp).sort((a, b) =>
    (a.slaDueAt || Infinity) - (b.slaDueAt || Infinity) || a.createdAt - b.createdAt
  ).slice(0, 4);
  const activity = getActivity(db.tickets, now, range);
  const metrics = [
    { title: "Open tickets", value: active.length, hint: active.filter(x => x.status === "Checking").length + " under review", Icon: Inbox, tone: "blue", click: () => openQueue("open") },
    { title: "Overdue tickets", value: overdue.length, hint: "Past the SLA deadline", Icon: Clock3, tone: "amber", click: () => openQueue("overdue") },
    { title: "Resolved today", value: resolved.length, hint: durations.length ? Math.round(avgHours) + "h average resolution" : "Resolved or closed", Icon: CheckCheck, tone: "mint", click: () => openQueue("resolved-today") },
    { title: "Week 4 returns", value: mature.length ? Math.round(100 * returns / mature.length) + "%" : "—", hint: mature.length ? returns + " of " + mature.length + " eligible participants" : "Awaiting eligible participants", Icon: Repeat2, tone: "indigo", click: openPilot },
  ];
  return (
    <div className="ov-root">
      <div className="ov-metrics" aria-label="Operations metrics">
        {metrics.map(({ title, value, hint, Icon, tone, click }) => (
          <button key={title} className="ov-metric" onClick={click}>
            <span className="ov-metric-top"><span className={"ov-icon ov-" + tone}><Icon size={18} strokeWidth={1.8}/></span>{title}<ChevronRight className="ov-metric-arrow" size={14}/></span>
            <strong>{value}</strong><span className="ov-metric-hint">{hint}</span>
          </button>
        ))}
      </div>
      <div className="ov-charts">
        <section className="ov-card ov-activity" aria-label="Ticket activity">
          <div className="ov-card-heading">
            <h2>Ticket activity</h2>
            <div className="ov-period">
              <select aria-label="Chart date range" value={range} onChange={e => setRange(Number(e.target.value))}>
                {[7, 14, 30].map(n => <option value={n} key={n}>Last {n} days</option>)}
              </select><ChevronDown aria-hidden="true" size={13}/>
            </div>
          </div>
          <div className="ov-legend"><span><i/>Tickets received</span><span><i/>High priority</span></div>
          <div className="ov-plot">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart accessibilityLayer data={activity.days} margin={{top: 10, right: 10, left: 0, bottom: 1}}>
                <defs>
                  <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#008aee" stopOpacity={0.19}/>
                    <stop offset="100%" stopColor="#008aee" stopOpacity={0.01}/>
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#e5edf4" strokeDasharray="3 5" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={9} minTickGap={17} tick={{fill:"#66788d", fontSize:10}} />
                <YAxis allowDecimals={false} width={22} axisLine={false} tickLine={false} tickMargin={6} tick={{fill:"#66788d", fontSize:10}} domain={[0, (max:number) => Math.max(max, 2)]} />
                <Tooltip cursor={{stroke:"#bacbd9", strokeDasharray:"3 4"}} contentStyle={{border:"1px solid #d9e4ec",borderRadius:10,fontSize:12}}/>
                <Area type="monotone" dataKey="total" name="Tickets received" fill={"url(#"+gradient+")"} stroke="#007ed6" strokeWidth={2.4} isAnimationActive={false}/>
                <Area type="monotone" dataKey="high" name="High priority" stroke="#0b968c" strokeDasharray="5 4" strokeWidth={2} fill="none" isAnimationActive={false}/>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="ov-card ov-reasons" aria-label="Reasons for tickets">
          <div className="ov-card-heading"><h2>Ticket reasons</h2><span className="ov-range-note">{range} days</span></div>
          <div className="ov-reason-total"><strong>{activity.count}</strong><span>tickets received</span></div>
          {activity.reasons.length ? <div className="ov-reason-list">
            {activity.reasons.map(([name, count], i) => <div className="ov-reason" key={name}>
              <div><span>{name}</span><b>{count}</b></div>
              <div className="ov-track" aria-hidden="true"><i className={"ov-fill-" + i} style={{width:(100*count/activity.count)+"%"}}/></div>
            </div>)}
          </div> : <p className="ov-empty">No tickets were received in this period.</p>}
        </section>
      </div>
      <section className="ov-card ov-triage" aria-labelledby="ov-triage-title">
        <div className="ov-card-heading"><div><h2 id="ov-triage-title">Payment follow-ups</h2><p>Open payment, settlement, refund and chargeback cases by response deadline</p></div>
          <button className="ov-link" onClick={() => openQueue("payment-follow-ups")}>View payment tickets <ArrowRight size={15}/></button>
        </div>
        {priority.length ? <div className="ov-table-clip"><table>
          <thead><tr><th>Merchant</th><th>Issue</th><th>Amount</th><th>Response deadline</th><th aria-label="Open ticket"/></tr></thead>
          <tbody>{priority.map(ticket => {
            const sla = deadline(ticket.slaDueAt, now);
            return <tr key={ticket.id}>
              <td><button className="ov-merchant" onClick={() => openTicket(ticket.id)} aria-label={"Open " + ticket.id + " for " + ticket.merchant}>
                <span className="ov-store"><Store size={17}/></span>
                <span><b>{ticket.merchant}</b><small>{ticket.id}</small></span>
              </button></td>
              <td>{ticket.reason || ticket.category || "Unspecified"}</td><td className="ov-amount">{rupees.format(ticket.amount || 0)}</td>
              <td><span className={"ov-deadline ov-" + sla.tone}><i/>{sla.text}</span></td>
              <td><button className="ov-open" aria-label={"View " + ticket.id} onClick={() => openTicket(ticket.id)}><ChevronRight size={16}/></button></td>
            </tr>;
          })}</tbody>
        </table></div> : <p className="ov-empty">There are no open payment cases.</p>}
      </section>
    </div>
  );
}
