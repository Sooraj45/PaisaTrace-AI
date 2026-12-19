import http from 'node:http'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const {classify}=await import('./lib/intent.mjs')
import {fresh,update} from './lib/state.mjs'
let db=fs.existsSync('state.json')?JSON.parse(fs.readFileSync('state.json')):fresh()
const html=()=>fs.readFileSync('index.html')
function persist(d){
 fs.writeFileSync('state.tmp',JSON.stringify(d))
 fs.renameSync('state.tmp','state.json')
 db=d
}
const port=Number(process.env.PORT||4189)
http.createServer(async(req,res)=>{
 const send=(status,x,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});res.end(Buffer.isBuffer(x)?x:JSON.stringify(x))}
 try{
 if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host))return send(403,{})
 if(['/','/merchant','/operations'].includes(req.url))return send(200,html(),'text/html; charset=utf-8')
 if(req.method==='GET'&&req.url==='/state')return send(200,db)
 if(req.method!=='POST'||req.headers['content-type']!=='application/json'||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return send(403,{})
 let buf='';req.setEncoding('utf8');for await(const chunk of req){buf+=chunk;if(buf.length>1000000)return send(413,{})}
 const body=JSON.parse(buf)
 if(req.url==='/intent'&&typeof body.q==='string'&&body.q.length<=350)return send(200,await classify(body.q))
 if(req.url==='/state')return send(update(db,body,persist),db)
 send(404,{})
 }catch{send(400,{error:'Invalid request'})}
}).listen(port,'127.0.0.1',()=>console.log('Ready http://127.0.0.1:'+port+'/merchant and /operations'))

