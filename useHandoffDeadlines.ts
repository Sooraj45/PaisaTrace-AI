import { useEffect, useState } from "react";

type TimedHandoff = {
  demoSla?: boolean;
  handoff?: {createdAt?:number; acceptDueAt?:number};
};

export function handoffDueAt(ticket:TimedHandoff):number {
  const due = ticket.handoff?.acceptDueAt;
  if (typeof due === "number" && Number.isFinite(due) && due > 0) return due;
  const start = ticket.handoff?.createdAt;
  if (typeof start !== "number" || !Number.isFinite(start) || start <= 0) return 0;
  return start + (ticket.demoSla ? 60_000 : 30 * 60_000);
}

export function useHandoffClock(deadlines:number[]):number {
  const [now, setNow] = useState(Date.now);
  const next = deadlines.reduce((first, due) => due > now && due < first ? due : first, Infinity);
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const tick = () => setNow(Date.now());
    const resume = () => { if (document.visibilityState === "visible") tick(); };
    const timer = window.setTimeout(tick, Math.max(1, Math.min(next - Date.now() + 1, 2_147_483_647)));
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", tick);
    };
  }, [next,now]);
  return now;
}
