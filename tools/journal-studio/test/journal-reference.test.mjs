import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJournalReference} from '../src/journal-reference.mjs';
// A tiny DOM adapter models movement of one existing article, not a second copy.
class Element {
 constructor(){this.children=[];this.parentNode=null;this.hidden=false;this.scrollTop=0;this.attrs={};}
 append(child){if(child.parentNode){const siblings=child.parentNode.children;siblings.splice(siblings.indexOf(child),1);}this.children.push(child);child.parentNode=this;}
 getAttribute(name){return this.attrs[name];}
}
function fixture(raw=false){
 const home=new Element(),reader=new Element(),pane=new Element(),scrollBox=new Element(),entrySlot=new Element(),fullSlot=new Element(),formattedTab=new Element();
 formattedTab.attrs['aria-pressed']=raw?'false':'true';reader.hidden=raw;reader.textContent='Prior saved fictional entry';pane.hidden=true;home.append(reader);entrySlot.append(pane);pane.append(scrollBox);
 const control=createJournalReference({reader,home,pane,scrollBox,formattedTab});return {reader,home,pane,scrollBox,entrySlot,fullSlot,formattedTab,control};
}
test('read-only formatted journal is moved beneath entry editor and starts at the top',()=>{
 const f=fixture();f.scrollBox.scrollTop=250;f.control.open(f.entrySlot);
 assert.equal(f.pane.hidden,false);assert.equal(f.reader.hidden,false);assert.equal(f.reader.parentNode,f.scrollBox);assert.equal(f.scrollBox.scrollTop,0);assert.equal(f.reader.textContent,'Prior saved fictional entry');assert.equal(f.home.children.length,0);
});
test('opening reference from raw journal view shows formatted text without changing the chosen main view',()=>{
 const f=fixture(true);f.control.open(f.entrySlot);assert.equal(f.reader.hidden,false);assert.equal(f.formattedTab.getAttribute('aria-pressed'),'false');f.control.restore();assert.equal(f.reader.parentNode,f.home);assert.equal(f.reader.hidden,true);assert.equal(f.pane.hidden,true);
});
test('same pane works in full journal editor and is restored to the ordinary reader on exit',()=>{
 const f=fixture();f.control.open(f.entrySlot);f.control.restore();f.control.open(f.fullSlot);assert.equal(f.pane.parentNode,f.fullSlot);assert.equal(f.reader.parentNode,f.scrollBox);f.scrollBox.scrollTop=400;f.control.resetScroll();assert.equal(f.scrollBox.scrollTop,0);f.control.restore();f.control.restore();assert.equal(f.reader.parentNode,f.home);assert.equal(f.home.children.length,1);assert.equal(f.reader.hidden,false);assert.equal(f.pane.hidden,true);
});
test('reference markup provides one accessible independently scrollable noneditable reader',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8'),css=readFileSync(new URL('../web/styles.css',import.meta.url),'utf8'),app=readFileSync(new URL('../web/app.mjs',import.meta.url),'utf8');
 assert.equal((html.match(/id="read"/g)||[]).length,1);assert.match(html,/id="referenceScroll" role="region" aria-labelledby="referenceTitle" tabindex="0"/);assert.doesNotMatch(html,/contenteditable/i);assert.match(css,/#referenceScroll\{[^}]*height:[^}]*overflow:auto/);assert.match(app,/reference\.open\(\$\('entryReferenceSlot'\)\)/);assert.match(app,/reference\.open\(\$\('fullReferenceSlot'\)\)/);assert.match(app,/function refresh\(\)\{reference\.restore\(\);render\(record\.text\)/);
});
test('heading controls follow the writing textarea and all actions precede the final journal pane',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 const full=html.slice(html.indexOf('<section id="fullEditor"'),html.indexOf('<section id="editor"'));
 const entry=html.slice(html.indexOf('<section id="editor"'),html.indexOf('</main>'));
 const inOrder=(markup,ids)=>{let previous=-1;for(const id of ids){const at=markup.indexOf(`id="${id}"`);assert.ok(at>previous,`${id} should follow the preceding control`);previous=at;}};
 inOrder(full,['fullBody','fullH2','fullH3','fullSaveBottom','fullDownload','fullReferenceSlot']);
 inOrder(entry,['body','bodyH2','bodyH3','saveProgress','save','downloadDraft','cancel','reviewLatest','reauth','adopt','hideReview','latest','entryReferenceSlot']);
 assert.match(full,/<div id="fullReferenceSlot"><\/div>\s*<\/section>\s*$/);
 assert.match(entry,/<div id="entryReferenceSlot">[\s\S]*?<\/section><\/div>\s*<\/section>\s*$/);
 assert.ok(html.indexOf('id="exports"')<html.indexOf('id="fullEditor"'));
 assert.match(html,/<\/textarea><\/label>\s*<div class="actions headingTools"><button id="bodyH2"/);
 assert.match(html,/<\/textarea><\/label>\s*<div class="actions headingTools"><button id="fullH2"/);
});
