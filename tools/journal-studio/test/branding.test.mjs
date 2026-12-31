import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadPreferences} from '../src/preferences.mjs';
import {parseRecovery} from '../src/recovery.mjs';
import {parseCapture} from '../src/capture.mjs';

const source=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('Daybook Studio branding is visible on the existing app and capture routes',()=>{
 const home=source('../web/index.html'),capture=source('../web/capture/index.html');
 assert.match(home,/<title>Daybook Studio<\/title>/);
 assert.match(home,/<header><a href="\.\/">Daybook Studio<\/a>/);
 assert.match(home,/<h1>My daybook<\/h1>/);
 assert.match(capture,/<header><a href="\.\.\/">Daybook Studio<\/a>/);
 assert.doesNotMatch(home+capture,/Journal Studio/);
});
test('renaming preserves pre-existing setup, recovery and capture records',()=>{
 const prefs={author:'Example',year:'2026',folder:'/Journal',clientId:'demo_key'};
 assert.deepEqual(loadPreferences({getItem:key=>key==='sharealedger-journal-studio-setup-v1'?JSON.stringify(prefs):null}),prefs);
 const draft={year:'2026',author:'Example',date:'2026-12-30',time:'12:00',body:'Fictional text.',mode:'new',rev:'v1',installmentId:'f3a78d4a-d76d-47c8-9202-06c46cc2cd27'};
 const recovery={format:'journal-studio-recovery-v1',kind:'dropbox',folder:'/Journal',baseHash:'a'.repeat(64),draft};
 assert.deepEqual(parseRecovery(JSON.stringify(recovery)).draft,draft);
 const capture={format:'journal-studio-capture-v1',id:'abcdefghijklmnopqrstuvwx',text:'Fictional text.',sender:'',originalTime:'',context:'',capturedAt:'2026-12-30T12:00:00Z'};
 assert.deepEqual(parseCapture(JSON.stringify(capture)),capture);
});

import {annualTitle,annualFilename,annualInitialText,annualYearFromFilename,annualStem} from '../src/annual-name.mjs';
test('the 2027 naming boundary preserves historical volumes and recognizes both names on import',()=>{
 assert.equal(annualFilename('2026'),'Journal-2026.md');assert.equal(annualInitialText('2026'),'# Journal 2026\n');
 assert.equal(annualFilename('2027'),'Daybook-2027.md');assert.equal(annualInitialText('2027'),'# Daybook 2027\n');
 assert.equal(annualTitle('2028'),'Daybook 2028');assert.equal(annualStem('2028'),'Daybook-2028');
 assert.equal(annualYearFromFilename('Journal-2026.md'),'2026');assert.equal(annualYearFromFilename('Daybook-2027.md'),'2027');
 assert.equal(annualYearFromFilename('Journal-2027.md'),'2027');assert.equal(annualYearFromFilename('Daybook-2027.backup.md'),null);
 assert.throws(()=>annualFilename('../2027'));
});
