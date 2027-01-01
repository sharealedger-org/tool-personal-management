import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memoryStore} from '../src/memory-store.mjs';
import {saveEntry,assertCheckpointEditable,lockAnnualJournal,describeCurrentEntry,validateAuthor} from '../src/core.mjs';
import {encodeRecovery,parseRecovery,textDigest,draftFingerprint,installmentMarker} from '../src/recovery.mjs';
const year='2026',stamp='December 30, 2026',original='# Journal 2026\r\n\r\n# December, 2026\r\n\r\n## Entry: Tuesday, December 29, 2026\r\n\r\nPrevious fictional entry.\r\n';
const data={year,date:'2026-12-30',time:'10:00',zone:'UTC',offset:'+00:00',author:'Example Author',body:'First wording.',rev:'v1',mode:'new',installmentId:'11111111-1111-4111-8111-111111111111'};
const enc=new TextEncoder();
async function saved(store,d=data,previous=null){const result=await saveEntry(store,d,previous);return {result,draft:{...d,rev:result.rev}}}
function store(){return memoryStore({[year]:original})}
test('repeated progress saves edit the original entry in place, retaining one heading, timestamp and marker',async()=>{
 const s=store(),first=await saved(s),next={...first.draft,body:'First wording revised.\n\n## Thoughts\n\nMore text.'};
 await assertCheckpointEditable(first.result.text,first.draft);
 const second=await saved(s,next,first.draft),third=await saved(s,{...second.draft,body:next.body+'\n\nFinal sentence.'},second.draft);
 const text=third.result.text;
 assert.equal((text.match(/## Entry: Wednesday, December 30, 2026/g)||[]).length,1);
 assert.equal((text.match(/10:00 AM/g)||[]).length,1);
 assert.equal((text.match(/journal-studio:installment/g)||[]).length,1);
 assert.equal((text.match(/First wording revised/g)||[]).length,1);
 assert.doesNotMatch(text,/First wording\./);
 assert.match(text,/Final sentence\./);
 assert.ok(text.endsWith('## Entry: Tuesday, December 29, 2026\r\n\r\nPrevious fictional entry.\r\n'));
 assert.deepEqual(s.readBackup(third.result.backup),second.result.record.bytes);
 assert.equal(describeCurrentEntry(text,year).date,data.date);
 assert.equal(third.draft.installmentId,data.installmentId);
 assert.equal(third.draft.time,data.time);
});
test('progress updates a deliberate continuation without another timestamp, leaving earlier installment intact',async()=>{
 const s=store(),first=await saved(s),update={...data,rev:first.result.rev,mode:'continue',editableContinuation:true,body:'(11:00 AM) Original update.',time:'11:00',installmentId:'22222222-2222-4222-8222-222222222222'};
 const initial=await saved(s,update),next=await saved(s,{...initial.draft,body:'(11:00 AM) Edited update.\n\nMore wording.'},initial.draft);
 assert.equal((next.result.text.match(/\(11:00 AM\)/g)||[]).length,1);
 assert.equal((next.result.text.match(/journal-studio:installment/g)||[]).length,2);
 assert.match(next.result.text,/First wording\./);
 assert.match(next.result.text,/Edited update\.\r\n\r\nMore wording\./);
 assert.doesNotMatch(next.result.text,/Original update/);
 assert.equal((await saveEntry(s,next.draft,next.draft)).alreadySaved,true);
});
test('checkpoint date, author, mode and installment identity cannot move',async()=>{
 const s=store(),first=await saved(s);
 for(const changes of [{date:'2026-12-31'},{author:'Another Author'},{mode:'continue',editableContinuation:true,body:'(11:00 AM) Next'},{installmentId:'33333333-3333-4333-8333-333333333333'}])await assert.rejects(saveEntry(s,{...first.draft,...changes},first.draft),/date, author and identity/);
 assert.deepEqual(await s.read(year),first.result.record);
});
test('failed in-place save keeps exact draft recovery and retry verifies without creating a duplicate',async()=>{
 const s=store(),first=await saved(s),draft={...first.draft,body:'Edited during progress.'};
 const port={...s,write:async(...args)=>{await s.write(...args);throw Error('network interrupted')}};
 await assert.rejects(saveEntry(port,draft,first.draft),/network interrupted/);
 const recovery=encodeRecovery({kind:'dropbox',folder:'/Fictional',baseHash:await textDigest(first.result.text),data:{...draft,secret:'private token'},checkpoint:{...first.draft,token:'private token'},attempted:true});
 assert.doesNotMatch(recovery,/private token|Previous fictional entry/);
 const parsed=parseRecovery(recovery);
 const retry=await saveEntry(s,parsed.draft,parsed.checkpoint);
 assert.equal(retry.alreadySaved,true);
 assert.equal((retry.text.match(/Edited during progress\./g)||[]).length,1);
 assert.equal((retry.text.match(/journal-studio:installment/g)||[]).length,1);
 assert.equal(parsed.attempted,true);
});
test('recovery saves even invalid draft wording; it does not call save validation or serialize full journal',async()=>{
 const s=store(),first=await saved(s);
 const invalid={...first.draft,body:'Cert: an invalid marker for an installment'};
 const r=parseRecovery(encodeRecovery({kind:'dropbox',baseHash:await textDigest(first.result.text),data:invalid,checkpoint:first.draft}));
 assert.equal(r.draft.body,invalid.body);assert.equal(r.checkpoint.body,data.body);
 await assert.rejects(saveEntry(s,r.draft,r.checkpoint),/managed separately/);
 assert.equal((await s.read(year)).text,first.result.text);
 const long={...first.draft,body:'a'.repeat(121000)};
 assert.equal(parseRecovery(encodeRecovery({kind:'dropbox',baseHash:await textDigest(first.result.text),data:long,checkpoint:first.draft})).draft.body,long.body);
});
test('a concurrent writer requires review and a superseded checkpoint cannot be overwritten even after rebase',async()=>{
 const s=store(),first=await saved(s),later={...data,rev:first.result.rev,mode:'continue',editableContinuation:true,body:'(12:00 PM) Another device writes.',time:'12:00',installmentId:'44444444-4444-4444-8444-444444444444'};
 const other=await saved(s,later),edit={...first.draft,body:'Do not overwrite.'};
 await assert.rejects(saveEntry(s,edit,first.draft),/revision changed/);
 await assert.rejects(saveEntry(s,{...edit,rev:other.result.rev},first.draft),/no longer the latest/);
 assert.deepEqual(await s.read(year),other.result.record);
});
test('a changed or certified checkpoint fails closed even with the latest revision',async()=>{
 for(const change of [text=>text.replace('First wording.','Externally edited.'),text=>text.replace(/(<!-- journal-studio:installment[^\r\n]*-->)/,'$1\r\n\r\nCert: KMT')]){
  const s=store(),first=await saved(s),modified=change(first.result.text);const v=await s.write(year,enc.encode(modified),first.result.rev);
  await assert.rejects(saveEntry(s,{...first.draft,rev:v.rev,body:'New wording.'},first.draft),/no longer the latest/);
  assert.equal((await s.read(year)).text,modified);
 }
});
test('a concurrently locked year cannot be reopened by checkpoint save',async()=>{
 const s=store(),first=await saved(s),locked=await lockAnnualJournal(s,{year,base:first.result.record,confirmation:'LOCK 2026'});
 await assert.rejects(saveEntry(s,{...first.draft,body:'Draft changes.'},first.draft),/closed and read only/);
 assert.deepEqual(await s.read(year),locked.record);
});
test('author is validated once and displayed from setup; recovery and progress are next to save and recovery is not busy-disabled',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8'),app=readFileSync(new URL('../web/app.mjs',import.meta.url),'utf8');
 assert.equal(validateAuthor(' Example Author '),'Example Author');assert.throws(()=>validateAuthor(''),/author/);
 assert.match(html,/id="author"[^>]*required/);assert.match(html,/<input type="hidden" id="editAuthor">/);
 assert.match(html,/id="saveProgress"[^>]*>Save progress<\/button><button id="save"[^>]*>Save &amp; close<\/button><button id="downloadDraft"/);
 assert.match(app,/if\(!isJournalLocked\(opened.text\)\)setupAuthor\(k\)/);
 const busy=app.slice(app.indexOf('function setBusy'),app.indexOf('function setupAuthor'));
 assert.doesNotMatch(busy.slice(0,busy.indexOf(';for(const field')),/downloadDraft|fullDownload/);
 assert.match(app,/\$\('downloadDraft'\).onclick=\(\)=>\{try\{/);
 const finish=app.slice(app.indexOf('async function finishSave'),app.indexOf('const saveDraft='));
 assert.doesNotMatch(finish,/makeStamp|randomUUID|editor\(/);
 assert.match(finish,/checkpointData=\{\.\.\.data,rev:saved.rev\}/);
});
