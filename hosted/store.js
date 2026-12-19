// Both portals in the same browser profile use a single versioned demo.
const storageKey='paisatrace.demo.v1'
const read=()=>JSON.parse(localStorage.getItem(storageKey))||fresh()
window.demoStore={
 async read(){return Response.json(read())},
 async write(change){
  const commit=()=>{
   let current=read()
   const status=update(current,change,next=>{
    localStorage.setItem(storageKey,JSON.stringify(next))
    current=next
   })
   return Response.json(current,{status})
  }
  return navigator.locks ? navigator.locks.request(storageKey,commit) : commit()
 }
}
