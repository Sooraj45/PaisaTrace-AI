export const directoryKey = "saathi-demo-client-directory-v1";
export function demoDirectoryStore() {
  return document.querySelector('meta[name="saathi-operations-session"][content="demo"]') ? sessionStorage : localStorage;
}

function mainPhoto(customer) {
  if (!customer) return {kind:"none"};
  if (customer.storePhoto) return {kind:"photo",src:customer.storePhoto};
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
  const user = ["Neha","Amit","Diya","Supervisor"].includes(agent) ? agent : "Operations";
  const event={id:customer.id+"-"+customer.version, createdAt:Date.now(), user,
    shop:customer.shop, city:customer.city, action:title+" · "+customer.shop, detail:customer.city+" · "+customer.shop};
  if (changedPhoto) {
    event.photoChange=true;
    event.comparison={before:mainPhoto(previous),after:mainPhoto(customer)};
  }
  return [event,...events];
}
