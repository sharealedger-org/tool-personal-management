import {test} from 'node:test';
import assert from 'node:assert/strict';
import {memoryStore} from '../src/memory-store.mjs';
import {saveEntry} from '../src/core.mjs';
import {encodeRecovery,parseRecovery,textDigest,draftFingerprint} from '../src/recovery.mjs';
const initial='# Journal 2026\n';
const data={year:'2026',date:'2026-12-26',time:'12:00',zone:'America/New_York',offset:'-05:00',author:'Sample Author',body:'Fictional installment.',rev:'v1',mode:'new',installmentId:'f3a78d4a-d76d-47c8-9202-06c46cc2cd27'};
test('successful write followed by lost response can be retried without a duplicate',async()=>{
 const s=memoryStore({'2026':initial});
 await assert.rejects(saveEntry({...s,write:async(...args)=>{await s.write(...args);throw Error('connection interrupted')}},data),/connection interrupted/);
 const current=await s.read('2026');
 const retry=await saveEntry(s,data);
 assert.equal(retry.alreadySaved,true);assert.equal(retry.rev,current.rev);
 assert.equal((retry.text.match(/Fictional installment/g)||[]).length,1);
});
test('same UUID with revised content is rejected after a successful save',async()=>{
 const s=memoryStore({'2026':initial});await saveEntry(s,data);
 await assert.rejects(saveEntry(s,{...data,body:'Different wording'}),/earlier version/);
});
test('unrelated device write is rejected without overwriting; explicit updated revision permits append',async()=>{
 const s=memoryStore({'2026':initial});const first=await saveEntry(s,{...data,body:'Other device',installmentId:'48ba0f60-e301-463e-a3f1-5afb0e42353d'});
 await assert.rejects(saveEntry(s,data),/revision changed/);
 const next=await saveEntry(s,{...data,rev:first.rev,mode:'continue',editableContinuation:true,body:'(12:00 PM) Fictional installment.'});
 assert.match(next.text,/Other device/);assert.match(next.text,/Fictional installment/);
});
test('recovery explicitly excludes credentials and entire original journal',async()=>{
 const baseHash=await textDigest(initial); const r=encodeRecovery({kind:'dropbox',folder:'/Fictional',baseHash,data:{...data,token:'secret!',journal:initial},attempted:true});
 assert.ok(!r.includes('secret!'));assert.ok(!r.includes(initial));const parsed=parseRecovery(r);assert.equal(parsed.draft.body,data.body);assert.equal(parsed.attempted,true);assert.equal(parsed.baseHash,baseHash);
 assert.equal(await draftFingerprint(data),await draftFingerprint({...data,rev:'different'}));
 assert.notEqual(await draftFingerprint(data),await draftFingerprint({...data,body:'Different'}));
 assert.throws(()=>parseRecovery('invalid'),/not a Daybook Studio/);
});
import {newCaptureId,makeCapture,parseCapture,captureWording,captureFromFragment} from '../src/capture.mjs';
test('capture fragment is local, original text and user-supplied metadata remain intact',()=>{
 const raw='Fictional message one\nFictional message two & punctuation';
 const c=makeCapture({id:newCaptureId(),text:captureFromFragment('#text='+encodeURIComponent(raw))});
 assert.equal(parseCapture(JSON.stringify(c)).text,raw);assert.equal(c.sender,'');assert.equal(c.originalTime,'');assert.equal(captureWording(c),raw);
});
