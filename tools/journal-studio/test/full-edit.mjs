import {test} from 'node:test';
import assert from 'node:assert/strict';
import {memoryStore} from '../src/memory-store.mjs';
import {editorText,editedText,entryHeadings,saveFullEdit} from '../src/full-edit.mjs';
const year='2026',original='\uFEFF# Journal 2026\r\n\r\n## Entry: Saturday, December 26, 2026\r\nOriginal.\r\n\r\n## Entry: Friday, December 25, 2026\r\nOlder.\r\n';
test('whole journal edit keeps original bytes in backup and preserves BOM and CRLF',async()=>{
 const s=memoryStore({[year]:original}),base=await s.read(year),draft=editorText(original).replace('Older.','Corrected.');
 const v=await saveFullEdit(s,{year,base,draft});
 assert.equal(v.record.text,original.replace('Older.','Corrected.'));
 assert.deepEqual(s.readBackup(v.backup),base.bytes);
 assert.equal((await saveFullEdit(s,{year,base,draft})).unchanged,true);
});
test('unchanged editor does not write and stale edits do not overwrite newer entry',async()=>{
 const s=memoryStore({[year]:original}),base=await s.read(year);
 assert.equal((await saveFullEdit(s,{year,base,draft:editorText(original)})).unchanged,true);
 await s.write(year,new TextEncoder().encode(original+'Newer'),base.rev);
 await assert.rejects(saveFullEdit(s,{year,base,draft:editorText(original).replace('Older','Changed')}),/changed since/);
 assert.equal((await s.read(year)).text,original+'Newer');
});
test('reject empty and mixed-line-ending replacements, retain exact original on no-op',()=>{
 assert.throws(()=>editedText(original,' '),/empty/);
 assert.throws(()=>editedText('a\r\nb\n','different'),/mixed/);
 assert.equal(editedText('a\r\nb\n','a\nb\n'),'a\r\nb\n');
});
test('entry selection locates historical heading',()=>{
 const text=editorText(original),items=entryHeadings(text);
 assert.equal(items.length,2);assert.equal(items[1].label,'Friday, December 25, 2026');
 assert.equal(text.slice(items[1].index,items[1].index+9),'## Entry:');
});
