import { useCallback, useEffect, useRef, useState } from "react";

type Role = "merchant" | "ops" | "demo";
type Snapshot = { tickets: any[]; messages: any[]; ticketId?: string; automation?: {enabled:boolean;evidenceConnected:boolean;paymentConnected?:boolean;paymentLimitPaise?:number} };
const empty: Snapshot = { tickets: [], messages: [] };
// The demo ledger appends cases and increments versions. A later poll can be
// served an older snapshot while a confirmed write propagates through storage.
function latestSnapshot(known: Snapshot, incoming: Snapshot): Snapshot {
  const received = new Map(incoming.tickets.map(t => [t.id,t]));
  const preserve = known.tickets.filter(t => !received.has(t.id) || t.version > received.get(t.id).version);
  if (!preserve.length) return incoming;
  const ids = new Set(preserve.map(t => t.id));
  return {
    ...incoming,
    tickets: [...preserve, ...incoming.tickets.filter(t => !ids.has(t.id))].sort((a,b) => b.createdAt-a.createdAt),
    messages: [...incoming.messages.filter(m => !ids.has(m.ticketId)), ...known.messages.filter(m => ids.has(m.ticketId))],
  };
}
const merchantKey = "saathi-ticket-owner-v1";
const cacheKey = "saathi-merchant-inbox-v1";
const configured = (import.meta as any).env?.VITE_SAATHI_LIVE_ROLE;
export const sharedRole: Role | null = document.documentElement.dataset.saathiApp === "merchant" ? "merchant" :
  configured === "merchant" || configured === "ops" ? configured :
  document.querySelector('meta[name="saathi-operations-session"][content="live-operator"]') ? "ops" :
  location.hostname === "paisatrace-ai.vercel.app" ? "merchant" :
  location.hostname === "saathi-operations.vercel.app" ? "ops" : null;
export const linkedDemoSite = location.hostname === "saathi-operations.netlify.app";
export const merchantURL = linkedDemoSite ? location.origin + "/merchant/" :
  sharedRole === "merchant" ? location.origin + "/" : "https://paisatrace-ai.vercel.app/";
export const operationsURL = "https://saathi-operations.netlify.app/";
export const isSharedTicket = (id: string) => id.startsWith("TKT-L-");

function loadCached(role: Role | null): Snapshot {
  if (role !== "merchant") return empty;
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (saved?.owner && saved.owner === localStorage.getItem(merchantKey) &&
        Array.isArray(saved.inbox?.tickets) && Array.isArray(saved.inbox?.messages)) return saved.inbox;
  } catch { /* A fresh fetch recovers an unreadable local inbox. */ }
  return empty;
}

export function forgetSharedMerchant() {
  localStorage.removeItem(merchantKey);
  localStorage.removeItem(cacheKey);
}

async function owner() {
  return navigator.locks.request(merchantKey, () => {
    const value = localStorage.getItem(merchantKey) || crypto.randomUUID();
    localStorage.setItem(merchantKey, value);
    return value;
  });
}

export function useSharedTickets(role: Role | null, poll: boolean, onlyWithTickets: boolean) {
  const [inbox, setInbox] = useState<Snapshot>(() => loadCached(role));
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const confirmed = useRef(inbox);
  const sequence = useRef(0);
  const applied = useRef(0);
  const pending = useRef(new Map<string,string>());
  const refreshPending = useRef(false);
  const mutationsInFlight = useRef(0);
  const active = useRef(role);
  active.current = role;
  const request = useCallback(async (method: "GET"|"POST"|"PATCH", payload?: any) => {
    if (!role) throw Error("Shared ticket service unavailable.");
    const seq = ++sequence.current;
    const headers: Record<string,string> = { Accept: "application/json" };
    const capability = role === "merchant" ? await owner() : "";
    if (capability) headers["X-Saathi-Merchant"] = capability;
    let body: string | undefined;
    const identity = payload?.appendOnly ? {...payload, expectedVersion:undefined, status:undefined} : payload;
    const fingerprint = JSON.stringify([role,method,identity]);
    if (payload) {
      const id = pending.current.get(fingerprint) || crypto.randomUUID();
      pending.current.set(fingerprint,id);
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({ ...payload, role, requestId: id });
    }
    const send = () => fetch("/api/tickets?role=" + role, {
      method, headers, body, cache: "no-store", signal: AbortSignal.timeout(12000),
    });
    let response;
    try { response = await send(); }
    catch (e) { if (!payload) throw e; }
    // The same request ID covers both attempts even if the first response was lost.
    if (!response || (payload && [429,502,503,504].includes(response.status))) {
      const seconds = Number(response?.headers.get("Retry-After"));
      await new Promise(resolve => setTimeout(resolve, Math.min(4000, Math.max(1200, seconds*1000 || 0))));
      response = await send();
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.tickets) || !Array.isArray(result.messages)) {
      if (response.status >= 400 && response.status < 500 && response.status !== 429) pending.current.delete(fingerprint);
      throw Error(result?.error || "Shared tickets are unavailable. Please retry.");
    }
    if (payload) pending.current.delete(fingerprint);
    if (active.current === role && seq >= applied.current &&
        (!capability || localStorage.getItem(merchantKey) === capability)) {
      applied.current = seq;
      // Agent assignments can remove a ticket. The demo endpoint uses strongly consistent reads.
      const latest = role === "demo" ? result : latestSnapshot(confirmed.current, result);
      confirmed.current = latest;
      setInbox(latest);
      setError("");
      setReady(true);
      if (capability) {
        try { localStorage.setItem(cacheKey, JSON.stringify({owner: capability, inbox: latest})); }
        catch { /* The authoritative copy remains in the shared ticket service. */ }
      }
    }
    return result as Snapshot;
  }, [role]);

  const refresh = useCallback(async () => {
    if (!role || refreshPending.current || mutationsInFlight.current) return;
    refreshPending.current = true;
    try { await request("GET"); }
    catch { if (active.current === role) setError("Live updates paused"); }
    finally { refreshPending.current = false; }
  }, [role, request]);
  useEffect(() => {
    confirmed.current = loadCached(role);
    setInbox(confirmed.current); setError(""); setReady(false);
    if (!role) return;
    const changed = (e: StorageEvent) => {
      if (role === "merchant" && (e.key === cacheKey || e.key === merchantKey)) {
        const saved = loadCached(role);
        confirmed.current = e.key === merchantKey ? saved : latestSnapshot(confirmed.current,saved);
        setInbox(confirmed.current);
      }
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [role]);
  const shouldPoll = poll && (!onlyWithTickets || inbox.tickets.length > 0);
  useEffect(() => {
    if (!role || !shouldPoll) return;
    const check = () => { if (document.visibilityState === "visible") void refresh(); };
    check();
    const interval = window.setInterval(check, error || onlyWithTickets ? 12000 : 3000);
    document.addEventListener("visibilitychange", check); window.addEventListener("online", check); window.addEventListener("focus", check);
    return () => {
      clearInterval(interval); document.removeEventListener("visibilitychange", check); window.removeEventListener("online", check); window.removeEventListener("focus", check);
    };
  }, [role,shouldPoll,refresh,onlyWithTickets,error]);

  async function mutate(method: "POST"|"PATCH", payload: any) {
    mutationsInFlight.current++;
    try { return await request(method,payload); }
    catch (e) {
      window.setTimeout(() => void refresh(), 0);
      throw e instanceof Error && e.name === "Error" ? e : new Error("Could not confirm the change. Please retry.");
    } finally { mutationsInFlight.current--; }
  }
  return { inbox: role ? inbox : empty, ready, error, refresh, mutate,
    latest: (id:string) => confirmed.current.tickets.find(t => t.id === id) };
}

// Treat the server's adjusted amount as a balance, never as a new deposit per poll.
export function withSharedTickets(db: any, inbox: Snapshot, role: Role | null) {
  if (!role) return db;
  if (!inbox.tickets.length) return {...db,supportAutomation:inbox.automation};
  const handoffs = role !== "merchant" ? inbox.messages
    .filter(m => m.internal && ["escalation","handoff_accepted","handoff_redirected","handoff_backup_activated","handoff_returned","supervisor_review","supervisor_assigned","supervisor_takeover"].includes(m.kind))
    .map(m => {
      const accepted = m.kind === "handoff_accepted";
      const automatic = m.kind === "supervisor_review" || m.kind === "handoff_returned" || m.kind === "handoff_backup_activated";
      const previousOwner = automatic || m.kind === "handoff_redirected" ? m.previousAgent : m.fromAgent;
      const transferLabel = m.kind === "supervisor_takeover" ? "Supervisor took ownership" : m.kind === "supervisor_review" ? "Supervisor notified" : m.kind === "supervisor_assigned" ? "Assigned by supervisor" : m.kind === "handoff_returned" ? "Ticket returned to sender" : automatic ? "Backup assigned automatically" : m.kind === "handoff_redirected" ? "Handoff reassigned" : "Overdue escalation";
      return {
        action: accepted ? "Handoff accepted · " + m.ticketId + " · " + m.toAgent
          : transferLabel + " · " + m.ticketId + " · " + previousOwner + " → " + m.toAgent,
        time: new Date(m.createdAt).toLocaleString(), createdAt: m.createdAt,
        user: m.kind==="supervisor_takeover" ? "Supervisor" : automatic ? "Saathi" : (accepted ? m.toAgent : m.fromAgent) || "ops@demo",
        changes: m.kind==="supervisor_takeover" ? {assignedTo:[m.fromAgent,m.toAgent]} : accepted ? {handoff:["Pending","Accepted"]} : automatic ? {assignedTo:[previousOwner,m.toAgent]} :
          {assignedTo:[previousOwner,m.toAgent], handoffReason:[null,m.reason]},
      };
    }) : [];
  const automationAudit = role !== "merchant" ? inbox.messages
    .filter(m=>m.internal && ["saathi_auto_review","saathi_auto_reopened","support_approval_review"].includes(m.kind))
    .map(m=>({action:(m.kind==="support_approval_review" ? "Support correction review" : m.kind==="saathi_auto_reopened" ? "Automatic answer reopened" : "Saathi automatic check")+" · "+m.ticketId,
      createdAt:m.createdAt,time:new Date(m.createdAt).toLocaleString("en-IN"),user:m.actor||"Saathi",
      detail:m.text,source:m.kind==="support_approval_review" ? "Operations review" : "Shared ticket automation"})) : [];
  const sharedAudit = [...handoffs,...automationAudit];
  const credits = new Map<string,number>();
  if (role === "merchant") for (const t of inbox.tickets) {
    if (t.adjusted > 0 && t.settlementId) {
      const key = JSON.stringify([t.merchantId,t.settlementId]);
      credits.set(key, (credits.get(key) || 0) + Math.round(t.adjusted * 100));
    }
  }
  return {
    ...db, supportAutomation:inbox.automation, tickets: [...inbox.tickets, ...db.tickets], messages: [...db.messages, ...inbox.messages],
    audit: sharedAudit.length ? [...sharedAudit,...db.audit].sort((a,b) =>
      (b.createdAt || Date.parse(b.time) || 0) - (a.createdAt || Date.parse(a.time) || 0)) : db.audit,
    settlements: credits.size ? db.settlements.map((s: any) => {
      const credit = (credits.get(JSON.stringify([s.merchantId || "M0",s.id])) || 0) / 100;
      return credit ? {...s, adjustment: (s.adjustment || 0) + credit, net: s.net + credit} : s;
    }) : db.settlements,
  };
}
