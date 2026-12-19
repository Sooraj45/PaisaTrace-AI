// Replace the soundtrack and render subtitles over the existing judge recording.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const scenes = require('./indian-english.json');
const ff = process.env.FFMPEG || 'ffmpeg';
const piper = process.env.PIPER || 'piper';
const model = process.env.PIPER_MODEL;
if (!model) throw Error('Set PIPER_MODEL to the Indian English Piper model path.');
const input = path.resolve(process.argv[2] || 'Saathi-judge-walkthrough.mp4');
const output = path.resolve(process.argv[3] || 'Saathi-judge-Indian-English.mp4');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saathi-dub-'));
const run = args => execFileSync(ff, ['-hide_banner','-loglevel','error','-y',...args], {cwd:dir});
const numberWords = [
 ['₹7,820','seven thousand eight hundred and twenty rupees'],['₹1,240','one thousand two hundred and forty rupees'],
 ['₹50','fifty rupees'],['38.9%','thirty eight point nine percent'],['50%','fifty percent'],
 ['11.1','eleven point one'],['67%','sixty seven percent'],['30%','thirty percent'],['3%','three percent'],
 ['25','twenty five'],['day 22','day twenty two'],['UPI','U P I'],['BEST','B E S T'],['QR','Q R'],
 ['Ops','operations'],['PIN','pin'],['’',"'"]
];
const speak = text => numberWords.reduce((s,[from,to]) => s.replaceAll(from,to),text);
const cueNames = scenes.map((scene,i)=>scene.map((_,j)=>i+'-'+j));
const requests = scenes.flatMap((scene,i)=>scene.map((text,j)=>JSON.stringify({
 text:speak(text),output_file:path.join(dir,cueNames[i][j]+'.wav')
}))).join('\n');
execFileSync(piper,['-m',model,'--json-input','--sentence_silence','0.12','--length_scale','1.18','-q'],{cwd:dir,input:requests+'\n'});
// Trim only silence at the ends of each utterance. Keep pauses inside phrases.
const rate=22050, timeline=Buffer.alloc(180*rate*2), cues=[];
function rawAudio(name){
 const pcm=run(['-i',name+'.wav','-ar',String(rate),'-ac','1','-f','s16le','pipe:1']);
 let first=0,last=pcm.length/2-1;
 while(first<last&&Math.abs(pcm.readInt16LE(first*2))<90)first++;
 while(last>first&&Math.abs(pcm.readInt16LE(last*2))<90)last--;
 return pcm.subarray(2*Math.max(0,first-500),2*Math.min(pcm.length/2,last+750));
}
for(let i=0;i<scenes.length;i++){
 const parts=cueNames[i].map(rawAudio);
 const total=parts.reduce((n,b)=>n+b.length/(2*rate),0);
 const speed=Math.max(1,total/13.65);
 let start=i*15+0.38;
 for(let j=0;j<parts.length;j++){
  let pcm=parts[j];
  if(speed>1){
   fs.writeFileSync(path.join(dir,'unpaced.raw'),pcm);
   pcm=run(['-f','s16le','-ar',String(rate),'-ac','1','-i','unpaced.raw','-af','atempo='+speed,'-f','s16le','pipe:1']);
  }
  const end=start+pcm.length/(2*rate);
  if(end>(i+1)*15)throw Error('Voiceover ran past scene '+(i+1));
  pcm.copy(timeline,Math.round(start*rate)*2);
  cues.push({start,end,text:scenes[i][j]});
  start=end+0.27;
 }
 console.log('Scene',i+1,'speech seconds',total.toFixed(1),'tempo',speed.toFixed(2));
}
fs.writeFileSync(path.join(dir,'timeline.raw'),timeline);
function timestamp(seconds,ass=false){
 const n=Math.round(seconds*(ass?100:1000)), unit=ass?100:1000;
 return (ass?'0':'00')+':'+String(Math.floor(n/(60*unit))).padStart(2,'0')+':'+String(Math.floor(n/unit)%60).padStart(2,'0')+(ass?'.':',')+String(n%unit).padStart(ass?2:3,'0');
}
function split(text,max){
 const words=text.split(' '),lines=[''];
 for(const word of words){let i=lines.length-1;if(lines[i]&&lines[i].length+word.length+1>max)lines.push(word);else lines[i]+=(lines[i]?' ':'')+word}
 return lines;
}
const srt=cues.map((c,i)=>(i+1)+'\n'+timestamp(c.start)+' --> '+timestamp(c.end)+'\n'+split(c.text,46).join('\n')).join('\n\n')+'\n';
fs.writeFileSync(output.replace(/\.mp4$/i,'.srt'),srt);
const assHeader='[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: Voice,Segoe UI,33,&H00452F1C,&H00452F1C,&H00FFF6EB,&H00FFF6EB,0,0,0,0,100,100,0,0,1,1,0,1,153,800,72,1\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n';
fs.writeFileSync(path.join(dir,'captions.ass'),assHeader+cues.map(c=>'Dialogue: 0,'+timestamp(c.start,true)+','+timestamp(c.end,true)+',Voice,,0,0,0,,'+split(c.text,49).join('\\N')).join('\n'),'utf8');
run(['-i',input,'-f','s16le','-ar',String(rate),'-ac','1','-i','timeline.raw','-map','0:v:0','-map','1:a:0','-vf','ass=captions.ass','-af','loudnorm=I=-17:TP=-1.5:LRA=8','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-b:a','128k','-metadata:s:a:0','language=eng','-t','180','-movflags','+faststart',output]);
console.log(output);
