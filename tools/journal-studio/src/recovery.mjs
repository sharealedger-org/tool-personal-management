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
export function encodeRecovery({kind,folder='',baseHash,data,attempted=false,working={}}){
 if(!['file','dropbox','sample'].includes(kind)||!/^([0-9a-f]{64})$/.test(baseHash)||!data||!data.installmentId)throw Error('Invalid recovery record.');
 // Copy only known fields. In particular never serialize a provider token.
 const draft={};for(const k of ['year','author','date','time','offset','zone','body','location','mode','editableContinuation','rev','installmentId','coordinates','aiAssisted','aiAttributionEngine','header'])if(data[k]!==undefined)draft[k]=data[k];
 installmentMarker(draft.installmentId,'0'.repeat(64));
 const safeWorking={};for(const k of ['brief','aiDraft','aiEngine','source','intro','scripture','captureId','captureMeta'])if(typeof working?.[k]==='string')safeWorking[k]=working[k];for(const k of ['includeIntro','quote'])if(typeof working?.[k]==='boolean')safeWorking[k]=working[k];if(Number.isSafeInteger(working?.caret)&&working.caret>=0)safeWorking.caret=working.caret;
 return JSON.stringify({format:'journal-studio-recovery-v1',kind,folder,baseHash,attempted:!!attempted,draft,working:safeWorking},null,2)+'\n';
}
export function parseRecovery(text){
 if(typeof text!=='string'||text.length>300000)throw Error('Recovery file is too large.');
 let r;try{r=JSON.parse(text)}catch{throw Error('This is not a Journal Studio recovery file.')}
 if(r?.format!=='journal-studio-recovery-v1')throw Error('Unsupported recovery format.');
 // Round trip through the allowlist; never trust extra fields or markup.
 const normalized=JSON.parse(encodeRecovery({kind:r.kind,folder:r.folder,baseHash:r.baseHash,attempted:r.attempted,data:r.draft,working:r.working}));
 const d=normalized.draft;
 if(typeof d.year!=='string'||!/^\d{4}$/.test(d.year)||typeof d.body!=='string'||d.body.length>120000||typeof d.rev!=='string'||!['new','continue'].includes(d.mode)||typeof normalized.folder!=='string')throw Error('Invalid recovery draft.');
 return normalized;
}
