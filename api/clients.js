const {get,head,put,BlobNotFoundError,BlobPreconditionFailedError}=require("@vercel/blob");
const {readSession}=require("../lib/operations-session");
const fixtures=require("../client-directory.json");
const {recordShopActivity}=require("../shopActivity.mjs");
const path="saathi-demo/v1/client-directory.json";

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
  if(readSession(req)!=="operator")return res.status(401).json({error:"Operator sign-in required."});
  try{
    if(req.method==="GET"){
      const customers=await directoryWithStickers();
      if(new URL(req.url,"https://localhost").searchParams.get("view")==="activity"){
        return res.json({events:customers.flatMap(c=>c.activity||[])});
      }
      return res.json({customers:customers.map(({activity,...customer})=>customer),supportsStorePhoto:true,supportsProductCapture:true});
    }
    if(req.method!=="PUT")return res.status(405).json({error:"Use GET or PUT."});
    if(req.headers.origin!==`https://${req.headers.host}`)return res.status(403).json({error:"Use the Operations portal to update customers."});
    if(!/^application\/json\b/i.test(req.headers["content-type"]||""))return res.status(415).json({error:"Send a JSON record."});
    const c=req.body;
    if(!valid(c))return res.status(400).json({error:"Check the customer details, photo and map coordinates."});
    const record={id:c.id,name:c.name.trim(),shop:c.shop.trim(),address:c.address.trim(),city:c.city,lat:c.lat,lng:c.lng,
      portrait:c.portrait,photo:c.photo||"",products:[...new Set([...c.products,sticker])],version:c.version+1};
    for(let attempt=0;attempt<5;attempt++){
      const {customers,etag}=await readCustomers(true);
      const existing=customers.find(x=>x.id===record.id);
      // Preserve the storefront on writes from older forms that omit the field.
      const storefront=c.storePhoto===undefined?existing?.storePhoto:c.storePhoto;
      const nextRecord=storefront?{...record,storePhoto:storefront}:record;
      const upi=c.upiSticker===undefined?existing?.upiSticker:c.upiSticker;
      if(upi)nextRecord.upiSticker={payee:upi.payee,photo:upi.photo};
      const box=c.soundBoxPhoto===undefined?existing?.soundBoxPhoto:c.soundBoxPhoto;
      if(box && record.products.includes("Sound Box"))nextRecord.soundBoxPhoto=box;
      if(existing){
        const {activity,...stored}=existing;
        if(JSON.stringify(stored)===JSON.stringify(nextRecord))return res.json({customer:stored});
      }
      if((existing?.version??0)!==c.version)return res.status(409).json({error:"Someone changed this customer. Reopen the latest record before saving."});
      const entry={...nextRecord,activity:recordShopActivity(existing,nextRecord,c.agent)};
      const next=existing?customers.map(x=>x.id===record.id?entry:x):[...customers,entry];
      if(await writeCustomers(next,etag))return res.json({customer:nextRecord});
    }
    return res.status(409).json({error:"The directory is busy. Please retry."});
  }catch{return res.status(503).json({error:"The customer directory is unavailable. Try again."});}
};
