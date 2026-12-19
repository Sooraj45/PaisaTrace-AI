const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn,spawnSync,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const scenes=require('./scenes.json');
const ff=process.env.FFMPEG||'ffmpeg';
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'saathi-film-'));
const destination=path.resolve(process.argv[2]||'Saathi-judge-walkthrough.mp4');
const tmp=name=>path.join(scratch,name);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function run(args){execFileSync(ff,['-hide_banner','-loglevel','error','-y',...args],{stdio:'inherit'})}
async function main(){
execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'narrate.ps1'),'-OutDir',scratch]);
for(let i=0;i<scenes.length;i++){
 const file=tmp(i+'.wav'),buf=fs.readFileSync(file),data=buf.indexOf(Buffer.from('data')),fmt=buf.indexOf(Buffer.from('fmt '));
 const duration=buf.readUInt32LE(data+4)/buf.readUInt32LE(fmt+16);
 run(['-i',file,'-af','atempo='+Math.max(1,duration/14.3).toFixed(4)+',adelay=250|250,apad','-t','15','-ar','48000','-ac','1',tmp('voice'+i+'.wav')])
}
fs.writeFileSync(tmp('audio.txt'),scenes.map((_,i)=>"file 'voice"+i+".wav'").join('\n'));
const browser=await chromium.launch({channel:'msedge',headless:true});
let encoder;
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1.5});
 await page.goto('http://127.0.0.1:4817/');
 await page.evaluate(()=>{document.querySelector('aside').remove();document.querySelector('iframe').src='dist/index.html?judge#/paymentmix';const panel=document.createElement('div');panel.id='caption';document.body.append(panel)});
 await page.addStyleTag({content:`body{background:radial-gradient(ellipse at 80% 42%,#f8fdff,#d9e9f8 65%,#c7dced);font-family:"Segoe UI",Arial,sans-serif}main{left:calc(73% - 210px)}#caption{position:absolute;left:8%;top:25%;width:43%;color:#002970}#caption small{font-size:15px;font-weight:700;letter-spacing:2px;color:#00649a}#caption h1{font-size:52px;line-height:1.06;letter-spacing:-2px;margin:22px 0;max-width:540px}#caption p{font-size:23px;font-weight:500;line-height:1.45}#caption footer{position:static;width:auto;transform:none;background:none;font-size:14px;color:#3a607a;margin-top:50px}#caption hr{width:50px;height:4px;background:#00b9f1;border:0;margin:22px 0}`});
 const frame=page.frameLocator('iframe'),btn=name=>frame.getByRole('button',{name,exact:true}).first();
 const scroll=async selector=>{await frame.locator(selector).first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'smooth'}))};
 encoder=spawn(ff,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','8','-vcodec','mjpeg','-i','pipe:0','-f','concat','-safe','0','-i','audio.txt','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-r','24','-c:a','aac','-b:a','128k','-movflags','+faststart','-t','180',destination],{cwd:scratch,stdio:['pipe','inherit','inherit']});
 const done=once(encoder,'exit');
 for(let i=0;i<scenes.length;i++){
 const [part,title,stat]=scenes[i];await page.evaluate(({part,title,stat})=>{document.querySelector('#caption').innerHTML='<small>SAATHI &nbsp; / &nbsp; '+part.toUpperCase()+'</small><h1>'+title+'</h1><hr><p>'+stat+'</p><footer>JUDGE WALKTHROUGH &nbsp; · &nbsp; DEMO DATA ONLY</footer>'},{part,title,stat});
 const action=async()=>{
 await sleep(550);
 switch(i){
 case 1:await btn('Start walkthrough').click();break;
 case 2:await scroll('.methodRow');break;
 case 3:await scroll('.paymentmix .page > section:last-child');break;
 case 4:await btn('Meet the bill payer').click();await scroll('.page .primary');break;
 case 5:await btn('Review bill').click();break;
 case 6:await frame.locator('article .primary').click();await sleep(1500);await frame.locator('input[type=password]').pressSequentially('1234',{delay:380});break;
 case 7:await frame.locator('article .primary').click();await sleep(6500);await btn('Done').click();break;
 case 8:await btn('Simulate week 4').click();break;
 case 9:await btn('Show Ops results').click();await scroll('.judgeResults');break;
 case 10:await scroll('.judgeMetric');break;
 case 11:await scroll('.judgeResults');break;
 }}
 const activity=action();activity.catch(()=>{});
 const start=Date.now();let shot;
 for(let j=0;j<120;j++){const target=start+j*125;await sleep(Math.max(0,target-Date.now()));if(!shot||Date.now()-target<160)shot=await page.screenshot({type:'jpeg',quality:86});if(!encoder.stdin.write(shot))await once(encoder.stdin,'drain')}
 await activity;console.log('Captured scene',i+1)
 }
 encoder.stdin.end();const [code]=await done;if(code!==0)throw Error('Encoding failed: '+code);
 console.log('Saved',destination)
}finally{if(encoder&&!encoder.stdin.writableEnded)encoder.kill();await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});

