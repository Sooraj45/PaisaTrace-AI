import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
for(const file of ['config.json','tokenizer_config.json','tokenizer.json','onnx/model_quantized.onnx']){
const p='model/'+file
if(fs.existsSync(p)&&fs.statSync(p).size>0)continue
fs.mkdirSync('model/onnx',{recursive:true})
execFileSync('curl',['-fL','--retry','2','https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900/'+file,'-o',p+'.part'],{stdio:'inherit'})
fs.renameSync(p+'.part',p)
}
