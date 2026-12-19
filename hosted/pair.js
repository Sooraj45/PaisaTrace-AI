// Called within the hosted store closure. The local Node app has its own store.
const ops=location.pathname.replace(/\/$/,'')==='/operations'
const role=ops?'operations':'merchant'
const slot='paisatrace.live.'+role
if(!ops&&location.hash.startsWith('#pair=')){
 const token=location.hash.slice(6)
 history.replaceState(null,'',location.pathname)
 sessionStorage.setItem(slot,token)
}
// Android may deliver an invite into an already-open WebView.
if(!ops)window.addEventListener('hashchange',()=>{
 if(location.hash.startsWith('#pair='))location.reload()
})
const token=sessionStorage.getItem(slot)
let joined=false,expiresAt=0,leaving=false
function leave(message){
 if(leaving)return
 leaving=true
 sessionStorage.removeItem(slot)
 sessionStorage.setItem(slot+'.notice',message)
 location.reload()
}
async function request(action,change){
 const res=await fetch('/api/session',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action,role,key:token,change}),signal:AbortSignal.timeout(12000)
 })
 if(res.status===410||res.status===400&&action==='read'){
  leave('Live session ended or expired. Back to this browser’s demo.')
  throw Error()
 }
 if(!res.ok&&res.status!==409&&action!=='write')throw Error()
 return {result:await res.json(),status:res.status}
}
async function state(action,change){
 const {result,status}=await request(action,change)
 if(!result.db)throw Error()
 expiresAt=result.expiresAt
 if(ops&&result.joined&&!joined){
  joined=true
  for(const el of document.querySelectorAll('[data-pair-status]'))el.textContent='Phone joined'
 }
 return Response.json(result.db,{status})
}
if(token)window.demoStore={read:()=>state('read'),write:change=>state('write',change)}
const time=()=>new Date(expiresAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const statusText=()=>joined?'Phone joined':'Waiting for phone'
const closeButton=()=>btn('Done','modal.close()','primary full')
window.pairing={
 active:!!token,
 android:supportsApk&&navigator.userAgent.includes('PaisaTraceMerchant/'),
 join(){
  pop('Pair with Operations','<p>On the laptop, choose Pair phone and start a session. Scan its QR with your camera, or paste the private merchant link here.</p><form id="joinForm"><label>Merchant link<input type="url" required autocomplete="off" id="merchantLink"></label><p id="joinError" class="danger"></p><button class="primary full">Join session</button></form>')
  document.getElementById('joinForm').onsubmit=e=>{
   e.preventDefault()
   const link=document.getElementById('merchantLink').value.trim()
   const prefix=location.origin+'/merchant#pair='
   if(link.startsWith(prefix)&&/^[a-f0-9]{64}$/.test(link.slice(prefix.length))){
    sessionStorage.setItem(slot,link.slice(prefix.length))
    location.reload()
   }else document.getElementById('joinError').textContent='Paste the full link from Operations.'
  }
 },
 status:()=>ops?'<span data-pair-status>'+statusText()+'</span>':'Live session',
 async open(){
  if(!ops){
   const link=supportsApk&&!pairing.android&&/Android/i.test(navigator.userAgent)?'<label>Merchant link for the Android app<input readonly onclick="this.select()" value="'+location.origin+'/merchant#pair='+token+'"></label><p>Copy this link. Open PaisaTrace Mumbai, tap Pair and paste it there.</p>':''
   pop('Live session','<p>Case updates sync with Operations until '+time()+'. Use demo data only.</p>'+link+closeButton()+btn('Leave session','pairing.disconnect()','link full'))
   return
  }
  if(!token){
   const instructions=supportsApk?'<a href="/PaisaTrace.apk" download>Download PaisaTrace Mumbai for Android</a><br>Scan the QR with your phone camera to open the app or use your browser.':'Scan the QR code with your phone camera and open the link in your browser.'
   pop('Pair your phone','<p>Start a fresh, one-hour demo with Operations on this laptop and Merchant on your phone. Your existing browser cases stay separate.</p><p>Use simulated data only.</p><p>'+instructions+'</p>'+btn('Start session','pairing.start(this)','primary full'))
   return
  }
  pop('Pair your phone','<p id="loadingInvite">Preparing QR code…</p>')
  const loading=document.getElementById('loadingInvite')
  try{
   const {result}=await request('invite')
   if(!loading.isConnected||!modal.open)return
   expiresAt=result.expiresAt
   pop('Pair your phone',
    '<div style="text-align:center">'+pill('<i class=dot></i>'+pairing.status())+
    '<img style="display:block;margin:auto;width:min(100%,280px)" alt="Scan to open Merchant" src="'+result.qr+'">'+
    (supportsApk?'Scan with your phone camera. If Chrome opens, tap Live and copy the link into Pair in PaisaTrace Mumbai.':'Scan with your phone camera to open Merchant in your browser.')+
    '<p><small>Keep this QR private. Demo expires at '+time()+'.</small></p></div>'+
    '<label hidden id="manualInvite">Merchant link<input readonly value="'+esc(result.url)+'"></label>'+
    btn('Copy merchant link','pairing.copy(this)','blue full')+'<br><br>'+closeButton()+
    btn('End session','pairing.confirmEnd()','link full'))
  }catch{if(loading.isConnected)loading.textContent='Could not load the QR code. Close and try again.'}
 },
 async start(button){
  button.disabled=true
  try{
   const {result}=await request('create')
   sessionStorage.setItem(slot,result.key)
   sessionStorage.setItem(slot+'.invite','1')
   location.reload()
  }catch{button.disabled=false;button.textContent='Could not start. Try again'}
 },
 async copy(button){
  const label=document.getElementById('manualInvite')
  const field=label.querySelector('input')
  try{await navigator.clipboard.writeText(field.value);button.textContent='Link copied'}
  catch{label.hidden=false;field.select()}
 },
 confirmEnd(){
  pop('End live session?','<p>This removes the shared demo cases and disconnects the phone. Your original browser cases will return.</p>'+btn('End session','pairing.disconnect(this)','danger full'))
 },
 async disconnect(button){
  if(ops){
   button.disabled=true
   try{await request('end')}
   catch{button.disabled=false;button.textContent='Could not end. Try again';return}
  }
  leave('Back to this browser’s demo.')
 }
}
window.addEventListener('DOMContentLoaded',()=>{
 const message=sessionStorage.getItem(slot+'.notice')
 sessionStorage.removeItem(slot+'.notice')
 if(message)toast(message)
 if(token&&ops&&sessionStorage.getItem(slot+'.invite')){
  sessionStorage.removeItem(slot+'.invite')
  pairing.open()
 }
})
