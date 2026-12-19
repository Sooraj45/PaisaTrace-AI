import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Activity, ArrowDownLeft, ArrowLeft, ArrowRight, CalendarDays, ChartNoAxesCombined, ChevronRight, ClipboardList, Eye, EyeOff, Headphones, LayoutDashboard, LogOut, Menu, MessagesSquare, ReceiptIndianRupee, Search, Store, TicketCheck, UsersRound, X } from "lucide-react";
import logo from "./logo.png";
import { Pilot, seedPilot } from "./pilot";
import OpsOverview from "./OpsOverview";
import OpsQueue, { type OpsQueueScope } from "./OpsQueue";
import OpsCase from "./OpsCase";
import OpsRefunds from "./OpsRefunds";
import "./OpsPortal.css";

const sections = [
  {id: "", label: "Overview", title: "Operations overview", icon: LayoutDashboard},
  {id: "queue", label: "Ticket queue", title: "Ticket queue", icon: ClipboardList},
  {id: "refunds", label: "Refund register", title: "Refund register", icon: ReceiptIndianRupee},
  {id: "pilot", label: "Pilot results", title: "Pilot results", icon: ChartNoAxesCombined},
  {id: "team", label: "Team", title: "Team workload", icon: UsersRound},
  {id: "activity", label: "Activity log", title: "Activity log", icon: Activity},
];
const open = (t: any) => t.status === "Received" || t.status === "Checking";
const initials = (name: string) => name.trim().split(/\s+/).slice(0,2).map(p => p[0]).join("").toUpperCase();
const fmtDate = (n: number) => new Date(n).toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric", timeZone:"Asia/Kolkata"});

function Wordmark() {
  return <span className="ops-wordmark"><img src={logo} alt="Saathi" /></span>;
}

function OpsLogin({db, onLogin, onMerchant}: any) {
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const active = db.tickets.filter(open);
  const overdue = active.filter((x:any) => x.slaDueAt < Date.now()).length;
  const signIn = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (String(f.get("email")).trim().toLowerCase() === "ops@demo" && f.get("password") === "demo") {
      setError("");
      onLogin();
    } else setError("Check the demo email and password.");
  };
  return <div className="ops-login">
    <div className="ops-login-wrap">
      <div className="ops-login-story">
        <Wordmark />
        <div className="ops-login-copy">
          <h1>Merchant support, <em>simplified.</em></h1>
          <p>One workspace for every payment issue.</p>
        </div>
        <div className="ops-login-card">
          <div className="ops-login-card-head"><span className="ops-login-symbol"><TicketCheck size={26}/></span><div><strong>Payment operations</strong><span>Live demo ticket overview</span></div></div>
          <div className="ops-login-metrics"><div><strong>{active.length}</strong><span>Open tickets</span></div><div><strong>{overdue}</strong><span>Overdue</span></div></div>
          <div className="ops-login-flow" aria-hidden="true"><span><ReceiptIndianRupee size={17}/></span><i/><span><Activity size={17}/></span><i/><span><TicketCheck size={17}/></span></div>
        </div>
      </div>
      <div className="ops-login-form">
        <div className="ops-demo-tag"><i/>Demo workspace</div>
        <h2>Operator sign-in</h2>
        <p>Manage merchant payment issues and track resolutions.</p>
        <form className="ops-login-fields" onSubmit={signIn}>
          <label htmlFor="ops-login-email">Email address<input id="ops-login-email" name="email" defaultValue="ops@demo" placeholder="Enter demo email" required autoComplete="off" /></label>
          <label htmlFor="ops-login-password">Password
            <span className="ops-login-password"><input id="ops-login-password" name="password" type={showPassword ? "text" : "password"} placeholder="Enter your demo password" required autoComplete="off" /><button type="button" className="ops-password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} onClick={()=>setShowPassword(v=>!v)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button></span>
          </label>
          {error && <p className="op-error" role="alert">{error}</p>}
          <button className="op-primary" type="submit">Sign in to workspace <ArrowRight size={17}/></button>
        </form>
        <div className="ops-login-divider"><span>or</span></div>
        <button className="op-secondary ops-demo-button" onClick={onLogin}>Open demo workspace <ArrowRight size={16}/></button>
        <details className="ops-signin-details"><summary>Sign in with demo credentials</summary><p>Demo email <b>ops@demo</b> · Password <b>demo</b></p></details>
        <button className="op-textlink ops-login-back" onClick={onMerchant}><ArrowLeft size={15}/> Back to merchant app</button>
        <small className="ops-login-note">Simulated merchant records · Hackathon prototype</small>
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

function Audit({rows}: any) {
  const [query,setQuery] = useState("");
  const [limit,setLimit] = useState(35);
  const [expanded,setExpanded] = useState<any>(null);
  const visible = rows.filter((x:any)=>[x.action,x.user,x.time].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="op-panel ops-audit"><div className="ops-panel-head"><h2>Workspace activity</h2><label className="ops-search"><Search size={16}/><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(35)}} aria-label="Search activity" placeholder="Search activity"/></label></div>
    {!visible.length && <div className="ops-empty"><Activity size={26}/><h3>{query?"No matching activity":"No activity recorded yet"}</h3><p>{query?"Try a different search.":"Ticket updates and pilot changes will appear here."}</p></div>}
    {visible.slice(0,limit).map((a:any,i:number)=><details key={i} className="ops-event"><summary><span className="op-event-icon"><Activity size={16}/></span><span><b>{a.action}</b><small>{a.user} · {a.time}</small></span><ChevronRight size={16}/></summary>
      <div className="op-audit-fields">{Object.keys(a.changes || {}).length ? Object.keys(a.changes).map(k=><div key={k}><strong>{k}</strong><span>{Array.isArray(a.changes[k]?.[1]) ? a.changes[k][1].length+" updated records" : "Updated"}</span></div>) : "No changed fields"}
        <button className="op-textlink" onClick={()=>setExpanded(expanded===a?null:a)}>{expanded===a?"Hide change details":"View change details"}</button>
        {expanded===a && <pre>{JSON.stringify(a.changes,null,2)}</pre>}
      </div>
    </details>)}
    {visible.length>limit && <button className="op-textlink" onClick={()=>setLimit(limit+35)}>Show more activity</button>}
  </div>;
}

export default function OpsPortal({db,path,go,auth,onLogin,onLogout,write,change,judgeMode,tourGuide,syncNotice,inboxLoading}: any) {
  const [menu,setMenu] = useState(false);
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
  const activeSection = isCase ? (previousView?.id === "refunds" ? "refunds" : "queue") : section;
  const navigate = (view:string) => {setMenu(false);go(view);};
  const openQueue = (next:OpsQueueScope="all",agent="")=>{setAgentFilter(agent);setScope(next);navigate("ops/queue");};
  const openTicket = (id:string)=>navigate("ops/"+id);
  const merchant = ()=>{setMenu(false);go("home");};
  if(!auth) return <OpsLogin db={db} onLogin={onLogin} onMerchant={merchant}/>;
  const today=fmtDate(Date.now());
  return <div className="ops-layout">
    {menu && <button className="ops-scrim" aria-label="Close navigation" onClick={()=>setMenu(false)}/>}
    <div ref={navPanel} className={"ops-sidebar"+(menu?" expanded":"")} role={menu?"dialog":undefined} aria-label={menu?"Operations menu":undefined} aria-modal={menu||undefined}>
      <div className="ops-brand-unit"><Wordmark/><span>OPERATIONS</span></div>
      <div className="ops-side-content"><div className="ops-side-label">WORKSPACE</div>
        <div role="navigation" aria-label="Operations navigation" className="ops-side-links">
          {sections.map(({id,label,icon:Icon})=><button key={id} className={id===activeSection?"current":""} aria-current={id===activeSection?"page":undefined} onClick={()=>id==="queue"?openQueue():navigate(id?"ops/"+id:"ops")}><Icon size={18}/><span>{label}</span>{id==="queue"&&<b className="ops-count">{db.tickets.filter(open).length}</b>}</button>)}
        </div>
        <div className="ops-side-label secondary">DEMO TOOLS</div>
        <div className="ops-side-links">
          <button onClick={merchant}><Store size={17}/><span>Merchant app</span><ArrowDownLeft size={14}/></button>
          <button onClick={()=>navigate("saathi")}><MessagesSquare size={17}/><span>Saathi AI</span><ArrowDownLeft size={14}/></button>
        </div>
      </div>
      <div className="ops-identity"><span className="ops-staff-icon"><Headphones size={18}/></span><div><b>Demo operator</b><small>ops@demo</small></div><button aria-label="Log out" title="Log out" onClick={()=>{setMenu(false);onLogout();}}><LogOut size={17}/></button></div>
    </div>
    <div className="ops-workspace">
      <div className="ops-top"><button ref={menuToggle} className="ops-menu-btn" aria-label="Open navigation" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X size={20}/>:<Menu size={20}/>}</button>
        <div className="ops-crumb"><LayoutDashboard size={16}/><span>Workspace</span><ChevronRight size={13}/><b>{isCase ? "Ticket details" : sectionInfo?.label}</b></div>
        <span className="ops-demo-tag"><i/>Demo data</span>
      </div>
      <div className="ops-content">
        <div className="ops-head"><h1>{title}</h1>
          {section===""?<span className="ops-date"><CalendarDays size={15}/>{today}</span>:isCase?<button className="op-secondary" onClick={()=>previousView ? back(-1) : navigate("ops/queue")}><ArrowLeft size={15}/>{previousView?.label || "Ticket queue"}</button>:null}
        </div>
        {judgeMode && tourGuide}
        {syncNotice}
        {activeSection==="queue" && <div hidden={isCase}><OpsQueue key={agentFilter} db={db} write={write} change={change} scope={scope} onScope={setScope} openTicket={openTicket} initialAgent={agentFilter}/></div>}
        {activeSection==="refunds" && <div hidden={isCase}><OpsRefunds db={db} openTicket={openTicket} loading={inboxLoading}/></div>}
        {isCase ? (selectedTicket ? <OpsCase key={selectedTicket.id} db={db} ticket={selectedTicket} change={change}/> : inboxLoading && (ticketId || section).startsWith("TKT-L-") ? null : <div className="op-panel ops-empty"><TicketCheck size={28}/><h2>Ticket unavailable</h2><p>This ticket could not be found in the demo workspace.</p><button className="op-secondary" onClick={()=>openQueue()}>Open ticket queue</button></div>)
        : section === "queue" || section === "refunds" ? null
        : section === "pilot" ? <div className="ops-pilot-wrap"><Pilot pilot={db.pilot||seedPilot()} write={write}/>{!judgeMode && <a className="op-secondary ops-tour-link" href="?judge#/paymentmix">Start judge walkthrough <ArrowRight size={16}/></a>}</div>
        : section === "activity" ? <Audit rows={db.audit}/>
        : section === "team" ? <Team db={db} showAgent={(n:string)=>openQueue("all",n)}/>
        : <OpsOverview db={db} openQueue={openQueue} openTicket={openTicket} openPilot={()=>navigate("ops/pilot")}/>}
      </div>
    </div>
  </div>;
}
