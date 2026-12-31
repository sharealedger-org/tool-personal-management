import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEntry,insertEntry,describeCurrentEntry,insertContinuation} from '../src/core.mjs';
import {formatHeading} from '../src/heading.mjs';
import {entryHeadings,reviewEntries} from '../src/full-edit.mjs';
const draft={author:'Example Author',year:'2026',rev:'fictional-revision',date:'2026-12-30',time:'08:00',zone:'America/New_York',offset:'-05:00',body:'A fictional entry.\n\n## Research\n\nNotes.\n\n### Details\n\nMore notes.'};
const older='## Entry: Tuesday, December 29, 2026\n\nOlder entry.\n';
const raw='# Journal — 2026\n\n# December, 2026\n\n'+older;
test('ordinary Heading 2 is allowed inside a new entry and remains part of it',()=>{
 const text=insertEntry(raw,validateEntry(draft));const current=describeCurrentEntry(text,draft.year);
 assert.equal(current.canContinue,true);assert.equal(text.slice(current.end),older);
 assert.equal(entryHeadings(text).length,2);assert.equal(reviewEntries(text).length,2);
 assert.match(text.slice(current.start,current.end),/## Research/);
});
test('continuation follows all H2 content, not the first topic heading, and leaves older entry unchanged',()=>{
 const text=insertEntry(raw,validateEntry(draft)),addition='(9:00 AM) Another note.\n\n## New topic\n\nStill today.';
 const next=insertContinuation(text,validateEntry({...draft,mode:'continue',time:'09:00',editableContinuation:true,body:addition}));
 assert.equal(next.replace('\n\n'+addition,''),text);assert.match(next,/More notes\.\n\n\(9:00 AM\)/);assert.match(next,/Still today\.\n+## Entry: Tuesday/);
});
test('certification after ordinary H2 still blocks continuation',()=>{
 const text=insertEntry(raw,validateEntry(draft)).replace('More notes.','More notes.\n\nCert: KMT');
 assert.equal(describeCurrentEntry(text,draft.year).canContinue,false);
});
test('reserved entry and month headings, certification and author table remain blocked',()=>{
 for(const body of ['# December, 2026','## Entry: Bogus','## entry: Bogus','Cert: KMT','| Date and time | Author |'])assert.throws(()=>validateEntry({...draft,body}));
});
test('legacy dated heading stays with older authorship table',()=>{
 const olderLegacy='## Tuesday, December 29, 2026\n\n| Date and time | Author |\n|---|---:|\n| December 29, 2026 8:00 AM | Example Author |\n\nOlder body.\n';
 const text=insertEntry('# Title\n\n# December, 2026\n\n'+olderLegacy,validateEntry(draft));
 assert.equal(text.slice(describeCurrentEntry(text,draft.year).end),olderLegacy);
});
test('Heading 2/3 controls change one line and preserve surrounding text',()=>{
 const text='Earlier\n\nResearch\n\nLater',start=text.indexOf('Research'),h=formatHeading(text,start,start+8,2);
 assert.equal(h.text,'Earlier\n\n## Research\n\nLater');assert.equal(h.text.slice(h.start,h.end),'Research');
 assert.equal(formatHeading(h.text,h.start,h.end,3).text,'Earlier\n\n### Research\n\nLater');
 assert.equal(formatHeading('##Research',3,3,2).text,'## Research');
 assert.equal(formatHeading('Earlier\n\n',9,9,2).text,'Earlier\n\n## ');
});
test('heading controls protect existing structure and reserve Entry prefix',()=>{
 for(const line of ['# December, 2026','## Entry: Date','Cert: KMT','| Date and time | Author |','Entry: topic'])assert.throws(()=>formatHeading(line,1,1,2));
 assert.throws(()=>formatHeading('One\nTwo',0,7,2));
});
