import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewEntries,replaceReviewEntry,saveFullEdit,editorText} from '../src/full-edit.mjs';
import {memoryStore} from '../src/memory-store.mjs';
const provisional='## Entry: Monday, December 28, 2099\n\n| Date and time | Author |\n|---|---:|\n| December 28, 2099 | Sample Author |\n\nCandidate material.\n\n**AI Assisted**\n\n<!-- journal-studio:provisional -->';
const certified='## Entry: Sunday, December 27, 2099\n\nReviewed record.\n\nCert: KMT';
const older='## Entry: Saturday, November 14, 2099\n\nOlder narrative without certificate.';
const original='# Journal 2099\n\n# December, 2099\n\n'+provisional+'\n\n'+certified+'\n\n# November, 2099\n\n'+older+'\n';
test('review queue identifies explicit uncertified, provisional and certified entries',()=>{
 const all=reviewEntries(original);assert.equal(all.length,3);assert.equal(all.filter(e=>!e.certified).length,2);assert.equal(all[0].provisional,true);assert.equal(all[0].aiAssisted,true);assert.equal(all[1].certified,true);assert.equal(all[2].provisional,false);
});
test('scoped editing preserves neighboring certified entries and provisional marker',async()=>{
 const e=reviewEntries(original)[0],draft=e.body.replace('Candidate material.','Author reviewed wording.');
 const next=replaceReviewEntry(original,e,draft);assert.ok(next.includes(certified));assert.ok(next.includes(older));assert.ok(next.includes('<!-- journal-studio:provisional -->'));
 const store=memoryStore({'2099':original});const base=await store.read('2099');const v=await saveFullEdit(store,{year:'2099',base,draft:next});assert.equal(v.record.text,next);assert.deepEqual(store.readBackup(v.backup),base.bytes);
});
test('author typed final certificate clears provisional marker and review queue item',()=>{
 const e=reviewEntries(original)[0],next=replaceReviewEntry(original,e,e.body+'\n\nCert: KMT');const all=reviewEntries(next);
 assert.equal(all[0].certified,true);assert.equal(all[0].provisional,false);assert.equal(all.filter(x=>!x.certified).length,1);assert.ok(next.includes(certified));assert.ok(next.includes(older));
});
test('ambiguous markers or multiple authorship tables fail closed',()=>{
 const e=reviewEntries(original)[0];assert.throws(()=>replaceReviewEntry(original,e,e.body+'\n\nCert: KMT\n\nMore words'),/final line/);
 assert.throws(()=>replaceReviewEntry(original,e,e.body+'\n## Entry: Another'),/one Entry/);
 assert.throws(()=>replaceReviewEntry(original,e,e.body.replace('December 28','December 29')),/date/);
 assert.throws(()=>replaceReviewEntry(original,reviewEntries(original)[1],certified+' changed'),/uncertified/);
 const ambiguous=original.replace('Older narrative without certificate.','Older narrative.\n\nCert: unknown');
 assert.equal(reviewEntries(ambiguous)[2].ambiguous,true);
});
test('unchanged scoped review preserves whitespace; CRLF can be restored',async()=>{
 const e=reviewEntries(original)[0];assert.equal(replaceReviewEntry(original,e,e.body),original);
 const crlf=original.replaceAll('\n','\r\n'),store=memoryStore({'2099':crlf}),base=await store.read('2099'),scope=reviewEntries(crlf)[0];
 const draft=replaceReviewEntry(crlf,scope,scope.body+'\n\nCert: KMT');const v=await saveFullEdit(store,{year:'2099',base,draft});
 assert.equal(editorText(v.record.text),draft);assert.equal(v.record.text.replaceAll('\r\n','').includes('\n'),false);
});
