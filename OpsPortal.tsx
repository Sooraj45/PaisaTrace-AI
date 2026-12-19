import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Activity, ArrowLeft, ArrowRight, CalendarDays, ChartNoAxesCombined, ChevronRight, ClipboardList, Headphones, Inbox, LayoutDashboard, LogOut, Menu, ReceiptIndianRupee, Search, TicketCheck, UserRound, UsersRound, X } from "lucide-react";
import logo from "./saathi-logo.png";
import { Pilot, seedPilot } from "./pilot";
import OpsOverview from "./OpsOverview";
import OpsQueue, { type OpsQueueScope } from "./OpsQueue";
import OpsCase from "./OpsCase";
import OpsRefunds from "./OpsRefunds";
import OpsTicketAlerts from "./OpsTicketAlerts";
import OpsMyTickets from "./OpsMyTickets";
import "./OpsPortal.css";
import {activitySummary,demoDirectoryStore,directoryKey} from "./shopActivity.mjs";

const OpsClients = lazy(() => import("./OpsClients"));
const StorePhoto = lazy(() => import("./StorePhoto"));

const sections = [
  {id:"clients",label:"Client",title:"Client directory",icon:UsersRound},
  {id: "", label: "Overview", title: "Operations overview", icon: LayoutDashboard},
  {id: "my-tickets", label: "My tickets", title: "My tickets", icon: Inbox},
  {id: "queue", label: "Ticket queue", title: "Ticket queue", icon: ClipboardList},
  {id: "refunds", label: "Refund register", title: "Refund register", icon: ReceiptIndianRupee},
  {id: "pilot", label: "Pilot results", title: "Pilot results", icon: ChartNoAxesCombined},
  {id: "team", label: "Team", title: "Team workload", icon: UsersRound},
  {id: "activity", label: "Activity log", title: "Activity log", icon: Activity},
];
const open = (t: any) => t.status === "Received" || t.status === "Checking";
const demoAgents = ["Neha", "Amit", "Diya", "Supervisor"];
const demoAgentKey = "saathi-ops-demo-agent";
function sessionAgent() {
  try {
    const name = sessionStorage.getItem(demoAgentKey);
    if (name && demoAgents.includes(name)) return name;
  } catch { /* Keep the identity in this tab's memory. */ }
  return demoAgents[0];
}
const initials = (name: string) => name.trim().split(/\s+/).slice(0,2).map(p => p[0]).join("").toUpperCase();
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

function OpsLogin({db, onLogin, onMerchant}: any) {
  const [error,setError] = useState("");
  const active = db.tickets.filter(open);
  return <div className="ops-login">
    <div className="ops-login-wrap">
      <div className="ops-login-story">
        <Wordmark />
        <div className="ops-login-copy"><div className="ops-login-symbol"><Headphones size={30}/></div>
          <h1>Payment <br/>operations.</h1>
          <p>Track merchant issues from the first report to the final settlement.</p>
        </div>
        <div className="ops-login-metrics"><div><strong>{active.length}</strong><span>Open tickets</span></div><div><strong>{active.filter((x:any)=>x.slaDueAt < Date.now()).length}</strong><span>Overdue</span></div></div>
      </div>
      <div className="ops-login-form">
        <div className="ops-demo-tag"><i/>Demo workspace</div>
        <h2>Operator sign-in</h2>
        <p>Explore the ticket queue and pilot results using simulated merchant records.</p>
        <button className="op-primary" onClick={onLogin}>Open demo workspace <ArrowRight size={16}/></button>
        <details className="ops-signin-details">
          <summary>Sign in with demo credentials</summary>
          <p>Demo email <b>ops@demo</b> · Password <b>demo</b></p>
          <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget); if(String(f.get("email")).trim().toLowerCase()==="ops@demo" && f.get("password")==="demo"){setError("");onLogin();}else setError("Check the demo email and password.");}}>
            <label>Email<input name="email" defaultValue="ops@demo" required autoComplete="off"/></label>
            <label>Password<input name="password" type="password" required autoComplete="off"/></label>
            {error && <p className="op-error" role="alert">{error}</p>}
            <button className="op-secondary">Sign in <ArrowRight size={15}/></button>
          </form>
        </details>
        <button className="op-textlink" onClick={onMerchant}><ArrowLeft size={15}/> Merchant app</button>
      </div>
    </div>
  </div>;
}

function Team({db, showAgent}: any) {
  const names: string[] = [...new Set<string>([...db.agents.map((a:any)=>a.name), ...db.tickets.map((v:any)=>v.assignedTo || "Unassigned")])];
  return <div className="ops-team-list">{names.map((name,i)=>{
    const assigned = db.tickets.filter((x:any)=>(x.assignedTo || "Unassigned")===name);
    const active = assigned.filter(open);
    const late = active.filter((x:any)=>x.slaDueAt<Date.now());
    return <div className="ops-team-card" key={name}>
      <div className="ops-team-title"><span className={"op-avatar tone-"+i%3}>{initials(name)}</span><div><h2>{name}</h2><small>{db.agents.find((x:any)=>x.name===name)?.team || "Ticket queue"}</small></div></div>
      <div className="ops-team-nums"><div><b>{active.length}</b><small>Open tickets</small></div><div><b>{late.length}</b><small>Overdue</small></div></div>
      <button className="op-textlink" onClick={()=>showAgent(name)}>View assigned tickets <ArrowRight size={14}/></button>
    </div>;
  })}</div>;
}

type PhotoSnapshot =
  | {kind:"photo";src:string}
  | {kind:"demo";shop:string;products:string[]}
  | {kind:"none"};
type PhotoComparison = {before:PhotoSnapshot;after:PhotoSnapshot};
type PhotoEvent = {id:string;action:string;user:string;shop:string;city:string;time:string;source:string;hasComparison:boolean};

function ComparisonPhoto({side,snapshot}:{side:"before"|"after";snapshot:PhotoSnapshot}) {
  const before=side==="before";
  return <div data-side={side} className="ops-comparison-side">
    <h3>{before?"Before":"After"}</h3>
    {snapshot.kind==="photo" && <figure><img src={snapshot.src} alt={before?"Previous store photo":"New store photo"}/><figcaption>Store photo</figcaption></figure>}
    {snapshot.kind==="demo" && <Suspense fallback={<p role="status">Loading demo photo…</p>}>
      <StorePhoto shop={snapshot.shop} products={snapshot.products}/>
    </Suspense>}
    {snapshot.kind==="none" && <p className="ops-photo-missing">{before?"No previous photo":"No photo saved"}</p>}
  </div>;
}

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

export default function OpsPortal({db,path,go,auth,onLogin,onLogout,write,change,judgeMode,tourGuide,syncNotice,inboxLoading,liveOps,liveInbox}: any) {
  const [menu,setMenu] = useState(false);
  const [agent,setAgent] = useState(sessionAgent);
  const navPanel = useRef<HTMLDivElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!menu) return;
    const desktop = matchMedia("(min-width:741px)");
    const closeOnResize = () => { if(desktop.matches) setMenu(false); };
    const buttons = navPanel.current?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[0]?.focus();
    function handleKey(e: KeyboardEvent) {
      if(e.key==="Escape") {setMenu(false); menuToggle.current?.focus();}
      if(e.key!=="Tab" || !buttons?.length) return;
      const first=buttons[0], last=buttons[buttons.length-1];
      if(e.shiftKey && document.activeElement===first) {e.preventDefault(); last.focus();}
      else if(!e.shiftKey && document.activeElement===last) {e.preventDefault(); first.focus();}
    }
    document.addEventListener("keydown",handleKey);desktop.addEventListener("change",closeOnResize);
    return ()=>{document.removeEventListener("keydown",handleKey);desktop.removeEventListener("change",closeOnResize);};
  },[menu]);
  const [scope,setScope] = useState<OpsQueueScope>("all");
  const [agentFilter,setAgentFilter] = useState("");
  const location = useLocation(), back = useNavigate();
  const [, , section="", ticketId=""] = path.split("/");
  const sectionInfo = sections.find(x=>x.id===section);
  const selectedTicket = db.tickets.find((x:any)=>x.id===(ticketId||section));
  const isCase = !sectionInfo || Boolean(ticketId);
  const title = isCase ? "Ticket details" : sectionInfo?.title;
  const previousView = sections.find(v => location.state?.from === (v.id ? "/ops/"+v.id : "/ops"));
  const activeSection = isCase ? (previousView?.id === "refunds" || previousView?.id === "my-tickets" ? previousView.id : "queue") : section;
  const navigate = (view:string) => {setMenu(false);go(view);};
  const openQueue = (next:OpsQueueScope="all",agent="")=>{setAgentFilter(agent);setScope(next);navigate("ops/queue");};
  const openTicket = (id:string)=>navigate("ops/"+id);
  const changeAsAgent = (ticket:any, status:string, text:string, patch={}, internal=false, appendOnly=false) =>
    change(ticket,status,text,patch,internal,appendOnly,agent);
  function switchAgent(next:string) {
    if (!demoAgents.includes(next)) return;
    setAgent(next);
    try { sessionStorage.setItem(demoAgentKey,next); } catch { /* React state persists for this visit. */ }
    if (section !== "my-tickets") navigate("ops/my-tickets");
  }
  const merchant = ()=>{setMenu(false);go("home");};
  if(!auth) return <OpsLogin db={db} onLogin={onLogin} onMerchant={merchant}/>;
  const today=fmtDate(Date.now());
  return <div className="ops-layout">
    {menu && <button className="ops-scrim" aria-label="Close navigation" onClick={()=>setMenu(false)}/>}
    <div ref={navPanel} className={"ops-sidebar"+(menu?" expanded":"")} role={menu?"dialog":undefined} aria-label={menu?"Operations menu":undefined} aria-modal={menu||undefined}>
      <div className="ops-brand-unit"><Wordmark/><span>OPERATIONS</span></div>
      <div className="ops-side-content"><div className="ops-side-label">WORKSPACE</div>
        <div role="navigation" aria-label="Operations navigation" className="ops-side-links">
          {sections.filter(s=>s.id!=="clients").map(({id,label,icon:Icon})=><button key={id} className={id===activeSection?"current":""} aria-current={id===activeSection?"page":undefined} onClick={()=>id==="queue"?openQueue():navigate(id?"ops/"+id:"ops")}><Icon size={18}/><span>{label}</span>{id==="queue"&&<b className="ops-count">{db.tickets.filter(open).length}</b>}</button>)}
        </div>
        <div className="ops-side-label secondary">Customer Details</div>
        <div className="ops-side-links"><button aria-current={section==="clients"?"page":undefined} className={section==="clients"?"current":""} onClick={()=>navigate("ops/clients")}><UsersRound size={18}/><span>Client</span></button></div>
      </div>
      <div className="ops-identity"><span className="ops-staff-icon"><Headphones size={18}/></span><div><b>Demo operator</b><small>ops@demo</small></div><button aria-label="Log out" title="Log out" onClick={()=>{setMenu(false);onLogout();}}><LogOut size={17}/></button></div>
    </div>
    <div className="ops-workspace">
      <div className="ops-top"><button ref={menuToggle} className="ops-menu-btn" aria-label="Open navigation" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X size={20}/>:<Menu size={20}/>}</button>
        <div className="ops-crumb"><LayoutDashboard size={16}/><span>Workspace</span><ChevronRight size={13}/><b>{isCase ? "Ticket details" : sectionInfo?.label}</b></div>
        <div className="ops-header-tools"><span className="ops-demo-tag"><i/>Demo data</span>
          <label className="ops-agent-picker"><UserRound size={15} aria-hidden="true"/><span>Agent</span><select aria-label="Demo agent" value={agent} onChange={e=>switchAgent(e.target.value)}>
            {demoAgents.map(name=><option key={name}>{name}</option>)}
          </select></label>
          {!judgeMode && <OpsTicketAlerts key={agent} agent={agent} inbox={liveInbox} waiting={liveOps && !liveInbox}
            tickets={db.tickets} messages={db.messages} path={path} openTicket={openTicket}/>}
        </div>
      </div>
      <div className="ops-content">
        <div className="ops-head"><h1>{title}</h1>
          {section===""?<span className="ops-date"><CalendarDays size={15}/>{today}</span>:isCase?<button className="op-secondary" onClick={()=>previousView ? back(-1) : navigate("ops/queue")}><ArrowLeft size={15}/>{previousView?.label || "Ticket queue"}</button>:null}
        </div>
        {judgeMode && tourGuide}
        {section!=="clients" && syncNotice}
        {activeSection==="my-tickets" && <div hidden={isCase}><OpsMyTickets key={agent} agent={agent} tickets={db.tickets} loading={inboxLoading} openTicket={openTicket}/></div>}
        {activeSection==="queue" && <div hidden={isCase}><OpsQueue key={agent+":"+agentFilter} db={db} write={write} change={changeAsAgent} scope={scope} onScope={setScope} openTicket={openTicket} initialAgent={agentFilter}/></div>}
        {activeSection==="refunds" && <div hidden={isCase}><OpsRefunds db={db} openTicket={openTicket} loading={inboxLoading}/></div>}
        {isCase ? (selectedTicket ? <OpsCase key={agent+":"+selectedTicket.id} actor={agent} db={db} ticket={selectedTicket} change={changeAsAgent}/> : inboxLoading && (ticketId || section).startsWith("TKT-L-") ? null : <div className="op-panel ops-empty"><TicketCheck size={28}/><h2>Ticket unavailable</h2><p>This ticket could not be found in the demo workspace.</p><button className="op-secondary" onClick={()=>openQueue()}>Open ticket queue</button></div>)
        : section === "queue" || section === "refunds" || section === "my-tickets" ? null
        : section === "pilot" ? <div className="ops-pilot-wrap"><Pilot pilot={db.pilot||seedPilot()} write={write}/>{!judgeMode && <a className="op-secondary ops-tour-link" href="?judge#/paymentmix">Start judge walkthrough <ArrowRight size={16}/></a>}</div>
        : section === "clients" ? <Suspense fallback={<p role="status">Loading client directory…</p>}><OpsClients live={liveOps} agent={agent}/></Suspense>
        : section === "activity" ? <Audit rows={db.audit} tickets={db.tickets} shared={liveInbox} live={liveOps}/>
        : section === "team" ? <Team db={db} showAgent={(n:string)=>openQueue("all",n)}/>
        : <OpsOverview db={db} openQueue={openQueue} openTicket={openTicket} openPilot={()=>navigate("ops/pilot")}/>}
      </div>
    </div>
  </div>;
}
