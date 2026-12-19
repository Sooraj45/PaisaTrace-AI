export type RefundTicket = {
  id: string;
  merchant?: string;
  city?: string;
  settlementId?: string;
  status: string;
  refund?: number;
  adjusted?: number;
  updatedAt?: number;
};
export const refundStatuses = ["Awaiting credit", "Credited", "No credit posted", "Needs review"] as const;
export type RefundStatus = typeof refundStatuses[number];
export type RefundRow = {
  ticket: RefundTicket;
  approved: number;
  credited: number;
  status: RefundStatus;
  source: "Shared demo" | "Sample";
};

const positivePaise = (amount?: number) =>
  typeof amount === "number" && Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;

export function refundRows(tickets: readonly RefundTicket[]): RefundRow[] {
  const rows: RefundRow[] = [];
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
