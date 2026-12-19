import {pipeline,env} from '@huggingface/transformers'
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
export async function classify(q){
 let [v]=await encode([q.replace(/₹?\d+/g,'').trim()||q])
 let ranks=vectors.map((x,i)=>[pairs[i][0],x.reduce((a,t,k)=>a+t*v[k],0)]).sort((a,b)=>b[1]-a[1])
 let [intent,score]=ranks[0]
 return {intent:score<.48||score-ranks.find(x=>x[0]!==intent)[1]<.025?'unknown':intent,model:'MiniLM'}
}
