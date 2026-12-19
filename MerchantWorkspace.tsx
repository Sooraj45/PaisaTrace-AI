import React, { useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, ChartPie, ChevronRight, CircleUserRound, House, Landmark, LayoutGrid, Menu, PiggyBank, PlayCircle, ReceiptText, Smartphone, Sparkles, WalletCards, X, type LucideIcon } from "lucide-react";
import logo from "./saathi-logo.png";
import "./merchantWorkspace.css";
import "./merchantChat.css";

type Destination = [string, string, LucideIcon];
const merchantLinks: Destination[] = [
  ["home", "Home", House], ["transactions", "Payments", WalletCards],
  ["settlements", "Settlements", Landmark], ["paymentmix", "Payment mix", ChartPie],
  ["khata", "Khata", BookOpen],
];
const personalLinks: Destination[] = [
  ["home", "Home", House], ["bills", "Bills", ReceiptText], ["savings", "Savings", PiggyBank],
];
type Props = {
  route: string; go: (destination:string)=>void; t: (label:string)=>string;
  shop:string; personal?:boolean; salesAllowed?:boolean; children:ReactNode;
};

function MerchantMark() {
  const id=useId();
  return <svg role="img" aria-label="Saathi" className="mw-mark" viewBox="0 0 581 171">
    <defs><filter id={id} colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" x="0" y="0" width="581" height="171">
      <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -2 -2 -2 1 4.88" result="cutout"/>
      <feFlood x="192" y="30" width="219" height="132" floodColor="#f3f8ff"/>
      <feComposite in2="cutout" operator="in"/>
      <feMerge><feMergeNode in="cutout"/><feMergeNode/></feMerge>
    </filter></defs>
    <image href={logo} width="581" height="171" filter={`url(#${id})`}/>
  </svg>;
}

export default function MerchantWorkspace({route,go,t,shop,personal,salesAllowed=true,children}: Props) {
  const drawer=useRef<HTMLDialogElement>(null);
  const drawerId=useId(),contentId=useId();
  const active=route.replace(/^[/#]+/,"").split("/")[0];
  useEffect(()=>{
    const media=matchMedia("(min-width:801px)");
    function resize(){if(media.matches)drawer.current?.close();}
    media.addEventListener("change",resize);
    return ()=>media.removeEventListener("change",resize);
  },[]);
  useEffect(()=>{drawer.current?.close();},[route]);

  function navigate(event:React.MouseEvent<HTMLAnchorElement>,destination:string) {
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    drawer.current?.close();
    go(destination);
  }
  function bar(mobile:boolean) {
    return <>
      <div className="mw-brandline">
        <a href="#/home" aria-label={"Saathi · "+t("Home")} onClick={e=>navigate(e,"home")}><MerchantMark/></a>
        {mobile&&<button type="button" className="mw-close" aria-label={t("Close navigation")} onClick={()=>drawer.current?.close()}><X size={21}/></button>}
      </div>
      <div className="mw-navigation" role="navigation" aria-label={t("Navigation")}>
        {(personal?personalLinks:merchantLinks).filter(([destination])=>destination!=="paymentmix"||salesAllowed).map(([destination,label,Icon])=><a key={destination}
          href={"#/"+destination} aria-current={active===destination?"page":undefined}
          onClick={e=>navigate(e,destination)}><Icon size={19}/><span>{t(label)}</span></a>)}
        <a href="#/more" aria-current={active==="more"?"page":undefined} onClick={e=>navigate(e,"more")}><LayoutGrid size={19}/><span>{t("More")}</span></a>
        <a className="mw-ai" href="#/saathi" aria-current={active==="saathi"?"page":undefined}
          onClick={e=>navigate(e,"saathi")}><span className="mw-spark"><Sparkles size={19}/></span>
          <span>{t("Saathi AI")}</span><ArrowUpRight size={16}/></a>
      </div>
      <div className="mw-secondary">
        <a href="?judge#/paymentmix"><PlayCircle size={16}/>{t("Judge walkthrough")}</a>
        <a href="../preview.html?phone"><Smartphone size={16}/>{t("Phone preview")}</a>
      </div>
      <a className="mw-account" href="#/profile" aria-current={active==="profile"?"page":undefined} onClick={e=>navigate(e,"profile")}>
        <span className="mw-avatar"><CircleUserRound size={23}/></span>
        <span><strong>{shop||t("Profile")}</strong><small>{t("Profile")}</small></span><ChevronRight size={17}/>
      </a>
    </>;
  }
  return <div className="merchant-workspace">
    <a className="mw-skip" href={"#"+contentId} onClick={e=>{e.preventDefault();document.getElementById(contentId)?.focus();}}>{t("Skip to content")}</a>
    <aside className="mw-sidebar">{bar(false)}</aside>
    <div className="mw-canvas" id={contentId} tabIndex={-1}>
      <div className="mw-mobile-bar">
        <button type="button" className="mw-menu" aria-label={t("Open navigation")} aria-haspopup="dialog" aria-controls={drawerId} onClick={()=>drawer.current?.showModal()}><Menu size={21}/></button>
      </div>
      {children}
    </div>
    <dialog className="mw-drawer" ref={drawer} id={drawerId} aria-label={t("Navigation")} onClick={e=>{if(e.target===e.currentTarget)drawer.current?.close();}}>
      <div className="mw-drawer-content">{bar(true)}</div>
    </dialog>
  </div>;
}
