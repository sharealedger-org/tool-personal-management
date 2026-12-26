// Portable capture records contain only the material the user chose to share.
// Sender and original timestamp are never inferred from concatenated messages.
const idPattern=/^[A-Za-z0-9_-]{24}$/;
function bounded(value,max,label){if(typeof value!=='string'||value.length>max||value.includes('\0'))throw Error('Invalid '+label+'.');return value}
export function makeCapture({id,text,sender='',originalTime='',context='',capturedAt=new Date().toISOString()}){
 if(!idPattern.test(id||''))throw Error('Invalid capture ID.');
 text=bounded(text,120000,'source text');if(!text.trim())throw Error('Enter source text first.');
 sender=bounded(sender,300,'sender');originalTime=bounded(originalTime,300,'original time');context=bounded(context,4000,'context');
 if(!Number.isFinite(Date.parse(capturedAt)))throw Error('Invalid capture time.');
 return {format:'journal-studio-capture-v1',id,text,sender,originalTime,context,capturedAt};
}
export function newCaptureId(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g,'-').replace(/\//g,'_')}
export function parseCapture(input){if(typeof input!=='string'||input.length>180000)throw Error('Capture too large.');let obj;try{obj=JSON.parse(input)}catch{throw Error('Invalid capture file.')}if(obj?.format!=='journal-studio-capture-v1')throw Error('Unsupported capture format.');return makeCapture(obj)}
export function captureMetadata(c){return [c.sender&&'Sender: '+c.sender,c.originalTime&&'Original time: '+c.originalTime,c.context&&'Context: '+c.context].filter(Boolean).join('\n\n')}
export function captureWording(c){return [captureMetadata(c),c.text].filter(Boolean).join('\n\n')}
export function captureFromFragment(hash){const q=new URLSearchParams(hash.replace(/^#/,''));return bounded(q.get('text')||'',120000,'source text')}
