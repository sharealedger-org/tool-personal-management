// Explicit recovery files only. No journal data or credentials in Web Storage.
// This matters because multiple GitHub Pages project paths share an origin.
export async function textDigest(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
export function installmentMarker(id,digest){
 if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!/^[0-9a-f]{64}$/.test(digest))throw Error('Invalid installment identity.');
 return '<!-- journal-studio:installment '+id.toLowerCase()+' '+digest+' -->';
}
export function draftFingerprint(data){
 // Exclude revision so an explicit, reviewed rebase does not change identity.
 const keys=['year','author','date','time','offset','zone','body','location','coordinates','mode','editableContinuation'];
 const values=keys.map(k=>data[k]??null);
 if(data.aiAssisted===true)values.push(true,data.aiAttributionEngine??"");
 if(typeof data.header==="string")values.push("editable-header",data.header);
 return textDigest(JSON.stringify(values));
}
const draftKeys=['year','author','date','time','offset','zone','body','location','mode','editableContinuation','rev','installmentId','coordinates','aiAssisted','aiAttributionEngine','header'];
function copyDraft(data){const d={};for(const k of draftKeys)if(data[k]!==undefined)d[k]=data[k];installmentMarker(d.installmentId,'0'.repeat(64));return d}
export function encodeRecovery({kind,folder='',baseHash,data,attempted=false,working={},checkpoint=null}){
 if(!['file','dropbox','sample'].includes(kind)||!/^([0-9a-f]{64})$/.test(baseHash)||!data||!data.installmentId)throw Error('Invalid recovery record.');
 // Copy only known fields. In particular never serialize a provider token.
 const draft=copyDraft(data),saved=checkpoint?copyDraft(checkpoint):null;
 if(saved&&['year','date','author','mode','installmentId'].some(k=>saved[k]!==draft[k]))throw Error('The saved checkpoint does not match the recovery draft.');
 const safeWorking={};for(const k of ['brief','aiDraft','aiEngine','source','intro','scripture','captureId','captureMeta'])if(typeof working?.[k]==='string')safeWorking[k]=working[k];for(const k of ['includeIntro','quote'])if(typeof working?.[k]==='boolean')safeWorking[k]=working[k];if(Number.isSafeInteger(working?.caret)&&working.caret>=0)safeWorking.caret=working.caret;
 return JSON.stringify({format:'journal-studio-recovery-v1',kind,folder,baseHash,attempted:!!attempted,draft,working:safeWorking,...(saved?{checkpoint:saved}:{})},null,2)+'\n';
}
export function parseRecovery(text){
 if(typeof text!=='string'||text.length>2000000)throw Error('Recovery file is too large.');
 let r;try{r=JSON.parse(text)}catch{throw Error('This is not a Journal Studio recovery file.')}
 if(r?.format!=='journal-studio-recovery-v1')throw Error('Unsupported recovery format.');
 // Round trip through the allowlist; never trust extra fields or markup.
 const normalized=JSON.parse(encodeRecovery({kind:r.kind,folder:r.folder,baseHash:r.baseHash,attempted:r.attempted,data:r.draft,working:r.working,checkpoint:r.checkpoint}));
 const d=normalized.draft;
 if(typeof d.year!=='string'||!/^\d{4}$/.test(d.year)||typeof d.body!=='string'||d.body.length>750000||typeof d.rev!=='string'||!['new','continue'].includes(d.mode)||typeof normalized.folder!=='string')throw Error('Invalid recovery draft.');
 if(normalized.checkpoint&&(typeof normalized.checkpoint.body!=='string'||normalized.checkpoint.body.length>120000))throw Error('Invalid saved checkpoint.');
 return normalized;
}
