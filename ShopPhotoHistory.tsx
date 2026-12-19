import React, {useEffect, useState} from "react";
import {ComparisonPhoto, type PhotoSnapshot} from "./PhotoSnapshot";
import {activitySummary, demoDirectoryStore, directoryKey, restoreShopPhoto} from "./shopActivity.mjs";
import "./ShopPhotoHistory.css";

type Side = "before" | "after";
type Entry = {
  id:string; action:string; shop:string; city:string; user:string; createdAt:number; hasComparison:boolean;
  comparison?:Record<Side,PhotoSnapshot>;
};
type Customer = {
  id:string; shop:string; version:number; storePhoto?:string; products:string[];
  storePhotoDemo?:{shop:string;products:string[]};
};
type Props<T extends Customer> = {
  customer:T; live:boolean; agent:string; onRestored:(updated:T)=>void; onRefresh:()=>void;
};

function localDirectory() {
  return JSON.parse(demoDirectoryStore().getItem(directoryKey)||"[]");
}
function listUrl(shopId:string,eventId?:string) {
  const params=new URLSearchParams({view:"activity",shopId});
  if(eventId) params.set("event",eventId);
  return "/api/clients?"+params;
}
function alreadyCurrent(customer:Customer,snapshot:PhotoSnapshot) {
  if(snapshot.kind==="photo")return snapshot.src===customer.storePhoto;
  if(snapshot.kind!=="demo" || customer.storePhoto)return false;
  const current=customer.storePhotoDemo || customer;
  return current.shop===snapshot.shop && current.products.length===snapshot.products.length &&
    current.products.every(product=>snapshot.products.includes(product));
}

export default function ShopPhotoHistory<T extends Customer>({customer,live,agent,onRefresh,onRestored}:Props<T>) {
  const [open,setOpen]=useState(false);
  const [entries,setEntries]=useState<Entry[]|null>(null);
  const [selected,setSelected]=useState("");
  const [pair,setPair]=useState<Record<Side,PhotoSnapshot>|null>(null);
  const [confirm,setConfirm]=useState<{side:Side;version:number}|null>(null);
  const [busy,setBusy]=useState(false);
  const [listError,setListError]=useState(false);
  const [detailError,setDetailError]=useState(false);
  const [saveError,setSaveError]=useState("");
  const [status,setStatus]=useState("");
  const [listTry,setListTry]=useState(0),[detailTry,setDetailTry]=useState(0);
  const shopId=customer.id;
  const entry=entries?.find(e=>e.id===selected);

  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    async function load(){
      try{
        setListError(false);
        let rows;
        if(live){
          const response=await fetch(listUrl(shopId),{cache:"no-store",signal:controller.signal});
          if(!response.ok)throw Error();
          rows=(await response.json()).events;
        }else{
          const stored=localDirectory().find((c:Customer)=>c.id===shopId);
          rows=(stored?.activity||[]).map(activitySummary).filter((e:{photoChange?:boolean})=>e.photoChange);
        }
        if(!Array.isArray(rows))throw Error();
        if(!controller.signal.aborted)setEntries(rows.sort((a,b)=>b.createdAt-a.createdAt));
      }catch{if(!controller.signal.aborted)setListError(true);}
    }
    void load();
    return ()=>controller.abort();
  },[open,shopId,customer.version,live,listTry]);

  useEffect(()=>{
    if(!open || !entry?.hasComparison)return;
    const controller=new AbortController();
    async function load(){
      try{
        setDetailError(false);
        let record;
        if(live){
          const response=await fetch(listUrl(shopId,selected),{cache:"no-store",signal:controller.signal});
          if(!response.ok)throw Error();
          record=(await response.json()).event;
        }else{
          const c=localDirectory().find((c:Customer)=>c.id===shopId);
          record=c?.activity?.find((e:Entry)=>e.id===selected);
        }
        if(record?.id!==selected || !record.comparison?.before || !record.comparison?.after)throw Error();
        if(!controller.signal.aborted)setPair(record.comparison);
      }catch{if(!controller.signal.aborted)setDetailError(true);}
    }
    void load();
    return ()=>controller.abort();
  },[open,shopId,selected,entry?.hasComparison,live,detailTry]);

  function choose(id:string){
    setPair(null);setConfirm(null);setSaveError("");setStatus("");setDetailError(false);setSelected(id);
  }
  async function restore(){
    if(!confirm||busy)return;
    const {side,version}=confirm;
    setBusy(true);setSaveError("");
    try{
      let updated;
      if(live){
        const r=await fetch("/api/clients?view=restore-photo",{method:"POST",
          headers:{"Content-Type":"application/json"},body:JSON.stringify({shopId,eventId:selected,side,version,agent})});
        const result=await r.json();
        if(!r.ok){
          if(r.status===409)onRefresh();
          throw Error(result.error||"Could not restore the photo.");
        }
        updated=result.customer;
      }else{
        const all=localDirectory();
        const c=all.find((v:Customer)=>v.id===shopId);
        if(!c || c.version!==version){onRefresh();throw Error("This shop changed. Review the latest main photo before restoring.");}
        const e=c.activity?.find((v:Entry)=>v.id===selected);
        updated=restoreShopPhoto(c,e,side,agent);
        demoDirectoryStore().setItem(directoryKey,JSON.stringify(all.map((v:Customer)=>v.id===shopId?updated:v)));
      }
      if(updated?.id!==shopId)throw Error("Could not confirm the saved photo. Refresh the directory.");
      onRestored(updated);setStatus("Main store photo restored.");setListTry(v=>v+1);
    }catch(e){setSaveError(e instanceof Error?e.message:"Could not restore the photo.");}
    finally{setBusy(false);setConfirm(null);}
  }
  return <details className="cl-photo-history" onToggle={e=>{
    if(e.target!==e.currentTarget)return;
    setOpen(e.currentTarget.open);
    if(!e.currentTarget.open)choose("");
  }}>
    <summary>Photo history</summary>
    {open && <div className="cl-history-body">
      {listError ? <p role="alert">Could not load this shop’s photo history. <button type="button" className="op-textlink" onClick={()=>setListTry(v=>v+1)}>Try again</button></p>
        : entries===null ? <p role="status">Loading photo history…</p> : !entries.length && <p>No photo changes recorded for this shop yet.</p>}
      {status && <p role="status" className="cl-history-success">{status}</p>}
      {entries?.map(e=><details key={e.id} className="cl-photo-history-entry" open={e.id===selected}>
        <summary onClick={click=>{click.preventDefault();if(!busy)choose(selected===e.id?"":e.id);}}>
          <strong>{e.action.split(" · ")[0]}</strong>
          <small>{e.user} · {new Date(e.createdAt).toLocaleString("en-IN")}</small>
        </summary>
        {selected===e.id && <div className="cl-history-detail">
          <p>{e.shop} · {e.city}</p>
          {!e.hasComparison ? <p>Photos were not archived for this change.</p>
            : detailError ? <p role="alert">Could not load the saved photos. <button type="button" className="op-textlink" onClick={()=>setDetailTry(v=>v+1)}>Try again</button></p>
            : !pair ? <p role="status">Loading saved photos…</p>
            : <div className="ops-photo-pair">
              {(["before","after"] as const).map(side=><div key={side} className="cl-history-version">
                <ComparisonPhoto side={side} snapshot={pair[side]}/>
                {alreadyCurrent(customer,pair[side]) ? <small>Current main photo</small> : pair[side].kind!=="none" &&
                  <button type="button" className="op-secondary" disabled={busy} onClick={()=>{setStatus("");setSaveError("");setConfirm({side,version:customer.version});}}>
                    {side==="before"?"Restore previous photo":"Restore this version"}
                  </button>}
              </div>)}
            </div>}
          {confirm && <div className="cl-history-confirm" role="group" aria-label="Confirm photo restoration">
            <strong>Replace the main photo for {customer.shop}?</strong>
            <p>{agent} will restore the {confirm.side==="before"?"before":"after"} photo from this change.</p>
            <button type="button" className="op-primary" disabled={busy} onClick={restore}>{busy?"Restoring…":"Confirm restore"}</button>
            <button type="button" className="op-secondary" disabled={busy} onClick={()=>setConfirm(null)}>Cancel</button>
          </div>}
          {saveError && <p role="alert">{saveError}</p>}
        </div>}
      </details>)}
    </div>}
  </details>;
}
