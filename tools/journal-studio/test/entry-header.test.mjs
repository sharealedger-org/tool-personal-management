import test from 'node:test';
import assert from 'node:assert/strict';
import {gpsLocation,saveEntry,validateEntry} from '../src/core.mjs';
import {memoryStore} from '../src/memory-store.mjs';
import {draftFingerprint,encodeRecovery,parseRecovery} from '../src/recovery.mjs';
const base={year:'2099',date:'2099-12-28',time:'10:20',zone:'America/New_York',offset:'-05:00',author:'Sample Author',rev:'v1',body:'Fictional reflection.',mode:'new',installmentId:'00000000-0000-4000-8000-000000000001'};
test('visible GPS location can be replaced and repeated fixes do not duplicate',()=>{
 const coords={latitude:10.123456,longitude:-20.654321};
 assert.equal(gpsLocation('',coords),'GPS 10.12346, -20.65432');
 assert.equal(gpsLocation('Sample City',coords),'Sample City; GPS 10.12346, -20.65432');
 assert.equal(gpsLocation(gpsLocation('Sample City',coords),{latitude:1,longitude:2}),'Sample City; GPS 1.00000, 2.00000');
 assert.throws(()=>gpsLocation('',{latitude:91,longitude:0}),/invalid coordinates/);
});
test('generated header is the exact new entry prefix',()=>{
 const d={...base,location:'Sample City'};const v=validateEntry(d);
 assert.match(v.header,/Sample City/);assert.match(v.header,/Sample Author/);assert.equal(v.entry,v.header+'\n\n'+d.body+'\n');
});
test('custom header saves visible edited location and notes, not hidden GPS',async()=>{
 const d={...base,location:'GPS 1.00000, 2.00000'};const original=validateEntry(d).header;
 const header=original.replace('GPS 1.00000, 2.00000','Sample City').replace('10:20 AM','10:25 AM');
 const store=memoryStore({'2099':'# Journal 2099\n'});const result=await saveEntry(store,{...d,header});
 assert.ok(result.text.includes(header));assert.doesNotMatch(result.text,/GPS 1\.00000/);
 assert.equal((await saveEntry(store,{...d,header})).alreadySaved,true);
 assert.notEqual(await draftFingerprint({...d,header}),await draftFingerprint(d));
});
test('invalid header cannot make ambiguous date or author boundaries',()=>{
 const header=validateEntry(base).header;
 for(const modified of [header.replace(/December 28/g,'December 27'),header.replace('Sample Author','Other Author'),header+'\n## Entry: Another entry',header+'\nCert: anything'])assert.throws(()=>validateEntry({...base,header:modified}),/edited header/);
});
test('custom header is retained in recovery; unchanged old drafts stay compatible',async()=>{
 const header=validateEntry(base).header.replace('10:20 AM','10:30 AM');
 const d={...base,header};const r=parseRecovery(encodeRecovery({kind:'sample',baseHash:'0'.repeat(64),data:d}));
 assert.equal(r.draft.header,header);assert.equal(await draftFingerprint(base),await draftFingerprint({...base,header:undefined}));
});
