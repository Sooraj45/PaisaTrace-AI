export const directoryKey = "saathi-demo-client-directory-v1";
export function demoDirectoryStore() {
  return document.querySelector('meta[name="saathi-operations-session"][content="demo"]') ? sessionStorage : localStorage;
}

export function recordShopActivity(previous, customer, agent) {
  const events = previous?.activity || [];
  const title = !previous ? "Shop registered"
    : (previous.storePhoto || "") !== (customer.storePhoto || "") ? (customer.storePhoto ? "Main store photo replaced" : "Main store photo removed")
    : "Shop details updated";
  const user = ["Neha","Amit","Diya","Supervisor"].includes(agent) ? agent : "Operations";
  return [{id:customer.id+"-"+customer.version, createdAt:Date.now(), user,
    action:title+" · "+customer.shop, detail:customer.city+" · "+customer.shop}, ...events];
}
