import React,{useEffect,useRef,useState} from "react";
import {useLocation} from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {MapPin,Plus,ChevronDown,ChevronRight,Pencil,Store,LocateFixed,UsersRound,QrCode,Speaker,Camera,UserRound} from "lucide-react";
import directory from "./client-directory.json";
import portraits from "./client-portraits.jpg";
import ShopPhotoHistory from "./ShopPhotoHistory";
import StorePhoto from "./StorePhoto";
import "./OpsClients.css";
import ShopProducts,{Scanner,type Equipment} from "./ShopProducts";
import {demoDirectoryStore,directoryKey as localKey,recordShopActivity} from "./shopActivity.mjs";

type Client={id:string;name:string;shop:string;address:string;city:string;lat:number;lng:number;products:string[];portrait:number|null;photo?:string;storePhoto?:string;storePhotoDemo?:{kind:"demo";shop:string;products:string[]};activity?:ReturnType<typeof recordShopActivity>;version:number} & Equipment;
type Draft=Omit<Client,"lat"|"lng"> & {lat:string;lng:string};
const centres=directory.cities as Record<string,number[]>;
const directoryStore = demoDirectoryStore();
const coords=(lat:string,lng:string):L.LatLngTuple|null=>{
  const a=Number(lat),b=Number(lng);
  return lat.trim() && lng.trim() && Number.isFinite(a) && Math.abs(a)<=85.05 && Number.isFinite(b) && Math.abs(b)<=180 ? [a,b] : null;
};
function nearbyCity(point:L.LatLngTuple|null){
  if(!point)return "";
  // The four service centres suggest a city. The agent confirms the registration city.
  const ranked=Object.entries(centres).map(([city,centre])=>({city,metres:L.latLng(point).distanceTo(centre as L.LatLngTuple)}))
    .sort((a,b)=>a.metres-b.metres);
  return ranked[0]?.metres<=25000?ranked[0].city:"";
}
function Portrait({client}:{client:Client}){
  const n=client.portrait;
  const style=client.photo?{backgroundImage:"url("+client.photo+")",backgroundSize:"cover",backgroundPosition:"center"}:
    n!==null?{backgroundImage:"url("+portraits+")",backgroundSize:"300% 200%",backgroundPosition:(n%3*50)+"% "+Math.floor(n/3)*100+"%"}:{};
  return <span className="cl-avatar" role="img" aria-label={client.name+" profile photo"} style={style}>{!client.photo&&n===null?client.name.slice(0,1):""}</span>;
}
function ShopMap({rows,city,active,select,editing,point,pick,fix}:{rows:Client[];city:string;active?:string;select:(id:string)=>void;editing:boolean;point:L.LatLngTuple|null;pick:(p:L.LatLngTuple)=>void;fix?:number}){
  const node=useRef<HTMLDivElement>(null), map=useRef<L.Map|null>(null);
  const actions=useRef({select,pick,editing});actions.current={select,pick,editing};
  const [tileError,setTileError]=useState(false);
  useEffect(()=>{
    const m=L.map(node.current!,{scrollWheelZoom:false,zoomControl:true,zoomAnimation:false,markerZoomAnimation:false,fadeAnimation:false});map.current=m;
    m.setView(centres[city] as L.LatLngTuple,13);
    const tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(m);
    tiles.on("tileerror",()=>setTileError(true));tiles.on("tileload",()=>setTileError(false));
    m.on("click",(e:L.LeafletMouseEvent)=>{if(actions.current.editing)actions.current.pick([e.latlng.lat,e.latlng.lng]);});
    const ro=new ResizeObserver(()=>{if(map.current===m)m.invalidateSize();});ro.observe(node.current!);
    return ()=>{ro.disconnect();map.current=null;m.stop();m.remove()};
  },[]);
  const lat=point?.[0],lng=point?.[1];
  useEffect(()=>{if(editing && point && fix)map.current?.setView(point,17,{animate:false});},[fix]);
  const pins=JSON.stringify(rows.map(c=>[c.id,c.lat,c.lng,c.name,c.shop]));
  useEffect(()=>{
    const m=map.current;if(!m)return;
    const group=L.layerGroup().addTo(m);
    const pin=(p:L.LatLngTuple,label:string,isActive:boolean,onClick?:()=>void)=>{
      const marker=L.marker(p,{title:label,alt:label,draggable:editing,icon:L.divIcon({className:"cl-marker"+(isActive?" chosen":""),html:"<i></i>",iconSize:[26,34],iconAnchor:[13,32]})}).addTo(group);
      if(editing)marker.on("dragend",()=>{const p=marker.getLatLng();actions.current.pick([p.lat,p.lng]);});
      if(onClick)marker.on("click",onClick);
    };
    if(editing){if(lat!==undefined&&lng!==undefined)pin([lat,lng],"Selected shop location",true);}
    else for(const c of rows)pin([c.lat,c.lng],c.name+" · "+c.shop,c.id===active,()=>actions.current.select(c.id));
    return ()=>{group.remove();};
  },[pins,active,editing,lat,lng]);
  useEffect(()=>{
    const m=map.current;if(!m)return;
    if(!editing && rows.length>1)m.fitBounds(L.latLngBounds(rows.map(c=>[c.lat,c.lng] as L.LatLngTuple)),{padding:[32,32],maxZoom:16});
    else m.setView((editing?point:rows[0]?[rows[0].lat,rows[0].lng]:null) as L.LatLngTuple || centres[city] as L.LatLngTuple,editing&&point?16:14);
  },[city,editing,pins]);
  useEffect(()=>{if(editing && point && !map.current?.getBounds().contains(point))map.current?.panTo(point);},[lat,lng]);
  useEffect(()=>{
    const m=map.current, selected=rows.find(c=>c.id===active);
    if(!editing && m && selected && !m.getBounds().contains([selected.lat,selected.lng]))
      m.panTo([selected.lat,selected.lng],{animate:false});
  },[active,pins,editing]);
  return <div className="cl-map-wrap"><div className="cl-map" ref={node} aria-label={city+" shop map"}/>{tileError&&<small role="status">Street tiles are unavailable. Saved pins and coordinates are still shown.</small>}</div>;
}
function localClients():Client[]{
  const records:Client[]=JSON.parse(directoryStore.getItem(localKey)||"null")||directory.customers;
  if(records.every(c=>c.products.includes("UPI Sticker")))return records;
  const updated=records.map(c=>c.products.includes("UPI Sticker")?c:{...c,products:[...c.products,"UPI Sticker"],version:c.version+1});
  directoryStore.setItem(localKey,JSON.stringify(updated));return updated;
}
async function readPhoto(file:File,storefront=false){
  if(!file.type.startsWith("image/")||file.size>10_000_000)throw Error("Choose an image smaller than 10 MB.");
  const url=URL.createObjectURL(file);
  try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement("canvas");
    if(storefront){
      const scale=Math.min(1,720/Math.max(image.width,image.height));
      canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
      canvas.getContext("2d")!.drawImage(image,0,0,canvas.width,canvas.height);
      for(const quality of [0.78,0.65,0.5]){const data=canvas.toDataURL("image/jpeg",quality);if(data.length<=250000)return data;}
      throw Error("Choose a smaller store image.");
    }
    canvas.width=canvas.height=240;
    const side=Math.min(image.width,image.height);canvas.getContext("2d")!.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,240,240);return canvas.toDataURL("image/jpeg",0.78);
  }finally{URL.revokeObjectURL(url);}
}
export default function OpsClients({live,agent}:{live:boolean;agent?:string}){
  const search=useLocation().search;
  const [clients,setClients]=useState<Client[]>([]),[city,setCity]=useState("Mumbai"),[selected,setSelected]=useState("");
  const pendingShop=useRef<{city:string;shop:string}|null>(null);
  function select(id:string){pendingShop.current=null;setSelected(id);}
  useEffect(()=>{
    const query=new URLSearchParams(search);
    const target=query.get("city")||"Mumbai",shop=query.get("shop");
    const valid=Object.hasOwn(centres,target);
    pendingShop.current=valid && shop ? {city:target,shop}:null;
    setCity(valid?target:"Mumbai");
    setSelected("");
  },[search]);
  useEffect(()=>{
    const pending=pendingShop.current;
    if(!pending)return;
    const customer=clients.find(c=>c.city===pending.city && c.shop===pending.shop);
    if(customer)select(customer.id);
  },[search,clients]);
  const [supportsStorePhoto,setSupportsStorePhoto]=useState(!live);
  const [supportsProductCapture,setSupportsProductCapture]=useState(!live);
  const [equipmentCamera,setEquipmentCamera]=useState<"sticker"|"box"|"store"|null>(null);
  const requestId=useRef(0);
  const [locating,setLocating]=useState(false),[locationMessage,setLocationMessage]=useState("");
  const [gpsFix,setGpsFix]=useState(0),[gpsCity,setGpsCity]=useState("");
  useEffect(()=>()=>{requestId.current++},[]);
  function stopCapture(){requestId.current++;setLocating(false);}
  function resetCapture(){stopCapture();setGpsFix(0);setGpsCity("");setLocationMessage("");}
  const [draft,setDraft]=useState<Draft|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[loading,setLoading]=useState(true),[saved,setSaved]=useState(""),[revision,refresh]=useState(0);
  const formHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{formHeading.current?.focus()},[draft?.id]);
  useEffect(()=>{
    let active=true;const ctrl=new AbortController();
    async function load(){try{let records:Client[];
      if(live){const r=await fetch("/api/clients",{signal:ctrl.signal,cache:"no-store"});if(!r.ok)throw Error();const data=await r.json();records=data.customers;if(active){setSupportsStorePhoto(data.supportsStorePhoto===true);setSupportsProductCapture(data.supportsProductCapture===true);}}
      else records=localClients();
      if(active){setClients(records);setLoading(false);}
    }catch{if(active){setError("Could not load the customer directory.");setLoading(false);}}}
    void load();const timer=setInterval(()=>{if(document.visibilityState==="visible")void load()},30000);
    return ()=>{active=false;ctrl.abort();clearInterval(timer)};
  },[live,revision]);
  const rows=clients.filter(c=>c.city===city),current=rows.find(c=>c.id===selected)||rows[0];
  const metrics=[
    {label:"Registered customers",value:clients.length,detail:"All cities",icon:UsersRound},
    {label:"Customers in "+city,value:rows.length,detail:"Selected city",icon:MapPin},
    {label:"UPI stickers",value:clients.filter(c=>c.products.includes("UPI Sticker")).length,detail:"All cities",icon:QrCode},
    {label:"Sound boxes",value:clients.filter(c=>c.products.includes("Sound Box")).length,detail:"All cities",icon:Speaker},
  ];
  function start(c?:Client){resetCapture();setError("");setSaved("");setDraft(c?{...c,lat:String(c.lat),lng:String(c.lng)}:
    {id:"CL-"+crypto.randomUUID(),name:"",shop:"",address:"",city,lat:"",lng:"",portrait:null,products:["UPI Sticker"],version:0});}
  function field<K extends keyof Draft>(key:K,value:Draft[K]){setDraft(d=>d?{...d,[key]:value}:null);}
  function manualAdjustment(){stopCapture();if(gpsFix){setGpsCity("");setLocationMessage("Pin adjusted. Confirm the registered city for this location.");}else setLocationMessage("");}
  function pick([lat,lng]:L.LatLngTuple){manualAdjustment();setDraft(d=>d?{...d,lat:lat.toFixed(6),lng:lng.toFixed(6)}:null);}
  function captureLocation(){
    if(!draft || busy || locating)return;
    if(!window.isSecureContext || !navigator.geolocation){
      setLocationMessage("Device location is unavailable here. Place the pin on the map or enter coordinates.");return;
    }
    const token=++requestId.current;
    setLocating(true);setLocationMessage("Waiting for device location…");
    navigator.geolocation.getCurrentPosition(({coords:position})=>{
      if(requestId.current!==token)return;
      setLocating(false);
      const {latitude,longitude,accuracy}=position;
      if(!coords(String(latitude),String(longitude))){setLocationMessage("This position cannot be mapped. Place the pin manually.");return;}
      setDraft(d=>d?{...d,lat:latitude.toFixed(6),lng:longitude.toFixed(6)}:null);
      setGpsFix(token);setGpsCity("");
      setLocationMessage("Location captured"+(Number.isFinite(accuracy)?" · Estimated accuracy ±"+Math.ceil(accuracy)+" m":"")+". Check the shop entrance and confirm its city.");
    },failure=>{
      if(requestId.current!==token)return;
      setLocating(false);
      const reason=failure.code===1?"Location permission was denied.":failure.code===3?"Location request timed out.":"Your device could not determine its location.";
      setLocationMessage(reason+" You can retry, place a pin or enter coordinates.");
    },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  }
  const suggestion=draft && gpsFix ? nearbyCity(coords(draft.lat,draft.lng)) : "";
  function confirmCity(value:string){setGpsCity(value);if(value)field("city",value);}
  async function save(e:React.FormEvent){e.preventDefault();if(!draft||busy||locating)return;if(live && draft.storePhoto && !supportsStorePhoto){setError("This service is awaiting the store photo update. Your form is still open.");return;}if(gpsFix && !gpsCity){setError("Confirm the registered city for this pin.");return;}const p=coords(draft.lat,draft.lng);if(!p){setError("Select a shop pin or enter valid coordinates.");return;}
    setBusy(true);setError("");try{let record:Client={...draft,lat:p[0],lng:p[1],name:draft.name.trim(),shop:draft.shop.trim(),address:draft.address.trim()};
      if(live){if((record.upiSticker || record.soundBoxPhoto) && !supportsProductCapture)throw Error("Equipment storage is unavailable. Refresh the directory and retry with this form open.");
        const r=await fetch("/api/clients",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({...record,agent})});
        const result=await r.json();if(!r.ok){if(r.status===409)refresh(v=>v+1);throw Error(result.error||"Could not save this record.");}record=result.customer;}
      else{const all=localClients(),old=all.find(c=>c.id===record.id);if((old?.version??0)!==record.version)throw Error("This record changed. Reopen it to continue.");record.version++;if(record.storePhoto)delete record.storePhotoDemo;record.activity=recordShopActivity(old,record,agent);directoryStore.setItem(localKey,JSON.stringify([...all.filter(c=>c.id!==record.id),record]));}
      setClients(all=>[...all.filter(c=>c.id!==record.id),record]);setCity(record.city);select(record.id);setDraft(null);setSaved("Customer saved");refresh(v=>v+1);
    }catch(e){setError(e instanceof Error?e.message:"Could not save the customer.");}finally{setBusy(false);}}
  return <section className="cl-page" aria-label="Customer directory">
    {!draft&&<>
      <dl className="cl-metrics" aria-label="Customer directory metrics">
        {metrics.map(({label,value,detail,icon:Icon})=><div key={label} className="cl-metric">
          <dt><span className="cl-metric-icon"><Icon size={18} aria-hidden="true"/></span>{label}</dt>
          <dd><strong>{loading || (error && !clients.length) ? "–" : value}</strong><span>{detail}</span></dd>
        </div>)}
      </dl>
      <div className="cl-toolbar">
        <label className="cl-location">
          <MapPin size={17} aria-hidden="true"/><span>City</span>
          <select aria-label="Location" value={city} onChange={e=>{setCity(e.target.value);select("");setSaved("");}}>
            {Object.keys(centres).map(c=><option key={c}>{c}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true"/>
        </label>
        <button className="op-primary" disabled={loading} onClick={()=>start()}><Plus size={16}/>Add customer</button>
      </div>
    </>}
    {error&&<div role="alert" className="cl-error">{error} <button onClick={()=>{setError("");refresh(v=>v+1)}}>Refresh directory</button></div>}{saved&&<p role="status" className="cl-saved">{saved}</p>}
    {draft?<form className="cl-form" onSubmit={save} aria-labelledby="cl-form-title">
      <header className="cl-form-header"><div>
        <h2 id="cl-form-title" ref={formHeading} tabIndex={-1}>{clients.some(c=>c.id===draft.id)?"Edit customer":"Add customer"}</h2>
        <p>Use sample customer details in this demo directory.</p>
      </div></header>
      <fieldset disabled={busy} className="cl-form-grid">
      <section className="cl-panel cl-form-section cl-form-details" aria-labelledby="cl-details-heading">
      <h3 id="cl-details-heading"><UserRound size={18} aria-hidden="true"/>Customer and shop details</h3>
      <div className="cl-fields">{(["name","shop","address"] as const).map((key,i)=><label key={key}>{["Customer name","Shop name","Street address"][i]}<input required maxLength={160} value={draft[key]} onChange={e=>field(key,e.target.value)}/></label>)}
      {gpsFix===0&&<label>Registered city<select aria-label="Registered city" value={draft.city} onChange={e=>{resetCapture();setDraft({...draft,city:e.target.value,lat:"",lng:""})}}>{Object.keys(centres).map(c=><option key={c}>{c}</option>)}</select></label>}
      <label>Customer photo<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(f){setBusy(true);try{field("photo",await readPhoto(f))}catch(err){setError(String(err))}finally{setBusy(false)}}}}/></label></div>
      {draft.photo&&<img className="cl-preview" src={draft.photo} alt="Selected customer photo"/>}
      </section>
      <section className="cl-panel cl-form-section cl-form-photo" aria-labelledby="cl-photos-heading">
      <h3 id="cl-photos-heading"><Camera size={18} aria-hidden="true"/>Storefront photo</h3>
      <div className="cl-capture"><button type="button" className="op-secondary" onClick={()=>setEquipmentCamera("store")}>{draft.storePhoto?"Retake store photo":"Take store photo"}</button>
        <span className="cl-muted">Include the UPI QR stand and sound box in one shot of the counter.</span></div>
      {equipmentCamera==="store" && <Scanner mode="store" shop={draft.shop} close={()=>setEquipmentCamera(null)} attach={photo=>{field("storePhoto",photo);setEquipmentCamera(null);setError("");}}/>}
      <div className="cl-fields"><label>Upload store photo<input type="file" accept="image/*" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setBusy(true);
        try{field("storePhoto",await readPhoto(file,true));setError("");}catch(error){setError(error instanceof Error?error.message:"Could not read the store photo.");}finally{setBusy(false);}}}/></label></div>
      {draft.storePhoto&&<figure className="cl-store-preview"><img src={draft.storePhoto} alt="Selected store photo"/><figcaption>Store photo <button type="button" className="op-secondary" onClick={()=>field("storePhoto","")}>Remove store photo</button></figcaption></figure>}
      {!draft.storePhoto&&<StorePhoto shop={draft.storePhotoDemo?.shop ?? draft.shop} products={draft.storePhotoDemo?.products ?? draft.products}/>}
      </section>
      <section className="cl-panel cl-form-section cl-form-products" aria-labelledby="cl-products-heading">
      <h3 id="cl-products-heading"><QrCode size={18} aria-hidden="true"/>Assigned products</h3><div className="cl-checks">{directory.products.map(p=><label key={p}><input type="checkbox" disabled={p==="UPI Sticker"} checked={draft.products.includes(p)} onChange={e=>{
        const checked=e.target.checked;
        setDraft(d=>d?{...d,products:checked?[...d.products,p]:d.products.filter(v=>v!==p),...(!checked && p==="Sound Box"?{soundBoxPhoto:""}:{})}:null);
      }}/>{p}</label>)}</div>
      <div className="cl-registration-equipment">
        <div><strong>UPI sticker</strong>
          {draft.upiSticker && <><img src={draft.upiSticker.photo} alt="Attached UPI sticker"/><span className="cl-payee">{draft.upiSticker.payee}</span></>}
          <button type="button" className="op-secondary" onClick={()=>setEquipmentCamera("sticker")}>{draft.upiSticker?"Rescan UPI sticker":"Scan UPI sticker"}</button>
          {draft.upiSticker && <button type="button" className="cl-clear" onClick={()=>field("upiSticker",null)}>Remove sticker scan</button>}
        </div>
        {draft.products.includes("Sound Box") && <div><strong>Sound box</strong>
          {draft.soundBoxPhoto && <img src={draft.soundBoxPhoto} alt="Attached sound box"/>}
          <button type="button" className="op-secondary" onClick={()=>setEquipmentCamera("box")}>{draft.soundBoxPhoto?"Retake sound box photo":"Take sound box photo"}</button>
          {draft.soundBoxPhoto && <button type="button" className="cl-clear" onClick={()=>field("soundBoxPhoto","")}>Remove sound box photo</button>}
        </div>}
      </div>
      {equipmentCamera==="sticker" && <Scanner mode="sticker" shop={draft.shop} close={()=>setEquipmentCamera(null)} attach={value=>{field("upiSticker",value);setEquipmentCamera(null);}}/>}
      {equipmentCamera==="box" && <Scanner mode="box" shop={draft.shop} close={()=>setEquipmentCamera(null)} attach={photo=>{field("soundBoxPhoto",photo);setEquipmentCamera(null);}}/>}
      </section>
      <section className="cl-panel cl-form-section cl-form-map" aria-labelledby="cl-map-heading">
      <h3 id="cl-map-heading"><MapPin size={18} aria-hidden="true"/>Shop location</h3><div className="cl-capture"><button type="button" className="op-secondary" disabled={locating} onClick={captureLocation}><LocateFixed size={16}/>{locating?"Locating…":"Use current location"}</button>
      <span className="cl-muted">At the shop, capture your location. Drag the pin, tap the map or edit the coordinates to adjust it.</span></div>
      {locationMessage&&<p role="status" className="cl-location-note">{locationMessage}</p>}
      <ShopMap city={draft.city} rows={[]} editing fix={gpsFix} point={coords(draft.lat,draft.lng)} pick={pick} select={select}/>
      <div className="cl-fields">{(["lat","lng"] as const).map((key,i)=><label key={key}>{i?"Longitude":"Latitude"}<input type="number" required step="any" min={i?-180:-85.05} max={i?180:85.05} value={draft[key]} onChange={e=>{manualAdjustment();field(key,e.target.value)}}/></label>)}</div>
      {gpsFix>0&&<div className="cl-city-review"><label>Confirm registered city<select aria-label="Confirm registered city" required value={gpsCity} onChange={e=>confirmCity(e.target.value)}><option value="">Choose the shop’s city</option>{Object.keys(centres).map(c=><option key={c}>{c}</option>)}</select></label>{suggestion && !gpsCity&&<button type="button" className="op-secondary" onClick={()=>confirmCity(suggestion)}>Use {suggestion}</button>}</div>}
      </section>
      <div className="cl-panel cl-actions"><button type="button" className="op-secondary" onClick={()=>{resetCapture();setDraft(null);setError("");}}>Cancel</button><button type="submit" className="op-primary" disabled={locating}>{busy?"Saving…":gpsCity?"Save customer in "+gpsCity:"Save customer"}</button></div></fieldset></form>:
      <div className="cl-grid">
      <label className="cl-customer-picker"><span>Customer</span><select aria-label="Select customer" disabled={!rows.length} value={current?.id||""} onChange={e=>select(e.target.value)}>{!rows.length&&<option value="">{loading?"Loading customers…":"No customers in this city"}</option>}{rows.map(c=><option key={c.id} value={c.id}>{c.name} · {c.shop}</option>)}</select></label>
      <div className="cl-panel cl-list"><h2>Customers <span>{rows.length}</span></h2>{loading?<p>Loading customers…</p>:rows.length===0?<p>No registered customers in {city}.</p>:rows.map(c=><button key={c.id} className={current?.id===c.id?"active":""} onClick={()=>select(c.id)} aria-pressed={current?.id===c.id}><Portrait client={c}/><span><strong>{c.name}</strong><small>{c.shop}</small><small className="cl-list-products">{c.products.length?c.products.join(" · "):"No products assigned"}</small></span><ChevronRight size={16}/></button>)}</div>
      <div className="cl-detail">{current&&<article className="cl-panel cl-shop-card"><div className="cl-profile"><Portrait client={current}/><div><h2>{current.name}</h2><p><Store size={14}/>{current.shop}</p></div><button className="op-secondary" onClick={()=>start(current)}><Pencil size={14}/>Edit</button></div>
      <p className="cl-address"><MapPin size={15}/> {current.address}, {current.city}</p>
      {current.products.length>0&&<ul className="cl-product-tags" aria-label="Assigned products">{current.products.map(product=><li key={product}>
        {product==="UPI Sticker"?<QrCode size={13} aria-hidden="true"/>:product==="Sound Box"?<Speaker size={13} aria-hidden="true"/>:null}
        {product}</li>)}</ul>}
      <div className="cl-main-photo"><StorePhoto shop={(current.storePhoto ? current.shop : current.storePhotoDemo?.shop) ?? current.shop} photo={current.storePhoto} products={current.storePhotoDemo?.products ?? current.products}/>
      <button type="button" className="op-secondary" onClick={()=>{start(current);setEquipmentCamera("store");}}><Camera size={15}/>{current.storePhoto?"Retake main photo":"Replace demo photo"}</button></div>
      <ShopPhotoHistory key={"history-"+current.id} customer={current} live={live} agent={agent||"Operations"} onRestored={updated=>{setClients(all=>all.map(c=>c.id===updated.id?updated:c));refresh(v=>v+1);}} onRefresh={()=>refresh(v=>v+1)}/>
      <ShopProducts key={current.id} upiSticker={current.upiSticker} soundBoxPhoto={current.soundBoxPhoto}/>
      </article>}</div>
      <article className="cl-panel cl-map-card"><h2>Shop locations <span>{city}</span></h2><ShopMap rows={rows} city={city} active={current?.id} editing={false} point={null} pick={pick} select={select}/>
      {current&&<div className="cl-map-foot"><span><LocateFixed size={15}/> {current.lat.toFixed(6)}, {current.lng.toFixed(6)}</span><a target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${current.lat}&mlon=${current.lng}#map=18/${current.lat}/${current.lng}`}>Open map ↗</a></div>}</article></div>}
  </section>;
}
