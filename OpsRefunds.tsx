import React, { useState } from "react";
import { ArrowUpRight, CheckCheck, ChevronLeft, ChevronRight, Clock3, Download, ReceiptIndianRupee, Search } from "lucide-react";
import "./OpsRefunds.css";

type Ticket = {
  id: string;
  merchant?: string;
  city?: string;
  settlementId?: string;
  status: string;
  refund?: number;
  adjusted?: number;
  updatedAt?: number;
};
type Props = { db: { tickets: Ticket[] }; openTicket: (id: string) => void; loading?: boolean };
const statuses = ["Awaiting credit", "Credited", "No credit posted", "Needs review"] as const;
type RefundStatus = typeof statuses[number];
type Row = {
  ticket: Ticket;
  approved: number;
  credited: number;
  status: RefundStatus;
  source: "Shared demo" | "Sample";
};

const formatMoney = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const money = (paise: number) => formatMoney.format(paise / 100);
const positivePaise = (amount?: number) =>
  typeof amount === "number" && Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;

function refundRows(tickets: Ticket[]): Row[] {
  const rows: Row[] = [];
  for (const ticket of tickets) {
    const approved = positivePaise(ticket.refund);
    const credited = positivePaise(ticket.adjusted);
    if (!approved && !credited) continue;
    const active = ticket.status === "Checking" || ticket.status === "Received";
    let status: RefundStatus = "Needs review";
    if (credited && approved === credited) status = "Credited";
    else if (!credited && active && ticket.settlementId) status = "Awaiting credit";
    else if (!credited && ["Closed", "Resolved", "Withdrawn"].includes(ticket.status)) status = "No credit posted";
    rows.push({ ticket, approved, credited, status, source: ticket.id.startsWith("TKT-L-") ? "Shared demo" : "Sample" });
  }
  return rows.sort((a, b) => (b.ticket.updatedAt || 0) - (a.ticket.updatedAt || 0) || a.ticket.id.localeCompare(b.ticket.id));
}

function csvCell(value: string) {
  // Quote CSV delimiters and keep user-entered spreadsheet formulas as text.
  const text = /^[\s\uFEFF]*[=+@\-＝＋－＠]/u.test(value) || /^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

function exportRefunds(rows: Row[]) {
  const header = ["Ticket ID", "Source", "Merchant", "City", "Settlement ID", "Ticket status", "Refund status", "Approved INR", "Credited INR", "Case updated (UTC)"];
  const records = rows.map(({ ticket, source, status, approved, credited }) => [
    ticket.id, source, ticket.merchant || "", ticket.city || "", ticket.settlementId || "", ticket.status, status,
    (approved / 100).toFixed(2), (credited / 100).toFixed(2), ticket.updatedAt ? new Date(ticket.updatedAt).toISOString() : "",
  ]);
  const csv = "\uFEFF" + [header, ...records].map(record => record.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "saathi-demo-refunds-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const tones: Record<RefundStatus, string> = {
  "Awaiting credit": "pending", "Credited": "posted", "No credit posted": "inactive", "Needs review": "review",
};
const pageSize = 12;

export default function OpsRefunds({ db, openTicket, loading = false }: Props) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(0);
  const rows = refundRows(db.tickets);
  const search = query.trim().toLocaleLowerCase("en-IN");
  const matches = rows.filter(row => (!status || row.status === status) && (!source || row.source === source) &&
    (!search || [row.ticket.id, row.ticket.merchant, row.ticket.settlementId, row.ticket.city]
      .some(value => value?.toLocaleLowerCase("en-IN").includes(search))));
  const pending = matches.reduce((sum, r) => sum + (r.status === "Awaiting credit" ? r.approved : 0), 0);
  const posted = matches.reduce((sum, r) => sum + r.credited, 0);
  const lastPage = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const current = Math.min(page, lastPage);
  const start = current * pageSize;
  const visible = matches.slice(start, start + pageSize);
  function clear() {
    setQuery(""); setSource(""); setStatus(""); setPage(0);
  }
  if (loading) return <div className="orf-loading" role="status">Loading refund register…</div>;
  return <div className="orf-root">
    <div className="orf-stats" aria-label="Totals for matching refunds">
      <div><span className="orf-icon neutral"><ReceiptIndianRupee size={20}/></span><dl><dt>Refund cases</dt><dd>{matches.length}</dd></dl></div>
      <div><span className="orf-icon pending"><Clock3 size={20}/></span><dl><dt>Awaiting credit</dt><dd>{money(pending)}</dd></dl></div>
      <div><span className="orf-icon posted"><CheckCheck size={20}/></span><dl><dt>Credited to settlements</dt><dd>{money(posted)}</dd></dl></div>
    </div>
    <section className="orf-panel" aria-label="Refund records">
      <div className="orf-toolbar">
        <label className="orf-search"><Search size={17}/><input type="search" aria-label="Search refunds" placeholder="Search merchant, ticket or settlement" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }}/></label>
        <label className="orf-filter">Refund status<select aria-label="Refund status" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }}>
          <option value="">All statuses</option>{statuses.map(s => <option key={s}>{s}</option>)}
        </select></label>
        <label className="orf-filter">Source<select aria-label="Refund source" value={source} onChange={e => { setSource(e.target.value); setPage(0); }}>
          <option value="">All sources</option><option>Shared demo</option><option>Sample</option>
        </select></label>
        <button type="button" className="op-secondary orf-export" disabled={!matches.length} onClick={() => exportRefunds(matches)}><Download size={15}/>Export CSV</button>
      </div>
      {visible.length ? <>
        <table className="orf-table" aria-label="Refunds">
          <thead><tr>{["Ticket", "Merchant", "Approved", "Credited", "Refund status"].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{visible.map(({ ticket, approved, credited, status: refundStatus, source: origin }) => <tr key={ticket.id}>
            <td className="orf-case"><button type="button" aria-label={"Open ticket " + ticket.id} onClick={() => openTicket(ticket.id)}>{ticket.id}<ArrowUpRight size={13}/></button><small>{origin} · {ticket.status}</small></td>
            <td className="orf-store">{ticket.merchant || "Unknown merchant"}<small>{ticket.settlementId ? "Settlement " + ticket.settlementId : "No linked settlement"}</small></td>
            <td className="orf-amount"><span>Approved</span>{money(approved)}</td>
            <td className="orf-amount"><span>Credited</span>{money(credited)}</td>
            <td className="orf-state"><span className={"orf-badge " + tones[refundStatus]}>{refundStatus}</span></td>
          </tr>)}</tbody>
        </table>
        <div className="orf-footer">
          <span aria-live="polite">{start + 1}–{start + visible.length} of {matches.length} {matches.length === 1 ? "refund" : "refunds"}</span>
          {lastPage > 0 && <div>
            <button type="button" aria-label="Previous refund page" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={17}/></button>
            <button type="button" aria-label="Next refund page" disabled={current === lastPage} onClick={() => setPage(current + 1)}><ChevronRight size={17}/></button>
          </div>}
        </div>
      </> : <div className="orf-empty">
        <ReceiptIndianRupee size={26}/>
        <h2>{rows.length ? "No matching refunds" : "No refunds recorded"}</h2>
        <p>{rows.length ? "Try a different search or clear your filters." : "Approving a refund on a settlement ticket adds it to this register."}</p>
        {(search || status || source) && <button type="button" className="op-secondary" onClick={clear}>Clear filters</button>}
      </div>}
    </section>
  </div>;
}
