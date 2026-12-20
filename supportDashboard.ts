import { handoffDueAt } from "./useHandoffDeadlines";

export type SupportTicket = {
  id: string; merchant: string; reason: string; status: string; assignedTo?: string;
  priority?: string; city?: string; createdAt?: number; updatedAt: number; slaDueAt?: number;
  demoSla?: boolean;
  handoff?: { state: string; fromAgent: string; toAgent: string; createdAt: number;
    acceptDueAt?: number; backupAgent?: string; returnTo?: string; returnedFrom?: string; supervisorReview?: boolean };
};
export type SupportMessage = { id: string; ticketId: string; createdAt: number; text: string; sender: string; internal?: boolean };
export const supportFilters = ["Open", "Received", "Overdue", "Awaiting acceptance", "Needs follow-up", "Completed today", "Completed"] as const;
export type SupportFilter = typeof supportFilters[number];
export const supportFilter = (value: string | null): SupportFilter =>
  supportFilters.includes(value as SupportFilter) ? value as SupportFilter : "Open";
export const supportOpen = (ticket: SupportTicket) => ["Received", "Checking"].includes(ticket.status);
export const supportPending = (ticket: SupportTicket) => supportOpen(ticket) && ticket.handoff?.state === "pending";
const completed = (ticket: SupportTicket) => ["Resolved", "Closed"].includes(ticket.status);
const dayMs = 86_400_000;
const offset = 19_800_000;
const dayKey = (stamp: number) => new Date(stamp + offset).toISOString().slice(0, 10);

export function supportGroups(tickets: SupportTicket[], agent: string, now: number) {
  const mine = tickets.filter(ticket => ticket.assignedTo === agent);
  const active = mine.filter(supportOpen);
  const sent = tickets.filter(ticket => supportPending(ticket) && ticket.handoff?.fromAgent === agent &&
    !ticket.handoff.backupAgent && !ticket.handoff.returnTo && !ticket.handoff.returnedFrom &&
    !ticket.handoff.supervisorReview && ticket.assignedTo === ticket.handoff.toAgent);
  return {
    Open: active,
    Received: active.filter(ticket=>ticket.status==="Received"),
    Overdue: active.filter(ticket => !!ticket.slaDueAt && ticket.slaDueAt <= now),
    "Awaiting acceptance": active.filter(supportPending),
    "Needs follow-up": sent.filter(ticket => { const due = handoffDueAt(ticket); return due > 0 && due <= now; }),
    "Completed today": mine.filter(ticket => completed(ticket) && dayKey(ticket.updatedAt) === dayKey(now)),
    Completed: mine.filter(ticket => !supportOpen(ticket)),
  };
}

export function buildSupportDashboard(tickets: SupportTicket[], messages: SupportMessage[], agent: string, now: number) {
  const groups = supportGroups(tickets, agent, now);
  const mine = tickets.filter(ticket => ticket.assignedTo === agent);
  const ids = new Map(mine.map(ticket => [ticket.id, ticket]));
  const attention = [...groups.Open].sort((a, b) =>
    Number(!!b.slaDueAt && b.slaDueAt <= now) - Number(!!a.slaDueAt && a.slaDueAt <= now) ||
    Number(supportPending(b)) - Number(supportPending(a)) ||
    Number(b.priority === "High") - Number(a.priority === "High") ||
    (a.slaDueAt || Infinity) - (b.slaDueAt || Infinity) || b.updatedAt - a.updatedAt);
  const day = Math.floor((now + offset) / dayMs) * dayMs - offset;
  const week = Array.from({ length: 7 }, (_, index) => {
    const start = day - (6 - index) * dayMs;
    return { start, count: mine.filter(ticket => ticket.createdAt != null &&
      ticket.createdAt >= start && ticket.createdAt < start + dayMs).length };
  });
  const activity = messages.filter(message => ids.has(message.ticketId))
    .slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)
    .map(message => ({ ...message, ticket: ids.get(message.ticketId)! }));
  return { groups, mine, attention, week, activity };
}
