// Only text classification is exposed. The hosted ledger stays in the browser.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(req.method!=='POST')return res.status(405).end()
 if(req.headers.origin && req.headers.origin!=='https://'+req.headers.host)return res.status(403).end()
 if(!req.headers['content-type']?.startsWith('application/json'))return res.status(415).end()
 const q=req.body?.q
 if(typeof q!=='string'||!q.trim()||q.length>350)return res.status(400).end()
 const {classify}=await import('../lib/intent.mjs')
 return res.status(200).json(await classify(q))
}
