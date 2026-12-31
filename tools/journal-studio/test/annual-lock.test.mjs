import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memoryStore} from '../src/memory-store.mjs';
import {CLOSED_MARKER,isJournalLocked,lockAnnualJournal,lockConfirmation,saveEntry,validateEntry,insertEntry,insertContinuation,describeCurrentEntry} from '../src/core.mjs';
import {saveFullEdit,reviewEntries,replaceReviewEntry,editorText} from '../src/full-edit.mjs';

const year='2026',date='2026-12-30',old='\uFEFF# Journal 2026\r\n\r\n# December, 2026\r\n\r\n## Entry: Wednesday, December 30, 2026\r\n\r\n| Date and time | Author |\r\n|---|---:|\r\n| Wednesday, December 30, 2026 7:00 AM (UTC+00:00) | Example Author |\r\n\r\nFictional entry.\r\n';
const enc=new TextEncoder();
const data={year,date,time:'08:00',zone:'UTC',offset:'+00:00',author:'Example Author',body:'More fictional notes.',rev:'v1'};
function fixture(){const store=memoryStore({[year]:old,'2027':'# Journal 2027\n'});return store;}
async function lock(store,base){return lockAnnualJournal(store,{year,base:base??await store.read(year),confirmation:lockConfirmation(year)});}
test('explicit annual lock requires exact typed year, no backup or write for cancellation',async()=>{
 const store=fixture(),base=await store.read(year);
 let mutations=0;const port={...store,backup:()=>{mutations++},write:()=>{mutations++}};
 for(const confirmation of ['',null,'LOCK 2027','lock 2026','LOCK 2026 '])await assert.rejects(lockAnnualJournal(port,{year,base,confirmation}),/exact lock confirmation/);
 assert.equal(mutations,0);assert.deepEqual(await store.read(year),base);
});
test('manual lock adds only a marker, preserves exact bytes and provides original backup',async()=>{
 const store=fixture(),base=await store.read(year),v=await lock(store,base);
 assert.equal(isJournalLocked(v.record.text),true);
 assert.equal(v.record.text,'\uFEFF'+CLOSED_MARKER+'\r\n\r\n'+old.slice(1));
 assert.deepEqual(store.readBackup(v.backup),base.bytes);
 assert.deepEqual((await store.read(year)).bytes,v.record.bytes);
 assert.equal((await lock(store,base)).alreadyLocked,true);
 assert.equal((await store.read('2027')).text,'# Journal 2027\n');
});
test('unclosed older years remain editable, the calendar never automatically closes them',async()=>{
 const store=fixture();assert.equal(isJournalLocked(old),false);
 assert.equal(describeCurrentEntry(old,year).canContinue,true);
 const v=await saveEntry(store,{...data,mode:'continue'});
 assert.match(v.text,/More fictional notes/);
 assert.equal(isJournalLocked(v.text),false);
});
test('closed journal rejects entry and full edits, including stale drafts and scoped review',async()=>{
 const store=fixture(),base=await store.read(year),scope=reviewEntries(base.text)[0];
 const {record}=await lock(store,base);
 let writes=0;const port={...store,write:()=>{writes++},backup:()=>{writes++}};
 for(const rev of [base.rev,record.rev])for(const mode of ['new','continue'])await assert.rejects(saveEntry(port,{...data,rev,mode}),/closed and read only/);
 for(const b of [base,record])await assert.rejects(saveFullEdit(port,{year,base:b,draft:editorText(old)+'Different wording.'}),/closed and read only/);
 assert.throws(()=>replaceReviewEntry(record.text,scope,scope.body+'\nCert: KMT'),/closed and read only/);
 assert.throws(()=>insertEntry(record.text,validateEntry(data)),/closed and read only/);
 assert.throws(()=>insertContinuation(record.text,validateEntry({...data,mode:'continue'})),/closed and read only/);
 assert.equal(describeCurrentEntry(record.text,year).canContinue,false);
 assert.equal(writes,0);assert.deepEqual(await store.read(year),record);
});
test('ordinary entry/full/scoped edits cannot smuggle in the closure marker',async()=>{
 const store=fixture(),base=await store.read(year);
 assert.throws(()=>validateEntry({...data,body:CLOSED_MARKER}),/Year-end actions/);
 await assert.rejects(saveFullEdit(store,{year,base,draft:editorText(old)+CLOSED_MARKER}),/Year-end actions/);
 const scope=reviewEntries(old)[0];assert.throws(()=>replaceReviewEntry(old,scope,scope.body+'\n'+CLOSED_MARKER),/Year-end actions/);
 assert.equal(isJournalLocked((await store.read(year)).text),false);
});
test('closing a stale journal fails before backup; a concurrent edit cannot be overwritten',async()=>{
 const store=fixture(),base=await store.read(year);
 await store.write(year,enc.encode(old+'Changed elsewhere.'),base.rev);
 await assert.rejects(lock(store,base),/changed since opening/);
 assert.equal(isJournalLocked((await store.read(year)).text),false);
 const latest=await store.read(year);
 const port={...store,backup:async(y,b)=>{const n=await store.backup(y,b);await store.write(year,enc.encode(latest.text+' Another edit.'),latest.rev);return n;}};
 await assert.rejects(lockAnnualJournal(port,{year,base:latest,confirmation:'LOCK 2026'}),/conflict/);
 assert.match((await store.read(year)).text,/Another edit/);
 assert.equal(isJournalLocked((await store.read(year)).text),false);
});
test('an entry save racing with an annual lock cannot replace the lock',async()=>{
 const store=fixture(),base=await store.read(year);
 const port={...store,backup:async(y,b)=>{const n=await store.backup(y,b);await lock(store,base);return n;}};
 await assert.rejects(saveEntry(port,{...data,mode:'continue'}),/conflict/);
 assert.equal(isJournalLocked((await store.read(year)).text),true);
});
test('lock verification failure does not report success; refresh sees the durable marker',async()=>{
 const store=fixture(),base=await store.read(year);
 const port={...store,verify:async()=>base};
 await assert.rejects(lockAnnualJournal(port,{year,base,confirmation:'LOCK 2026'}),/could not be verified/);
 assert.equal(isJournalLocked((await store.read(year)).text),true);
 assert.equal((await lock(store,base)).alreadyLocked,true);
});
test('locking is reader-only, collapsed by default, separately confirmed, and hidden for closed journals',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8'),app=readFileSync(new URL('../web/app.mjs',import.meta.url),'utf8');
 assert.match(html,/<details id="yearEnd"><summary>Year-end actions<\/summary>[\s\S]*?<button id="lockYear"/);
 assert.ok(html.indexOf('id="lockYear"')<html.indexOf('id="readerHome"'));
 assert.ok(html.indexOf('id="lockYear"')<html.indexOf('id="fullEditor"'));
 assert.match(html,/>Close view<\/button>/);
 assert.match(app,/\['new','continue','editJournal','restoreLabel','yearEnd','reviewQueue'\]\)show\(id,!locked\)/);
 assert.match(app,/confirmation!==expected/);
 assert.match(app,/assertJournalWritable\(reviewed.text\)/);
 assert.match(app,/\$\('year'\).value=returningFromDropbox&&preferences\?\.year\?preferences.year:new Date\(\).getFullYear\(\)/);
});
