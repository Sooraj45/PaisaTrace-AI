import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Activity, ArrowLeft, ArrowRight, CalendarDays, ChartNoAxesCombined, ChevronRight, ClipboardList, Headphones, Inbox, LayoutDashboard, LogOut, Menu, ReceiptIndianRupee, Search, ShieldCheck, Sparkles, TicketCheck, UserRound, UsersRound, X } from "lucide-react";
import roster from "./ops-team.json" with {type:"json"};
import TeamWorkload from "./TeamWorkload";
import {ComparisonPhoto,type PhotoSnapshot} from "./PhotoSnapshot";
import logo from "./saathi-logo.png";
import { Pilot, seedPilot } from "./pilot";
import OpsOverview from "./OpsOverview";
import OpsQueue, { type OpsQueueScope } from "./OpsQueue";
import OpsCase from "./OpsCase";
import OpsRefunds from "./OpsRefunds";
import OpsTicketAlerts from "./OpsTicketAlerts";
import OpsMyTickets from "./OpsMyTickets";
import OpsSupportDashboard from "./OpsSupportDashboard";
import OpsAutomation, {OpsAutomationSummary} from "./OpsAutomation";
import { supportFilter, type SupportFilter } from "./supportDashboard";
import { OpsAssistantSession } from "./OpsAssistantSession";
import "./OpsPortal.css";
import {activitySummary,demoDirectoryStore,directoryKey} from "./shopActivity.mjs";

const OpsClients = lazy(() => import("./OpsClients"));
const OpsAssistant = lazy(() => import("./OpsAssistant"));


const sections = [
  {id:"clients",label:"Client",title:"Client directory",icon:UsersRound},
  {id: "dashboard", label: "Dashboard", title: "Support dashboard", icon: LayoutDashboard},
  {id: "", label: "Overview", title: "Operations overview", icon: LayoutDashboard},
  {id: "automation", label: "AI automation", title: "Automatic merchant support", icon: Sparkles},
  {id: "my-tickets", label: "My tickets", title: "My tickets", icon: Inbox},
  {id: "queue", label: "Ticket queue", title: "Ticket queue", icon: ClipboardList},
  {id: "refunds", label: "Refund register", title: "Refund register", icon: ReceiptIndianRupee},
  {id: "pilot", label: "Pilot results", title: "Pilot results", icon: ChartNoAxesCombined},
  {id: "team", label: "Team", title: "Team workload", icon: UsersRound},
  {id: "activity", label: "Activity log", title: "Activity log", icon: Activity},
  {id: "saathi", label: "Saathi AI", title: "Saathi AI", icon: Sparkles},
];
const open = (t: any) => t.status === "Received" || t.status === "Checking";
const queueScope = (value: string|null): OpsQueueScope =>
  value === "live" || value === "overdue" || value === "open" || value === "resolved-today" || value === "payment-follow-ups" ? value : "all";
function queueRoute(scope:OpsQueueScope,agent:string) {
  const params=new URLSearchParams();
  if(scope!=="all") params.set("scope",scope);
  if(agent) params.set("agent",agent);
  return "ops/queue"+(params.size ? "?"+params : "");
}
const agentSections = new Set(["dashboard", "automation", "my-tickets", "saathi", "clients"]);
const demoIds = ["admin@demo", ...roster.map(({name}) => name.toLowerCase()+"@demo")];
const fmtDate = (n: number) => new Date(n).toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric", timeZone:"Asia/Kolkata"});

function Wordmark() {
  const filterId = React.useId();
  return <svg className="ops-saathi-mark" viewBox="0 0 581 171" role="img" aria-label="Saathi">
    <defs><filter id={filterId} colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" x="0" y="0" width="581" height="171">
      <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -2 -2 -2 1 4.88" result="cutout"/>
      <feFlood x="192" y="30" width="219" height="132" floodColor="#f3f8ff"/>
      <feComposite in2="cutout" operator="in"/>
      <feMerge><feMergeNode in="cutout"/><feMergeNode/></feMerge>
    </filter></defs>
    <image href={logo} width="581" height="171" filter={`url(#${filterId})`}/>
  </svg>;
}

function OpsLogin({onLogin, onMerchant}: any) {
  const [error,setError] = useState("");
  function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const id = String(form.get("login")).trim().toLowerCase();
    if (demoIds.includes(id) && form.get("password") === "demo") onLogin(id);
    else setError("Check your demo login ID and password.");
  }
  return <div className="ops-login">
    <div className="ops-login-wrap">
      <div className="ops-login-story">
        <Wordmark />
        <div className="ops-login-copy"><div className="ops-login-symbol"><Headphones size={30}/></div>
          <h1>Payment <br/>operations.</h1>
          <p>Track merchant issues from the first report to the final settlement.</p>
        </div>
      </div>
      <div className="ops-login-form">
        <div className="ops-demo-tag"><i/>Demo workspace</div>
        <h2>Operations sign-in</h2>
        <p>Sign in as a support agent or the demo super admin.</p>
        <form onSubmit={signIn}>
          <label>Login ID<input name="login" required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="farah@demo"/></label>
          <label>Password<input name="password" type="password" required autoComplete="current-password"/></label>
          {error && <p className="op-error" role="alert">{error}</p>}
          <button className="op-primary">Sign in <ArrowRight size={15}/></button>
        </form>
        <details className="ops-signin-details">
          <summary>Demo login IDs</summary>
          <p>Super admin · <b>admin@demo</b></p>
          <p>Agents · {demoIds.slice(1).join(", ")}</p>
          <p>Demo password · <b>demo</b></p>
        </details>
        <button className="op-textlink" onClick={onMerchant}><ArrowLeft size={15}/> Merchant app</button>
      </div>
    </div>
  </div>;
}

type PhotoComparison = {before:PhotoSnapshot;after:PhotoSnapshot};
type PhotoEvent = {id:string;action:string;user:string;shop:string;city:string;time:string;source:string;hasComparison:boolean};

function PhotoEventRow({event,live}:{event:PhotoEvent;live:boolean}) {
  const [open,setOpen]=useState(false);
  const [comparison,setComparison]=useState<PhotoComparison|null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!open||!event.hasComparison||comparison)return;
    const controller=new AbortController();
    async function load(){
      setFailed(false);
      try{
        let detail;
        if(live){
          const response=await fetch("/api/clients?view=activity&event="+encodeURIComponent(event.id),{cache:"no-store",signal:controller.signal});
          if(!response.ok)throw Error();
          detail=(await response.json()).event;
        }else{
          const directory=JSON.parse(demoDirectoryStore().getItem(directoryKey)||"[]");
          for(const shop of directory){
            detail=shop.activity?.find((record:{id:string})=>record.id===event.id);
            if(detail)break;
          }
        }
        if(detail?.id!==event.id||!detail.comparison?.before||!detail.comparison?.after)throw Error();
        if(!controller.signal.aborted)setComparison(detail.comparison);
      }catch{if(!controller.signal.aborted)setFailed(true);}
    }
    void load();
    return ()=>controller.abort();
  },[open,event.id,event.hasComparison,live,comparison,attempt]);
  return <details className="ops-event" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><span className="op-event-icon"><Activity size={16}/></span><span><b>{event.action}</b><small>{event.user} · {event.time} · {event.source}</small></span><span className="ops-compare-label">{event.hasComparison?"Compare photos":"Photo details"}</span><ChevronRight size={16}/></summary>
    {open && <section className="ops-photo-change" aria-label="Store photo change">
      <dl className="ops-change-meta">
        <div><dt>Agent</dt><dd>{event.user}</dd></div>
        <div><dt>Shop</dt><dd>{event.shop || "Not recorded"}</dd></div>
        <div><dt>City</dt><dd>{event.city || "Not recorded"}</dd></div>
      </dl>
      {!event.hasComparison ? <p>Photos were not archived for this change.</p>
        : comparison ? <div className="ops-photo-pair"><ComparisonPhoto side="before" snapshot={comparison.before}/><ComparisonPhoto side="after" snapshot={comparison.after}/></div>
        : failed ? <p role="alert">Could not load the saved photos. <button className="op-textlink" onClick={()=>setAttempt(n=>n+1)}>Try again</button></p>
        : <p role="status">Loading saved photos…</p>}
    </section>}
  </details>;
}

function Audit({rows,tickets,shared,live}: any) {
  const [query,setQuery] = useState("");
  const [limit,setLimit] = useState(35);
  const [expanded,setExpanded] = useState<any>(null);
  const [shopEvents,setShopEvents]=useState<any[]>([]);
  const [issue,setIssue]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try{
        let events;
        if(live){
          const response=await fetch("/api/clients?view=activity",{cache:"no-store",signal:controller.signal});
          if(!response.ok)throw Error();
          events=(await response.json()).events;
        }else events=JSON.parse(demoDirectoryStore().getItem(directoryKey)||"[]").flatMap((c:any)=>(c.activity||[]).map(activitySummary));
        if(!Array.isArray(events))throw Error();
        if(!controller.signal.aborted){setShopEvents(events);setIssue(false);}
      }catch{if(!controller.signal.aborted)setIssue(true);}
    }
    void load();
    const timer=setInterval(()=>{if(!document.hidden)void load();},15000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[live]);
  const syncedIds=new Set(shared?.tickets?.map((t:any)=>t.id));
  const opened=tickets.filter((t:any)=>Number.isFinite(t.createdAt)).map((t:any)=>({
    id:"opened-"+t.id,action:"Ticket opened · "+t.id,user:t.merchant||"Merchant",
    createdAt:t.createdAt,detail:t.title||t.category||"Support ticket",
    source:syncedIds.has(t.id)?"Shared tickets":"Demo data"
  }));
  const all=[...rows,...opened,...shopEvents.map(e=>({...e,source:live?"Shop directory":"Demo data"}))]
    .map(e=>({...e,time:e.time||new Date(e.createdAt).toLocaleString("en-IN")}))
    .sort((a,b)=>(b.createdAt||Date.parse(b.time)||0)-(a.createdAt||Date.parse(a.time)||0));
  const visible = all.filter(x=>[x.action,x.user,x.time,x.detail,x.source,x.shop,x.city].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="op-panel ops-audit"><div className="ops-panel-head"><h2>Workspace activity</h2><label className="ops-search"><Search size={16}/><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(35)}} aria-label="Search activity" placeholder="Search activity"/></label></div>
    {issue && <p role="status">Shop activity could not be refreshed. Retrying automatically.</p>}
    {!visible.length && <div className="ops-empty"><Activity size={26}/><h3>{query?"No matching activity":"No activity recorded yet"}</h3><p>{query?"Try a different search.":"Shop, ticket and pilot updates will appear here."}</p></div>}
    {visible.slice(0,limit).map((a:any)=>{const key=a.id||[a.action,a.user,a.time].join("|");
      if(a.photoChange)return <PhotoEventRow key={key} event={a} live={live}/>;
      return <details key={key} className="ops-event"><summary><span className="op-event-icon"><Activity size={16}/></span><span><b>{a.action}</b><small>{a.user} · {a.time}{a.source?" · "+a.source:""}</small></span><ChevronRight size={16}/></summary>
      <div className="op-audit-fields">{a.detail || (Object.keys(a.changes || {}).length ? Object.keys(a.changes).map(k=><div key={k}><strong>{k}</strong><span>{Array.isArray(a.changes[k]?.[1]) ? a.changes[k][1].length+" updated records" : "Updated"}</span></div>) : "No changed fields")}
        {a.changes && <button className="op-textlink" onClick={()=>setExpanded(expanded===key?null:key)}>{expanded===key?"Hide change details":"View change details"}</button>}
        {expanded===key && <pre>{JSON.stringify(a.changes,null,2)}</pre>}
      </div>
    </details>;})}
    {visible.length>limit && <button className="op-textlink" onClick={()=>setLimit(limit+35)}>Show more activity</button>}
  </div>;
}

function agentWorkspace(db: any, agent: string) {
  const notified = new Set(db.messages.filter((m:any) => m.internal && m.fromAgent===agent &&
    (m.kind==="handoff_backup_activated" || m.kind==="handoff_returned")).map((m:any)=>m.ticketId));
  const tickets = db.tickets.filter((ticket:any) => {
    if (ticket.assignedTo===agent || notified.has(ticket.id)) return true;
    const h = ticket.handoff;
    return h?.state==="pending" && [h.fromAgent,h.toAgent,h.returnTo,h.backupAgent].includes(agent);
  });
  const ids = new Set(tickets.map((ticket:any)=>ticket.id));
  return {...db,tickets,messages:db.messages.filter((message:any)=>ids.has(message.ticketId))};
}

export default function OpsPortal({db:workspace,path,go,auth,identity,onLogin,onLogout,write,change,judgeMode,tourGuide,syncNotice,inboxLoading,liveOps,liveInbox}: any) {
  const [menu,setMenu] = useState(false);
  const agent = identity?.actor || "";
  const admin = identity?.access === "super-admin";
  const displayName = admin ? "Super admin" : agent;
  const AccountIcon = admin ? ShieldCheck : UserRound;
  const db = React.useMemo(()=>admin || !agent ? workspace : agentWorkspace(workspace,agent),[workspace,admin,agent]);
  const assistantDB = React.useMemo(()=>({tickets:db.tickets,agents:admin ? db.agents : db.agents.filter((a:any)=>a.name===agent)}),[db.tickets,db.agents,admin,agent]);
  const visibleSections = admin ? sections.filter(s=>s.id!=="dashboard") : sections.filter(s=>agentSections.has(s.id));
  const navPanel = useRef<HTMLDivElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const pageTitle = useRef<HTMLHeadingElement>(null);
  const closeMenu = () => {
    setMenu(false);
    requestAnimationFrame(() => menuToggle.current?.focus());
  };
  useEffect(()=>{
    if(!menu) return;
    const desktop = matchMedia("(min-width:741px)");
    const closeOnResize = () => { if(desktop.matches) setMenu(false); };
    const buttons = navPanel.current?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[0]?.focus();
    function handleKey(e: KeyboardEvent) {
      if(e.key==="Escape") closeMenu();
      if(e.key!=="Tab" || !buttons?.length) return;
      const first=buttons[0], last=buttons[buttons.length-1];
      if(e.shiftKey && document.activeElement===first) {e.preventDefault(); last.focus();}
      else if(!e.shiftKey && document.activeElement===last) {e.preventDefault(); first.focus();}
    }
    document.addEventListener("keydown",handleKey);desktop.addEventListener("change",closeOnResize);
    return ()=>{document.removeEventListener("keydown",handleKey);desktop.removeEventListener("change",closeOnResize);};
  },[menu]);
  const location = useLocation(), back = useNavigate();
  const queueQuery = new URLSearchParams(location.pathname === "/ops/queue" ? location.search :
    location.state?.from === "/ops/queue" ? location.state.fromSearch : "");
  const scope = queueScope(queueQuery.get("scope"));
  const agentFilter = queueQuery.get("agent") || "";
  const myTicketFilter = supportFilter(new URLSearchParams(location.search).get("view"));
  const openMyTickets = (filter:SupportFilter="Open")=>navigate("ops/my-tickets?view="+encodeURIComponent(filter));
  const [, , section="", ticketId=""] = path.split("/");
  const sectionInfo = sections.find(x=>x.id===section);
  const selectedTicket = db.tickets.find((x:any)=>x.id===(ticketId||section));
  const isCase = !sectionInfo || Boolean(ticketId);
  const title = isCase ? "Ticket details" : sectionInfo?.title;
  const previousView = visibleSections.find(v => location.state?.from === (v.id ? "/ops/"+v.id : "/ops"));
  const ticketList = admin ? "queue" : "my-tickets";
  const activeSection = isCase ? (previousView?.id === "automation" || previousView?.id === "dashboard" || previousView?.id === "refunds" || previousView?.id === "my-tickets" ? previousView.id : ticketList) : section;
  const navigate = (view:string) => {
    setMenu(false);
    go(view);
    if (menu) requestAnimationFrame(() => pageTitle.current?.focus({preventScroll:true}));
  };
  const openQueue = (next:OpsQueueScope="all",agent="")=>navigate(queueRoute(next,agent));
  const setScope = (next:OpsQueueScope) => {
    if(next!==scope) back("/"+queueRoute(next,agentFilter),{replace:true,state:location.state});
  };
  const openTicket = (id:string)=>navigate("ops/"+id);
  function openAssistantSource(route:string) {
    const [screen,query] = route.split("?");
    if (screen === "ops/queue") {
      const params = new URLSearchParams(query);
      openQueue(queueScope(params.get("scope")), params.get("agent") || "");
    } else if (screen.startsWith("ops/")) {
      navigate(route);
    }
  }
  const changeAsAgent = (ticket:any, status:string, text:string, patch={}, internal=false, appendOnly=false) =>
    change(ticket,status,text,patch,internal,appendOnly,agent);
  const merchant = ()=>{setMenu(false);go("home");};
  if(!auth || !identity) return <OpsLogin onLogin={onLogin} onMerchant={merchant}/>;
  if (!admin && sectionInfo && !agentSections.has(section)) return <Navigate to="/ops/dashboard" replace/>;
  const today=fmtDate(Date.now());
  return <OpsAssistantSession key={identity.login}><div className="ops-layout">
    <button className="ops-skip" type="button" onClick={()=>pageTitle.current?.focus()}>Skip to main content</button>
    {menu && <div className="ops-scrim" aria-hidden="true" onClick={closeMenu}/>}
    <div id="ops-navigation" ref={navPanel} className={"ops-sidebar"+(menu?" expanded":"")} role={menu?"dialog":undefined} aria-label={menu?"Operations menu":undefined} aria-modal={menu||undefined}>
      <div className="ops-brandbar">
        <div className="ops-brand-unit"><Wordmark/><span>OPERATIONS</span></div>
        {menu && <button type="button" className="ops-close-menu" onClick={closeMenu} aria-label="Close navigation"><X size={20}/></button>}
      </div>
      <div className="ops-side-content"><div className="ops-side-label">WORKSPACE</div>
        <div role="navigation" aria-label="Operations navigation" className="ops-side-links">
          {visibleSections.filter(s=>s.id!=="clients").map(({id,label,icon:Icon})=><button key={id} data-assistant={id==="saathi"||undefined} className={id===activeSection?"current":""} aria-current={id===activeSection?"page":undefined} onClick={()=>id==="queue"?openQueue():navigate(id?"ops/"+id:"ops")}><Icon size={18}/><span>{label}</span>{id==="queue"&&<b className="ops-count">{db.tickets.filter(open).length}</b>}</button>)}
        </div>
        <div className="ops-side-label secondary">Customer Details</div>
        <div role="navigation" aria-label="Customer details" className="ops-side-links"><button aria-current={section==="clients"?"page":undefined} className={section==="clients"?"current":""} onClick={()=>navigate("ops/clients")}><UsersRound size={18}/><span>Client</span></button></div>
      </div>
      <div className="ops-identity"><span className="ops-staff-icon"><AccountIcon size={18}/></span><div><b>{admin ? displayName : agent+" · Agent"}</b><small>{identity.login}</small></div><button aria-label="Log out" title="Log out" onClick={()=>{setMenu(false);onLogout();}}><LogOut size={17}/></button></div>
    </div>
    <div className="ops-workspace" inert={menu}>
      <div className="ops-top"><button ref={menuToggle} className="ops-menu-btn" aria-label="Open navigation" aria-controls="ops-navigation" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={20}/></button>
        <div className="ops-crumb"><LayoutDashboard size={16}/><span>Workspace</span><ChevronRight size={13}/><b>{isCase ? "Ticket details" : sectionInfo?.label}</b></div>
        <div className="ops-header-tools"><span className="ops-demo-tag"><i/>{liveOps ? "Private support" : "Demo data"}</span>
          <span className="ops-current-user" title={identity.login}><AccountIcon size={16} aria-hidden="true"/>{displayName}</span>
          {!judgeMode && <OpsTicketAlerts key={agent} agent={agent} inbox={liveInbox} waiting={!!inboxLoading}
            tickets={db.tickets} messages={db.messages} path={path} openTicket={openTicket}/>}
        </div>
      </div>
      <div className="ops-content">
        <div className="ops-head"><h1 ref={pageTitle} tabIndex={-1}>{title}</h1>
          {section===""?<div className="ops-overview-actions">
            <span className="ops-date"><CalendarDays size={15}/>{today}</span>
            {liveInbox && <button type="button" className="op-secondary" onClick={()=>openQueue("live")}>
              Live tickets · {liveInbox.tickets.filter(open).length} open
            </button>}
            <button type="button" className="op-primary" aria-label="Client directory" onClick={()=>navigate("ops/clients")}><UsersRound size={16} aria-hidden="true"/>Client</button>
          </div>:section==="dashboard"?<span className="ops-date"><CalendarDays size={15}/>{today}</span>:isCase?<button className="op-secondary" onClick={()=>previousView ? back(-1) : navigate("ops/"+ticketList)}><ArrowLeft size={15}/>{previousView?.label || (admin ? "Ticket queue" : "My tickets")}</button>:null}
        </div>
        {judgeMode && tourGuide}
        {section!=="clients" && syncNotice}
        {!judgeMode && db.supportAutomation && (section==="" || section==="dashboard") && <OpsAutomationSummary tickets={db.tickets} enabled={db.supportAutomation.enabled} open={()=>navigate("ops/automation")}/>}

        {activeSection==="my-tickets" && <div hidden={isCase}><OpsMyTickets key={agent} agent={agent} tickets={db.tickets} loading={inboxLoading} openTicket={openTicket} filter={myTicketFilter} onFilter={openMyTickets}/></div>}
        {activeSection==="queue" && <div hidden={isCase}><OpsQueue live={!!syncNotice} key={agent+":"+agentFilter} db={db} write={write} change={changeAsAgent} scope={scope} onScope={setScope} openTicket={openTicket} initialAgent={agentFilter}/></div>}
        {activeSection==="refunds" && <div hidden={isCase}><OpsRefunds db={db} openTicket={openTicket} loading={inboxLoading}/></div>}
        {isCase ? (selectedTicket ? <OpsCase key={agent+":"+selectedTicket.id} actor={agent} superAdmin={admin} db={db} ticket={selectedTicket} change={changeAsAgent}/> : inboxLoading && (ticketId || section).startsWith("TKT-L-") ? null : <div className="op-panel ops-empty"><TicketCheck size={28}/><h2>Ticket unavailable</h2><p>This ticket is unavailable in your workspace.</p><button className="op-secondary" onClick={()=>navigate("ops/"+ticketList)}>{admin ? "Open ticket queue" : "Open my tickets"}</button></div>)
        : section === "queue" || section === "refunds" || section === "my-tickets" ? null
        : section === "automation" ? <OpsAutomation tickets={db.tickets} enabled={db.supportAutomation?.enabled} evidenceConnected={db.supportAutomation?.evidenceConnected} paymentConnected={db.supportAutomation?.paymentConnected} openTicket={openTicket} agent={agent} admin={admin}/>
        : section === "dashboard" ? <OpsSupportDashboard agent={agent} tickets={db.tickets} messages={db.messages} loading={!!inboxLoading} openTickets={openMyTickets} openTicket={openTicket} openAssistant={()=>navigate("ops/saathi")}/>
        : section === "pilot" ? <div className="ops-pilot-wrap"><Pilot pilot={db.pilot||seedPilot()} write={write}/>{!judgeMode && <a className="op-secondary ops-tour-link" href="?judge#/paymentmix">Start judge walkthrough <ArrowRight size={16}/></a>}</div>
        : section === "clients" ? <Suspense fallback={<p role="status">Loading client directory…</p>}><OpsClients live={liveOps} agent={agent}/></Suspense>
        : section === "activity" ? <Audit rows={db.audit} tickets={db.tickets} shared={liveInbox} live={liveOps}/>
        : section === "team" ? <TeamWorkload agents={db.agents} tickets={db.tickets} showAgent={name=>openQueue("all",name)}/>
        : section === "saathi" ? <Suspense fallback={<p role="status">Opening Saathi AI…</p>}><OpsAssistant key={agent} db={assistantDB} agent={agent} superAdmin={admin} live={!!liveOps} inboxLoading={!!inboxLoading} inboxUnavailable={!!liveOps && !liveInbox && !inboxLoading} go={openAssistantSource}/></Suspense>
        : <OpsOverview db={db} openQueue={openQueue} openTicket={openTicket} openPilot={()=>navigate("ops/pilot")}/>}
      </div>
    </div>
  </div></OpsAssistantSession>;
}
