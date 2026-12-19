import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, CheckCheck, X } from "lucide-react";

type Ticket = { id: string; merchant: string; reason: string; createdAt: number };
type Entry = { ticket: Ticket; read: boolean };
type Props = {
  inbox: { tickets: Ticket[] } | null;
  path: string;
  openTicket: (id: string) => void;
};
const baselineKey = "saathi-ops-alerts-baseline-v1";
const readPrefix = "saathi-ops-alert-read-v1:";
const displayTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

// A first visit starts with a quiet inbox. Subsequent visits can compare the
// shared ledger to that baseline even if the operator was away for a while.
function loadBaseline(tickets: Ticket[]) {
  const current = tickets.map(ticket => ticket.id);
  try {
    const saved = JSON.parse(localStorage.getItem(baselineKey) || "null");
    if (Array.isArray(saved) && saved.every(id => typeof id === "string")) return new Set<string>(saved);
  } catch { /* A missing or unreadable baseline can be re-established. */ }
  try { localStorage.setItem(baselineKey, JSON.stringify(current)); }
  catch { /* The current session can still receive alerts. */ }
  return new Set(current);
}

export default function OpsTicketAlerts({ inbox, path, openTicket }: Props) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [arrival, setArrival] = useState<{ ticket: Ticket; count: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const baseline = useRef<Set<string> | null>(null);
  const previous = useRef<Set<string> | null>(null);
  const read = useRef(new Set<string>());
  const control = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!inbox) return;
    const tickets = inbox.tickets;
    if (!baseline.current) baseline.current = loadBaseline(tickets);
    const eligible = tickets.filter(ticket => !baseline.current!.has(ticket.id))
      .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
    const next = eligible.map(ticket => {
      try { if (localStorage.getItem(readPrefix + ticket.id)) read.current.add(ticket.id); }
      catch { /* Retain this tab's read state when storage is unavailable. */ }
      return { ticket, read: read.current.has(ticket.id) };
    });
    if (previous.current) {
      const fresh = next.filter(entry => !entry.read && !previous.current!.has(entry.ticket.id));
      if (fresh.length) {
        setArrival({ ticket: fresh[0].ticket, count: fresh.length });
        setAnnouncement(fresh.length === 1 ? "New merchant ticket from " + fresh[0].ticket.merchant :
          fresh.length + " new merchant tickets");
      }
    }
    previous.current = new Set(tickets.map(ticket => ticket.id));
    setEntries(next);
  }, [inbox]);

  useEffect(() => {
    const syncRead = (event: StorageEvent) => {
      if (!event.key?.startsWith(readPrefix) || !event.newValue) return;
      const id = event.key.slice(readPrefix.length);
      read.current.add(id);
      setEntries(rows => rows.map(row => row.ticket.id === id ? { ...row, read: true } : row));
      setArrival(notice => notice?.ticket.id === id ? null : notice);
    };
    window.addEventListener("storage", syncRead);
    return () => window.removeEventListener("storage", syncRead);
  }, []);

  function markRead(ids: string[]) {
    for (const id of ids) {
      read.current.add(id);
      // One key per case preserves simultaneous reads in different tabs.
      try { localStorage.setItem(readPrefix + id, "1"); } catch { /* Stored in memory. */ }
    }
    setEntries(rows => rows.map(row => read.current.has(row.ticket.id) ? { ...row, read: true } : row));
    setArrival(null);
  }

  useEffect(() => {
    const id = path.split("/").pop();
    if (id && entries.some(row => !row.read && row.ticket.id === id)) markRead([id]);
  }, [entries, path]);

  useEffect(() => { setOpen(false); setArrival(null); }, [path]);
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

  function view(id: string) { markRead([id]); setOpen(false); openTicket(id); }
  const unread = entries.filter(row => !row.read);
  return <div className="ops-alerts" ref={wrapper}>
    <button ref={control} className="ops-alert-toggle" aria-label="Ticket alerts" title="Ticket alerts"
      aria-expanded={open} aria-controls={open ? "ops-ticket-alerts" : undefined}
      aria-describedby="ops-alert-count" onClick={() => { setOpen(!open); setArrival(null); }}>
      <Bell size={18} aria-hidden="true"/>
      {unread.length > 0 && <b aria-hidden="true">{unread.length > 99 ? "99+" : unread.length}</b>}
    </button>
    <span id="ops-alert-count" className="ops-alert-sr">{unread.length} unread</span>
    <span className="ops-alert-sr" role="status" aria-live="polite">{announcement}</span>
    {open && <section className="ops-alert-panel" id="ops-ticket-alerts" aria-label="Ticket alerts">
      <div className="ops-alert-head"><div><h2>Ticket alerts</h2><small>{unread.length} unread</small></div>
        {!!unread.length && <button className="op-textlink" onClick={() => markRead(unread.map(row => row.ticket.id))}>
          <CheckCheck size={15}/>Mark all read</button>}</div>
      {entries.length ? <ul>{entries.map(({ ticket, read }) => <li key={ticket.id}>
        <button className={"ops-alert-row" + (read ? "" : " unread")} onClick={() => view(ticket.id)}>
          <span className="ops-alert-dot" aria-hidden="true"/><span className="ops-alert-detail">
            <strong>{ticket.merchant}</strong><span>{ticket.reason}</span>
            <small>{ticket.id} · {displayTime.format(ticket.createdAt)} IST</small>
            {!read && <span className="ops-alert-sr">Unread</span>}
          </span><ArrowUpRight size={14} aria-hidden="true"/>
        </button></li>)}</ul>
      : <p>{inbox ? "No new merchant tickets" : "Waiting for the shared ticket feed…"}</p>}
    </section>}
    {!open && arrival && <div className="ops-alert-toast">
      <Bell size={19} aria-hidden="true"/><div>
        <strong>{arrival.count === 1 ? "New merchant ticket" : arrival.count + " new merchant tickets"}</strong>
        {arrival.count === 1 && <small>{arrival.ticket.merchant} · {arrival.ticket.reason}</small>}
        <button className="op-textlink" onClick={() => {
          if (arrival.count === 1) view(arrival.ticket.id);
          else { setOpen(true); setArrival(null); control.current?.focus(); }
        }}>{arrival.count === 1 ? "Open ticket" : "View alerts"} <ArrowUpRight size={14}/></button>
      </div><button className="ops-alert-dismiss" aria-label="Dismiss ticket notification" onClick={() => setArrival(null)}><X size={15}/></button>
    </div>}
  </div>;
}
