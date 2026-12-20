import { pilotEvent, seedPilot, pilotDay } from "./pilot";
import { automationState, automationPaymentState } from "./ticketAutomation";
import {ticketConversation} from "./ticketConversation";
import OpsPortal from "./OpsPortal";
import { checkSettlement } from "./settlementCheck";
import operationsTeam from "./ops-team.json" with { type: "json" };
import {
  sharedRole,
  linkedDemoSite,
  operationsURL,
  merchantURL,
  useSharedTickets,
  withSharedTickets,
  isSharedTicket,
  forgetSharedMerchant,
} from "./sharedTickets";
import {
  ScanQrCode,
  ChartNoAxesCombined,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Moon,
  Sun,
} from "lucide-react";
import {
  Amount,
  Orb,
  Storefront,
  Initials,
  CodeField,
  Sheet,
  Steps,
  MixChart,
  paymentCount,
  PaymentWeek,
  BankPicker,
  demoBanks,
} from "./ui";
import { Settings2, CircleCheckBig } from "lucide-react";
import { LayoutGrid } from "lucide-react";
import logo from "./saathi-logo.png";
import {
  ArrowUpRight,
  ArrowUp,
  Headset,
  ChartPie,
  Clock3,
  MessagesSquare,
  Sparkles,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  Banknote,
  BanknoteArrowDown,
  Landmark,
  Link as LinkIcon,
  NotebookTabs,
  Files,
  LifeBuoy,
  ChevronDown,
  WalletCards,
  CircleUserRound,
  Check,
  IndianRupee,
  MonitorSpeaker,
  Download,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, useLocation, useNavigate } from "react-router-dom";
import { create } from "zustand";
import {
  House,
  AudioLines,
  BookOpenText,
  UserRound,
  Languages,
  ChevronRight,
  ArrowLeft,
  Mic,
  Send,
  Wallet,
  ReceiptText,
  PiggyBank,
  Ticket,
  HandCoins,
  ChartColumn,
  ArrowDownLeft,
  CheckCircle2,
  Store,
  Volume2,
  VolumeX,
  Search,
  Inbox,
  Bell,
  ShieldCheck,
  Plus,
  X,
  TrendingUp,
  Smartphone,
  Zap,
  Flame,
  Tv,
} from "lucide-react";
import { addDecember20PendingPayments, addDecemberDemoPayments, decemberDemoEnd, seed, date, id } from "./data";
import { tr, langs } from "./translations";
import { classifyIntent, type Intent } from "./semantic";
import { answerLive } from "./liveFacts";
import { resolveFollowup } from "./chatQuestion";
import { chatPlan, languageHint, localCopy } from "./merchantAssistant";
import CustomerAssistant from "./CustomerAssistant";
import { MerchantMicrophone, primeVoice, speakReply, stopSpeaking, type VoicePhase, type VoiceTurn } from "./merchantVoice";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-800.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-700.css";
import "./style.css";
import { Launch, FeatureTour } from "./Launch";
const judgeMode = new URLSearchParams(location.search).has("judge");
const operationsSession = document.querySelector<HTMLMetaElement>('meta[name="saathi-operations-session"]')?.content;
type OpsIdentity = { actor: string; access: "agent" | "super-admin"; login: string };
const demoAdmin: OpsIdentity = { actor: "Supervisor", access: "super-admin", login: "admin@demo" };
function localAccount(login: string | null): OpsIdentity | undefined {
  if (login === "admin@demo") return demoAdmin;
  const member = operationsTeam.find(agent => agent.name.toLowerCase() + "@demo" === login);
  if (member && login) return { actor: member.name, access: "agent", login };
}
const operationsMeta = (field: string) =>
  document.querySelector<HTMLMetaElement>('meta[name="saathi-operations-' + field + '"]')?.content;
const signedIdentity: OpsIdentity | undefined = operationsSession ? {
  actor: operationsMeta("actor") || "Supervisor",
  access: operationsMeta("access") === "agent" ? "agent" : "super-admin",
  login: operationsMeta("login") || (operationsSession === "demo" ? "admin@demo" : "ops@demo"),
} : undefined;
const dedicatedOperations = !!operationsSession || !!document.querySelector('meta[name="saathi-operations-required"]') || sharedRole === "ops";
const serverOperations = dedicatedOperations || location.origin === "http://127.0.0.1:4817";
// Open bookmarked desktop workspace links in the original merchant phone preview.
const openPhonePreview = !dedicatedOperations && !judgeMode && window === window.top &&
  location.pathname.endsWith("/dist/index.html") && new URLSearchParams(location.search).has("workspace");
if (openPhonePreview) {
  const preview = new URL("../", location.href);
  if (location.hash) preview.hash = location.hash;
  if (!location.hash && new URLSearchParams(location.search).has("chat")) preview.searchParams.set("chat", "");
  location.replace(preview.href);
}
if (operationsSession && !location.hash) location.hash = signedIdentity?.access === "agent" ? "/ops/dashboard" : "/ops";
const localModelAvailable = location.origin === "http://127.0.0.1:4817";
const chatLanguages = ["en", "hi", "mr", "mix"];
const voiceHint: Record<string, string> = {
  en: "Speak in your language. Saathi can reply in nine languages.",
  hi: "अपनी भाषा में बोलें। साथी नौ भाषाओं में जवाब दे सकता है।",
  mr: "तुमच्या भाषेत बोला. साथी नऊ भाषांमध्ये उत्तर देऊ शकतो.",
  gu: "તમારી ભાષામાં બોલો. સાથી નવ ભાષામાં જવાબ આપી શકે છે.",
  ta: "உங்கள் மொழியில் பேசுங்கள். சாத்தி ஒன்பது மொழிகளில் பதிலளிக்கும்.",
  kn: "ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ. ಸಾಥಿ ಒಂಬತ್ತು ಭಾಷೆಗಳಲ್ಲಿ ಉತ್ತರಿಸಬಲ್ಲದು.",
  te: "మీ భాషలో మాట్లాడండి. సాథీ తొమ్మిది భాషల్లో సమాధానం ఇస్తుంది.",
  bn: "আপনার ভাষায় বলুন। সাথী নয়টি ভাষায় উত্তর দিতে পারে।",
  pa: "ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬੋਲੋ। ਸਾਥੀ ਨੌਂ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਜਵਾਬ ਦੇ ਸਕਦਾ ਹੈ।",
};
const localModelIntents = new Set([
  "transactions",
  "methods",
  "settlements",
  "bills",
  "savings",
  "late",
  "khata",
  "tickets",
  "credit",
]);
const topicIntents: Record<string, Intent> = {
  "Sales today": "transactions",
  Settlements: "settlements",
  "Payment mix": "methods",
  "Late customers": "late",
  Bills: "bills",
  Savings: "savings",
  Tickets: "tickets",
};
const key = judgeMode ? "saathi-judge-v1" : operationsSession === "demo" ? "saathi-ops-demo-v1" :
  linkedDemoSite && sharedRole === "merchant" ? "saathi-merchant-demo-v1" : "saathi-v1";
const store = judgeMode || operationsSession === "demo" ? sessionStorage : localStorage;
function read() {
  const fresh: any = {
    ...seed(),
    pilot: seedPilot(),
    language: location.search.includes("preview") ? "en" : "hi",
  };
  if (judgeMode) {
    fresh.language = "en";
    fresh.pilot.enabled = true;
    fresh.pilot.offset = 0;
    const payer = fresh.pilot.rows.find((r: any) => r.id === "s4")!;
    payer.id = "active-user";
    payer.label = "Walkthrough bill payer";
    fresh.tourStep = 0;
  }
  const raw = store.getItem(key);
  if (!raw) {
    // Keep a single starting snapshot so the first operator edit and other tabs
    // compare against the same ticket timestamps.
    store.setItem(key, JSON.stringify(fresh));
    return fresh;
  }
  try {
    const saved = JSON.parse(raw);
    for (const k of Object.keys(fresh)) {
      if (Array.isArray(fresh[k]) && !Array.isArray(saved[k]))
        throw Error("Invalid save");
    }
    if (
      !saved.users[0]?.name ||
      !saved.settlements.some((s: any) => s.id === "S0") ||
      !saved.credit.length
    )
      throw Error("Incomplete save");
    if (!saved.teamRosterVersion) {
      const existing = new Set(saved.agents.map((a:any)=>a.name));
      for (const member of fresh.agents.slice(3)) {
        if (!existing.has(member.name)) saved.agents.push({...member,id:"ops-"+member.name.toLowerCase()});
      }
      saved.teamRosterVersion = fresh.teamRosterVersion;
    }
    const addedDecember = addDecemberDemoPayments(saved.transactions, saved.settlements);
    const addedPending = addDecember20PendingPayments(saved.transactions);
    if (addedDecember || addedPending) {
      store.setItem(key, JSON.stringify(saved));
    }
    return { ...fresh, ...saved };
  } catch {
    store.setItem(key + "-recovery", raw);
    store.setItem(key, JSON.stringify(fresh));
    return fresh;
  }
}
const useDB = create<any>(() => openPhonePreview ? {} : read());
function persist(d: any) {
  store.setItem(key, JSON.stringify(d));
  useDB.setState({ ...d }, true);
}
function localBackupDeadline(ticket: any) {
  const h = ticket.handoff;
  if (
    !["Received", "Checking"].includes(ticket.status) ||
    h?.state !== "pending" ||
    !(h.backupAgent || h.returnTo || h.returnedFrom || (h.fromAgent === "Supervisor" && !h.remindedAt)) ||
    h.toAgent !== ticket.assignedTo ||
    h.backupAgent === h.toAgent ||
    h.backupAgent === h.fromAgent
  )
    return Infinity;
  return h.acceptDueAt ?? h.createdAt + (ticket.demoSla ? 60000 : 1800000);
}

function activateLocalBackups(db: any) {
  const now = Date.now();
  let changed = false;
  for (const ticket of db.tickets) {
    if (!(localBackupDeadline(ticket) <= now)) continue;
    const old = ticket.handoff;
    if (old.fromAgent === "Supervisor") {
      old.remindedAt = now;
      ticket.updatedAt = Math.max(now, ticket.updatedAt + 1);
      db.messages.push({id:crypto.randomUUID(), ticketId:ticket.id, createdAt:now, internal:true,
        sender:"system", kind:"supervisor_assignment_overdue", handoffId:old.id, fromAgent:"Supervisor", toAgent:old.toAgent,
        processedBy:"local", text:old.toAgent + " missed the acceptance deadline. The supervisor can reassign this handoff."});
      changed = true;
      continue;
    }
    const review = Boolean(old.returnedFrom);
    const backup = review ? "Supervisor" : old.returnTo || old.backupAgent;
    if (!review && !db.agents.some((agent: any) => agent.name === backup))
      continue;
    const stamp = Math.max(now, ticket.updatedAt + 1);
    const newId = crypto.randomUUID();
    ticket.updatedAt = stamp;
    ticket.assignedTo = backup;
    ticket.handoff = {
      id: newId,
      fromAgent: old.fromAgent,
      toAgent: backup,
      createdAt: stamp,
      state: "pending",
      ...(review
        ? { supervisorReview: true }
        : old.returnTo
          ? {
              returnedFrom: old.toAgent,
              acceptDueAt: stamp + (ticket.demoSla ? 60000 : 1800000),
            }
          : {
              returnTo: old.fromAgent,
              acceptDueAt: stamp + (ticket.demoSla ? 60000 : 1800000),
            }),
    };
    db.messages.push({
      id: newId,
      ticketId: ticket.id,
      createdAt: stamp,
      sender: "system",
      internal: true,
      kind: review
        ? "supervisor_review"
        : old.returnTo
          ? "handoff_returned"
          : "handoff_backup_activated",
      previousHandoffId: old.id,
      fromAgent: old.fromAgent,
      previousAgent: old.toAgent,
      toAgent: backup,
      processedBy: "local",
      text:
        backup +
        " was assigned automatically after " +
        old.toAgent +
        " missed the acceptance deadline.",
    });
    db.audit.unshift({
      action:
        (review
          ? "Supervisor review · "
          : old.returnTo
            ? "Ticket returned · "
            : "Backup assigned · ") +
        ticket.id +
        " · " +
        backup,
      user: "System",
      createdAt: stamp,
      time: new Date(stamp).toLocaleString(),
      changes: { assignedTo: [old.toAgent, backup] },
    });
    changed = true;
  }
  return changed;
}
window.onstorage = (e) => {
  if (e.key === key || e.key === null) useDB.setState(read(), true);
};
function reconcileTransactions(before: any, after: any) {
  const totals = (rows: any[]) => {
    const result: any = {};
    for (const row of rows) {
      const k = row.settlementId;
      const v = (result[k] ||= [0, 0, 0]);
      const index = ["Success", "Refunded", "Chargeback"].indexOf(row.status);
      if (index >= 0) v[index] += row.amount;
    }
    return result;
  };
  const old = totals(before.transactions),
    next = totals(after.transactions);
  for (const settlement of after.settlements) {
    const delta = (i: number) =>
      (next[settlement.id]?.[i] || 0) - (old[settlement.id]?.[i] || 0);
    settlement.gross += delta(0);
    settlement.expected += delta(0);
    settlement.refunds += delta(1);
    settlement.chargebacks += delta(2);
    settlement.net += delta(0) - delta(1) - delta(2);
  }
}
const money = (n: number) => "₹" + Number(n).toLocaleString("en-IN"),
  sum = (a: any[]) => a.reduce((s, x) => s + x.amount, 0);

// Keep the original demo times with their payments as new receipts come in.
const sampleTimes: Record<string, string> = {
  TX9301: "11:18 am",
  TX9300: "11:15 am",
  TX9299: "11:02 am",
  TX9298: "10:57 am",
};
type Receipt = { id: string; clock?: string; createdAt: string };
function paymentLabel(x: Receipt) {
  return x.createdAt === date()
    ? x.clock || sampleTimes[x.id] || x.createdAt
    : x.createdAt;
}

// Same-day receipts use sequential demo IDs or base-36 timestamps from id().
const paymentOrder = (id: string) => parseInt(id.replace(/^TX/, ""), 36) || 0;
const newestPaymentFirst = (a: Receipt, b: Receipt) =>
  b.createdAt.localeCompare(a.createdAt) ||
  paymentOrder(b.id) - paymentOrder(a.id);

const names: any = {
  paymentmix: "Payment mix",
  more: "More",
  devices: "Payment equipment",
  home: "Home",
  saathi: "Saathi",
  khata: "Khata",
  profile: "Profile",
  bills: "Bills",
  settlements: "Settlements",
  tickets: "Tickets",
  credit: "Credit",
  summary: "Weekly summary",
  savings: "Savings",
  transactions: "Transactions",
  records: "Demo records",
  ops: "Operations",
  language: "Language",
  onboarding: "Your details",
};
const icons: any = {
  home: House,
  saathi: Sparkles,
  khata: BookOpenText,
  profile: CircleUserRound,
  bills: ReceiptText,
  settlements: Wallet,
  tickets: Ticket,
  credit: HandCoins,
  summary: ChartColumn,
  savings: PiggyBank,
  transactions: ArrowDownLeft,
};
function Avatar() {
  return (
    <span className="avatar">
      <Orb />
    </span>
  );
}

let timer: any;
function App() {
  const localDB = useDB(),
    u = localDB.users[0],
    nav = useNavigate(),
    locationInfo = useLocation(),
    path = locationInfo.pathname,
    [, route, rid] = path.split("/"),
    p = route || "intro",
    currentRoute = path + locationInfo.search,
    l = p === "ops" ? "en" : localDB.language,
    t = (k: string) => tr(l, k),
    go = (s: string) => {
      modal(null);
      if (!judgeMode && sharedRole === "merchant" && /^ops(?:\/|$)/.test(s)) {
        window.open(
          operationsURL + (s === "ops" ? "" : "#/" + s),
          "_blank",
          "noopener",
        );
        return;
      }
      if (!judgeMode && (operationsSession || sharedRole === "ops") && p === "ops" && s === "home") {
        window.location.assign(location.hostname === "127.0.0.1" ? "/app#/home" : merchantURL);
        return;
      }
      if (currentRoute !== "/" + s) {
        nav("/" + s, { state: { from: path, fromSearch: locationInfo.search } });
      }
    };
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("saathi-appearance") === "dark" ? "dark" : "light",
  );
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    if (window.parent !== window)
      window.parent.postMessage(
        { saathiTheme: theme, saathiPage: p },
        location.origin === "null" ? "*" : location.origin,
      );
  }, [theme, p]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === "saathi-appearance")
        setTheme(event.newValue === "dark" ? "dark" : "light");
      if (operationsSession && event.key === "saathi-ops-session-change") location.reload();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && operationsSession) location.reload();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  function switchTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("saathi-appearance", next);
  }
  const [sheet, modal] = useState<any>(null),
    [toast, msg] = useState(""),
    [demo, toggle] = useState(false),
    [auth, setAuth] = useState(() => judgeMode || !!operationsSession || (!serverOperations && sessionStorage.getItem("saathi-operator-session") === "demo")),
    [step, next] = useState(0),
    [loading, load] = useState(false),
    [thinking, think] = useState(false),
    [q, query] = useState(""),
    [rev, reverse] = useState(false),
    [filters, filter] = useState<any>({}),
    [party, celebrate] = useState(false);
  const [localIdentity, setLocalIdentity] = useState(() =>
    judgeMode ? demoAdmin : localAccount(sessionStorage.getItem("saathi-ops-account")) || demoAdmin);
  const identity = signedIdentity || localIdentity;
  async function login(active: boolean, accountId = "admin@demo") {
    if (operationsSession && !active) {
      try {
        const response = await fetch("/api/operations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ logout: true }),
        });
        if (!response.ok) throw new Error("Logout failed");
        try { localStorage.setItem("saathi-ops-session-change", String(Date.now())); } catch {}
        window.location.replace("/saathi-login.html#/ops");
      } catch {
        say("Could not sign out. Try again.");
      }
      return;
    }
    const account = localAccount(accountId);
    if (active && !account) return;
    setLocalIdentity(active && account ? account : demoAdmin);
    setAuth(active);
    if (!judgeMode) {
      if (active && account) {
        sessionStorage.setItem("saathi-operator-session", "demo");
        sessionStorage.setItem("saathi-ops-account", account.login);
        if (path === "/ops" && account.access === "agent") go("ops/dashboard");
      } else {
        sessionStorage.removeItem("saathi-operator-session");
        sessionStorage.removeItem("saathi-ops-account");
      }
    }
  }
  const ops = p === "ops" && auth,
    role = judgeMode
      ? null
      : sharedRole === "ops"
        ? ops && operationsSession === "live-operator"
          ? "ops"
          : ops && operationsSession === "demo" && linkedDemoSite ? "demo" : null
        : sharedRole,
    shared = useSharedTickets(
      role,
      p === "ops" ||
        ["home", "tickets", "settlements", "saathi", "records"].includes(p),
      ["home", "saathi", "records"].includes(p),
    ),
    db = withSharedTickets(localDB, shared.inbox, role),
    say = (s = "Done") => {
      msg(t(s));
      clearTimeout(timer);
      timer = setTimeout(() => msg(""), 2400);
    };
  const syncNotice = role && (
    <div className="ticket-sync" role="status">
      <span>
        {t(
          shared.error ||
            (!shared.ready ? "Loading shared tickets…" :
              role === "demo" ? "Live demo · Merchant App" : role === "ops" ? "Live · Private support" : "Live · Operations"),
        )}
      </span>
      <button type="button" onClick={() => void shared.refresh()}>
        {t("Refresh")}
      </button>
    </div>
  );
  useEffect(() => {
    if (!judgeMode && sharedRole === "merchant" && p === "ops")
      window.location.replace(
        operationsURL + (currentRoute === "/ops" ? "" : "#" + currentRoute),
      );
    else if (!judgeMode && serverOperations && !operationsSession && p === "ops")
      window.location.replace("/operations#" + currentRoute);
  }, [currentRoute, p]);
  const nextLocalBackup = localDB.tickets.reduce(
    (next: number, ticket: any) => Math.min(next, localBackupDeadline(ticket)),
    Infinity,
  );
  useEffect(() => {
    if (!Number.isFinite(nextLocalBackup)) return;
    const reconcile = () =>
      void navigator.locks.request(key, () => {
        const latest = read();
        if (activateLocalBackups(latest)) persist(latest);
      });
    const timer = window.setTimeout(
      reconcile,
      Math.max(1, nextLocalBackup - Date.now() + 1),
    );
    window.addEventListener("focus", reconcile);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", reconcile);
    };
  }, [nextLocalBackup]);
  function write(action: string, fn: (d: any) => void, silent = false) {
    const commit = () => {
      const before = read();
      if (activateLocalBackups(before)) persist(before);
      const d = structuredClone(before);
      if (action.startsWith("Edit ")) {
        const entity = action.slice(5);
        if (
          Array.isArray(db[entity]) &&
          JSON.stringify(db[entity]) !== JSON.stringify(before[entity])
        )
          throw Error("Records changed. Reopen the record before editing.");
      }
      fn(d);
      reconcileTransactions(before, d);
      const changes: any = {};
      for (let k in d)
        if (
          k !== "audit" &&
          JSON.stringify(before[k]) !== JSON.stringify(d[k])
        ) {
          let a = before[k],
            b = d[k];
          // A first demo order creates the list on accounts that have none yet.
          changes[k] =
            Array.isArray(a) && Array.isArray(b)
              ? [
                  a.filter(
                    (v: any, i: number) =>
                      JSON.stringify(v) !== JSON.stringify(b[i]),
                  ),
                  b.filter(
                    (v: any, i: number) =>
                      JSON.stringify(v) !== JSON.stringify(a[i]),
                  ),
                ]
              : [a, b];
        }
      d.audit.unshift({
        action,
        user: ops ? identity.actor : u.name,
        createdAt: Date.now(),
        time: new Date().toLocaleString(),
        changes,
      });
      persist(d);
      if (!silent) say();
      return true;
    };
    return navigator.locks.request(key, commit).catch((e) => {
      say(e.message || "Check your details");
      return false;
    });
  }
  const setLang = (x: string) => {
    stopSpeaking();
    msg(tr(x, "Done"));
    clearTimeout(timer);
    timer = setTimeout(() => msg(""), 1000);
    write(
      "Language",
      (d) => {
        d.language = x;
        d.users[0].language = x;
      },
      true,
    );
  };
  useEffect(() => {
    document.documentElement.lang = l;
    document.title =
      p === "ops" ? "Saathi Operations" : "Saathi · Prototype";
  }, [l, p]);
  useEffect(() => {
    query("");
    filter({});
    reverse(false);
    selectPaymentDate(null);
    expand(false);
    showFullDay(false);
    window.scrollTo(0, 0);
    modal(null);
    if (p === "onboarding") next(0);
    load(
      [
        "khata",
        "tickets",
        "settlements",
        "transactions",
        "bills",
        "savings",
      ].includes(p) && !rid,
    );
    let h = setTimeout(() => load(false), 400);
    return () => clearTimeout(h);
  }, [path]);
  useEffect(() => {
    window.onmessage = (e) => {
      if (e.source === window.parent && e.data === "demo") toggle((v) => !v);
    };
    window.onkeydown = (e) => {
      if (e.key === "Escape") {
        modal(null);
        toggle(false);
      }
      if (
        e.key.toLowerCase() === "d" &&
        !e.ctrlKey &&
        !e.altKey &&
        !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        toggle((v) => !v);
    };
    let h = setInterval(() => {
      if (
        useDB
          .getState()
          .tickets.some(
            (x: any) =>
              x.auto &&
              x.status === "Received" &&
              Date.now() - x.createdAt >= 3000,
          )
      )
        advance(true);
    }, 500);
    return () => clearInterval(h);
  }, []);
  function advance(auto = false) {
    write(
      "Checking",
      (d) =>
        d.tickets.forEach((x: any) => {
          if (
            x.status === "Received" &&
            (!auto || (x.auto && Date.now() - x.createdAt >= 3000))
          ) {
            x.status = "Checking";
            x.updatedAt = Date.now();
            d.messages.push({
              id: id(),
              ticketId: x.id,
              sender: "system",
              text: "Checking",
              createdAt: Date.now(),
            });
          }
        }),
      auto,
    );
  }
  const [voiceStatus, setVoiceStatus] = useState<{ phase: VoicePhase; message: string }>({ phase: "idle", message: "" });
  const microphone = useRef<MerchantMicrophone | null>(null);
  if (!microphone.current) microphone.current = new MerchantMicrophone((phase, message) => setVoiceStatus({ phase, message }));
  useEffect(() => () => {
    microphone.current?.cancel();
    stopSpeaking();
  }, [p, db.activeThread, u.id]);
  useEffect(() => () => microphone.current?.dispose(), [p, u.id]);
  const voice = (text: string, force = false, language = l) => {
    if (db.mute && !force) return;
    const rate = db.speed === "Slow" ? 0.8 : db.speed === "Fast" ? 1.2 : 1;
    void speakReply(text, language, rate, () => say("Voice unavailable"));
  };
  function listen(acceptDownload = false) {
    if (inFlight.current) return;
    void microphone.current?.start(acceptDownload, turn => { void ask(turn.transcript, undefined, turn); });
  }
  function listenForInterfaceLanguage() {
    let C =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    const fail = () => {
      say("Language");
    };
    if (!C) return fail();
    try {
      let a = new C();
      a.lang = "en-IN";
      a.onerror = fail;
      a.onresult = (e: any) => {
        const spoken = e.results[0][0].transcript.toLowerCase();
        const options = ["english", "hindi", "marathi", "gujarati", "tamil", "telugu", "kannada", "bengali", "punjabi", "hinglish"];
        const index = options.findIndex(name => spoken.includes(name));
        if (index >= 0) setLang(Object.keys(langs)[index]);
        else fail();
      };
      a.start();
      say("Listening…");
    } catch {
      fail();
    }
  }
  const btn = (label: string, click: any, cls = "primary") => (
    <button type="button" className={cls} onClick={click}>
      {t(label)}
    </button>
  );
  const lang = (
    <select
      aria-label="Language"
      value={l}
      onChange={(e) => setLang(e.target.value)}
    >
      {Object.keys(langs).map((x) => (
        <option key={x} value={x}>
          {langs[x]}
        </option>
      ))}
    </select>
  );
  const field = (k: string, v: any = "", type: any = "text", opts: any = {}) =>
    opts.inputMode === "numeric" && type !== "number" ? (
      <CodeField key={k} label={t(k)} name={k} type={type} options={opts} />
    ) : (
      <label key={k}>
        {t(k)}
        {Array.isArray(type as any) ? (
          <select name={k} defaultValue={v} {...opts}>
            {(type as any).map((x: string) => (
              <option key={x} value={x}>
                {t(x)}
              </option>
            ))}
          </select>
        ) : (
          <input
            name={k}
            type={type}
            required
            defaultValue={v}
            min={type === "number" ? 1 : undefined}
            {...opts}
          />
        )}
      </label>
    );
  function form(children: any, submit: any, label = "Save") {
    return (
      <form
        className="dataForm"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          let f = e.currentTarget;
          if (!f.checkValidity()) {
            f.classList.add("validated");
            f.querySelector<HTMLElement>(":invalid")?.focus();
            return say("Check your details");
          }
          let v: any = Object.fromEntries(new FormData(f));
          for (let a of Array.from(f.querySelectorAll("input"))) {
            if (a.required && !a.value.trim()) return say("Check your details");
            if (a.type === "number") v[a.name] = +a.value;
          }
          const button = f.querySelector<HTMLButtonElement>(
            'button[type="submit"]',
          )!;
          if (button.disabled) return;
          const issue = f.querySelector<HTMLElement>("[data-form-error]")!;
          issue.textContent = "";
          button.disabled = true;
          try {
            await submit(v);
          } catch (err) {
            issue.textContent =
              err instanceof Error ? err.message : t("Check your details");
          } finally {
            button.disabled = false;
          }
        }}
      >
        {children}
        <small data-form-error="" role="alert" />
        <button type="submit" className="primary">
          {t(label)}
        </button>
      </form>
    );
  }
  function confirm(title: string, fn: any, body: any = null) {
    modal(
      <>
        <h2>{t(title)}</h2>
        {body}
        {btn("Confirm", () => {
          modal(null);
          fn();
        })}
      </>,
    );
  }
  const badge = (s: string) => <span className={"badge " + s}>{t(s)}</span>;
  const row = (
    title: any,
    sub: any,
    amount: any,
    fn: any,
    I: any = ChevronRight,
    k: any = title,
  ) => (
    <button key={k} className="row" onClick={fn}>
      {I === UserRound ? (
        <Initials name={title} />
      ) : (
        <i className="symbol">
          <I size={20} />
        </i>
      )}
      <span className="grow">
        {title}
        <small>{sub}</small>
      </span>
      <strong>{amount}</strong>
      <ChevronRight size={16} />
    </button>
  );
  const empty = (
    fn = () => {
      query("");
      filter({});
      go("home");
    },
  ) => (
    <center className="noResults">
      <Inbox size={38} />
      <p>{t("No results")}</p>
      {btn("Home", fn, "link")}
    </center>
  );
  const todayDate = date(),
    today = db.transactions.filter((x: any) => x.createdAt === todayDate),
    successfulPayments = db.transactions
      .filter((x: any) => x.status === "Success" && x.createdAt <= todayDate)
      .sort(newestPaymentFirst),
    recentPayments = successfulPayments.slice(0, 3),
    paid = successfulPayments.filter((x: Receipt) => x.createdAt === todayDate),
    pending = today.filter((x: any) => x.status === "Pending"),
    total = sum(paid),
    yday = sum(
      db.transactions.filter(
        (x: any) => x.createdAt === date(-1) && x.status === "Success",
      ),
    ),
    bills = db.bills.filter((x: any) => x.status === "Due"),
    mine = db.tickets.filter((x: any) => x.merchantId === "M0"),
    bal = (c: any) =>
      sum(
        db.entries.filter(
          (e: any) => e.customerId === c.id && e.type === "Credit",
        ),
      ),
    due = db.customers.filter((c: any) => bal(c) > 0);
  const insight =
    money(total) +
    " • " +
    paid.length +
    " " +
    t("Payments") +
    " • " +
    pending.length +
    " " +
    t("Pending");
  const tx = (x: any) =>
    row(
      db.customers.find((c: any) => c.id === x.customerId)?.name || x.id,
      x.method + " · " + x.createdAt,
      <span className={x.status}>
        {money(x.amount)}
        <small>{t(x.status)}</small>
      </span>,
      () => detail(x),
      ArrowDownLeft,
      x.id,
    );
  const detail = (x: any) =>
    x.method
      ? modal(
          <>
            <h2>
              {money(x.amount)} {badge(x.createdAt > todayDate ? "Sample" : x.status)}
            </h2>
            <p>{db.customers.find((c: any) => c.id === x.customerId)?.name}</p>
            <small>
              {x.id} · {t(x.method)} · {x.createdAt}
            </small>
            {x.status === "Success" && x.createdAt <= todayDate &&
              row(
                t("Settlements"),
                x.settlementId,
                "",
                () => go("settlements/" + x.settlementId),
                Landmark,
              )}
            {x.createdAt <= todayDate && btn(
              "Help & Support",
              () => x.status === "Pending"
                ? ticket(null, x.id)
                : ticket(db.settlements.find((v: any) => v.id === x.settlementId && (v.merchantId || "M0") === u.id), x.id),
              "link",
            )}
          </>,
        )
      : x.provider
        ? modal(
            <>
              <h2>
                {x.provider} · {money(x.amount)}
              </h2>
              {badge(x.status)}
              <p>
                {t(x.type)} · {x.id}
              </p>
              <small>
                {t("Due")} · {x.dueDate}
              </small>
              {btn("Done", () => modal(null))}
            </>,
          )
        : modal(
            <>
              {Object.entries(x).map(([k, v]) => (
                <p key={k}>
                  {k} <b>{String(v)}</b>
                </p>
              ))}
            </>,
          );
  const switchers = ["sales", "khata", "offers"].map((k, i) => (
    <button
      key={k}
      role="switch"
      aria-checked={u[k]}
      className="row"
      onClick={() => {
        let fn = () => write(k, (d) => (d.users[0][k] = !u[k]));
        u[k] ? confirm("Turn off?", fn) : fn();
      }}
    >
      <span className="grow">
        {t(
          [
            "Let Saathi read my sales",
            "Use my khata for summaries",
            "Suggest offers",
          ][i],
        )}
        <small>
          {t(
            [
              "Show payment insights",
              "Include unpaid balances",
              "Show credit options",
            ][i],
          )}
        </small>
      </span>
      <em className={u[k] ? "on" : ""} />
    </button>
  ));
  const [chosenBusiness, chooseBusiness] = useState(u.businessType);
  const details = form(
    <>
      {field("Name", u.name)}
      {field(
        "Business",
        u.businessType,
        ["Shop", "Service", "Just paying bills"],
        {
          onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
            chooseBusiness(e.currentTarget.value),
        },
      )}
      {chosenBusiness !== "Just paying bills" &&
        field("Store", u.store, "text", { required: false })}
      {field("City", u.city)}
    </>,
    (v: any) => {
      write("Profile", (d) =>
        Object.assign(d.users[0], {
          name: v.Name,
          city: v.City,
          store: v.Store || u.store,
          businessType: v.Business,
          ...(v.Business === "Just paying bills"
            ? { sales: false, khata: false, offers: false }
            : {}),
        }),
      );
      p === "profile" ? modal(null) : next(2);
    },
    "Continue",
  );
  function ticket(s: any = null, paymentReference?: string) {
    const shop = String(u.store || "Demo merchant").trim() || "Demo merchant";
    const city = String(u.city || "").trim();
    const active =
      s &&
      mine.find(
        (v: any) =>
          v.settlementId === s.id &&
          ["Received", "Checking", "Resolved"].includes(v.status),
      );
    if (active) {
      go("tickets/" + active.id);
      return;
    }
    modal(
      form(
        <>
          <h2>{t("Raise ticket")}</h2>
          {role === "merchant" && (
            <div className="ticket-disclosure">
              <b>
                {[shop, city].filter(Boolean).join(" · ")}
                {s && " · " + money(Math.max(0, s.expected - s.net))}
              </b>
              <label>
                <input type="checkbox" name="liveDemo"
                  defaultChecked={shop === "Sharma General Store" && city === "Dadar, Mumbai"} />
                {t("Share with the live Operations demo")}
              </label>
              <small>
                {t("Anyone in the demo can see and reply to shared tickets. Use sample details only. Uncheck for private support.")}
              </small>
            </div>
          )}
          {field("Reason", paymentReference && !s ? "Missing payment" : "", [
            "Amount short",
            "Deduction unclear",
            "Missing payment",
            "Other",
          ] as any)}
          {field("Note", paymentReference || "", "text", { required: false, maxLength: 1200 })}
          {role === "merchant" && field("Transaction ID", paymentReference || "", "text", {required:false,maxLength:80,pattern:"[a-zA-Z0-9:_-]*"})}
          {role === "merchant" && <small className="ticket-ai-disclosure">{t("Saathi checks new tickets automatically and shares an answer here. Cases needing verified records or a refund decision go to support.")}</small>}
          {role === "merchant" && (
            <details className="ticket-demo-timing">
              <summary>{t("Demo timing")}</summary>
              <label>
                <input type="checkbox" name="demoSla" />
                {t("Use a 1-minute demo deadline")}
              </label>
              <small>{t("The usual response deadline is 24 hours.")}</small>
            </details>
          )}
        </>,
        async (v: any) => {
          if (role === "merchant") {
            const ref = v["Transaction ID"] || paymentReference || s?.id;
            const payment = db.transactions.find((p: any) => p.id === ref && p.merchantId === u.id && (!s || p.settlementId === s.id));
            const result = await shared.mutate("POST", {
              action: "create",
              merchantId: "M0",
              merchant: shop,
              city,
              reason: v.Reason,
              note: v.Note,
              referenceId: ref,
              payment: payment ? {id:payment.id, amount:payment.amount, method:payment.method, status:payment.status,
                createdAt:payment.createdAt, paidAt:payment.paidAt, settlementId:payment.settlementId} : undefined,
              language: ["en","hi","mr"].includes(l) ? l : "en",
              liveDemo: v.liveDemo === "on",
              demoSla: v.demoSla === "on",
              settlement: s
                ? {
                    id: s.id,
                    date: s.date,
                    expected: s.expected,
                    net: s.net,
                    gross: s.gross,
                    status: s.status,
                    breakdown: ["mdr","gst","refunds","chargebacks","holds"].every(key=>typeof s[key]==="number")
                      ? {mdr:s.mdr,gst:s.gst,refunds:s.refunds,chargebacks:s.chargebacks,holds:s.holds,adjustment:s.adjustment||0} : undefined,
                  }
                : undefined,
            });
            if (result.ticketId) go("tickets/" + result.ticketId);
            return;
          }
          let tid = "";
          await write("Create ticket", (d) => {
            const active =
              s &&
              d.tickets.find(
                (r: any) =>
                  r.merchantId === u.id &&
                  r.settlementId === s.id &&
                  ["Received", "Checking", "Resolved"].includes(r.status),
              );
            if (active) {
              tid = active.id;
              return;
            }
            tid =
              "TKT-" +
              (1 +
                Math.max(
                  24816,
                  ...d.tickets.map((r: any) => Number(r.id.slice(4)) || 0),
                ));
            d.tickets.unshift({
              id: tid,
              merchantId: "M0",
              merchant: u.store,
              city: u.city,
              category: s ? "Settlement" : "Other",
              reason: v.Reason,
              note: v.Note,
              settlementId: s?.id,
              status: "Received",
              amount: s ? s.expected - s.net : 0,
              auto: true,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              slaDueAt: Date.now() + 86400000,
              priority: "Normal",
              assignedTo: "Neha",
            });
            d.messages.push({
              id: id(),
              ticketId: tid,
              text: "Received",
              sender: "system",
              createdAt: Date.now(),
            });
          }).then(() => {
            if (tid) go("tickets/" + tid);
          });
        },
        "Raise ticket",
      ),
    );
  }

  const personal = u.businessType === "Just paying bills";
  const enrolled = db.pilot?.rows.find(
    (r: any) => r.id === (personal ? "active-user" : "active-shop"),
  );
  useEffect(() => {
    if (!db.pilot?.enabled || !enrolled) return;
    const age = pilotDay(db.pilot) - enrolled.start + 1;
    if (
      !enrolled.visits.includes(age) &&
      (personal ? p === "bills" : ["transactions", "settlements"].includes(p))
    )
      write("Pilot visit", (d) => pilotEvent(d, personal, "visit"), true);
  }, [p, personal, db.pilot?.enabled, enrolled?.id, db.pilot?.offset]);
  const weekStart = date(-6),
    weekEnd = date();
  const weekLabel = new Intl.DateTimeFormat((l === "mix" ? "en" : l) + "-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatRange(
    new Date(weekStart + "T12:00:00"),
    new Date(weekEnd + "T12:00:00"),
  );
  const weekReceipts = db.transactions.filter(
    (x: any) =>
      x.merchantId === u.id &&
      x.status === "Success" &&
      x.createdAt >= weekStart &&
      x.createdAt <= weekEnd,
  );
  const volume = sum(weekReceipts);
  const methods = ["UPI", "Card", "Cash-in-khata"]
    .map((name) => {
      const rows = weekReceipts.filter((x: any) => x.method === name);
      return {
        name,
        amount: sum(rows),
        count: rows.length,
        share: volume ? Math.round((100 * sum(rows)) / volume) : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
  const mix = methods
    .map((m) => t(m.name) + " · " + money(m.amount) + " · " + m.share + "%")
    .join("\n");
  const recentSettlements = db.settlements.filter(
    (x: any) => x.date >= weekStart && x.date <= weekEnd,
  );
  const service = u.businessType === "Service";
  const nextBill = [...bills].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  )[0];
  const nextSunday = date(
    (7 - new Date(weekEnd + "T12:00:00Z").getUTCDay()) % 7,
  );
  const reviewKey = u.id + "-" + nextSunday;
  const overdue = due.filter((c: any) =>
    db.entries.some(
      (e: any) =>
        e.customerId === c.id && e.type === "Credit" && e.date < date(-3),
    ),
  );
  const late =
    overdue.map((c: any) => c.name + " · " + money(bal(c))).join("\n") ||
    t("Paid");
  // Keep the existing translated topic answers for the other interface languages.
  async function askLegacyLocale(s: string) {
    if (!s.trim()) return say("Check your details");
    let a = s.toLowerCase(),
      dest = [
        "transactions",
        "settlements",
        "bills",
        "khata",
        "savings",
        "tickets",
        "credit",
      ].find(
        (k, i) =>
          (i === 0 && a === t("Sales today").toLowerCase()) ||
          a.includes(t(i ? names[k] : "Sales today").toLowerCase()) ||
          [
            /sales|bika|bikri|बिक|विक्री|payment|कमाई/,
            /settle|सेटल/,
            /bill|बिल/,
            /khata|udhaar|खात/,
            /saving|बचत/,
            /ticket|help|support|तक्रार/,
            /loan|credit|कर्ज/,
          ][i].test(a),
      );
    think(true);
    let ai: any = {};
    if (localModelAvailable && db.mode !== "Instant")
      try {
        ai = await (
          await fetch("/ask", {
            method: "POST",
            body: JSON.stringify({
              question: s.slice(0, 350),
              facts: {
                sales: !personal && u.sales ? insight : null,
                mix: !personal && u.sales ? mix : null,
                bills: sum(bills),
                late: !personal && u.khata ? overdue.length : null,
              },
            }),
            signal: AbortSignal.timeout(20000),
          })
        ).json();
      } catch {}
    if (a === t("Payment mix") || /method|mix|सबसे|सर्वाधिक/.test(a))
      dest = "methods";
    if (a === t("Late customers") || /late|overdue|उशीर|देरी/.test(a))
      dest = "late";
    if (
      !dest &&
      [
        "methods",
        "late",
        "transactions",
        "settlements",
        "bills",
        "khata",
        "savings",
        "credit",
        "tickets",
      ].includes(ai.intent)
    )
      dest = ai.intent;
    if (/advice|invest|legal|stocks|crypto|shares/i.test(s)) dest = undefined;
    if (
      personal &&
      [
        "transactions",
        "settlements",
        "khata",
        "credit",
        "late",
        "methods",
      ].includes(dest || "")
    )
      dest = undefined;
    let answer = t("What would you like to check?"),
      source = "Saathi";
    if (dest === "methods" || dest === "late") {
      let ok = dest === "methods" ? u.sales : u.khata;
      answer = ok ? (dest === "methods" ? mix : late) : t("Consent");
      source = dest === "methods" ? "Transactions" : "Khata";
      dest = ok ? (dest === "methods" ? "paymentmix" : "khata") : "profile";
    } else if (dest) {
      source = names[dest];
      let top = ["UPI", "Card", "Cash-in-khata"].sort(
        (x, y) =>
          paid.filter((z: any) => z.method === y).length -
          paid.filter((z: any) => z.method === x).length,
      )[0];
      answer =
        (
          {
            transactions:
              insight +
              "\n" +
              top +
              " · " +
              paid.filter((x: any) => x.method === top).length +
              "\n" +
              t("Yesterday") +
              " " +
              money(yday) +
              (total >= yday ? " · +" : " · ") +
              money(total - yday),
            settlements:
              t("Difference") +
              " " +
              money(db.settlements[0].expected - db.settlements[0].net) +
              "\nMDR " +
              money(db.settlements[0].mdr) +
              " + " +
              t("Refunds") +
              " " +
              money(db.settlements[0].refunds),
            bills: t("Due") + " " + money(sum(bills)),
            khata:
              t("Due") +
              " " +
              money(due.reduce((v: number, c: any) => v + bal(c), 0)),
            savings: db.savings
              .map(
                (g: any) =>
                  g.name + " " + money(g.saved) + " / " + money(g.target),
              )
              .join("\n"),
            tickets: mine.map((x: any) => x.id + " " + t(x.status)).join("\n"),
            credit: t(db.credit[0].status),
          } as any
        )[dest] || "—";
      if (
        (["transactions", "settlements"].includes(dest) && !u.sales) ||
        (dest === "khata" && !u.khata) ||
        (dest === "credit" && !u.offers)
      ) {
        answer = t("Consent");
        dest = "profile";
        source = "Profile";
      }
    }
    if (
      ai.intent &&
      dest === "transactions" &&
      source === "Transactions" &&
      !/mix|method/.test(a) &&
      l === "en" &&
      ai.intro &&
      ai.intro !== "Summary"
    )
      answer = ai.intro + "\n" + answer.split("\n").slice(1).join("\n");
    if (db.lengthMode === "Short") answer = answer.split("\n")[0];
    setTimeout(() => {
      write(
        "Saathi",
        (d) =>
          d.chat.unshift({
            thread: db.activeThread || "original",
            s,
            answer,
            source,
            language: l,
            dest: dest === "settlements" ? "settlements/S0" : dest,
            ai:
              (dest === "transactions" &&
                !!ai.intro &&
                ai.intro !== "Summary" &&
                !/mix|method/.test(a)) ||
              (!!ai.intent && ai.intent === dest) ||
              (ai.intent === "methods" && dest === "transactions") ||
              (ai.intent === "late" && dest === "khata"),
          }),
        true,
      );
      think(false);
      voice(answer);
    }, 550);
  }

  const inFlight = useRef(false);
  async function ask(input: string, topic?: Intent, turn?: VoiceTurn) {
    const s = input.trim();
    if (!s || inFlight.current) return;
    if (!turn && microphone.current?.phase !== "idle") microphone.current?.cancel();
    const hosted = sharedRole === "merchant" && !judgeMode && !linkedDemoSite;
    if (!turn && !chatLanguages.includes(l) && (topic || (!hosted && /[\u0980-\u0d7f]/u.test(s)))) {
      return askLegacyLocale(s);
    }
    let lang = turn?.language ??
      (topic && ["en", "hi", "mr"].includes(l) ? l : languageHint(s,historyItems[0]?.language || l));
    const question = turn?.question || s;
    const thread = db.activeThread || "original";
    const previous = historyItems[0];
    let resolved = resolveFollowup(question, topic || classifyIntent(question), previous);
    let intent = resolved.intent;
    let engine = topic ? "records" : "device";
    inFlight.current = true;
    think(true);
    try {
      let direct: { text: string; source: string; path?: string } | undefined;
      if (hosted && !topic) {
        const plan = await chatPlan("merchant",s,historyItems.slice(0,6).reverse(),lang,turn?.language).catch(()=>null);
        if (plan) {
          engine = plan.provider;
          lang = turn?.language || plan.language;
          if (plan.action === "merchant_records" || plan.action === "payment" || plan.action === "case_status") {
            intent = plan.action === "payment" ? "transactions" : plan.action === "case_status" ? "tickets" : plan.intent;
            resolved = { question: plan.query || question, intent };
          } else if (plan.action === "conversation") {
            direct = { text: plan.answer, source: "Saathi" };
          } else if (plan.action === "complaint") {
            try {
              const caseResult = await shared.mutate("POST", { action:"create", merchantId:u.id, merchant:u.store || "Demo merchant", city:u.city || "",
                reason:"Merchant enquiry", note:s, language:["en","hi","mr"].includes(lang)?lang:"en", liveDemo:false });
              if (!caseResult.ticketId) throw Error("ticket");
              direct = { text: localCopy("complaint",lang)+"\n"+caseResult.ticketId, source:"Tickets", path:"tickets/"+caseResult.ticketId };
            } catch { direct = { text:localCopy("error",lang), source:"Tickets", path:"tickets" }; }
          } else {
            direct = { text:localCopy("needReceipt",lang), source:"Saathi", path:"customer" };
          }
        } else engine = "local-fallback";
      }
      if (!turn && !topic && localModelAvailable && db.mode !== "Instant") {
        try {
          const response = await fetch("/ask", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: s.slice(0, 350) }),
            signal: AbortSignal.timeout(20000),
          });
          if (response.ok) {
            const model = await response.json();
            if (
              localModelIntents.has(model.intent) &&
              (intent === "unknown" || model.intent === intent)
            ) {
              intent = model.intent;
              engine = "qwen";
            }
          }
        } catch {
          // A local Ollama timeout can still use the on-device result.
        }
      }
      let spoken = "";
      await write(
        "Saathi",
        (d) => {
          const result = direct || answerLive(withSharedTickets(d, shared.inbox, role), resolved.question, intent, lang);
          const answer =
            !direct && d.lengthMode === "Short" ? result.text.split("\n")[0] : result.text;
          d.chat.unshift({
            thread,
            s,
            contextQuestion: resolved.question,
            intent,
            answer,
            language: lang,
            ...(turn && { voiceTurn: true }),
            source: result.source,
            dest: result.path,
            engine,
          });
          if ((d.activeThread || "original") === thread && !d.mute)
            spoken = answer;
        },
        true,
      );
      if (spoken && location.hash === "#/saathi") voice(spoken, false, lang);
    } finally {
      inFlight.current = false;
      think(false);
    }
  }
  const [draft, setDraft] = useState("");
  const topics: any[] = personal
    ? [
        ["Bills", ReceiptText],
        ["Savings", PiggyBank],
        ["Tickets", Ticket],
        ["Weekly summary", ChartColumn],
      ]
    : [
        ...(u.sales
          ? [
              ["Sales today", TrendingUp],
              ["Settlements", Landmark],
              ["Payment mix", ChartPie],
            ]
          : []),
        ...(u.khata ? [["Late customers", Clock3]] : []),
        ["Bills", ReceiptText],
        ["Savings", PiggyBank],
      ];
  const [allTopics, moreTopics] = useState(false);
  const chips = (
    <div className="topics">
      {topics.slice(0, allTopics ? topics.length : 4).map(([label, Icon]) => (
        <button
          key={label}
          onClick={() => {
            label === "Weekly summary"
              ? go("summary")
              : ask(t(label), topicIntents[label]);
          }}
        >
          <span>
            <Icon size={21} strokeWidth={2} />
          </span>
          <ArrowUpRight size={16} className="jump" />
          <b>{t(label)}</b>
        </button>
      ))}
    </div>
  );
  function editor(k: string, x: any = {}) {
    let goal = k === "savings",
      cust = k === "customers";
    modal(
      form(
        <>
          <h2>
            {t(x.id ? "Edit" : "Add")} · {t(goal ? "Savings" : "Khata")}
          </h2>
          {field(cust || goal ? "Name" : "Item", x.name || x.item)}
          {cust
            ? field("Phone", "", "tel", { pattern: "[0-9]{10}" })
            : field(
                goal ? "Target" : "Amount",
                x.target || x.amount,
                "number",
                { min: x.saved || 1 },
              )}
          {goal
            ? field("Deadline", x.deadline || date(30), "date", { min: date() })
            : !cust && field("Note", x.note, "text", { required: false })}
        </>,
        (v: any) => {
          let y = goal
            ? {
                userId: u.id,
                name: v.Name,
                target: v.Target,
                saved: x.saved || 0,
                deadline: v.Deadline,
              }
            : cust
              ? { name: v.Name, phone: v.Phone, merchantId: u.id }
              : {
                  item: v.Item,
                  amount: v.Amount,
                  note: v.Note,
                  customerId: rid,
                  date: x.date || date(),
                  type: x.type || "Credit",
                };
          write(k, (d) =>
            x.id
              ? Object.assign(
                  d[k].find((r: any) => r.id === x.id),
                  y,
                )
              : d[k].unshift({ ...y, id: id() }),
          );
          modal(null);
        },
      ),
    );
  }
  function fund(g: any) {
    const add = (n: number) =>
      confirm(money(n) + " → " + g.name, () => {
        write(
          "Savings",
          (d) => {
            let y = d.savings.find((x: any) => x.id === g.id);
            if (!y || !Number.isFinite(n) || n <= 0 || y.saved + n > y.target)
              throw Error("Goal changed. Check the remaining amount.");
            y.saved += n;
            if (y.saved === y.target) {
              celebrate(true);
              setTimeout(() => celebrate(false), 3000);
              d.chat.unshift({
                thread: db.activeThread || "original",
                answer: t("Goal complete") + " · " + g.name,
                source: "Savings",
              });
              say("Goal complete");
            }
          },
          g.saved + n === g.target,
        );
      });
    modal(
      <>
        <h2>
          {t("Add money")} · {g.name}
        </h2>
        <div className="chips">
          {[...new Set([100, 500, 1000, g.target - g.saved])]
            .filter((n) => n <= g.target - g.saved)
            .map((n) => (
              <button key={n} onClick={() => add(n)}>
                {money(n)}
              </button>
            ))}
        </div>
        {form(
          field("Amount", "", "number", { max: g.target - g.saved }),
          (v: any) => add(v.Amount),
        )}
      </>,
    );
  }
  function card(x: any, k: string) {
    let goal = k === "savings";
    return (
      <section className={goal ? "goalCard" : "entryCard"} key={x.id}>
        <h3>
          {goal && (
            <i className="symbol">
              <PiggyBank size={20} />
            </i>
          )}
          {t(x.name || x.item)}{" "}
          {goal ? null : badge(x.type === "Credit" ? "Due" : "Paid")}
        </h3>
        <h2>
          {money(goal ? x.saved : x.amount)}{" "}
          {goal && <small>/ {money(x.target)}</small>}
        </h2>
        {goal && (
          <div className="goalTrack">
            <progress aria-label={t(x.name)} value={x.saved} max={x.target} />
            <b>{Math.round((100 * x.saved) / Math.max(1, x.target))}%</b>
          </div>
        )}
        <small>
          {x.deadline || x.date} {x.note}
        </small>
        <div className="chips">
          {goal
            ? x.saved < x.target
              ? btn("Add money", () => fund(x))
              : badge("Goal complete")
            : x.type === "Credit" &&
              btn("Mark paid", () =>
                confirm(money(x.amount), () =>
                  write(
                    "Paid",
                    (d) =>
                      (d.entries.find((z: any) => z.id === x.id).type = "Paid"),
                  ),
                ),
              )}
          {btn("Edit", () => editor(k, x), "")}
          {btn(
            "Delete",
            () =>
              confirm("Delete", () =>
                write(
                  "Delete",
                  (d) => (d[k] = d[k].filter((z: any) => z.id !== x.id)),
                ),
              ),
            "red",
          )}
        </div>
      </section>
    );
  }
  function bill(x: any) {
    return renderBill(x, false);
  }
  function reviewBill(x: any) {
    return renderBill(x, true);
  }
  function renderBill(x: any, review: boolean) {
    const show = () =>
      x.status === "Paid"
        ? detail(x)
        : confirm(
            t("Pay") + " " + money(x.amount),
            () =>
              modal(
                form(
                  <>
                    <h2>
                      {x.provider} · {money(x.amount)}
                    </h2>
                    {field("Demo PIN • 4 digits", "", "password", {
                      inputMode: "numeric",
                      pattern: "[0-9]{4}",
                    })}
                  </>,
                  () => {
                    write("Bill paid", (d) => {
                      const bill = d.bills.find((b: any) => b.id === x.id);
                      if (bill.status !== "Paid") {
                        bill.status = "Paid";
                        pilotEvent(d, personal, "bill");
                      }
                    });
                    modal(
                      <center>
                        <CheckCircle2 size={64} color="#15914c" />
                        <h2>
                          {money(x.amount)} · {t("Paid")}
                        </h2>
                        {btn("Done", () => modal(null))}
                      </center>,
                    );
                  },
                  "Pay",
                ),
              ),
            <>
              <p>
                {x.provider} · {t("Due")} {x.dueDate}
              </p>
              <small>{t("Demo money only")}</small>
              {btn("Cancel", () => modal(null), "link")}
            </>,
          );
    if (review) {
      show();
      return null;
    }
    return row(
      t(x.type),
      x.provider + " · " + x.dueDate,
      <>
        {money(x.amount)}
        <small>{badge(x.status)}</small>
      </>,
      show,
      ({ Electricity: Zap, Phone: Smartphone, Gas: Flame, DTH: Tv } as any)[
        x.type
      ],
      x.id,
    );
  }
  const reminder = (c: any) =>
    modal(
      form(
        field(
          "Note",
          c.name +
            ", " +
            money(bal(c)) +
            " " +
            t("Due") +
            ". " +
            t("Pay") +
            " — " +
            u.store,
        ),
        (v: any) => {
          write(
            "Reminder",
            (d) =>
              (d.customers.find((z: any) => z.id === c.id).reminder = v.Note),
          );
          modal(null);
        },
        "Send",
      ),
    );
  const weekly = [
    ...(!personal && u.sales
      ? [
          t("Transactions") +
            " · " +
            money(
              sum(
                db.transactions.filter(
                  (x: any) =>
                    x.status === "Success" &&
                    x.createdAt >= date(-6) &&
                    x.createdAt <= date(),
                ),
              ),
            ),
        ]
      : []),
    t("Bills") + " · " + money(sum(bills)),
    t("Savings") +
      " · " +
      money(db.savings.reduce((s: number, g: any) => s + g.saved, 0)),
    ...(!personal && u.khata
      ? [t("Khata") + " · " + due.length + " " + t("Due")]
      : []),
  ].join("\n");
  function listing(data: any[], render: any, by: string | false = "status", options: {
    searchText?: (item: any) => string;
    emptyMessage?: string;
  } = {}) {
    let a = data.filter(
      (x) =>
        (options.searchText ? options.searchText(x) : JSON.stringify(x)).toLowerCase().includes(q.trim().toLowerCase()) &&
        Object.keys(filters).every((k) => !filters[k] || x[k] === filters[k]),
    );
    if (rev) a.reverse();
    return (
      <>
        <div className="findbar">
          <label className="searchBox">
            <Search size={17} />
            <input
              type="search"
              placeholder={t("Search")}
              aria-label={t("Search")}
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          {by && data[0]?.[by] && filterBy(data, by)}
          <button
            type="button"
            onClick={() => reverse(!rev)}
            className="sort"
            aria-label={rev ? "Sort ascending" : "Sort descending"}
            aria-pressed={rev}
          >
            {rev ? (
              <ArrowUpNarrowWide size={19} />
            ) : (
              <ArrowDownWideNarrow size={19} />
            )}
          </button>
        </div>
        {loading ? (
          <div className="skeleton" role="status" aria-label="Loading">
            <i />
            <i />
            <i />
          </div>
        ) : a.length ? (
          a.map(render)
        ) : options.emptyMessage ? (
          <p className="noReceipts" role="status">{t(options.emptyMessage)}</p>
        ) : (
          empty()
        )}
      </>
    );
  }
  function filterBy(data: any[], k: string) {
    return (
      <select
        key={k}
        aria-label={k}
        value={filters[k] || ""}
        onChange={(e) => filter({ ...filters, [k]: e.target.value })}
      >
        <option value="">{t(k === "status" ? "Status" : k)}</option>
        {Array.from(new Set<string>(data.map((x) => x[k]))).map((x) => (
          <option key={x} value={x}>
            {t(x)}
          </option>
        ))}
      </select>
    );
  }
  const tile = (k: string) => {
    let Icon = icons[k];
    return (
      <button
        key={k}
        aria-current={p === k ? "page" : undefined}
        className={p === k ? "active" : ""}
        onClick={() => (p === k ? window.scrollTo(0, 0) : go(k))}
      >
        <i>
          <Icon size={22} strokeWidth={p === k ? 2.3 : 1.8} />
        </i>
        {t(names[k])}
      </button>
    );
  };
  const head = (k: string) => (
    <button className="heading" onClick={() => go(k)}>
      {t(names[k])}
      <ChevronRight />
    </button>
  );
  const shortcut = (label: string, Icon: any, fn: any) => (
    <button key={label} onClick={fn}>
      <i>
        <Icon strokeWidth={1.9} size={23} />
      </i>
      {t(label)}
    </button>
  );
  function qr() {
    modal(
      <center className="qrSheet">
        <img src={logo} alt="Saathi" />
        <h2>{u.store}</h2>
        <div className="qrFrame">
          <QRCodeSVG value={"SAATHI-DEMO-ONLY-" + u.id} size={198} />
        </div>
        <p>Demo QR · No real payments</p>
        {btn("Request Money", request)}
      </center>,
    );
  }
  function request() {
    modal(
      form(
        <>
          <h2>{t("Create demo payment link")}</h2>
          {field("Amount", "", "number", { max: 100000 })}
          {field("Note", "", "text", { required: false })}
          {(db.links || []).map((x: any) => (
            <p key={x.id}>
              {money(x.amount)} · {x.note}
              <small>demo.invalid/{x.id}</small>
            </p>
          ))}
        </>,
        (v: any) => {
          let code = id();
          write("Payment link", (d) => {
            d.links ||= [];
            d.links.unshift({ id: code, amount: v.Amount, note: v.Note });
          });
          modal(
            <>
              <h2>{money(v.Amount)}</h2>
              <p>Demo link · Cannot collect funds</p>
              <input readOnly value={"https://demo.invalid/" + code} />
              {btn("Copy link", async () => {
                try {
                  await navigator.clipboard.writeText(
                    "https://demo.invalid/" + code,
                  );
                  say("Copied");
                } catch {
                  say("Select link to copy");
                }
              })}
            </>,
          );
        },
        "Create demo payment link",
      ),
    );
  }
  function SaveBanner() {
    return (
      <button
        className="feature saving"
        onClick={() => (p === "savings" ? editor("savings") : go("savings"))}
      >
        <strong>{t("Save a little every week")}</strong>
        <PiggyBank size={70} />
        <span>
          {t(p === "savings" ? "Add" : "Savings")} <ChevronRight size={15} />
        </span>
      </button>
    );
  }

  const currentTicket = mine.find(
    (v: any) => v.settlementId === "S0" && v.status !== "Withdrawn",
  );
  const attention = db.alerts[0];
  const savingGoal = db.savings.find((g: any) => g.saved < g.target);
  const deposits = db.settlements.filter((settlement: any) => settlement.date <= todayDate).map((settlement: any) => ({
    settlement, check: checkSettlement(settlement, mine),
  })) as {settlement: any; check: ReturnType<typeof checkSettlement>}[];
  const needsDepositReview = deposits.filter(({check}) => check.review);
  const depositsInSupport = deposits.filter(({check}) => check.ticket);
  const recentDepositReview = needsDepositReview[0];
  const listView = new URLSearchParams(locationInfo.search).get("view");
  const ticketViews = [
    {id:"all", label:"All tickets", tickets:[...mine]},
    {id:"open", label:"Open tickets", tickets:mine.filter((item:any) => ["Received","Checking"].includes(item.status))},
    {id:"resolved", label:"Resolved", tickets:mine.filter((item:any) => item.status === "Resolved")},
    {id:"closed", label:"Closed", tickets:mine.filter((item:any) => item.status === "Closed")},
    {id:"withdrawn", label:"Withdrawn", tickets:mine.filter((item:any) => item.status === "Withdrawn")},
  ];
  const ticketView = ticketViews.find(view => view.id === listView) || ticketViews[0];
  const pendingPayments = db.transactions
    .filter((payment: any) => payment.merchantId === u.id && payment.status === "Pending")
    .sort(newestPaymentFirst);
  const showPendingPayments = !personal && listView === "pending";
  const displayedDeposits = listView === "review" ? needsDepositReview
    : listView === "support" ? depositsInSupport : deposits;
  function preferences() {
    modal(
      form(
        <>
          <h2>{t("AI settings")}</h2>
          <label>
            {t("Language")}
            <select name="locale" defaultValue={l}>
              {Object.keys(langs).map((x) => (
                <option key={x} value={x}>
                  {langs[x]}
                </option>
              ))}
            </select>
          </label>
          {localModelAvailable &&
            field("Answer mode", db.mode || "Local AI", [
              "Local AI",
              "Instant",
            ])}
          <small>
            {localModelAvailable
              ? "Qwen 3 · Ollama · 127.0.0.1"
              : t("On-device AI")}{" "}
            · {t("No cloud")}
          </small>
          {field("Reply length", db.lengthMode || "Detailed", [
            "Short",
            "Detailed",
          ])}
          {field("Voice", db.mute ? "Off" : "On", ["On", "Off"])}
          {field("Speed", db.speed || "Normal", ["Slow", "Normal", "Fast"])}
          {btn("Consent", () => go("profile"), "link")}
        </>,
        (v: any) => {
          stopSpeaking();
          write("AI settings", (d) => {
            d.language = v.locale;
            d.users[0].language = v.locale;
            d.mute = v.Voice === "Off";
            if (localModelAvailable) d.mode = v["Answer mode"];
            d.lengthMode = v["Reply length"];
            d.speed = v.Speed;
          });
          msg(tr(v.locale, "Done"));
          modal(null);
        },
      ),
    );
  }
  function notifications() {
    modal(
      <>
        <h2>{t("Notifications")}</h2>
        {db.alerts.map((a: any) =>
          row(
            a.id,
            a.text,
            badge("Resolved"),
            () => go("tickets/" + a.id),
            CircleCheckBig,
          ),
        )}
        {!db.alerts.length && <p>{t("No new alerts")}</p>}
        {btn("Tickets", () => go("tickets"))}
      </>,
    );
  }
  const home = personal ? (
    <>
      <section className="personalHello">
        <Avatar />
        <h2>
          {t("Hello")}, {u.name.split(" ")[0]}
        </h2>
        <small>{t("Demo money only")}</small>
      </section>
      <section className="nextBill">
        <h3>{t(nextBill ? "Your next bill" : "All bills paid")}</h3>
        {nextBill && (
          <>
            <p>
              {t(nextBill.type)} · {nextBill.provider}
            </p>
            <h2>{money(nextBill.amount)}</h2>
            <p>
              {t("Due")} · {nextBill.dueDate}
            </p>
            <div className="chips">
              {btn(
                "Listen",
                () =>
                  voice(
                    [
                      t(nextBill.type),
                      nextBill.provider,
                      money(nextBill.amount),
                      t("Due"),
                      nextBill.dueDate,
                      t("Demo money only"),
                    ].join(". "),
                    true,
                  ),
                "",
              )}
              {btn("Review bill", () => reviewBill(nextBill))}
            </div>
          </>
        )}
        {btn("Bills", () => go("bills"), "link")}
      </section>
      <section>
        {row(t("Savings"), t("Target"), null, () => go("savings"), PiggyBank)}
        {row(t("Ask Saathi"), langs[l], null, () => go("saathi"), AudioLines)}
      </section>
      {btn("Weekly summary", () => go("summary"))}
    </>
  ) : (
    <div className="merchant">
      <div className="salesArt">
        <button
          className="daily"
          onClick={() => {
            if (u.sales) {
              go("saathi");
              ask(t("Sales today"), "transactions");
            } else go("transactions");
          }}
        >
          <span>
            {t("Sales today")} <ChevronRight size={16} />
          </span>
          <b>
            <Amount n={total} />
          </b>
          <small>
            <span>
              <i />
              {paymentCount(paid.length, t)}
            </span>
            <span>
              <i />
              {pending.length} {t("Pending")}
            </span>
          </small>
        </button>
      </div>
      <div className="primaryActions">
        {shortcut("Show QR", ScanQrCode, qr)}
        {shortcut("Check deposit", Landmark, () => go("settlements"))}
        {shortcut("Pending payments", Clock3, () => go("transactions?view=pending"))}
        {u.sales
          ? shortcut("Payment mix", ChartPie, () => go("paymentmix"))
          : shortcut("View report", ChartNoAxesCombined, () => go("summary"))}
      </div>
      <div className="receipts">
        <button className="receiptsTop" onClick={() => go("transactions")}>
          <b>{t("Recent payments")}</b>
          <span>
            {t("View all")}
            <ChevronRight size={16} />
          </span>
        </button>
        {recentPayments.map((x: any) => (
          <button className="receiptLine" key={x.id} onClick={() => detail(x)}>
            <Initials
              name={
                db.customers.find((c: any) => c.id === x.customerId)?.name ||
                x.id
              }
              received
            />
            <span>
              {db.customers.find((c: any) => c.id === x.customerId)?.name ||
                x.id}
              <small>
                {t(x.method)} · {paymentLabel(x)}
              </small>
            </span>
            <b>+{money(x.amount)}</b>
          </button>
        ))}
        {attention ? (
          <button
            className="notice"
            onClick={() => go("tickets/" + attention.id)}
          >
            <CircleCheckBig />
            <span>
              {t("Resolved")} · {attention.id}
              <small>{attention.text}</small>
            </span>
            <ChevronRight />
          </button>
        ) : currentTicket && currentTicket.status !== "Closed" ? (
          <section className="track">
            {row(
              t("Tickets") + " · " + currentTicket.id,
              t(currentTicket.reason),
              badge(currentTicket.status),
              () => go("tickets/" + currentTicket.id),
              Ticket,
            )}
          </section>
        ) : u.sales && recentDepositReview ? (
          <div className="saathiband difference">
            <div>
              <button onClick={() => go("settlements/" + recentDepositReview.settlement.id)}>
                <i>
                  <Landmark size={18} />
                </i>
                <strong>
                  {t("Review deposit")}
                </strong>
                <span>
                  {t("See why")} <ChevronRight size={15} />
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <div className="secondaryActions">
        {shortcut("Bills", ReceiptText, () => go("bills"))}
        {shortcut("Savings", PiggyBank, () => go("savings"))}
        {shortcut("Tickets", Ticket, () => go("tickets"))}
        {shortcut("More", LayoutGrid, () => go("more"))}
      </div>
      <section className="overview">
          {row(
            t("Weekly summary"),
            weekLabel,
            db.weekReviews?.[reviewKey] ? badge("Reviewed") : null,
            () => go("summary"),
            ChartColumn,
          )}
          {bills.length > 0 &&
            row(
              t(bills[0].type),
              t("Due") + " · " + bills[0].dueDate,
              money(bills[0].amount),
              () => go("bills"),
              Zap,
            )}
          {savingGoal &&
            row(
              t(savingGoal.name),
              t("Target") + " · " + money(savingGoal.target),
              money(savingGoal.saved),
              () => fund(savingGoal),
              PiggyBank,
            )}
      </section>
    </div>
  );

  const threadOf = (m: any, index: number) =>
    m.thread ||
    (index < db.chat.length - (db.chatStart || 0) ? "original" : "archive");
  const currentThread = db.activeThread || "original";
  const visibleMessages = db.chat
    .map((m: any, index: number) => ({ ...m, thread: threadOf(m, index) }))
    .filter(
      (m: any) =>
        !(
          (!u.sales || personal) &&
          ["Transactions", "Settlements"].includes(m.source)
        ) &&
        !((!u.khata || personal) && m.source === "Khata") &&
        !(m.source === "Credit" && (personal || !u.offers)),
    );
  const historyItems = visibleMessages.filter(
    (m: any) => m.thread === currentThread,
  );
  const chatEnd = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (p !== "saathi" || (!historyItems.length && !thinking)) return;
    const frame = requestAnimationFrame(() => {
      chatEnd.current?.scrollIntoView({ block: "end", behavior: "auto" });
    });
    return () => cancelAnimationFrame(frame);
  }, [p, currentThread, historyItems.length, thinking]);
  function selectThread(key: string) {
    stopSpeaking();
    setDraft("");
    write(
      "Select chat",
      (d) => {
        d.chat.forEach((m: any, i: number) => (m.thread = threadOf(m, i)));
        d.activeThread = key;
      },
      true,
    );
    modal(null);
    window.scrollTo(0, 0);
  }
  function history() {
    const threads = Array.from(
      new Set<string>(visibleMessages.map((m: any) => m.thread)),
    );
    modal(
      <>
        <h2>{t("Chat history")}</h2>
        {threads.length ? (
          threads.map((key) => {
            const items = visibleMessages.filter((m: any) => m.thread === key);
            return row(
              items.find((m: any) => m.s)?.s || t(items[0].source),
              items[0].answer.split("\n")[0],
              items.length,
              () => selectThread(key),
              MessagesSquare,
              key,
            );
          })
        ) : (
          <p>{t("No conversations yet")}</p>
        )}
        {btn("New chat", () => selectThread(id()), "link")}
      </>,
    );
  }
  const chat = (
    <div
      className={
        "dialogue " + (historyItems.length || thinking ? "hasChat" : "")
      }
    >
      <div className="chatRoutes">
        <button onClick={history}>
          <MessagesSquare size={17} />
          {t("Chat history")}
        </button>
        {historyItems.length > 0 && (
          <button onClick={() => selectThread(id())}>
            <Plus size={17} />
            {t("New chat")}
          </button>
        )}
        <button onClick={() => go("records")}>
          <Files size={17} />
          {t("Manage records")}
        </button>
      </div>
      {!historyItems.length && !thinking && (
        <div className="greet">
          <button onClick={() => listen()} aria-label={t("Ask Saathi")}>
            <Avatar />
          </button>
          <h2>
            {t("Hello")}, {u.name.split(" ")[0]}!
          </h2>
          <p>
            {t("What would you like to check?")}
            <br />
            {voiceHint[l] || voiceHint.en}
          </p>
          {role === "merchant" && !linkedDemoSite && <small>AI chat uses your question and recent messages.</small>}
        </div>
      )}
      {historyItems.slice().reverse().map((m: any, i: number) => (
        <div
          className="exchange"
          key={m.thread + "-" + (i + 1)}
        >
          {m.s && <div className="bubble">{m.s}</div>}
          <section className="answer">
            <Orb />
            <div className="answerText" lang={m.language}>
              {m.answer}
            </div>
            {m.voiceTurn && (
              <button className="link" type="button" onClick={() => {
                try { primeVoice(); } catch { /* System voices can still play. */ }
                voice(m.answer, true, m.language);
              }} aria-label={t("Listen") + " · " + langs[m.language]}>
                <Volume2 size={15} /> {langs[m.language]} · {t("Listen")}
              </button>
            )}
            <small>
              <span>
                {t("Source")} · {t(m.source)}
              </span>
              <b>
                {["openai","anthropic","gemini"].includes(m.engine) ?
                  (m.engine === "openai" ? "OpenAI" : m.engine === "gemini" ? "Gemini" : "Claude") + (m.source === "Saathi" ? "" : " · " + t("Demo data"))
                  : m.engine === "local-fallback" ? t("Demo data") + " · Local answer" : m.engine ? t("Demo data") : m.ai ? "Qwen 3" : "Demo"}
                {m.engine === "qwen" && " · Qwen 3"}
              </b>
            </small>
            {m.dest &&
              btn(
                names[m.dest.split("/")[0]] || m.source,
                () => go(m.dest),
                "link",
              )}
          </section>
        </div>
      ))}
      {thinking && (
        <div className="thinking" role="status" aria-label={t("Thinking…")}>
          <Avatar />
          <i />
          <i />
          <i />
        </div>
      )}
      <div ref={chatEnd} className="chatEnd" aria-hidden="true" />

      {historyItems.length ? (
        <details className="otherTopics">
          <summary>{t("What would you like to check?")}</summary>
          {chips}
        </details>
      ) : (
        chips
      )}
      <div className="helpLine">
        {sharedRole === "merchant" && !judgeMode && !linkedDemoSite &&
          <button type="button" onClick={() => go("customer")}>{localCopy("supportLink",l)}</button>}
        {topics.length > 4 &&
          historyItems.length === 0 &&
          btn(
            allTopics ? "Show less" : "More",
            () => moreTopics(!allTopics),
            "link",
          )}
        <button className="support" onClick={() => ticket()}>
          <Headset size={18} />
          {t("Talk to a person")}
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="dock">
        {voiceStatus.phase !== "idle" && <div className="voiceStatus">
          <span role="status" aria-live="polite">{voiceStatus.message}</span>
          <div>
            {voiceStatus.phase === "setup" && <button type="button" onClick={() => listen(true)}>Download &amp; start</button>}
            {voiceStatus.phase === "uncertain" && <select aria-label="Language of this recording" defaultValue=""
              onChange={e => microphone.current?.retryLanguage(e.target.value)}>
              <option value="" disabled>Recording language</option>
              {Object.keys(langs).filter(code => code !== "mix").map(code => <option key={code} value={code}>{langs[code]}</option>)}
            </select>}
            <button type="button" onClick={() => microphone.current?.cancel()}>{t(voiceStatus.phase === "error" ? "Close" : "Cancel")}</button>
          </div>
        </div>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (thinking) return;
            if (draft.trim()) {
              microphone.current?.cancel();
              ask(draft);
              setDraft("");
            } else listen();
          }}
        >
          <MessagesSquare size={21} />
          <input
            id="question"
            autoComplete="off"
            maxLength={350}
            aria-label={t("Tap to type")}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("Ask about your demo data")}
          />
          <button
            disabled={thinking || (!draft.trim() && ["loading", "permission", "processing"].includes(voiceStatus.phase))}
            className={draft.trim() ? "sending" : "speaking"}
            aria-label={draft.trim() ? t("Send") : voiceStatus.phase === "listening" ? "Finish recording" : t("Ask Saathi")}
            aria-pressed={draft.trim() ? undefined : voiceStatus.phase === "listening"}
          >
            {draft.trim() ? <ArrowUp /> : <Mic size={23} />}
          </button>
        </form>
      </div>
    </div>
  );
  const s = db.settlements.find((x: any) => x.id === rid),
    customer = db.customers.find((x: any) => x.id === rid),
    offer = db.credit[0];
  function breakdown(x: any) {
    const check = checkSettlement(x, mine);
    let linked = mine.find(
      (v: any) =>
        v.settlementId === x.id &&
        ["Received", "Checking", "Resolved"].includes(v.status),
    );
    return (
      <>
        <section className="settlementSlip">
          <small>
            {x.id} · {x.date}
          </small>
          <h1>{money(x.net)}</h1>
          {x.adjustment > 0 && <p>Support adjustment +{money(x.adjustment)}</p>}
          {badge(x.status)}
          {[
            ["Gross sales", "gross", "Before deductions"],
            ["MDR", "mdr", "Fee for accepting digital payments"],
            ["GST", "gst", "Tax on the fee"],
            ["Refunds", "refunds", "Returned to customers"],
            ["Chargebacks", "chargebacks", "Reversed by the bank"],
            ["Holds", "holds", "Temporarily held"],
          ].map(([title, k, info]) => (
            <div className="row" key={k}>
              <span className="grow">
                {t(title)}
                <small>{t(info)}</small>
              </span>
              {k !== "gross" && x[k] ? "−" : ""}
              {money(x[k])}
            </div>
          ))}
          <div className="deposit-match" aria-label={t("Deposit breakdown")}>
            <div><span>{t("Expected after deductions")}</span><b>{money(check.expected)}</b></div>
            <div><span>{t("Received")}</span><b>{money(x.net)}</b></div>
            {!check.pending && <div><span>{t("Unexplained difference")}</span><b>{money(check.difference)}</b></div>}
          </div>
        </section>
        {linked
          ? btn(t("Tickets") + " · " + linked.id, () =>
              go("tickets/" + linked.id),
            )
          : btn(check.pending ? "Get help" : "This is wrong", () => ticket(x))}
        {!linked && !check.pending && !check.difference &&
          btn(
            "Looks right",
            () => {
              write(
                "Reviewed",
                (d) =>
                  (d.settlements.find((v: any) => v.id === x.id).reviewed =
                    true),
              );
              if (locationInfo.state?.from === "/settlements") nav(-1);
              else nav("/settlements", { replace: true });
            },
            "link",
          )}
      </>
    );
  }

  const open = (x: any) => ["Received", "Checking"].includes(x.status),
    time = (n: number) => new Date(n).toLocaleString("en-IN");
  async function change(
    x: any,
    status: string,
    text: string,
    patch: any = {},
    internal = false,
    appendOnly = false,
    actor?: string,
  ) {
    if (ops) actor = identity.actor;
    if (
      !ops &&
      (internal || status === "Resolved" || Object.keys(patch).length)
    )
      return false;
    const escalateTo = patch.escalateTo;
    const redirectTo = patch.redirectHandoffTo;
    const accept = patch.acceptHandoff === true;
    if (isSharedTicket(x.id)) {
      try {
        const target = appendOnly ? shared.latest(x.id) || x : x;
        const request = {
          ticketId: x.id,
          expectedVersion: target.version,
          actor: ops ? actor : undefined,
        };
        if (patch.correctionReview) await shared.mutate("PATCH",{...request,action:"reviewCorrection",text,...patch.correctionReview});
        else if (patch.reopenAuto) await shared.mutate("PATCH",{...request,action:"reopen",text});
        else if (patch.takeOver) await shared.mutate("PATCH",{...request,action:"takeOver"});
        else if (accept)
          await shared.mutate("PATCH", { ...request, action: "acceptHandoff" });
        else if (redirectTo || escalateTo)
          await shared.mutate("PATCH", {
            ...request,
            action: redirectTo ? "redirectHandoff" : "escalate",
            assignedTo: redirectTo || escalateTo,
            reason: text,
            backupAgent: escalateTo ? patch.backupAgent : undefined,
          });
        else
          await shared.mutate("PATCH", {
            ...request,
            status: appendOnly ? target.status : status,
            text,
            patch,
            internal,
            appendOnly,
          });
        modal(null);
        return true;
      } catch (err) {
        if (ops) throw err;
        say(
          err instanceof Error
            ? err.message
            : "Could not confirm the change. Please retry.",
        );
        return false;
      }
    }
    const event = patch.takeOver ? "Supervisor takeover · "+x.id : accept
      ? "Handoff accepted · " + x.id + " · " + actor
      : redirectTo
        ? "Handoff reassigned · " +
          x.id +
          " · " +
          x.assignedTo +
          " → " +
          redirectTo
        : escalateTo
          ? "Overdue escalation · " +
            x.id +
            " · " +
            (x.assignedTo || "Unassigned") +
            " → " +
            escalateTo
          : patch.assignedTo
            ? "Assign ticket"
            : patch.refund !== undefined
              ? "Approve refund"
              : internal
                ? "Internal ticket update"
                : status === x.status
                  ? "Ticket reply"
                  : status;
    const ok = await write(event, (d) => {
      let y = d.tickets.find((a: any) => a.id === x.id);
      if (!y || y.status !== x.status || y.updatedAt !== x.updatedAt)
        throw Error("Ticket changed. Review the latest status.");
      const handoff = y.handoff;
      if (ops && identity.access === "agent" && !handoff && y.assignedTo !== actor)
        throw Error("Only the assigned agent can update this ticket.");
      if (patch.takeOver) {
        if (!ops || actor !== "Supervisor" || !open(y) || handoff?.state !== "pending" || handoff.fromAgent !== actor ||
            y.assignedTo !== handoff.toAgent || Date.now() < (handoff.acceptDueAt ?? handoff.createdAt+(y.demoSla?60000:1800000)) ||
            !d.messages.some((m:any)=>m.ticketId===y.id && m.id===handoff.id && m.kind==="handoff_redirected"))
          throw Error("Only an overdue supervisor reassignment can be taken over.");
        y.updatedAt=Math.max(Date.now(),y.updatedAt+1);
        y.assignedTo=actor;
        y.handoff={id:crypto.randomUUID(),fromAgent:handoff.toAgent,toAgent:actor,state:"accepted",takenOver:true,createdAt:y.updatedAt,acceptedAt:y.updatedAt};
        d.messages.push({id:y.handoff.id,ticketId:y.id,createdAt:y.updatedAt,internal:true,sender:"support",kind:"supervisor_takeover",
          previousHandoffId:handoff.id,fromAgent:handoff.toAgent,toAgent:actor,text:"Supervisor took over the overdue handoff from "+handoff.toAgent+"."});
        return;
      }
      if (actor === "Supervisor" && handoff && !redirectTo && !(handoff.takenOver && y.assignedTo===actor && status==="Resolved" && !internal && !Object.keys(patch).length))
        throw Error("Choose an agent for this case.");
      if (accept) {
        if (!open(y) || handoff?.state !== "pending")
          throw Error("This ticket has no handoff awaiting acceptance.");
        if (actor !== handoff.toAgent || actor !== y.assignedTo)
          throw Error("Only the receiving agent can accept this handoff.");
        y.updatedAt = Math.max(Date.now(), y.updatedAt + 1);
        handoff.state = "accepted";
        handoff.acceptedAt = y.updatedAt;
        d.messages.push({
          id: id(),
          ticketId: y.id,
          createdAt: y.updatedAt,
          internal: true,
          sender: "support",
          kind: "handoff_accepted",
          handoffId: handoff.id,
          fromAgent: handoff.fromAgent,
          toAgent: actor,
          text: handoff.returnedFrom
            ? actor + " took back the ticket."
            : actor + " accepted the handoff from " + handoff.fromAgent + ".",
        });
        return;
      }
      if (!redirectTo && ops && handoff && open(y)) {
        if (handoff.state !== "accepted")
          throw Error("The receiving agent must accept this handoff first.");
        if (actor !== y.assignedTo)
          throw Error(
            "Only the assigned agent can update this handed-off ticket.",
          );
        if (patch.assignedTo !== undefined)
          throw Error("To move this case again, escalate it to another agent.");
      }
      if (redirectTo || escalateTo) {
        const next = redirectTo || escalateTo;
        const acceptanceWindow = y.demoSla ? 60000 : 1800000;
        if (redirectTo) {
          if (
            !open(y) ||
            handoff?.state !== "pending" ||
            y.assignedTo !== handoff.toAgent
          )
            throw Error("This handoff is no longer awaiting acceptance.");
          if (
            !actor ||
            actor !==
              (handoff.supervisorReview ? "Supervisor" : handoff.fromAgent)
          )
            throw Error("Only the sending agent can reassign this handoff.");
          if (
            !handoff.supervisorReview &&
            !handoff.returnedFrom &&
            !(
              Date.now() >=
              (handoff.acceptDueAt ?? handoff.createdAt + acceptanceWindow)
            )
          )
            throw Error("The acceptance deadline has not passed.");
        } else {
          if (
            !open(y) ||
            !Number.isFinite(y.slaDueAt) ||
            y.slaDueAt >= Date.now()
          )
            throw Error(
              "Only open tickets past their response deadline can be escalated.",
            );
          if (!actor || actor !== y.assignedTo)
            throw Error("Only the assigned agent can escalate this ticket.");
        }
        if (
          !d.agents.some((agent: any) => agent.name === next) ||
          y.assignedTo === next ||
          actor === next
        )
          throw Error("Choose a different receiving agent.");
        const backupAgent = escalateTo ? patch.backupAgent : undefined;
        if (
          backupAgent !== undefined &&
          (backupAgent === actor ||
            backupAgent === next ||
            !d.agents.some((a: any) => a.name === backupAgent))
        )
          throw Error(
            "Choose a backup agent other than the sender and recipient.",
          );
        const reason = text.trim();
        if (!reason || reason.length > 400)
          throw Error("Enter a handoff reason of up to 400 characters.");
        y.assignedTo = next;
        y.priority = "High";
        y.updatedAt = Math.max(Date.now(), y.updatedAt + 1);
        y.handoff = {
          id: crypto.randomUUID(),
          state: "pending",
          fromAgent: actor,
          toAgent: next,
          createdAt: y.updatedAt,
          acceptDueAt: y.updatedAt + acceptanceWindow,
          ...(backupAgent ? { backupAgent } : {}),
        };
        d.messages.push({
          id: y.handoff.id,
          ticketId: y.id,
          createdAt: y.updatedAt,
          internal: true,
          sender: "support",
          kind:
            redirectTo && handoff.supervisorReview
              ? "supervisor_assigned"
              : redirectTo
                ? "handoff_redirected"
                : "escalation",
          fromAgent: actor,
          toAgent: next,
          reason,
          ...(redirectTo
            ? { previousHandoffId: handoff.id, previousAgent: handoff.toAgent }
            : {}),
          text: redirectTo
            ? actor +
              " reassigned the unaccepted handoff from " +
              handoff.toAgent +
              " to " +
              next +
              ". " +
              reason
            : "Overdue escalation · " + actor + " → " + next + " · " + reason,
        });
        return;
      }
      const settlement = d.settlements.find(
        (s: any) =>
          s.id === y.settlementId && (s.merchantId || "M0") === y.merchantId,
      );
      if (
        patch.assignedTo &&
        !d.agents.some((a: any) => a.name === patch.assignedTo)
      )
        throw Error("Choose an available agent.");
      if (
        patch.refund !== undefined &&
        (!open(y) ||
          !settlement ||
          !Number.isFinite(patch.refund) ||
          patch.refund <= 0 ||
          patch.refund > y.amount ||
          y.adjusted)
      )
        throw Error("Review the ticket amount and linked settlement.");
      if (
        status === "Resolved" &&
        x.status !== status &&
        y.refund &&
        !y.adjusted
      ) {
        if (
          !settlement ||
          !Number.isFinite(y.refund) ||
          y.refund <= 0 ||
          y.refund > y.amount
        )
          throw Error("Review the approved refund and linked settlement.");
        settlement.net += y.refund;
        settlement.adjustment = (settlement.adjustment || 0) + y.refund;
        y.adjusted = y.refund;
      }
      Object.assign(y, patch, {
        status,
        updatedAt: Math.max(Date.now(), y.updatedAt + 1),
      });
      if (status === "Withdrawn" && handoff?.state === "pending")
        delete y.handoff;
      d.messages.push({
        ticketId: x.id,
        id: id(),
        sender: ops ? "support" : "merchant",
        internal,
        text,
        createdAt: Date.now(),
      });
      if (
        status === "Resolved" &&
        x.status !== status &&
        x.merchantId === u.id
      ) {
        let body = y.adjusted
          ? money(y.adjusted) +
            " " +
            t("added back. It will reach your account in 1 working day.")
          : text;
        d.alerts.unshift({ id: x.id, text: body });
        d.chat.unshift({
          thread: db.activeThread || "original",
          answer: body,
          source: "Tickets",
          dest: "tickets/" + x.id,
        });
      }
      if (!open(y) && status !== "Resolved")
        d.alerts = d.alerts.filter((a: any) => a.id !== x.id);
    });
    if (ok) modal(null);
    return ok;
  }
  function panel(x: any) {
    if (!x) return empty();
    const message = (k: string) =>
      modal(
        form(
          <>
            {k === "Resolve" && field("Reason")}
            {field("Note")}
          </>,
          (v: any) =>
            change(
              x,
              k === "Resolve" ? "Resolved" : x.status,
              (v.Reason || k) + " · " + v.Note,
              {},
              false,
              k === "Reply" || k === "Note",
            ),
          k,
        ),
      );
    return (
      <>
        <section className="ticketSummary">
          <h2>
            {x.id} {badge(x.status)}
          </h2>
          <p>
            {t(x.reason)} · {money(x.amount)}
          </p>
          {isSharedTicket(x.id) && (
            <p>{t(x.liveDemo ? "Shared with the public Operations demo" : "Private support ticket")}</p>
          )}
          {isSharedTicket(x.id) && x.refund > 0 && (
            <p>
              <b>{money(x.refund)}</b> ·{" "}
              {t(
                x.adjusted ? "Credited to demo settlement" : "Refund approved",
              )}
            </p>
          )}
          <Steps
            labels={["Received", "Checking", "Resolved"].map(t)}
            index={
              x.status === "Received" ? 0 : x.status === "Checking" ? 1 : 2
            }
          />
          <p>{time(x.createdAt)}</p>
          <details>
            <summary>
              {t("Transactions")} · {x.settlementId || x.id}
            </summary>
            <small>
              {x.settlementId}{" "}
              {db.transactions
                .filter(
                  (v: any) =>
                    v.settlementId === x.settlementId &&
                    v.merchantId === x.merchantId,
                )
                .map(
                  (v: any) =>
                    v.id +
                    (ops ? " " + v.createdAt + " " + money(v.amount) : ""),
                )
                .join(" · ")}
            </small>
          </details>
        </section>
        <section className="ticketThread">
          {ticketConversation(x,db.messages,false)
            .map((v: any, i: number) => (
              <p key={i}>
                <small>
                  {v.automated ? "Saathi AI" : v.sender==="merchant" ? x.merchant : v.sender} · {time(v.createdAt)}
                </small>
                {v.sender==="merchant" ? v.text : t(v.text)}
              </p>
            ))}
          {x.automation && <div className="merchant-auto-review">
            <b>Saathi AI · {t(automationState(x.automation.state))}</b>
            {x.automation.payment && <span>{money(x.automation.payment.amountPaise/100)} · {t(automationPaymentState(x.automation.payment.status))}</span>}
            <small>{x.automation.source === "submitted_demo" ? t("Based on the shared demo settlement") : x.automation.source === "verified_records" ? t("Based on verified gateway and bank records") : x.automation.source === "help_guide" ? t("Saathi help guide") : t("An agent will review evidence that Saathi cannot verify")}</small>
          </div>}
          {x.status === "Resolved" && x.automation?.state === "resolved" && btn("Still need help", async()=>{
            try {
              await shared.mutate("PATCH",{action:"reopen",ticketId:x.id,expectedVersion:x.version,text:"The automated answer did not resolve my issue. Please review this case."});
              say("Ticket reopened for support");
            } catch(error) {say(error instanceof Error ? error.message : "Could not reopen the ticket");}
          },"link")}
          {db.alerts.find((a: any) => a.id === x.id)?.text}
          <div className="chips">
            {open(x) && (
              <>
                {btn("Reply", () => message("Reply"))}
                {btn("Note", () => message("Note"), "")}
                {!ops &&
                  btn(
                    "Withdraw",
                    () =>
                      confirm("Withdraw", () =>
                        change(x, "Withdrawn", "Withdrawn"),
                      ),
                    "red",
                  )}
              </>
            )}
            {!ops &&
              x.status === "Resolved" &&
              btn("Confirm", () => change(x, "Closed", "Closed"))}
          </div>
          <small>Audit history retained · {time(x.updatedAt)}</small>
        </section>
      </>
    );
  }
  const [entity, choose] = useState("transactions");
  function records() {
    const model: any = {
      users: {
        name: "",
        phone: "",
        city: "",
        businessType: ["Shop", "Service", "Just paying bills"],
        store: "",
      },
      customers: { name: "", phone: "" },
      entries: {
        customerId: db.customers.map((a: any) => a.id),
        date: date(),
        item: "",
        amount: 1,
        type: ["Credit", "Paid"],
        note: "",
      },
      transactions: {
        amount: 1,
        method: ["UPI", "Card", "Cash-in-khata"],
        status: ["Success", "Pending", "Refunded", "Chargeback"],
        createdAt: date(),
        customerId: db.customers.map((a: any) => a.id),
        settlementId: db.settlements.map((a: any) => a.id),
      },
      settlements: {
        date: date(),
        gross: 1,
        mdr: 0,
        gst: 0,
        refunds: 0,
        chargebacks: 0,
        holds: 0,
        status: ["Paid", "On hold", "Processing"],
      },
      bills: {
        type: ["Electricity", "Phone", "Gas", "DTH"],
        provider: "",
        amount: 1,
        dueDate: date(),
        status: ["Due", "Paid"],
      },
      savings: { name: "", target: 1, saved: 0, deadline: date(30) },
      credit: { amount: 1, tenureMonths: 12, rateNote: "12% flat / year" },
      agents: { name: "", team: "Payments" },
      messages: { ticketId: mine.filter(open).map((a: any) => a.id), text: "" },
      tickets: {},
    };
    const createRecord = (existing?: any) => {
      if (entity === "tickets") return ticket();
      const schema = model[entity];
      if (entity === "messages" && !schema.ticketId.length)
        return say("Raise ticket");
      modal(
        form(
          <>
            <h2>{entity}</h2>
            {Object.keys(schema).map((k) => {
              let value = schema[k];
              return field(
                k,
                existing?.[k] ?? (Array.isArray(value) ? value[0] : value),
                Array.isArray(value)
                  ? value
                  : typeof value === "number"
                    ? "number"
                    : k === "phone"
                      ? "tel"
                      : /^\d{4}-/.test(value)
                        ? "date"
                        : "text",
                k === "phone"
                  ? { pattern: "[0-9]{10}" }
                  : value === 0
                    ? { min: 0 }
                    : { required: k !== "note" },
              );
            })}
          </>,
          (v: any) => {
            if (v.saved > v.target) return say("Check your details");
            if (entity === "messages" && isSharedTicket(v.ticketId)) {
              const ticket = mine.find((x: any) => x.id === v.ticketId);
              if (!ticket || !open(ticket)) return say("Check your details");
              return change(ticket, ticket.status, v.text, {}, false, true);
            }
            if (entity === "settlements") {
              v.expected = v.gross;
              v.net =
                v.gross -
                v.mdr -
                v.gst -
                v.refunds -
                v.chargebacks -
                v.holds +
                (localDB.settlements.find((s: any) => s.id === existing?.id)
                  ?.adjustment || 0);
              if (v.net < 0) return say("Check your details");
            }
            if (!existing && entity === "users")
              Object.assign(v, {
                sales: false,
                khata: false,
                offers: false,
                language: l,
              });
            if (!existing && entity === "messages")
              Object.assign(v, { sender: "merchant", createdAt: Date.now() });
            if (!existing && entity === "credit") v.status = "Offered";
            write((existing ? "Edit " : "Create ") + entity, (d) =>
              existing
                ? Object.assign(
                    d[entity].find((r: any) => r.id === existing.id),
                    v,
                  )
                : d[entity].push({
                    id: id(),
                    merchantId: u.id,
                    userId: u.id,
                    ...v,
                  }),
            );
            modal(null);
          },
        ),
      );
    };
    return (
      <>
        <select
          aria-label="Record type"
          value={entity}
          onChange={(e) => {
            choose(e.target.value);
            filter({});
            query("");
          }}
        >
          {Object.keys(model).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        {btn("Add", () => createRecord())}
        <section>
          {listing(
            entity === "tickets"
              ? mine
              : entity === "messages"
                ? db.messages.filter(
                    (m: any) =>
                      !m.internal &&
                      mine.some((ticket: any) => ticket.id === m.ticketId),
                  )
                : db[entity],
            (x: any) =>
              row(
                x.name || x.provider || x.item || x.id,
                x.text || x.status || x.city || x.date,
                x.amount ? money(x.amount) : x.id,
                () =>
                  entity === "tickets"
                    ? go("tickets/" + x.id)
                    : modal(
                        <>
                          <h2>{x.name || x.item || x.provider || x.id}</h2>
                          {Object.keys(model[entity]).map((k) => (
                            <p key={k}>
                              {t(k)} · {String(x[k] ?? "")}
                            </p>
                          ))}
                          {entity !== "tickets" &&
                            !(
                              entity === "messages" &&
                              isSharedTicket(x.ticketId)
                            ) &&
                            btn("Edit", () => createRecord(x))}
                          {entity !== "tickets" &&
                            !(
                              entity === "messages" &&
                              isSharedTicket(x.ticketId)
                            ) &&
                            btn(
                              "Delete",
                              () => {
                                const referenced =
                                  (entity === "users" && u.id === x.id) ||
                                  (entity === "credit" &&
                                    db.credit[0].id === x.id) ||
                                  (entity === "settlements" &&
                                    (x.id === "S0" ||
                                      db.transactions.some(
                                        (r: any) => r.settlementId === x.id,
                                      ) ||
                                      db.tickets.some(
                                        (r: any) => r.settlementId === x.id,
                                      ))) ||
                                  (entity === "customers" &&
                                    [...db.entries, ...db.transactions].some(
                                      (r: any) => r.customerId === x.id,
                                    )) ||
                                  (entity === "agents" &&
                                    db.tickets.some(
                                      (r: any) => r.assignedTo === x.name,
                                    ));
                                if (referenced) {
                                  say("Record in use");
                                  return;
                                }
                                confirm("Delete", () =>
                                  write(
                                    "Delete " + entity,
                                    (d) =>
                                      (d[entity] = d[entity].filter(
                                        (r: any) => r.id !== x.id,
                                      )),
                                  ),
                                );
                              },
                              "red",
                            )}
                          {btn("Back", () => modal(null), "link")}
                        </>,
                      ),
                Files,
                x.id,
              ),
            Object.keys(model[entity]).find((k) =>
              Array.isArray(model[entity][k]),
            ) || "id",
          )}
        </section>
      </>
    );
  }

  const tabs = (
    <div className="tabs" data-second={p === "settlements"}>
      {btn(
        "Payments",
        () => go("transactions"),
        p === "transactions" ? "chosen" : "",
      )}
      {btn(
        "Bank Settlements",
        () => go("settlements"),
        p === "settlements" ? "chosen" : "",
      )}
    </div>
  );

  const [receipt, showReceipt] = useState<any>(null),
    [expanded, expand] = useState(false),
    [fullDay, showFullDay] = useState(false),
    [paymentDate, selectPaymentDate] = useState<string | null>(null);
  const selectedDate = u.sales && paymentDate ? paymentDate : todayDate;
  const lastPaymentDate = todayDate.startsWith("2026-12-") ? decemberDemoEnd : todayDate;
  const merchantPayments =
    p === "transactions"
      ? db.transactions.filter((x: any) => x.merchantId === u.id && x.status === "Success" && x.createdAt <= lastPaymentDate).sort(newestPaymentFirst)
      : [];
  const dailyPayments = merchantPayments.filter(
    (x: Receipt) => x.createdAt === selectedDate,
  );
  function changeDay(day: string) {
    selectPaymentDate(day === todayDate ? null : day);
    showFullDay(false);
    expand(false);
    query("");
    filter({});
    reverse(false);
  }
  const currentBank =
    demoBanks.find((bank) => bank.id === u.depositBank) ?? demoBanks[0];
  const bankButton = (
    <button
      className="shop"
      type="button"
      aria-haspopup="dialog"
      aria-label={
        t("Change bank account") +
        " · " +
        u.store +
        " · " +
        currentBank.name +
        " •••• " +
        currentBank.last4
      }
      onClick={() => modal("change-bank")}
    >
      <i className="bankGlyph">
        <Landmark size={20} />
      </i>
      <span>
        {u.store || u.name}
        <small>
          {currentBank.name} •••• {currentBank.last4}
        </small>
      </span>
      <em>
        {t("Change")} <ChevronRight size={15} />
      </em>
    </button>
  );
  function receive() {
    const x = {
      id: "TX" + id(),
      merchantId: "M0",
      amount: 250,
      method: "UPI",
      status: "Success",
      createdAt: date(),
      clock: new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      customerId: "C4",
      settlementId: "S0",
    };
    write(
      "Demo receipt",
      (d) => {
        d.transactions.unshift(x);
        pilotEvent(d, personal, "receipt", x.amount);
      },
      true,
    );
    showReceipt(x);
    toggle(false);
    setTimeout(
      () => showReceipt((v: any) => (v?.id === x.id ? null : v)),
      8000,
    );
  }
  useEffect(() => {
    function demoPay(e: MessageEvent) {
      if (
        e.source === window.parent &&
        e.origin === location.origin &&
        e.data === "receive" &&
        p !== "ops"
      )
        receive();
    }
    window.addEventListener("message", demoPay);
    return () => window.removeEventListener("message", demoPay);
  }, [p, db]);
  const closeMore = () =>
    locationInfo.state?.from ? nav(-1) : nav("/home", { replace: true });
  const modules = [
    ...(u.sales && !personal ? [["paymentmix", "Payment mix", ChartPie]] : []),
    ["transactions", "Transactions", WalletCards],
    ["settlements", "Settlements", Landmark],
    ["tickets", "Help & Support", LifeBuoy],
    ["summary", "Weekly summary", ChartColumn],
    ["khata", "Khata", NotebookTabs],
    ["bills", "Bills", ReceiptText],
    ["savings", "Savings", PiggyBank],
    ...(!personal ? [["devices", "Payment equipment", MonitorSpeaker]] : []),
  ] as const;
  const pages: any = {
    paymentmix:
      personal || !u.sales ? (
        btn("Consent", () => go("profile"))
      ) : (
        <>
          <section className="mixPanel">
            <small>{weekLabel}</small>
            <MixChart
              methods={methods}
              count={weekReceipts.length}
              volume={volume}
              t={t}
              money={money}
            />
          </section>
          <section className="feePanel">
            <i className="symbol">
              <Landmark size={19} />
            </i>
            <h3>{t("Fees on deposits")}</h3>
            <p>
              MDR ·{" "}
              {money(
                recentSettlements.reduce((n: number, x: any) => n + x.mdr, 0),
              )}
            </p>
            <small>
              {t("Deposit dates")} · {weekLabel}
            </small>
            {btn("Check deposit", () => go("settlements"), "link")}
          </section>
          <section className="collectPanel">
            <i className="symbol">{service ? <LinkIcon /> : <ScanQrCode />}</i>
            <small>{t(u.businessType)}</small>
            <h3>
              {t(
                service ? "Collect after a service" : "Collect at your counter",
              )}
            </h3>
            <p>
              {t(
                service
                  ? "Preview a demo payment link under Payments."
                  : "Show your QR at checkout. Check the deposit after the sale.",
              )}
            </p>
            {btn(service ? "Payments" : "Show QR", service ? () => go("transactions") : qr)}
          </section>
        </>
      ),
    more: home,
    devices: (
      <section>
        <MonitorSpeaker />
        <h2>{t("Payment equipment")}</h2>
        <p>{u.store}</p>
        {btn("Show QR", qr)}
        {btn("Help & Support", () => go("tickets"), "link")}
      </section>
    ),
    intro: (
      <Launch
        label={t("Home")}
        onFinish={() => nav("/home", { replace: true, state: { launched: true } })}
      />
    ),
    splash: (
      <FeatureTour
        locale={l}
        languages={lang}
        t={t}
        onFinish={() => go("language")}
      />
    ),
    language: (
      <>
        <h2>{t("Choose your language")}</h2>
        <div className="languageGrid">
          {Object.keys(langs).map((k) => (
            <button
              className={"language " + (l === k ? "chosen" : "")}
              aria-pressed={l === k}
              key={k}
              onClick={() => setLang(k)}
            >
              {langs[k]}
              {k === l ? <Check size={17} /> : null}
            </button>
          ))}
        </div>
        {btn("Speak language", listenForInterfaceLanguage, "link")}
        {btn("Continue", () => go("onboarding"))}
      </>
    ),
    onboarding: (
      <>
        <Steps
          index={step}
          labels={["Phone", "Your details", "Consent"].map(t)}
        />
        <section key={step}>
          <h2>
            {step + 1}/3 · {t(["Phone", "Your details", "Consent"][step])}
          </h2>
          {step === 0 ? (
            form(
              <>
                {field("Phone", u.phone, "tel", { pattern: "[0-9]{10}" })}
                {field("Demo OTP • 1234", "", "text", {
                  pattern: "1234",
                  inputMode: "numeric",
                })}
              </>,
              (v: any) => {
                write("Phone", (d) => (d.users[0].phone = v.Phone));
                next(1);
              },
              "Continue",
            )
          ) : step === 1 ? (
            details
          ) : (
            <>
              {personal ? <p>{t("Demo money only")}</p> : switchers}
              {btn("Continue", () => go("home"))}
            </>
          )}
        </section>
      </>
    ),
    home,
    saathi: chat,
    transactions: (
      <div className="paymentOverview">
        {tabs}
        {bankButton}
        {p === "transactions" && !showPendingPayments && (
          <PaymentWeek
            payments={merchantPayments}
            today={todayDate}
            lastDate={lastPaymentDate}
            selected={selectedDate}
            onSelect={changeDay}
            analytics={u.sales}
            money={money}
            locale={l}
            t={t}
          />
        )}
        <section className="activityList paymentDetails">
          {!personal && btn("Create demo payment link", request, "link")}
          {!personal && <div className="deposit-filters" role="group" aria-label={t("Filter payments")}>
            <button type="button" aria-pressed={!showPendingPayments} onClick={() => go("transactions")}>{t("Payments")}</button>
            <button type="button" aria-pressed={showPendingPayments} onClick={() => go("transactions?view=pending")}>
              {t("Pending payments")} <b>{pendingPayments.length}</b>
            </button>
          </div>}
          {showPendingPayments ? <>
            <h3>{t("Pending payments")}</h3>
            {pendingPayments.length ? listing(pendingPayments, tx) : <p>{t("No pending payments")}</p>}
          </> : <>
          <div className="receiptHeading">
            <h3>{t(expanded ? "All transactions" : "Payments")}</h3>
            <button
              type="button"
              className="link"
              aria-expanded={expanded}
              onClick={() => {
                expand(!expanded);
                query("");
                filter({});
                reverse(false);
              }}
            >
              {t(expanded ? "Show less" : "View all")}
              <ChevronDown size={15} />
            </button>
          </div>
          {expanded ? (
            listing(db.transactions.filter((payment: any) => payment.createdAt <= todayDate), tx)
          ) : (
            <>
              {!dailyPayments.length && (
                <p className="noReceipts">{t("No payments this day")}</p>
              )}
              {(fullDay ? dailyPayments : dailyPayments.slice(0, 4)).map(
                (x: any) => (
                  <button
                    className="payline"
                    key={x.id}
                    onClick={() => detail(x)}
                  >
                    <Initials
                      name={
                        db.customers.find((c: any) => c.id === x.customerId)
                          ?.name || x.id
                      }
                      received
                    />
                    <small>{paymentLabel(x)}</small>
                    <span>
                      {db.customers.find((c: any) => c.id === x.customerId)
                        ?.name || x.id}
                    </span>
                    <b>{money(x.amount)}</b>
                    <i>{t(x.method)}</i>
                  </button>
                ),
              )}
              {dailyPayments.length > 4 &&
                btn(
                  fullDay ? "Show less" : "Show more",
                  () => showFullDay(!fullDay),
                  "link",
                )}
            </>
          )}
          </>}
        </section>
      </div>
    ),
    settlements: rid ? (
      s ? (
        breakdown(s)
      ) : (
        empty()
      )
    ) : (
      <section className="activityList">
        {tabs}
        {bankButton}
        <h3>{t("Settlements")}</h3>
        {db.settlements.length > 0 && <>
        <h4>{t("Latest deposit")}</h4>
        <div className="summary">
          <span>
            {t("Gross sales")}
            <b>{money(db.settlements[0].gross)}</b>
          </span>
          <span>
            {t("Recorded deductions")}
            <b>{money(deposits[0].check.deductions)}</b>
          </span>
          <span>
            {t("Received")}
            <b>{money(db.settlements[0].net)}</b>
          </span>
        </div></>}
        <div className="deposit-filters" role="group" aria-label={t("Filter deposits")}>
          {[
            ["", "All deposits", deposits.length],
            ["review", "Needs review", needsDepositReview.length],
            ["support", "In support", depositsInSupport.length],
          ].map(([filter, label, count]) => (
            <button key={filter} type="button" aria-pressed={(listView || "") === filter}
              onClick={() => go("settlements" + (filter ? "?view=" + filter : ""))}>
              {t(String(label))} <b>{count}</b>
            </button>
          ))}
        </div>
        {listing(displayedDeposits.map(({settlement}) => settlement), (x) => {
          const check = checkSettlement(x, mine);
          const status = check.ticket ? "In support" : check.pending ? "Pending" : check.review ? "Needs review" : x.reviewed ? "Reviewed" : "Matches records";
          return row(
            x.date,
            t(status) + " · " + (check.deductions
              ? t("Recorded deductions") + " " + money(check.deductions)
              : t("Expected after deductions") + " " + money(check.expected)),
            money(x.net),
            () => go("settlements/" + x.id),
            Wallet,
            x.id,
          );
        })}
      </section>
    ),
    tickets: rid ? (
      role &&
      isSharedTicket(rid) &&
      !shared.ready &&
      !mine.some((x: any) => x.id === rid) ? null : (
        panel(mine.find((x: any) => x.id === rid))
      )
    ) : (
      <>
        <section className="ticket-history-summary">
          <h2>{t("My tickets")}</h2>
          <p><strong>{mine.length}</strong> {t("Tickets raised")}</p>
        </section>
        {btn("Raise ticket", () => ticket())}
        <div className="deposit-filters" role="group" aria-label={t("Filter tickets")}>
          {ticketViews.map(view => <button key={view.id} type="button" aria-pressed={view.id === ticketView.id}
            onClick={() => go(view.id === "all" ? "tickets" : "tickets?view=" + view.id)}>
            {t(view.label)} <b>{view.tickets.length}</b>
          </button>)}
        </div>
        <section>
          {listing(ticketView.tickets.sort((a:any,b:any)=>(b.createdAt || 0) - (a.createdAt || 0)), (x) =>
            row(
              x.id,
              t(x.reason),
              badge(x.status),
              () => go("tickets/" + x.id),
              Ticket,
              x.id,
            ),
          false, {
            emptyMessage: "No tickets match this view",
            searchText: (item:any) => [item.id,t(item.reason),t(item.status),item.settlementId].filter(Boolean).join(" "),
          })}
        </section>
      </>
    ),
    khata: customer ? (
      <>
        <div className="customerHero">
          <Initials name={customer.name} />
          <h2>
            {customer.name}
            <small>{t("Outstanding")}</small>
          </h2>
          <b>{money(bal(customer))}</b>
        </div>
        {btn("Add", () => editor("entries"))}
        {btn("Send reminder", () => reminder(customer), "link")}
        {listing(
          db.entries.filter((x: any) => x.customerId === rid),
          (x) => card(x, "entries"),
          "type",
        )}
      </>
    ) : (
      <>
        <div className="ledgerTop">
          <div>
            {t("Outstanding")}
            <b>
              <Amount n={due.reduce((n: number, c: any) => n + bal(c), 0)} />
            </b>
          </div>
          <button onClick={() => editor("customers")}>
            <Plus size={17} />
            {t("Customer")}
          </button>
        </div>
        <section>
          {listing(db.customers, (c) =>
            row(
              c.name,
              overdue.includes(c) ? t("Over 3 days") : c.phone,
              money(bal(c)),
              () => go("khata/" + c.id),
              UserRound,
              c.id,
            ),
          )}
        </section>
      </>
    ),
    bills: (
      <>
        <div className="billTotal">
          <div>
            <small>
              {t("Due")} · {bills.length} {t("Bills")}
            </small>
            <b>
              <Amount n={sum(bills)} />
            </b>
          </div>
          <ReceiptText size={46} />
        </div>
        <section>{listing(db.bills, bill)}</section>
      </>
    ),
    savings: (
      <>
        <SaveBanner />
        {listing(db.savings, (x) => card(x, "savings"))}
      </>
    ),
    credit: u.offers ? (
      <section className="creditOffer">
        <HandCoins size={32} aria-hidden="true" />
        <h2>{t("Credit example")}</h2>
        <p>{t("This example does not confirm eligibility or submit an application.")}</p>
        <b>{money(offer.amount)} · {offer.tenureMonths} {t("months")}</b>
        {btn("Weekly summary", () => go("summary"), "link")}
      </section>
    ) : (
      btn("Consent", () => go("profile"))
    ),
    summary: (
      <section>
        <Orb />
        <h2>
          {t("Weekly summary")}
        </h2>
        <small>{weekLabel}</small>
        <div className="weeklyRows">
          {weekly.split("\n").map((line, i) => {
            const [key, value] = line.split(" · ");
            return (
              <div key={i}>
                <span>{key}</span>
                <b>{value}</b>
              </div>
            );
          })}
        </div>
        {!personal && u.sales && (
          <div className="deposit-next-actions" aria-label={t("Deposit follow-ups")}>
            <h3>{t("Deposit follow-ups")}</h3>
            {row(t("Needs review"), null, needsDepositReview.length, () => go("settlements?view=review"), Landmark)}
            {row(t("In support"), null, depositsInSupport.length, () => go("settlements?view=support"), Ticket)}
            {pendingPayments.length > 0 && row(t("Pending payments"), null, pendingPayments.length, () => go("transactions?view=pending"), Clock3)}
          </div>
        )}
        {db.weekReviews?.[reviewKey]
          ? badge("Reviewed")
          : btn(
              "Mark reviewed",
              () =>
                write("Weekly review", (d) => {
                  d.weekReviews ||= {};
                  d.weekReviews[reviewKey] = date();
                }),
              "link",
            )}
        {btn("Play", () => voice(weekly, true))}
        {btn(
          "Share",
          async () => {
            try {
              if (navigator.share) await navigator.share({ text: weekly });
              else {
                await navigator.clipboard.writeText(weekly);
                say("Copied");
              }
            } catch {
              modal(<textarea readOnly value={weekly} />);
            }
          },
          "link",
        )}
        {!personal && u.sales && (
          <>
            <h3>{t("Payment mix")}</h3>
            <p className="whitespace-pre-line">{mix}</p>
            {btn("Payment mix", () => go("paymentmix"), "link")}
          </>
        )}
        {!personal && u.khata && (
          <>
            <h3>
              {t("Late customers")} · {t("Over 3 days")}
            </h3>
            <p className="whitespace-pre-line">{late}</p>
          </>
        )}
        {!personal && u.khata && due.length > 0
          ? btn("Send reminder", () => {
              go("khata/" + (overdue[0] || due[0]).id);
              setTimeout(() => reminder(overdue[0] || due[0]), 200);
            })
          : btn("Savings", () => go("savings"))}
      </section>
    ),
    profile: (
      <>
        <section className="profileHead">
          <Initials name={u.name} />
          <div>
            <h2>{u.name}</h2>
            <p>{personal ? t("Just paying bills") : u.store}</p>
            <small>
              {u.city} · {u.phone}
            </small>
          </div>
          {btn("Edit", () => modal(details), "link")}
        </section>
        <section className="prefs">
          {row(t("My tickets"), t("Tickets raised"), mine.length, () => go("tickets"), Ticket)}
          {row(
            t("AI settings"),
            db.mute ? t("Off") : t("Voice"),
            null,
            preferences,
            Settings2,
          )}
          <div className="row">
            <i>
              <Languages size={21} />
            </i>
            <span className="grow">{t("Language")}</span>
            {lang}
          </div>
          <button
            type="button"
            className="row themeToggle"
            role="switch"
            aria-checked={theme === "dark"}
            onClick={switchTheme}
          >
            <i className="symbol">
              {theme === "dark" ? <Moon size={20} /> : <Sun size={20} />}
            </i>
            <span className="grow">{t("Dark mode")}</span>
            <em className={theme === "dark" ? "on" : ""} />
          </button>
          <details>
            <summary>
              <ShieldCheck size={21} />
              {t("Consent")}
              <ChevronDown size={18} />
            </summary>
            {switchers}
          </details>
        </section>
        <section className="prefs">
          <details>
            <summary>
              <Download size={21} />
              {t("My data")}
              <ChevronDown size={18} />
            </summary>
            {btn(
              "Download data",
              () => {
                let a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(db, null, 2)]),
                );
                a.download = "saathi.json";
                a.click();
              },
              "link",
            )}
            {btn(
              role === "merchant" ? "Reset this device" : "Delete my data",
              () =>
                confirm(
                  "Reset demo?",
                  () => {
                    store.removeItem(key);
                    if (role === "merchant") {
                      forgetSharedMerchant();
                      window.location.replace(merchantURL);
                      return;
                    }
                    useDB.setState(seed(), true);
                    login(false);
                    go("splash");
                  },
                  role === "merchant" && (
                    <p>{t("Shared demo tickets remain in Operations.")}</p>
                  ),
                ),
              "red",
            )}
          </details>
          {btn(
            "Log out",
            () => {
              login(false);
              go("splash");
            },
            "link",
          )}
        </section>
      </>
    ),
    records: p === "records" ? records() : null,
    ops: null,
  };
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!judgeMode || !db.tourStarted || db.tourFinished) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [db.tourStarted, db.tourFinished]);
  const stage = db.tourStep || 0;
  const elapsed = db.tourStarted
    ? Math.max(
        0,
        Math.floor(((db.tourFinished || now) - db.tourStarted) / 1000),
      )
    : 0;
  const clock = (n: number) =>
    Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  async function tourNext() {
    if (stage === 0) {
      await write(
        "Start judge demo",
        (d) => {
          d.tourStarted = Date.now();
          d.tourStep = 1;
        },
        true,
      );
      go("paymentmix");
    }
    if (stage === 1) {
      await write(
        "Switch demo persona",
        (d) => {
          Object.assign(d.users[0], {
            name: "Asha Patil",
            businessType: "Just paying bills",
            sales: false,
            khata: false,
            offers: false,
          });
          d.tourStep = 2;
        },
        true,
      );
      go("home");
    }
    if (stage === 2 && db.bills[0].status === "Paid") {
      await write(
        "Simulate week four",
        (d) => {
          d.pilot.offset = 21;
          d.tourStep = 3;
        },
        true,
      );
      go("bills");
    }
    if (stage === 3) {
      await write(
        "Close observation window",
        (d) => {
          pilotEvent(d, true, "visit");
          d.pilot.offset = 28;
          d.tourStep = 4;
          d.tourFinished = Date.now();
        },
        true,
      );
      login(true);
      go("ops/pilot");
    }
  }
  function replayTour() {
    store.removeItem(key);
    location.hash = "/paymentmix";
    location.reload();
  }
  const tourGuide = judgeMode && p !== "saathi" && (
    <section className="tourGuide">
      <small>JUDGE WALKTHROUGH · DEMO DATA ONLY</small>
      <h2>
        {
          [
            "Three-minute Saathi demo",
            "1 · Merchant payment mix",
            "2 · First bill payment",
            "3 · Week-four return",
            "Pilot results",
          ][stage]
        }
      </h2>
      <p>
        {
          [
            "Follow a merchant’s collections, pay a first practice bill, then see the cohort results in Ops.",
            "0:00–0:45 · Compare UPI and card share below. Open the shop QR if you want to show the collection flow.",
            "0:45–1:55 · Asha is paying her first electricity bill. Review the amount, confirm, then enter any four demo digits.",
            "1:55–2:10 · This simulates Asha reopening Bills on day 22. Advance to day 29 to close the observation window.",
            "2:10–3:00 · Explain the matched merchant share, first-bill completion and week-four returns. Asha is included in the last two metrics.",
          ][stage]
        }
      </p>
      <div>
        <b>{clock(elapsed)} / 3:00</b>
        {stage < 4 ? (
          <button
            disabled={stage === 2 && db.bills[0].status !== "Paid"}
            onClick={tourNext}
          >
            {
              [
                "Start walkthrough",
                "Meet the bill payer",
                "Simulate week 4",
                "Show Ops results",
              ][stage]
            }
          </button>
        ) : (
          <>
            <button onClick={() => go("saathi")}>{t("Ask Saathi")}</button>
            <button onClick={replayTour}>Replay</button>
          </>
        )}
      </div>
    </section>
  );
  const basic =
    !!rid ||
    !["home", "saathi", personal ? "bills" : "khata", "profile"].includes(p);
  if (dedicatedOperations && !judgeMode && p !== "ops") return <Navigate to="/ops" replace />;
  if (!Object.hasOwn(pages, p)) return <Navigate to="/home" replace />;
  return (
    <main
      className={p === "ops" ? "ops-app" : p + (basic ? " inner" : " rootTab")}
      data-route={p}
      data-launched={(p === "home" && locationInfo.state?.launched) || undefined}
      data-detail={!!rid}
      data-personal={personal}
    >
      {p !== "intro" && p !== "splash" && p !== "ops" && (
        <header>
          {p === "home" ? (
            <>
              <button
                className="profileButton"
                aria-label={t("Profile") + " · " + u.name}
                onClick={() => go("profile")}
              >
                {personal ? <Initials name={u.name} /> : <Storefront />}
                <span>
                  <small>
                    {t("Hello")}, {u.name.split(" ")[0]}
                  </small>
                  <b>
                    {personal ? t("Just paying bills") : u.store}
                    <ChevronDown size={14} />
                  </b>
                </span>
              </button>
              <label className="homeLang">
                <Languages size={22} />
                {lang}
              </label>
              <button
                className="alerts"
                aria-label="Notifications"
                onClick={notifications}
              >
                <Bell />
                {db.alerts.length > 0 && <i />}
              </button>
            </>
          ) : (
            <>
              <button
                aria-label={t("Back")}
                onClick={() => {
                  if (p === "onboarding" && step > 0) {
                    next(step - 1);
                    return;
                  }
                  if (
                    locationInfo.state?.from &&
                    p !== "ops" &&
                    locationInfo.state.from !== "/ops"
                  ) {
                    nav(-1);
                    return;
                  }
                  const parent = rid ? p : p === "language" ? "splash" : p === "onboarding" ? "language" : "home";
                  modal(null);
                  nav("/" + parent, { replace: true });
                }}
              >
                <ArrowLeft />
              </button>
              {p === "saathi" ? (
                <div className="chatLogo">
                  <Orb />
                  Saathi
                </div>
              ) : (
                <h3>{t(p === "transactions" ? "Payments" : names[p] || "Home")}</h3>
              )}
              {p === "saathi" && (
                <>
                  <label className="locale">
                    <Languages size={17} />
                    {lang}
                  </label>
                  <button onClick={preferences} aria-label="AI settings">
                    <Settings2 size={21} />
                  </button>
                  <button
                    aria-label={db.mute ? "Unmute voice replies" : "Mute voice replies"}
                    aria-pressed={!!db.mute}
                    className="mute"
                    onClick={() => {
                      stopSpeaking();
                      write("Voice", (d) => (d.mute = !d.mute));
                    }}
                  >
                    {db.mute ? <VolumeX size={21} /> : <Volume2 size={21} />}
                  </button>
                </>
              )}
            </>
          )}
        </header>
      )}
      {p === "ops" ? (
        !judgeMode && serverOperations && !operationsSession ? null :
        <OpsPortal
          db={db}
          path={path}
          go={go}
          auth={auth}
          identity={identity}
          onLogin={(accountId?: string) => login(true, accountId)}
          onLogout={() => {
            void login(false);
            if (!operationsSession) go("ops");
          }}
          write={write}
          change={change}
          liveOps={role === "ops"}
          liveInbox={ops && role && shared.ready ? shared.inbox : null}
          judgeMode={judgeMode}
          tourGuide={tourGuide}
          syncNotice={syncNotice}
          inboxLoading={!!role && !shared.ready && !shared.error}
        />
      ) : (
        <div key={path} className="page">
          {tourGuide}
          {(p === "tickets" || (p === "settlements" && shared.error)) &&
            syncNotice}
          {pages[p] || home}
        </div>
      )}
      {!basic && (
        <nav
          style={
            {
              "--active-index": [
                "home",
                "saathi",
                personal ? "bills" : "khata",
                "profile",
              ].indexOf(p),
            } as React.CSSProperties
          }
        >
          {["home", "saathi", personal ? "bills" : "khata", "profile"].map(
            tile,
          )}
        </nav>
      )}
      {p === "more" && (
        <Sheet onClose={closeMore} label={t("More")} className="moduleOverlay">
          <h2>{t("More")}</h2>
          <div className="moduleGrid">
            {modules.map(([route, label, Icon]: any) => (
              <button key={route} onClick={() => go(route)}>
                <Icon size={22} />
                {t(label)}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === "change-bank" ? (
        <Sheet
          onClose={() => modal(null)}
          label={t("Change bank account")}
          className="bankSheet"
        >
          <BankPicker
            current={currentBank.id}
            t={t}
            onCancel={() => modal(null)}
            onSave={(id) => {
              write("Change demo bank account", (d) => {
                d.users[0].depositBank = id;
              });
              modal(null);
            }}
          />
        </Sheet>
      ) : (
        sheet && (
          <Sheet onClose={() => modal(null)} label={t(names[p] || "Saathi")}>
            {sheet}
          </Sheet>
        )
      )}
      {receipt && (
        <div role="status" className="paymentToast">
          <button
            onClick={() => {
              detail(receipt);
              showReceipt(null);
            }}
          >
            <i>
              <ArrowDownLeft />
            </i>
            <span>
              {t("Payment received")}
              <b>{money(receipt.amount)}</b>
              <small>
                {
                  db.customers.find((c: any) => c.id === receipt.customerId)
                    ?.name
                }{" "}
                · UPI
              </small>
            </span>
          </button>
          <button aria-label="Close payment" onClick={() => showReceipt(null)}>
            <X size={18} />
          </button>
        </div>
      )}
      {toast && (
        <aside role="status" key={toast}>
          <Orb />
          {toast}
        </aside>
      )}
      {party && (
        <div className="party">
          {Array.from({ length: 80 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 100) + "%",
                background: ["#0755aa", "#00b4f5", "#ffad43", "#12b498"][i % 4],
                animationDelay: (i % 11) / 12 + "s",
              }}
            />
          ))}
        </div>
      )}
      {demo && (
        <article className="demo">
          <h3>Demo mode</h3>
          {btn(
            "Reset data",
            () =>
              confirm("Reset?", () => {
                persist({ ...seed(), pilot: seedPilot() });
                toggle(false);
                login(false);
                go("splash");
              }),
            "red",
          )}
          {btn("Receive ₹250 (demo)", receive, "link")}
          {btn("Advance status (demo)", () => advance())}
          {lang}
          <select
            value={p}
            onChange={(e) => {
              go(e.target.value);
              toggle(false);
            }}
          >
            {["splash", ...Object.keys(names)].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {btn("Close", () => toggle(false), "link")}
        </article>
      )}
    </main>
  );
}
function AppEntry() {
  const route = useLocation();
  if (route.pathname === "/customer" && !dedicatedOperations) return <CustomerAssistant key={route.search}/>;
  return <App />;
}
if (!openPhonePreview) createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <AppEntry />
  </HashRouter>,
);
