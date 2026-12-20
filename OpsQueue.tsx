import React, { useEffect, useRef, useState } from "react";
import { ArrowDownUp, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock3, Inbox, ListFilter, Pencil, Search, Ticket, Trash2, UserRound, X } from "lucide-react";
import { isSharedTicket } from "./sharedTickets";
import "./OpsQueue.css";

export type OpsQueueScope = "all" | "live" | "open" | "overdue" | "resolved-today" | "payment-follow-ups";
type TicketRow = {
  id: string; merchant: string; merchantId: string; city: string;
  reason: string; category: string; priority: string; status: string;
  amount: number; createdAt: number; updatedAt: number; slaDueAt?: number; assignedTo?: string;
  handoff?: {state:"pending"|"accepted"};
};
type QueueDB = {
  tickets: TicketRow[];
  agents: { id: string; name: string }[];
};
type QueueProps = {
  db: QueueDB;
  write: (action: string, update: (current: QueueDB) => void, silent?: boolean) => Promise<unknown>;
  change: (ticket:TicketRow, status:string, text:string, patch:{assignedTo:string}, internal:boolean) => Promise<boolean>;
  scope: OpsQueueScope;
  initialAgent?: string;
  live?: boolean;
  onScope: (next: OpsQueueScope) => void;
  openTicket: (id: string) => void;
};
const scopeNames: Record<OpsQueueScope, string> = {
  all: "All tickets", live: "Live tickets", open: "Open", overdue: "Overdue", "resolved-today": "Resolved today", "payment-follow-ups": "Payment follow-ups",
};
const scopeIcons = {all: Ticket, live: ArrowDownUp, open: Inbox, overdue: Clock3, "resolved-today": CircleCheck, "payment-follow-ups": CircleAlert};
const filterLabels = { status: "Status", priority: "Priority", category: "Category", city: "City", assignedTo: "Agent" };
type Facet = keyof typeof filterLabels;
const facetValue = (ticket: TicketRow, key: Facet) => ticket[key] || (key === "assignedTo" ? "Unassigned" : "");
type Sort = "sla" | "recent" | "amount" | "merchant";
const sortNames: Record<Sort, string> = {
  sla: "SLA deadline", recent: "Newest first", amount: "Highest amount", merchant: "Merchant A–Z",
};
const pageSize = 8;
const amountFormat = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0,
});
const dayInIndia = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const isOpen = (ticket: TicketRow) => ticket.status === "Received" || ticket.status === "Checking";
export function isPaymentFollowUp(ticket: { status: string; category?: string; reason?: string }) {
  return (ticket.status === "Received" || ticket.status === "Checking") &&
    (ticket.reason === "Missing payment" || ["Settlement", "Refund", "Chargeback"].includes(ticket.category || ""));
}
const canAssign = (ticket: TicketRow) => isOpen(ticket) && !ticket.handoff;
const deadline = (ticket: TicketRow) => isOpen(ticket) && ticket.slaDueAt ? ticket.slaDueAt : Infinity;
function inScope(ticket: TicketRow, scope: OpsQueueScope, now: number, day: string) {
  if (scope === "live") return isSharedTicket(ticket.id);
  if (scope === "open") return isOpen(ticket);
  if (scope === "payment-follow-ups") return isPaymentFollowUp(ticket);
  if (scope === "overdue") return deadline(ticket) < now;
  if (scope === "resolved-today") {
    return (ticket.status === "Resolved" || ticket.status === "Closed") && !!ticket.updatedAt && dayInIndia.format(ticket.updatedAt) === day;
  }
  return true;
}
function orderBy(sort: Sort, a: TicketRow, b: TicketRow) {
  if (sort === "merchant") return a.merchant.localeCompare(b.merchant) || a.id.localeCompare(b.id);
  if (sort === "amount" && a.amount !== b.amount) return b.amount - a.amount;
  if (sort === "sla" && deadline(a) !== deadline(b)) return deadline(a) - deadline(b);
  return b.createdAt - a.createdAt || a.id.localeCompare(b.id);
}
function deadlineText(ticket: TicketRow, now: number) {
  if (!isOpen(ticket)) return "—";
  if (!ticket.slaDueAt) return "Unspecified";
  const delta = ticket.slaDueAt - now;
  const minutes = Math.ceil(Math.abs(delta) / 60000);
  const span = minutes >= 60 ? Math.floor(minutes / 60) + "h" : minutes + "m";
  return delta < 0 ? span + " overdue" : minutes ? "In " + span : "Due now";
}
const emptyFacets = { status: "", priority: "", category: "", city: "", assignedTo: "" };
type QueueCriteria = { scope: OpsQueueScope; query: string; facets: typeof emptyFacets; sort: Sort };
type SavedView = QueueCriteria & { id: string; name: string };
const viewsKey = "saathi-ops-queue-views-v1";
const maxViews = 12;
const maxName = 40;
const facetKeys = Object.keys(filterLabels) as Facet[];

function readViews(): SavedView[] {
  const raw = localStorage.getItem(viewsKey);
  if (!raw) return [];
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) throw Error("Saved views could not be read.");
  return entries.filter((v): v is SavedView =>
    v && typeof v.id === "string" && typeof v.name === "string" && typeof v.query === "string" &&
    Object.hasOwn(scopeNames, v.scope) && Object.hasOwn(sortNames, v.sort) && v.facets &&
    facetKeys.every(key => typeof v.facets[key] === "string"));
}

function SavedViews({ criteria, apply, close }: {
  criteria: QueueCriteria; apply: (view: QueueCriteria) => void; close: () => void;
}) {
  const [views, setViews] = useState<SavedView[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<SavedView | null>(null);
  const [removing, setRemoving] = useState<SavedView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const read = () => {
      try { setViews(readViews()); }
      catch { setError("Saved views could not be read from this browser."); }
    };
    const sync = (e: StorageEvent) => { if (e.key === viewsKey || e.key === null) read(); };
    read();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function resetEditor() {
    setEditing(null); setRemoving(null); setDraft(""); setError(""); setNotice("");
  }
  async function persist(action: "save" | "delete") {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    const update = () => {
      const current = readViews();
      const target = action === "delete" ? removing : editing;
      if (target && !current.some(v => v.id === target.id && v.name === target.name)) {
        setViews(current);
        throw Error("This view changed in another tab. Cancel and choose it again.");
      }
      const name = draft.trim();
      let next: SavedView[];
      if (action === "delete") {
        if (!target) return;
        next = current.filter(v => v.id !== target.id);
      } else {
        if (!name || name.length > maxName) throw Error("Enter a name of 1 to 40 characters.");
        if (current.some(v => v.id !== target?.id && v.name.toLowerCase() === name.toLowerCase())) {
          throw Error("A view already uses that name.");
        }
        if (target) next = current.map(v => v.id === target.id ? { ...v, name } : v);
        else {
          if (current.length >= maxViews) throw Error("You have 12 views. Delete one to save another.");
          next = [...current, { ...criteria, id: crypto.randomUUID(), name }];
        }
      }
      localStorage.setItem(viewsKey, JSON.stringify(next));
      setViews(next); resetEditor();
      setNotice(action === "delete" ? "View deleted." : target ? "View renamed." : "View saved.");
    };
    try {
      if (navigator.locks) await navigator.locks.request(viewsKey, update);
      else update();
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "Error" ? reason.message : "Could not save the change in this browser.");
    } finally { setBusy(false); }
  }
  return <section id="ops-saved-views" className="oq-views" aria-label="Manage saved views"
    onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
    <div className="oq-views-heading"><h2>Saved views</h2><small>On this browser · {views.length}/{maxViews}</small></div>
    {!!views.length && <ul>{views.map(v => <li key={v.id}>
      <button className="oq-apply" type="button" aria-label={"Apply " + v.name} onClick={() => apply(v)}>
        <Bookmark size={15}/><span><strong>{v.name}</strong><small>{[scopeNames[v.scope], v.query, ...facetKeys.map(k => v.facets[k]), sortNames[v.sort]].filter(Boolean).join(" · ")}</small></span>
      </button>
      <button className="oq-view-icon" type="button" aria-label={"Rename " + v.name} title={"Rename " + v.name}
        onClick={() => { resetEditor(); setEditing(v); setDraft(v.name); input.current?.focus(); }}>
        <Pencil size={15}/></button>
      <button className="oq-view-icon" type="button" aria-label={"Delete " + v.name} title={"Delete " + v.name}
        onClick={() => { resetEditor(); setRemoving(v); }}>
        <Trash2 size={15}/></button>
    </li>)}</ul>}
    {removing ? <div className="oq-view-editor" role="group" aria-label="Delete saved view">
      <b>Delete “{removing.name}”?</b><button type="button" className="oq-danger" disabled={busy} onClick={() => void persist("delete")}>Confirm delete</button>
      <button type="button" onClick={resetEditor}>Cancel</button>
    </div> : <form className="oq-view-editor" onSubmit={e => { e.preventDefault(); void persist("save"); }}>
      <input ref={input} type="text" aria-label="View name" placeholder="Name this view" value={draft} maxLength={maxName}
        onChange={e => { setDraft(e.target.value); setError(""); setNotice(""); }}/>
      <button type="submit" className="oq-save" disabled={busy}>{editing ? "Save name" : "Save current view"}</button>
      {editing && <button type="button" onClick={resetEditor}>Cancel</button>}
    </form>}
    {error && <p className="oq-view-error" role="alert">{error}</p>}
    {notice && <p className="oq-view-notice" role="status">{notice}</p>}
  </section>;
}

export default function OpsQueue({ db, write, change, openTicket, scope, onScope, initialAgent = "", live = false }: QueueProps) {
  const [query, setQuery] = useState("");
  const [facets, setFacets] = useState({ ...emptyFacets, assignedTo: initialAgent });
  const [expanded, setExpanded] = useState(false);
  const [viewsOpen, setViewsOpen] = useState(false);
  const viewsToggle = useRef<HTMLButtonElement>(null);
  const [sort, setSort] = useState<Sort>(scope === "live" ? "recent" : "sla");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Record<string, TicketRow>>({});
  const [agent, setAgent] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [issue, setIssue] = useState("");
  const [now, setNow] = useState(Date.now);
  const master = useRef<HTMLInputElement>(null);
  const day = dayInIndia.format(now);
  const search = query.trim().toLocaleLowerCase("en-IN");
  const activeFacets = facetKeys.filter((key) => facets[key]);
  const matching = db.tickets.filter((ticket) =>
    inScope(ticket, scope, now, day) &&
    activeFacets.every((key) => facetValue(ticket, key) === facets[key]) &&
    (!search || [ticket.id, ticket.merchant, ticket.merchantId, ticket.reason, ticket.category, ticket.assignedTo, ticket.city]
      .some(value => value?.toLocaleLowerCase("en-IN").includes(search))),
  ).sort((a, b) => orderBy(sort, a, b));
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  const shown = matching.slice(start, start + pageSize);
  const eligible = shown.filter(canAssign);
  const checked = eligible.filter((ticket) => selected[ticket.id]).length;
  const selection = matching.filter((ticket) => canAssign(ticket) && Object.hasOwn(selected, ticket.id));
  const hasFilters = !!(search || activeFacets.length || scope !== "all");
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, []);
  useEffect(() => {
    if (master.current) master.current.indeterminate = checked > 0 && checked < eligible.length;
  }, [checked, eligible.length]);
  useEffect(() => {
    setFacets(previous => ({ ...previous, assignedTo: initialAgent }));
    resetSelection();
  }, [initialAgent]);
  function resetSelection() {
    setPage(1);
    setSelected({});
    setAgent("");
    setIssue("");
  }
  function resetFilters() {
    setQuery("");
    setFacets(emptyFacets);
    onScope("all");
    resetSelection();
  }
  function closeViews() {
    setViewsOpen(false);
    viewsToggle.current?.focus();
  }
  function applyView(view: QueueCriteria) {
    setQuery(view.query); setFacets({ ...view.facets }); setSort(view.sort); onScope(view.scope);
    resetSelection(); closeViews();
  }
  function toggleRows(tickets: TicketRow[], mark: boolean) {
    setIssue("");
    setSelected(prev => {
      const next = { ...prev };
      for (const ticket of tickets) {
        if (mark) next[ticket.id] = prev[ticket.id] || { ...ticket };
        else delete next[ticket.id];
      }
      return next;
    });
  }
  async function assign() {
    if (!agent || !selection.length || assigning) return;
    const expected = selection.map(ticket => selected[ticket.id]);
    setAssigning(true);
    setIssue("");
    let assigned = 0;
    try {
      const local = expected.filter(ticket => !ticket.id.startsWith("TKT-L-"));
      for (const ticket of expected.filter(t => t.id.startsWith("TKT-L-") && t.assignedTo !== agent)) {
        const ok = await change(ticket,ticket.status,"Assigned to " + agent,{assignedTo:agent},true);
        if (!ok) throw Error("Queue changed or connection interrupted. Review the remaining tickets.");
        assigned++;
      }
      if (!local.length) return;
      const saved = await write("Assign tickets to " + agent, (current) => {
        if (!current.agents.some(a => a.name === agent)) throw Error("This agent is no longer available.");
        const latest = local.map(snapshot => {
          const ticket = current.tickets.find(t => t.id === snapshot.id);
          if (!ticket || !canAssign(ticket) || ticket.updatedAt !== snapshot.updatedAt ||
            ticket.status !== snapshot.status || ticket.assignedTo !== snapshot.assignedTo) {
            throw Error("A selected ticket changed. Review the queue and select it again.");
          }
          return ticket;
        });
        for (const ticket of latest) {
          if (ticket.assignedTo !== agent) {
            ticket.assignedTo = agent;
            ticket.updatedAt = Date.now();
          }
        }
      });
      if (saved === false) throw Error("Review the latest queue and select the remaining tickets again.");
    } catch (error) {
      setIssue((assigned ? assigned + " assigned. " : "") + (error instanceof Error ? error.message : "Assignment could not be saved."));
    } finally {
      setAssigning(false);
      setSelected({});
      setAgent("");
    }
  }
  return (
    <section className="opsQueue" aria-label="Ticket queue">
      <div className="oq-scope" role="group" aria-label="Ticket views">
        {(Object.keys(scopeNames) as OpsQueueScope[]).map(key => {
          if (key === "live" && !live) return null;
          const Icon = scopeIcons[key];
          return (
          <button key={key} type="button" aria-pressed={scope === key} onClick={() => {
            if (key === "live") { setSort("recent"); setQuery(""); setFacets(emptyFacets); }
            onScope(key); resetSelection();
          }}>
            <Icon size={16} aria-hidden="true"/>
            <span>{scopeNames[key]}</span>
            <strong>{db.tickets.filter(t => inScope(t, key, now, day)).length}</strong>
          </button>
          );
        })}
      </div>
      <div className="oq-toolbar">
        <div className="oq-search">
          <Search size={16} aria-hidden="true" />
          <input aria-label="Search tickets" type="search" placeholder="Search ticket, merchant or agent" value={query} onChange={e => { setQuery(e.target.value); resetSelection(); }} />
        </div>
        <button ref={viewsToggle} className="oq-filter-toggle oq-views-toggle" type="button" aria-expanded={viewsOpen} aria-controls="ops-saved-views"
          onClick={() => { setViewsOpen(v => !v); setExpanded(false); }}><Bookmark size={16}/> Saved views</button>
        <button className="oq-filter-toggle" type="button" aria-expanded={expanded} aria-controls="ops-queue-filters" onClick={() => { setExpanded(v => !v); setViewsOpen(false); }}>
          <ListFilter size={16} /> Filters {activeFacets.length > 0 && <b>{activeFacets.length}</b>}
        </button>
        <label className="oq-sort">
          <ArrowDownUp size={15} />
          <select aria-label="Sort tickets" value={sort} onChange={e => { setSort(e.target.value as Sort); setPage(1); }}>
            {(Object.keys(sortNames) as Sort[]).map(k => <option key={k} value={k}>{sortNames[k]}</option>)}
          </select>
          <ChevronDown size={13} />
        </label>
      </div>
      {viewsOpen && <SavedViews criteria={{query,facets,sort,scope}} apply={applyView} close={closeViews}/>}
      {expanded && <div className="oq-facets" id="ops-queue-filters">
        {facetKeys.map(key => {
          const values = Array.from(new Set([facets[key], ...db.tickets.map(t => facetValue(t, key)),
            ...(key === "assignedTo" ? ["Unassigned", ...db.agents.map(a => a.name)] : [])].filter(Boolean))).sort();
          return <label key={key}>{filterLabels[key]}
            <select aria-label={"Filter by " + filterLabels[key].toLowerCase()} value={facets[key]} onChange={e => { setFacets({ ...facets, [key]: e.target.value }); resetSelection(); }}>
              <option value="">All</option>
              {values.map(v => <option key={v}>{v}</option>)}
            </select>
          </label>;
        })}
      </div>}
      {(activeFacets.length > 0 || search) && <div className="oq-filter-summary">
        <span>{matching.length} matching {matching.length === 1 ? "ticket" : "tickets"}</span>
        {activeFacets.map(key => <button key={key} type="button" aria-label={"Remove " + filterLabels[key] + " filter"} onClick={() => { setFacets({...facets, [key]: ""}); resetSelection(); }}>
          {facets[key]} <X size={12} />
        </button>)}
        <button className="oq-clear" type="button" onClick={resetFilters}>Clear filters</button>
      </div>}
      {selection.length > 0 && <div className="oq-bulk">
        <strong>{selection.length} selected</strong>
        <select aria-label="Assign to agent" value={agent} onChange={e => setAgent(e.target.value)} disabled={assigning}>
          <option value="">Choose agent</option>
          {db.agents.map(a => <option value={a.name} key={a.id}>{a.name}</option>)}
        </select>
        <button type="button" className="oq-assign" disabled={!agent || assigning || selection.every(t => t.assignedTo === agent)} onClick={assign}><Check size={15} />Assign</button>
        <button type="button" className="oq-clear" disabled={assigning} onClick={() => { setSelected({}); setAgent(""); }}>Clear selection</button>
      </div>}
      {issue && <div className="oq-issue" role="alert">{issue}</div>}
      {shown.length ? <div className="oq-tablewrap">
        <table aria-label="Tickets">
          <thead><tr>
            <th className="oq-select"><label><input ref={master} aria-label="Select all open tickets on this page" type="checkbox" disabled={!eligible.length || assigning} checked={eligible.length > 0 && checked === eligible.length} onChange={e => toggleRows(eligible, e.target.checked)} /><span>Select open tickets on this page</span></label></th>
            {["Ticket", "Merchant", "Amount", "Status", "SLA", "Agent"].map(k => <th key={k} scope="col">{k}</th>)}
          </tr></thead>
          <tbody>{shown.map(ticket => {
            const overdue = deadline(ticket) < now;
            const statusColor = ({ Checking: "blue", Received: "purple", Resolved: "green" } as Record<string, string>)[ticket.status] || "gray";
            return <tr key={ticket.id} data-selected={Boolean(selected[ticket.id]) && canAssign(ticket)}>
              <td className="oq-select"><input type="checkbox" aria-label={"Select " + ticket.id} title={ticket.handoff ? "Manage this handoff in the case" : undefined} disabled={!canAssign(ticket) || assigning} checked={Boolean(selected[ticket.id]) && canAssign(ticket)} onChange={e => toggleRows([ticket], e.target.checked)} /></td>
              <td className="oq-ticket"><button type="button" onClick={() => openTicket(ticket.id)} aria-label={"Open ticket " + ticket.id}><span>{ticket.reason || ticket.category || "Merchant enquiry"}<small>{ticket.id}</small></span><ChevronRight size={14} aria-hidden="true"/></button></td>
              <td className="oq-merchant">{ticket.merchant || ticket.merchantId}<small>{ticket.city || "City unavailable"}</small></td>
              <td className="oq-amount">{amountFormat.format(ticket.amount)}</td>
              <td className="oq-state"><span className={"oq-badge oq-" + statusColor}>{ticket.status}</span>{ticket.priority === "High" && <small className="oq-high">High priority</small>}</td>
              <td className="oq-sla"><span className={overdue ? "oq-late" : ""}>{isOpen(ticket) && (overdue ? <CircleAlert size={13} /> : <Clock3 size={13} />)}{deadlineText(ticket, now)}</span></td>
              <td className="oq-agent"><span><UserRound size={13} />{ticket.assignedTo || "Unassigned"}</span></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="oq-empty">
        <Ticket size={26} />
        <h3>{db.tickets.length ? "No matching tickets" : "No tickets yet"}</h3>
        <p>{hasFilters ? "Try another view or clear your filters." : "Merchant support requests will appear here."}</p>
        {hasFilters && <button type="button" onClick={resetFilters}>Show all tickets</button>}
      </div>}
      {matching.length > 0 && <div className="oq-footer">
        <span aria-live="polite">{start + 1}–{start + shown.length} of {matching.length} tickets</span>
        <div>
          <button type="button" aria-label="Previous page" disabled={current <= 1} onClick={() => setPage(current - 1)}><ChevronLeft size={17} /></button>
          <span>{current} / {pages}</span>
          <button type="button" aria-label="Next page" disabled={current >= pages} onClick={() => setPage(current + 1)}><ChevronRight size={17} /></button>
        </div>
      </div>}
    </section>
  );
}
