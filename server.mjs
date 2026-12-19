import {pipeline,env} from '@huggingface/transformers'
import http from 'node:http'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
env.localModelPath=process.cwd()+'/'
env.allowRemoteModels=false
const ai=await pipeline('feature-extraction','model',{dtype:'q8'})
const bank={
 gap:['why did I get less than my sales','where is my money','missing settlement payment','bank credit is short','मेरे पैसे कहाँ गए','माझे पैसे कुठे गेले','कमी पैसे जमा झाले','Mere paise kaha gaye','paise kam aaye','mere kaha gaye'],
 time:['when will the next payment arrive','settlement time tomorrow','पैसे कब आएंगे','पैसे कधी मिळणार','पैसे कधी जमा होतील','paisa kab milega','payment kab ayega'],
 proof:['show bank proof','show transaction reference','duplicate payment','बैंक रेफरेंस दिखाओ','पुरावा दाखवा','utr dikhao','show proof'],
 support:['open a case','raise complaint','contact support','शिकायत करो','तक्रार नोंदवा','case kholo'],
 unknown:['weather forecast','what time is it','tell me a joke','who are you','hello','food','transfer money','my credit score']
}
const encode=async a=>(await ai(a,{pooling:'mean',normalize:true})).tolist()
const pairs=Object.entries(bank).flatMap(([intent,list])=>list.map(q=>[intent,q]))
let vectors=await encode(pairs.map(x=>x[1]))
async function classify(q){
 let [v]=await encode([q.replace(/₹?\d+/g,'').trim()||q])
 let ranks=vectors.map((x,i)=>[pairs[i][0],x.reduce((a,t,k)=>a+t*v[k],0)]).sort((a,b)=>b[1]-a[1])
 let [intent,score]=ranks[0]
 return {intent:score<.48||score-ranks.find(x=>x[0]!==intent)[1]<.025?'unknown':intent,model:'MiniLM'}
}
const fresh=()=>({cases:[],logs:['Imported 5 demo payments'],seq:100,paid:false,mode:0,rev:0})
let db=fs.existsSync('state.json')?JSON.parse(fs.readFileSync('state.json')):fresh()
const html=()=>fs.readFileSync('index.html')
function update({rev,m,data}){
 if(rev!==db.rev)return 409
 let d=structuredClone(db)
 if(m==='Demo reset')d=fresh()
 else if(m.startsWith('Demo bank · ')&&Number.isInteger(data.mode)&&data.mode>=0&&data.mode<=10&&!db.paid)d.mode=data.mode
 else{
 const id=Number(m.match(/#(\d+)/)?.[1]),old=d.cases.find(x=>x.id===id),next=data.cases.find(x=>x.id===id)
 const text=x=>typeof x==='string'&&x.trim()&&x.length<=350
 if(m==='Case #'+id+' deleted'&&old)d.cases=d.cases.filter(x=>x.id!==id)
 else if(!old&&id===db.seq+1&&Number.isInteger(next?.i)&&next.i>=0&&next.i<5&&text(next.note)&&!d.cases.some(x=>x.i===next.i&&x.status!=='Resolved')){
 d.cases.unshift({id,i:next.i,status:'Open',note:next.note,reply:''});d.seq=id
 }else if(old&&old.status!=='Resolved'&&next?.i===old.i&&text(next.note)){
 if(next.status==='Resolved'&&old.i===0&&!db.paid){
 if(db.mode!==0||!data.paid||!m.startsWith('P105 credited'))return 422
 d.paid=true;old.reply='₹250 credited to HDFC •• 2408. UTR 682104 matches P105.';old.status='Resolved'
 }else if(['In review','Resolved'].includes(next.status)&&text(next.reply)){old.reply=next.reply;old.status=next.status;old.note=next.note}
 else if(next.status===old.status)old.note=next.note
 else return 422
 }else return 422
 }
 d.logs.unshift(m.slice(0,130)+' · '+new Date().toLocaleTimeString('en-IN'));d.rev=db.rev+1
 fs.writeFileSync('state.tmp',JSON.stringify(d));fs.renameSync('state.tmp','state.json');db=d;return 200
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
 if(req.url==='/state')return send(update(body),db)
 send(404,{})
 }catch{send(400,{error:'Invalid request'})}
}).listen(port,'127.0.0.1',()=>console.log('Ready http://127.0.0.1:'+port+'/merchant and /operations'))

