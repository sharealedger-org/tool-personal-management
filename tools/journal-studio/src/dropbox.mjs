import {checkYear,JournalError} from './core.mjs';
import {annualFilename,annualInitialText,DAYBOOK_FIRST_YEAR} from './annual-name.mjs';
const base='https://content.dropboxapi.com/2/files/';
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
function apiArg(value){return JSON.stringify(value).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))}
export function dropboxStore({token,folder='',fetcher=fetch,random=()=>crypto.randomUUID()}){
 if(!token)throw Error('Connect to Dropbox first.');
 const qualified=folder.match(/^ns:([0-9]+)\/\/(.*)$/);
 const namespace=qualified?.[1];if(qualified)folder=qualified[2]?'/'+qualified[2]:'';
 if(folder && (!folder.startsWith('/')||folder.endsWith('/')||folder.includes('//')||folder.split('/').some(p=>p==='.'||p==='..')||/[\x00-\x1f]/.test(folder)))throw Error('Use a Dropbox folder path, or leave it blank for the app folder.');
 const path=y=>folder+'/'+annualFilename(y);
 async function request(action,arg,bytes){
  const headers={Authorization:'Bearer '+token,'Dropbox-API-Arg':apiArg(arg)};
  if(namespace)headers['Dropbox-API-Path-Root']=apiArg({'.tag':'namespace_id',namespace_id:namespace});
  if(bytes!==undefined)headers['Content-Type']='application/octet-stream';
  const res=await fetcher(base+action,{method:'POST',headers,body:bytes,cache:'no-store',redirect:'error'});
  if(!res.ok){
   // Only an explicit path/not_found response proves a legacy filename is absent.
   let detail; if(res.status===409){try{detail=(await res.json())?.error}catch{}}
   if(action==='download'&&detail?.['.tag']==='path'&&detail.path?.['.tag']==='not_found'){const error=new JournalError('Annual file not found: '+arg.path.split('/').pop()+'.',409);error.pathNotFound=true;throw error;}
   throw new JournalError(res.status===401?'Dropbox session expired. Reconnect before saving.':res.status===409?'Dropbox path or revision conflict. Review the current file before retrying.':'Dropbox request failed ('+res.status+').',res.status);}
  return res;
 }
 async function read(y){
  const r=await request('download',{path:path(y)});
  const metadata=JSON.parse(r.headers.get('Dropbox-API-Result')||'null');
  if(!metadata?.rev)throw Error('Dropbox did not return a readable revision.');
  const bytes=new Uint8Array(await r.arrayBuffer());
  return {rev:metadata.rev,bytes,text:decoder.decode(bytes)};
 }
 async function upload(p,bytes,mode){
  const r=await request('upload',{path:p,mode,autorename:false,strict_conflict:true,mute:true},bytes);
  const meta=await r.json();if(!meta.rev)throw Error('Dropbox returned no write revision. Inspect the file before retrying.');return {rev:meta.rev};
 }
 return {read,verify:read,create:async y=>{
  checkYear(y);
  if(Number(y)>=DAYBOOK_FIRST_YEAR){
   // Avoid a second annual record if an older app already created Journal-YYYY.md.
   let legacyExists=true;
   try{await request('download',{path:folder+'/Journal-'+y+'.md'});}
   catch(e){if(!e.pathNotFound)throw e;legacyExists=false;}
   if(legacyExists)throw new JournalError('Journal-'+y+'.md already exists. Review and deliberately migrate that file before creating a Daybook for the same year. No file was changed.',409);
  }
  const bytes=new TextEncoder().encode(annualInitialText(y));const created=await upload(path(y),bytes,'add');const checked=await read(y);if(checked.rev!==created.rev||checked.text!==decoder.decode(bytes))throw Error('Creation could not be verified. Reopen the annual file before retrying.');return checked;},backup:async(y,bytes)=>{
  const p=path(y).replace(/\.md$/,'')+'.backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+random()+'.md';
  await upload(p,bytes,'add');return namespace?'ns:'+namespace+'/'+p:p;
 },write:(y,bytes,rev)=>upload(path(y),bytes,{'.tag':'update',update:rev})};
}
