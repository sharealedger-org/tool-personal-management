import test from 'node:test';
import assert from 'node:assert/strict';
import {saveEntry,validateEntry} from '../src/core.mjs';
import {memoryStore} from '../src/memory-store.mjs';
import {draftFingerprint,encodeRecovery,parseRecovery} from '../src/recovery.mjs';
const base={year:'2099',date:'2099-12-28',time:'10:20',zone:'America/New_York',offset:'-05:00',author:'Sample Author',rev:'v1',body:'Fictional reflection.',mode:'new',installmentId:'00000000-0000-4000-8000-000000000001'};
test('human authored assisted entry, verified and retry-safe',async()=>{
 const store=memoryStore({'2099':'# Journal 2099\n'}),d={...base,aiAssisted:true,aiAttributionEngine:'Sample AI'};
 const first=await saveEntry(store,d);assert.match(first.text,/\| Sample Author \|/);assert.match(first.text,/\*\*AI Assisted\*\*: Sample AI/);
 assert.ok(first.backup);assert.equal(await (await store.read('2099')).text,first.text);
 assert.equal((await saveEntry(store,d)).alreadySaved,true);
 await assert.rejects(saveEntry(store,{...d,aiAttributionEngine:'Different AI'}),/earlier version/);
});
test('unchecked preserves old entry and fingerprint',async()=>{
 assert.equal(validateEntry(base).entry,validateEntry({...base,aiAssisted:false,aiAttributionEngine:''}).entry);
 assert.equal(await draftFingerprint(base),await draftFingerprint({...base,aiAssisted:false,aiAttributionEngine:''}));
 assert.doesNotMatch(validateEntry(base).entry,/AI Assisted/);
});
test('checkbox without an engine and separately attributed continuation',async()=>{
 const store=memoryStore({'2099':'# Journal 2099\n'});const first=await saveEntry(store,base);
 const d={...base,rev:first.rev,mode:'continue',editableContinuation:true,body:'(11:00 AM) Fictional update.',time:'11:00',installmentId:'00000000-0000-4000-8000-000000000002',aiAssisted:true};
 const next=await saveEntry(store,d);assert.match(next.text,/Fictional update\.\n\n\*\*AI Assisted\*\*/);assert.equal((next.text.match(/\| Sample Author \|/g)||[]).length,1);
});
test('recovery retains optional AI attribution',()=>{
 const data={...base,aiAssisted:true,aiAttributionEngine:'Sample AI'},recovered=parseRecovery(encodeRecovery({kind:'sample',baseHash:'0'.repeat(64),data}));
 assert.equal(recovered.draft.aiAssisted,true);assert.equal(recovered.draft.aiAttributionEngine,'Sample AI');assert.equal(recovered.draft.author,'Sample Author');
});
test('missing author and invalid attribution fail closed',()=>{
 assert.throws(()=>validateEntry({...base,author:'',aiAssisted:true}),/author/);
 assert.throws(()=>validateEntry({...base,aiAssisted:true,aiAttributionEngine:'First\nSecond'}),/single-line/);
});
