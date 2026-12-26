// Synthetic reference adapter. Not persistent and not an authorization layer.
import {checkYear,JournalError} from './core.mjs';
export function memoryStore(initial) {
 const records=new Map(Object.entries(initial).map(([y,text])=>[checkYear(y),{text,rev:'v1'}]));
 const backups=new Map();let sequence=1;
 async function read(y){checkYear(y);const r=records.get(y);if(!r)throw new JournalError('Annual journal not configured',404);return {...r,bytes:new TextEncoder().encode(r.text)}}
 return {read,verify:read,backup:async(y,bytes)=>{await read(y);const id=y+'-backup-'+(++sequence);backups.set(id,bytes.slice());return id},write:async(y,bytes,expected)=>{
  checkYear(y);const current=records.get(y);
  if(!current||current.rev!==expected)throw new JournalError('Storage conflict',409);
  const rev='v'+(++sequence); records.set(y,{text:new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes),rev});return {rev};
 },readBackup:id=>backups.get(id)?.slice()};
}
