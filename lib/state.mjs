export const fresh=()=>({cases:[],logs:['Imported 5 demo payments'],seq:100,paid:false,mode:0,rev:0})
export function update(db,{rev,m,data},save){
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
 save(d)
 return 200
}
