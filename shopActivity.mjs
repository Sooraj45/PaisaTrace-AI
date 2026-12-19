import team from "./ops-team.json" with {type:"json"};

const operators=new Set(["Supervisor", ...team.map(person=>person.name)]);
export function isOpsAgent(agent) { return operators.has(agent); }

export const directoryKey = "saathi-demo-client-directory-v1";
export function demoDirectoryStore() {
  return document.querySelector('meta[name="saathi-operations-session"][content="demo"]') ? sessionStorage : localStorage;
}

function mainPhoto(customer) {
  if (!customer) return {kind:"none"};
  if (customer.storePhoto) return {kind:"photo",src:customer.storePhoto};
  if (customer.storePhotoDemo) return customer.storePhotoDemo;
  return {kind:"demo", shop:customer.shop, products:[...customer.products]};
}

export function activitySummary(event) {
  const {comparison,...summary}=event;
  const legacy = /^Main store photo (replaced|removed) · /.test(event.action);
  if (!comparison && !legacy) return summary;
  // Older rows stored "city · shop" at the time of the change.
  const [city,...shop]=(event.detail || "").split(" · ");
  return {...summary,shop:event.shop ?? shop.join(" · "),city:event.city ?? city,
    photoChange:true,hasComparison:Boolean(comparison)};
}

export function recordShopActivity(previous, customer, agent) {
  const events = previous?.activity || [];
  const changedPhoto=(previous?.storePhoto || "") !== (customer.storePhoto || "");
  const title = !previous ? "Shop registered"
    : changedPhoto ? (customer.storePhoto ? "Main store photo replaced" : "Main store photo removed")
    : "Shop details updated";
  const user = isOpsAgent(agent) ? agent : "Operations";
  const event={id:customer.id+"-"+customer.version, shopId:customer.id, createdAt:Date.now(), user,
    shop:customer.shop, city:customer.city, action:title+" · "+customer.shop, detail:customer.city+" · "+customer.shop};
  if (changedPhoto) {
    event.photoChange=true;
    event.comparison={before:mainPhoto(previous),after:mainPhoto(customer)};
  }
  return [event,...events];
}

export function restoreShopPhoto(customer, event, side, agent) {
  if (!customer.activity?.some(e=>e.id===event?.id) || !["before","after"].includes(side)) {
    throw Error("Choose a photo change from this shop.");
  }
  const snapshot=event.comparison?.[side];
  if (snapshot?.kind!=="demo" && !(snapshot?.kind==="photo" && snapshot.src)) {
    throw Error("No photo was saved for that side of the change.");
  }
  const current=mainPhoto(customer);
  if (JSON.stringify(current)===JSON.stringify(snapshot)) return customer;
  const next={...customer,version:customer.version+1};
  if(snapshot.kind==="photo"){
    next.storePhoto=snapshot.src;
    delete next.storePhotoDemo;
  }else{
    delete next.storePhoto;
    next.storePhotoDemo={kind:"demo",shop:snapshot.shop,products:[...snapshot.products]};
  }
  const activity=recordShopActivity(customer,next,agent);
  activity[0]={...activity[0],action:"Main store photo restored · "+customer.shop,photoChange:true,
    sourceEventId:event.id,sourceSide:side,comparison:{before:current,after:mainPhoto(next)}};
  return {...next,activity};
}
