const {get,head,put,BlobNotFoundError,BlobPreconditionFailedError}=require("@vercel/blob");
const fixtures=require("../client-directory.json");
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
function valid(input){
  return input && typeof input.id==="string" && (fixtures.customers.some(c=>c.id===input.id)||/^CL-[a-f0-9-]{36}$/i.test(input.id)) &&
    ["name","shop","address"].every(k=>typeof input[k]==="string" && input[k].trim() && input[k].length<=160) &&
    Object.hasOwn(fixtures.cities,input.city) && Number.isFinite(input.lat) && Math.abs(input.lat)<=85.05 &&
    Number.isFinite(input.lng) && Math.abs(input.lng)<=180 && Array.isArray(input.products) && input.products.length<=fixtures.products.length &&
    input.products.every(p=>fixtures.products.includes(p)) && Number.isSafeInteger(input.version) && input.version>=0 &&
    (input.portrait===null || Number.isInteger(input.portrait) && input.portrait>=0 && input.portrait<6) &&
    (!input.photo || typeof input.photo==="string" && input.photo.length<=120000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(input.photo));
}
module.exports=async function(req,res){
  res.setHeader("Cache-Control","private, no-store");
  if(process.env.SAATHI_APP!=="ops")return res.status(403).json({error:"Open the Operations demo."});
  try{
    if(req.method==="GET")return res.json({customers:(await readCustomers(false)).customers});
    if(req.method!=="PUT")return res.status(405).json({error:"Use GET or PUT."});
    if(!/^application\/json\b/i.test(req.headers["content-type"]||""))return res.status(415).json({error:"Send a JSON record."});
    const c=req.body;
    if(!valid(c))return res.status(400).json({error:"Check the customer details, photo and map coordinates."});
    const record={id:c.id,name:c.name.trim(),shop:c.shop.trim(),address:c.address.trim(),city:c.city,lat:c.lat,lng:c.lng,
      portrait:c.portrait,photo:c.photo||"",products:[...new Set(c.products)],version:c.version+1};
    for(let attempt=0;attempt<5;attempt++){
      const {customers,etag}=await readCustomers(true);
      const existing=customers.find(x=>x.id===record.id);
      if(existing && JSON.stringify(existing)===JSON.stringify(record))return res.json({customer:existing});
      if((existing?.version??0)!==c.version)return res.status(409).json({error:"Someone changed this customer. Reopen the latest record before saving."});
      const next=existing?customers.map(x=>x.id===record.id?record:x):[...customers,record];
      try{
        await put(path,JSON.stringify(next),{access:"private",addRandomSuffix:false,allowOverwrite:Boolean(etag),...(etag?{ifMatch:etag}:{}),contentType:"application/json"});
        return res.json({customer:record});
      }catch(error){if(!(error instanceof BlobPreconditionFailedError)&&!( !etag && /already exists|allowOverwrite/i.test(error.message)))throw error;}
    }
    return res.status(409).json({error:"The directory is busy. Please retry."});
  }catch{return res.status(503).json({error:"The customer directory is unavailable. Try again."});}
};
