import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Lightweight DOM adapter to exercise the actual app handlers with a fictional
// in-memory journal. Not a Safari layout test and never contacts Dropbox.
test('sample writer: recovery while busy, repeated in-place progress, restore, save and close',async()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8'),nodes=new Map(),downloads=[];
 class Element {
  constructor(tag='div',id=''){this.tag=tag;this.id=id;this.children=[];this.parentNode=null;this.attrs={};this.value='';this.hidden=false;this.disabled=false;this.checked=false;this.files=[];this.selectionStart=0;this.selectionEnd=0;this.scrollTop=0;this.events={};this.content='';}
  append(...items){for(const item of items){if(item.parentNode){const siblings=item.parentNode.children,at=siblings.indexOf(item);if(at>=0)siblings.splice(at,1)}this.children.push(item);item.parentNode=this}}
  replaceChildren(...items){for(const x of this.children)x.parentNode=null;this.children=[];this.content='';this.append(...items)}
  get textContent(){return this.content+this.children.map(x=>x.textContent??'').join('')}
  set textContent(value){this.replaceChildren();this.content=String(value??'')}
  addEventListener(name,fn){(this.events[name]??=[]).push(fn)}
  dispatchEvent(e){this['on'+e.type]?.(e);for(const fn of this.events[e.type]??[])fn(e)}
  setAttribute(k,v){this.attrs[k]=String(v)}
  removeAttribute(k){delete this.attrs[k]}
  getAttribute(k){return this.attrs[k]}
  focus(){document.activeElement=this}
  setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}
  closest(){return new Element('details')}
  querySelectorAll(){return editorFields}
  scrollIntoView(){}
  click(){if(this.tag==='a')downloads.push({filename:this.download,href:this.href})}
  add(item){this.append(item)}
 }
 const editorFields=[];
 for(const m of html.matchAll(/<([a-z0-9]+)\b[^>]*\bid="([^"]+)"[^>]*>/g)){
  const e=new Element(m[1],m[2]);e.hidden=/\bhidden\b/.test(m[0]);e.attrs['aria-pressed']=m[0].includes('aria-pressed="true"')?'true':'false';nodes.set(e.id,e);
  if(m.index>html.indexOf('<section id="editor"')&&['input','button','textarea'].includes(e.tag))editorFields.push(e);
 }
 const $=id=>nodes.get(id);
 $('readerHome').append($('read'));$('entryReferenceSlot').append($('referencePane'));$('referencePane').append($('referenceScroll'));
 globalThis.document={getElementById:$,createElement:tag=>new Element(tag),createTextNode:t=>{const e=new Element('text');e.content=t;return e},addEventListener(){},activeElement:null};
 globalThis.Option=class extends Element{constructor(text,value){super('option');this.content=text;this.value=value}};
 globalThis.location={origin:'https://example.test',pathname:'/journal/',href:'https://example.test/journal/',hash:'',search:''};
 globalThis.history={replaceState(){}};
 globalThis.addEventListener=()=>{};
 globalThis.confirm=()=>true;
 const storage={getItem:()=>null,setItem(){},removeItem(){}};
 globalThis.sessionStorage=storage;globalThis.localStorage=storage;
 const originalTimer=globalThis.setTimeout;
 globalThis.setTimeout=(...args)=>{const t=originalTimer(...args);t.unref();return t};
 const blobs=new Map(),originalCreate=URL.createObjectURL,originalRevoke=URL.revokeObjectURL;
 URL.createObjectURL=b=>{const url='blob:fixture-'+blobs.size;blobs.set(url,b);return url};
 URL.revokeObjectURL=()=>{};
 const draft=async()=>JSON.parse(await blobs.get(downloads.at(-1).href).text());
 try{
  await import('../web/app.mjs?synthetic-ui');
  await $('demo').onclick();await $('new').onclick();
  assert.equal($('editor').hidden,false);assert.equal($('editAuthor').value,'Sample Author');
  const header=$('entryHeader').value,time=$('time').value;
  $('body').value='Initial fictional wording.';$('body').dispatchEvent(new Event('input'));
  const inflight=$('saveProgress').onclick();
  assert.equal($('saveProgress').disabled,true);assert.equal($('downloadDraft').disabled,false);
  $('downloadDraft').onclick();assert.equal((await draft()).draft.body,'Initial fictional wording.');
  await inflight;
  assert.equal($('editor').hidden,false);assert.equal($('body').value,'Initial fictional wording.');assert.equal($('entryHeader').value,header);assert.equal($('time').value,time);
  assert.match($('editStatus').textContent,/Keep writing/);
  $('body').value='Updated fictional wording.';$('body').dispatchEvent(new Event('input'));
  await $('saveProgress').onclick();
  assert.match($('markdown').textContent,/Updated fictional wording/);
  assert.doesNotMatch($('markdown').textContent,/Initial fictional wording/);
  assert.equal(($('markdown').textContent.match(/journal-studio:installment/g)||[]).length,1);
  $('body').value='Unfinished fictional revision.';$('body').dispatchEvent(new Event('input'));
  $('downloadDraft').onclick();const r=await draft();
  assert.equal(r.checkpoint.body,'Updated fictional wording.');assert.equal(r.draft.body,'Unfinished fictional revision.');
  $('cancel').onclick();assert.equal($('journal').hidden,false);
  $('restore').files=[{text:async()=>JSON.stringify(r)}];await $('restore').onchange();
  assert.equal($('body').value,'Unfinished fictional revision.');assert.equal($('editor').hidden,false);
  await $('save').onclick();
  assert.equal($('journal').hidden,false);assert.match($('markdown').textContent,/Unfinished fictional revision/);
  assert.doesNotMatch($('markdown').textContent,/Updated fictional wording/);
  assert.equal(($('markdown').textContent.match(/journal-studio:installment/g)||[]).length,1);
  // Local imports and exports follow the selected record year, not the current year.
  $('close').onclick();$('author').value='Example';
  $('file').files=[{name:'Journal-2026.md',arrayBuffer:async()=>{throw Error('Historical file must not be read');}}];await $('file').onchange();
  assert.match($('status').textContent,/Choose an annual Daybook/);assert.equal($('journal').hidden,true);
  const opened=new TextEncoder().encode('# Daybook 2027\n');
  $('file').files=[{name:'Daybook-2027.md',arrayBuffer:async()=>opened.buffer}];await $('file').onchange();
  assert.equal($('annualTitle').textContent,'Daybook 2027');assert.equal($('year').value,'2027');
  $('updatedDownload').onclick();assert.equal(downloads.at(-1).filename,'Daybook-2027.md');
  $('backupDownload').onclick();assert.equal(downloads.at(-1).filename,'Daybook-2027.original-backup.md');
 }finally{globalThis.setTimeout=originalTimer;URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke}
});
