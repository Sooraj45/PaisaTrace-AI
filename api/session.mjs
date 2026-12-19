import {randomBytes,createHash} from 'node:crypto'
import {get,put,del,BlobPreconditionFailedError} from '@vercel/blob'
import QRCode from 'qrcode'
import {fresh,update} from '../lib/state.mjs'

// Only the laptop gets the operations key. The invite carries a separate
// merchant capability in a URL fragment so it stays out of request URLs.
const hash=s=>createHash('sha256').update(s).digest('hex')
const merchantKey=key=>hash('merchant:'+key)
const pathFor=key=>'live/'+hash('session:'+key)+'.json'
async function load(path){
 const result=await get(path,{access:'private',useCache:false})
 if(!result)return null
 const room=await new Response(result.stream).json()
 return room.expiresAt>Date.now()?{room,etag:result.blob.etag}:null
}
const save=(path,room,etag)=>put(path,JSON.stringify(room),{
 access:'private',addRandomSuffix:false,contentType:'application/json',ttlDays:1,
 ...(etag?{allowOverwrite:true,ifMatch:etag}:{})
})

function applyChange(room,change,ops){
 const {m,data,rev}=change||{}
 if(typeof m!=='string'||m.length>130||!Array.isArray(data?.cases)||
    data.cases.some(c=>!c||typeof c!=='object'))return 400
 const db=room.db
 if(rev!==db.rev)return 409
 if(!ops){
  const match=/^Case #(\d+) (created|edited|deleted)$/.exec(m)
  if(!match)return 403
  const id=Number(match[1]),old=db.cases.find(c=>c.id===id)
  const next=data.cases.find(c=>c.id===id)
  if(match[2]==='created'){
   if(id!==db.seq+1||next?.status!=='Open')return 422
  }else if(!old)return 422
  else if(match[2]==='edited'&&(old.status!==next?.status||old.reply!==next?.reply))return 403
 }
 return update(db,change,next=>{
  next.logs=next.logs.slice(0,80)
  room.db=next
 })
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const send=(status,result={})=>res.status(status).json(result)
 const origin='https://'+req.headers.host
 if(req.method!=='POST')return send(405)
 if(req.headers.origin!==origin)return send(403)
 if(!req.headers['content-type']?.startsWith('application/json'))return send(415)
 if(Number(req.headers['content-length'])>131072)return send(413)
 const {action,role,key,change}=req.body||{}
 const ops=role==='operations'
 if(!ops&&role!=='merchant')return send(400)
 if(!ops&&!['read','write'].includes(action))return send(403)
 const create=action==='create'
 if(!create&&(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)))return send(400)
 const secret=create?randomBytes(32).toString('hex'):key
 const phone=ops?merchantKey(secret):secret
 const path=pathFor(phone)
 try{
  if(create){
   const expiresAt=Date.now()+3600000
   await save(path,{db:fresh(),expiresAt,joined:false})
   return send(201,{key:secret,expiresAt})
  }
  const record=await load(path)
  if(!record)return send(410)
  const {room,etag}=record
  if(action==='end'){
   await del(path,{ifMatch:etag})
   return send(200)
  }
  if(action==='invite'){
   const url=origin+'/merchant#pair='+phone
   const qr=await QRCode.toDataURL(url,{width:300,margin:4,color:{dark:'#002970'}})
   return send(200,{url,qr,expiresAt:room.expiresAt})
  }
  let status=200
  if(action==='write'){
   status=applyChange(room,change,ops)
   if(status===200)await save(path,room,etag)
  }else if(action==='read'){
   if(!ops&&!room.joined){
    room.joined=true
    await save(path,room,etag)
   }
  }else return send(400)
  return send(status,room)
 }catch(error){
  if(error instanceof BlobPreconditionFailedError){
   const latest=await load(path)
   return latest?send(409,latest.room):send(410)
  }
  console.error('Live demo storage failed',error.name,error.statusCode)
  return send(503)
 }
}
