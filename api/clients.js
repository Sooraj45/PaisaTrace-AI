const {get,head,put,BlobNotFoundError,BlobPreconditionFailedError}=require("@vercel/blob");
const {createHash}=require("node:crypto");
const {readIdentity}=require("../lib/operations-session");
const fixtures=require("../client-directory.json");
const {activitySummary,isOpsAgent,recordShopActivity,restoreShopPhoto}=require("../shopActivity.mjs");
const path="saathi-demo/v1/client-directory.json";
const photoPrefix="saathi-demo/v1/store-photo-history/";

async function archivePhoto(snapshot) {
  if(snapshot.kind!=="photo")return snapshot;
  const bytes=Buffer.from(snapshot.src.slice(snapshot.src.indexOf(",")+1),"base64");
  const digest=createHash("sha256").update(bytes).digest("hex");
  const key=photoPrefix+digest+".jpg";
  try{
    await put(key,bytes,{access:"private",contentType:"image/jpeg",addRandomSuffix:false,allowOverwrite:false});
  }catch(error){
    // A prior change or concurrent save can archive identical bytes first.
    // Confirm the immutable blob exists before committing its reference.
    const existing=await head(key);
    if(existing.size!==bytes.byteLength)throw error;
  }
  return {kind:"photo",digest};
}

async function loadPhoto(snapshot) {
  if(snapshot.kind!=="photo")return snapshot;
  if(!/^[a-f0-9]{64}$/.test(snapshot.digest))throw Error("Invalid photo reference.");
  const file=await get(photoPrefix+snapshot.digest+".jpg",{access:"private",useCache:false});
  if(!file)throw Error("Archived photo unavailable.");
  const bytes=await new Response(file.stream).arrayBuffer();
  return {kind:"photo",src:"data:image/jpeg;base64,"+Buffer.from(bytes).toString("base64")};
}

async function mapComparison(comparison,fn){
  const [before,after]=await Promise.all([fn(comparison.before),fn(comparison.after)]);
  return {before,after};
}

async function readCustomers(write){
  let etag;
  if(write){
    try{etag=(await head(path)).etag;}
    catch(error){if(!(error instanceof BlobNotFoundError))throw error;}
  }
  const file=await get(path,{access:"private",useCache:false});
  return {customers:file?await new Response(file.stream).json():fixtures.customers,etag};
}
const sticker = "UPI Sticker";
async function writeCustomers(customers,etag){
  try{
    await put(path,JSON.stringify(customers),{access:"private",addRandomSuffix:false,allowOverwrite:Boolean(etag),...(etag?{ifMatch:etag}:{}),contentType:"application/json"});
    return true;
  }catch(error){
    if(error instanceof BlobPreconditionFailedError || (!etag && /already exists|allowOverwrite/i.test(error.message)))return false;
    throw error;
  }
}
function publicCustomer({activity,...customer}){return customer;}

async function restorePhoto(input,res){
  const {shopId,eventId,side,version,agent}=input || {};
  if(typeof shopId!=="string" || typeof eventId!=="string" || !["before","after"].includes(side) ||
      !isOpsAgent(agent) ||
      !Number.isSafeInteger(version) || version<0){
    return res.status(400).json({error:"Choose a shop, a saved photo and the current shop version."});
  }
  for(let attempt=0;attempt<5;attempt++){
    const {customers,etag}=await readCustomers(true);
    const shop=customers.find(c=>c.id===shopId);
    const event=shop?.activity?.find(e=>e.id===eventId);
    if(!event)return res.status(404).json({error:"This photo change was not found for the selected shop."});
    const snapshot=event.comparison?.[side];
    if(!snapshot || !["photo","demo"].includes(snapshot.kind)){
      return res.status(400).json({error:"No photo was saved for that side of the change."});
    }
    if(shop.version!==version){
      const latest=shop.activity[0];
      if(shop.version===version+1 && latest.id===shop.id+"-"+shop.version &&
          latest.sourceEventId===eventId && latest.sourceSide===side && latest.user===agent){
        return res.json({customer:publicCustomer(shop)});
      }
      return res.status(409).json({error:"This shop changed. Reopen its photo history before restoring."});
    }
    const source={...event,comparison:{[side]:await loadPhoto(snapshot)}};
    const next=restoreShopPhoto(shop,source,side,agent);
    if(next===shop)return res.json({customer:publicCustomer(shop)});
    const change=next.activity[0];
    change.comparison={before:await archivePhoto(change.comparison.before),after:snapshot};
    if(await writeCustomers(customers.map(c=>c.id===shop.id?next:c),etag)){
      return res.json({customer:publicCustomer(next)});
    }
  }
  return res.status(409).json({error:"The directory is busy. Please retry."});
}
async function directoryWithStickers(){
  const first=await readCustomers(false);
  if(first.customers.every(customer=>customer.products.includes(sticker)))return first.customers;
  for(let attempt=0;attempt<5;attempt++){
    const {customers,etag}=await readCustomers(true);
    if(customers.every(customer=>customer.products.includes(sticker)))return customers;
    const upgraded=customers.map(c=>c.products.includes(sticker)?c:{...c,products:[...c.products,sticker],version:c.version+1});
    if(await writeCustomers(upgraded,etag))return upgraded;
  }
  throw Error("Directory changed during sticker allocation.");
}
function validPhoto(value,limit){
  return value==null || value==="" || (typeof value==="string" && value.length<=limit && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value));
}
function capturedPhoto(value){
  return typeof value==="string" && value.startsWith("data:image/jpeg;base64,/9j/") && validPhoto(value,250000);
}
function validSticker(value){
  return value==null || (typeof value.payee==="string" && value.payee.length<=160 &&
    /^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(value.payee) && capturedPhoto(value.photo));
}
function valid(input){
  return input && typeof input.id==="string" && (fixtures.customers.some(c=>c.id===input.id)||/^CL-[a-f0-9-]{36}$/i.test(input.id)) &&
    ["name","shop","address"].every(k=>typeof input[k]==="string" && input[k].trim() && input[k].length<=160) &&
    Object.hasOwn(fixtures.cities,input.city) && Number.isFinite(input.lat) && Math.abs(input.lat)<=85.05 &&
    Number.isFinite(input.lng) && Math.abs(input.lng)<=180 && Array.isArray(input.products) && input.products.length<=fixtures.products.length &&
    input.products.every(p=>fixtures.products.includes(p)) && Number.isSafeInteger(input.version) && input.version>=0 &&
    (input.portrait===null || Number.isInteger(input.portrait) && input.portrait>=0 && input.portrait<6) &&
    validPhoto(input.photo,120000) && validPhoto(input.storePhoto,250000) && validSticker(input.upiSticker) &&
    (!input.soundBoxPhoto || (input.products.includes("Sound Box") && capturedPhoto(input.soundBoxPhoto)));
}
module.exports=async function(req,res){
  res.setHeader("Cache-Control","private, no-store");
  if(process.env.SAATHI_APP!=="ops")return res.status(403).json({error:"Open the Operations demo."});
  const identity=readIdentity(req);
  if(identity?.role!=="operator")return res.status(401).json({error:"Operator sign-in required."});
  try{
    const params=new URL(req.url,"https://localhost").searchParams;
    if(req.method==="GET"){
      if(params.get("view")==="assistant"){
        const {customers}=await readCustomers(false);
        return res.json({customers:customers.map(({name,shop,city,products})=>({
          name,shop,city,products:products.includes(sticker)?products:[...products,sticker],
        }))});
      }
      if(params.get("view")==="activity"){
        const {customers}=await readCustomers(false);
        const scoped=params.has("shopId");
        const shops=scoped?customers.filter(c=>c.id===params.get("shopId")):customers;
        if(scoped && !shops.length)return res.status(404).json({error:"Shop was not found."});
        const events=shops.flatMap(c=>(c.activity||[]).map(e=>({...e,shopId:c.id})));
        if(params.has("event")){
          const event=events.find(e=>e.id===params.get("event"));
          if(!event)return res.status(404).json({error:"Activity entry was not found."});
          const detail=activitySummary(event);
          if(event.comparison)detail.comparison=await mapComparison(event.comparison,loadPhoto);
          return res.json({event:detail});
        }
        const summaries=events.map(activitySummary);
        return res.json({events:scoped?summaries.filter(e=>e.photoChange).sort((a,b)=>b.createdAt-a.createdAt):summaries});
      }
      const customers=await directoryWithStickers();
      return res.json({customers:customers.map(({activity,...customer})=>customer),supportsStorePhoto:true,supportsProductCapture:true});
    }
    const restore=req.method==="POST" && params.get("view")==="restore-photo";
    if(req.method!=="PUT" && !restore)return res.status(405).json({error:"Unsupported directory action."});
    if(req.headers.origin!==`https://${req.headers.host}`)return res.status(403).json({error:"Use the Operations portal to update customers."});
    if(!/^application\/json\b/i.test(req.headers["content-type"]||""))return res.status(415).json({error:"Send a JSON record."});
    const c=req.body;
    if(restore)return await restorePhoto({...c,agent:identity.actor},res);
    if(!valid(c))return res.status(400).json({error:"Check the customer details, photo and map coordinates."});
    const record={id:c.id,name:c.name.trim(),shop:c.shop.trim(),address:c.address.trim(),city:c.city,lat:c.lat,lng:c.lng,
      portrait:c.portrait,photo:c.photo||"",products:[...new Set([...c.products,sticker])],version:c.version+1};
    for(let attempt=0;attempt<5;attempt++){
      const {customers,etag}=await readCustomers(true);
      const existing=customers.find(x=>x.id===record.id);
      // Preserve the storefront on writes from older forms that omit the field.
      const storefront=c.storePhoto===undefined?existing?.storePhoto:c.storePhoto;
      const nextRecord=storefront?{...record,storePhoto:storefront}:record;
      if(!storefront && !existing?.storePhoto && existing?.storePhotoDemo)nextRecord.storePhotoDemo=existing.storePhotoDemo;
      const upi=c.upiSticker===undefined?existing?.upiSticker:c.upiSticker;
      if(upi)nextRecord.upiSticker={payee:upi.payee,photo:upi.photo};
      const box=c.soundBoxPhoto===undefined?existing?.soundBoxPhoto:c.soundBoxPhoto;
      if(box && record.products.includes("Sound Box"))nextRecord.soundBoxPhoto=box;
      if(existing){
        const {activity,...stored}=existing;
        if(JSON.stringify(stored)===JSON.stringify(nextRecord))return res.json({customer:stored});
      }
      if((existing?.version??0)!==c.version)return res.status(409).json({error:"Someone changed this customer. Reopen the latest record before saving."});
      const activity=recordShopActivity(existing,nextRecord,identity.actor);
      if(activity[0].comparison)activity[0].comparison=await mapComparison(activity[0].comparison,archivePhoto);
      const entry={...nextRecord,activity};
      const next=existing?customers.map(x=>x.id===record.id?entry:x):[...customers,entry];
      if(await writeCustomers(next,etag))return res.json({customer:nextRecord});
    }
    return res.status(409).json({error:"The directory is busy. Please retry."});
  }catch{return res.status(503).json({error:"The customer directory is unavailable. Try again."});}
};
