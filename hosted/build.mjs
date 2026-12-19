import fs from 'node:fs'
const load=path=>fs.readFileSync(path,'utf8')
fs.mkdirSync('dist',{recursive:true})
// The Android App Links association must match the signed WebView client.
const appHost='paisatrace-ai-mumbai.vercel.app'
const includeApk=!process.env.VERCEL_PROJECT_PRODUCTION_URL||process.env.VERCEL_PROJECT_PRODUCTION_URL===appHost
if(includeApk){
 fs.mkdirSync('dist/.well-known',{recursive:true})
 fs.copyFileSync('hosted/assetlinks.json','dist/.well-known/assetlinks.json')
 fs.copyFileSync('hosted/PaisaTrace.apk','dist/PaisaTrace.apk')
}else{
 fs.rmSync('dist/.well-known/assetlinks.json',{force:true})
 fs.rmSync('dist/PaisaTrace.apk',{force:true})
}
const html=load('index.html')
 .replace('<script>', '<script src="/store.js"></script><script>')
 .replace('Local MiniLM · Shared demo data','MiniLM · Simulated data only')
 .replace('Local inference · Simulated records','Hosted inference · Use simulated records only')
 .replace('Reconnecting to the local server…','Reconnecting to the demo…')
fs.writeFileSync('dist/index.html',html)
const shared=load('lib/state.mjs').replace(/^export /gm,'')
const appSupport=`const supportsApk=${includeApk} && location.hostname===${JSON.stringify(appHost)}\n`
fs.writeFileSync('dist/store.js','(()=>{\n'+appSupport+shared+load('hosted/store.js')+'\n'+load('hosted/pair.js')+'\n})()')
