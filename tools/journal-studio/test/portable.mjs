import {test} from 'node:test';
import assert from 'node:assert/strict';
import {saveEntry,validateEntry} from '../src/core.mjs';
import {memoryStore} from '../src/memory-store.mjs';
import {requestDraft} from '../src/draft.mjs';
import {sourceMaterial,insertAtWritingPoint} from '../src/compose.mjs';
const initial='# Example journal\n';
const entry={year:'2031',date:'2031-06-04',time:'10:00',zone:'UTC',offset:'+00:00',author:'Example Author',body:'A synthetic observation.',rev:'v1'};
test('portable year and author; memory storage, backup and stale revision',async()=>{
 const store=memoryStore({'2031':initial});
 const r=await saveEntry(store,entry);
 assert.match(r.text,/Example Author/);assert.equal(new TextDecoder().decode(store.readBackup(r.backup)),initial);
 await assert.rejects(saveEntry(store,entry),/revision changed/);
});
test('author required; Markdown injection rejected',()=>{assert.throws(()=>validateEntry({...entry,author:''}));assert.throws(()=>validateEntry({...entry,author:'A|B'}));assert.throws(()=>validateEntry({...entry,body:'Cert: SOMEONE'}));});
test('draft engine is injected and never saves',async()=>{let sent;const r=await requestDraft({notes:'Test only'},async b=>{sent=b;return {markdown:'An example draft.',engine:'Synthetic adapter',sources:[]}});assert.equal(sent.notes,'Test only');assert.equal(r.state,'review-required');await assert.rejects(requestDraft({notes:'Test'},null));await assert.rejects(requestDraft({notes:'Test'},async()=>({markdown:'Cert: fake',engine:'Test',sources:[]})));});
test('capture reference stays in draft and is not a write',()=>{const id='abcdefghijklmnopqrstuvwx';const material=sourceMaterial({wording:'Synthetic note',captureId:id});const r=insertAtWritingPoint('First paragraph.',16,material);assert.match(r.text,/journal-studio:capture abcdefghijklmnopqrstuvwx begin/);assert.match(r.text,/Synthetic note/);});

test('capture metadata remains outside the exact marked message span',async()=>{
 const {makeCapture,captureMetadata}=await import('../src/capture.mjs');
 const c=makeCapture({id:'abcdefghijklmnopqrstuvwx',text:'One\nTwo',sender:'Example sender',context:'Example context'});
 const m=sourceMaterial({wording:c.text,captureId:c.id,captureMetadata:captureMetadata(c)});
 const span=m.split('<!-- journal-studio:capture '+c.id+' begin -->')[1].split('<!-- journal-studio:capture '+c.id+' end -->')[0];
 assert.equal(span.trim(),'> One\n> Two');
 assert.match(m,/Sender: Example sender/);assert.doesNotMatch(span,/Sender:|Context:/);
});

test('only public OAuth client identifier remembered after handshake',async()=>{
 const {beginDropbox,finishDropbox,rememberedClient,forgetClient}=await import('../src/oauth.mjs');
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 const callback='https://example.test/journal/';
 const auth=new URL(await beginDropbox({clientId:'fictional-client',redirectUri:callback,storage}));
 const url=callback+'?code=fictional&state='+auth.searchParams.get('state');
 const session=await finishDropbox({url,redirectUri:callback,storage,fetcher:async()=>({ok:true,json:async()=>({access_token:'fictional-secret',expires_in:3600})})});
 assert.equal(session.token,'fictional-secret');assert.equal(rememberedClient(storage),'fictional-client');
 assert.deepEqual([...m.values()],['fictional-client']);forgetClient(storage);assert.equal(rememberedClient(storage),'');
});
