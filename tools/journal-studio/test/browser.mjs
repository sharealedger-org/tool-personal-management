import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {dropboxStore} from '../src/dropbox.mjs';
import {beginDropbox,finishDropbox} from '../src/oauth.mjs';
import {saveEntry} from '../src/core.mjs';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{ignoreBOM:true});
const entry={year:'2026',date:'2026-12-26',time:'12:00',zone:'America/New_York',offset:'-05:00',author:'Test Author',body:'A fictional entry.',rev:'r1'};
function mock(){
 const initial=enc.encode('\uFEFF# Journal 2026\r\n'),files=new Map([['/Journal-2026.md',{rev:'r1',bytes:initial}]]);let n=1;const calls=[];
 async function fetcher(url,opts){
  assert.equal(opts.headers.Authorization,'Bearer test-token');assert.equal(opts.redirect,'error');
  const a=JSON.parse(opts.headers['Dropbox-API-Arg']);calls.push(a);const existing=files.get(a.path);
  if(url.endsWith('/download'))return existing?new Response(existing.bytes,{headers:{'Dropbox-API-Result':JSON.stringify({rev:existing.rev})}}):Response.json({error:{'.tag':'path',path:{'.tag':'not_found'}}},{status:409});
  if(a.mode==='add'&&existing||a.mode?.['.tag']==='update'&&existing?.rev!==a.mode.update)return new Response('',{status:409});
  const rev='r'+(++n);files.set(a.path,{rev,bytes:opts.body.slice()});return Response.json({rev});
 }
 return {initial,files,calls,store:dropboxStore({token:'test-token',fetcher,random:()=> 'fictional-id'})};
}
test('direct Dropbox adapter backs up original bytes, uses revision match and verifies',async()=>{
 const m=mock();const v=await saveEntry(m.store,entry);
 assert.deepEqual(m.files.get(v.backup).bytes,m.initial);
 assert.equal(m.calls[2].mode.update,'r1');
 assert.equal(dec.decode(m.files.get('/Journal-2026.md').bytes).charCodeAt(0),0xfeff);
 assert.match(v.text,/fictional entry/);
 await assert.rejects(saveEntry(m.store,entry),/revision changed/);
 assert.equal(m.files.size,2);
});
test('Dropbox adapter refuses stale conditional write',async()=>{const m=mock();await assert.rejects(m.store.write('2026',enc.encode('bad'),'old'),/conflict/);assert.deepEqual(m.files.get('/Journal-2026.md').bytes,m.initial)});
test('PKCE uses random state, S256 and no offline token; verifies callback',async()=>{
 const cache=new Map(),storage={setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k),removeItem:k=>cache.delete(k)};
 const redirectUri='https://example.test/journal/';
 const u=new URL(await beginDropbox({clientId:'public_app_key',redirectUri,storage,crypt:webcrypto}));
 assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('token_access_type'),'online');assert.ok(!u.searchParams.has('client_secret'));
 let cleared=false;
 const session=await finishDropbox({url:redirectUri+'?code=fake&state='+u.searchParams.get('state'),redirectUri,storage,clear:()=>{cleared=true},fetcher:async(url,o)=>{assert.ok(o.body.get('code_verifier'));assert.ok(!o.body.has('client_secret'));return Response.json({access_token:'fake',expires_in:3600})}});
 assert.equal(session.token,'fake');assert.deepEqual([...cache.values()],['public_app_key']);assert.ok(cleared);
 await assert.rejects(finishDropbox({url:redirectUri+'?code=fake&state=wrong',redirectUri,storage}),/did not match/);
});
test('create annual journal is add-only and verified, not overwrite',async()=>{
 const m=mock();
 await assert.rejects(m.store.create('2026'),/conflict/);
 assert.deepEqual(m.files.get('/Journal-2026.md').bytes,m.initial);
 const created=await m.store.create('2027');assert.equal(created.text,'# Daybook 2027\n');assert.ok(m.files.has('/Daybook-2027.md'));assert.ok(!m.files.has('/Journal-2027.md'));
 await assert.rejects(m.store.create('2027'),/conflict/);
});

test('workspace namespace directs all journal and backup requests to the chosen namespace',async()=>{
 const m=mock();const headers=[];
 const store=dropboxStore({token:'fixture',folder:'ns:123456//Private/Journal',random:()=> 'fictional-id',fetcher:async(url,opts)=>{
  const a=JSON.parse(opts.headers['Dropbox-API-Arg']);headers.push(JSON.parse(opts.headers['Dropbox-API-Path-Root']));
  assert.match(a.path,/^\/Private\/Journal\/Journal-2026/);
  if(url.endsWith('/download'))return new Response(m.initial,{headers:{'Dropbox-API-Result':JSON.stringify({rev:'r1'})}});
  return Response.json({rev:'r2'});
 }});
 assert.equal((await store.read('2026')).rev,'r1');
 assert.match(await store.backup('2026',m.initial),/^ns:123456\/\/Private\/Journal\/Journal-2026\.backup/);
 await store.write('2026',m.initial,'r1');
 assert.deepEqual(headers,Array(3).fill({'.tag':'namespace_id',namespace_id:'123456'}));
 assert.throws(()=>dropboxStore({token:'fixture',folder:'ns:123456//../other'}));
});
test('setup fragment accepts only public client identifier',async()=>{
 const {clientFromFragment}=await import('../src/oauth.mjs');
 assert.equal(clientFromFragment('#client=fictional-client'),'fictional-client');
 assert.equal(clientFromFragment('#client=https%3A%2F%2Fexample.test'),'');
 assert.equal(clientFromFragment('#text=private'),'');
});
test('scripture lookup resolves official Gospel Library links without fetching private data',async()=>{
 const {scriptureReference}=await import('../src/scripture.mjs');
 assert.deepEqual(scriptureReference('Moroni 7:45–48'),{reference:'Moroni 7:45–48',url:'https://www.churchofjesuschrist.org/study/scriptures/bofm/moro/7?lang=eng&id=p45-p48#p45'});
 assert.match(scriptureReference('1 Nephi 3:7').url,/bofm\/1-ne\/3\?lang=eng&id=p7#p7$/);
 assert.match(scriptureReference('D&C 121:41-42').url,/dc-testament\/dc\/121\?/);
 assert.equal(scriptureReference('faith and hope'),null);
 assert.equal(scriptureReference('John 3:18-16'),null);
});
test('private recovery preserves pending insertion and AI fields but not extra tokens',async()=>{
 const {encodeRecovery,parseRecovery}=await import('../src/recovery.mjs');
 const r=parseRecovery(encodeRecovery({kind:'dropbox',folder:'/Journal',baseHash:'a'.repeat(64),data:{...entry,mode:'new',installmentId:'11111111-1111-4111-8111-111111111111'},working:{brief:'A note',source:'A quote',scripture:'Moroni 7:45',caret:22,quote:true,token:'secret'}}));
 assert.equal(r.working.brief,'A note');assert.equal(r.working.source,'A quote');assert.equal(r.working.caret,22);assert.equal(r.working.token,undefined);
});


test('2027 daybook uses its canonical path for entry saves, backups and verification without touching 2026',async()=>{
 const m=mock(),created=await m.store.create('2027');
 const saved=await saveEntry(m.store,{...entry,year:'2027',date:'2027-01-01',rev:created.rev});
 assert.match(saved.text,/^# Daybook 2027\n/);assert.match(saved.text,/fictional entry/);
 assert.match(saved.backup,/^\/Daybook-2027\.backup-/);
 assert.deepEqual(m.files.get(saved.backup).bytes,created.bytes);
 assert.deepEqual(m.files.get('/Journal-2026.md').bytes,m.initial);
 assert.equal((await m.store.read('2027')).text,saved.text);
});
test('refuse a duplicate annual daybook if a legacy same-year journal exists or absence cannot be confirmed',async()=>{
 const m=mock();m.files.set('/Journal-2027.md',{rev:'legacy',bytes:enc.encode('# Journal 2027\n')});
 await assert.rejects(m.store.create('2027'),/Journal-2027.md already exists/);
 assert.equal(m.files.size,2);assert.equal(m.calls.length,1);
 const uncertain=dropboxStore({token:'test-token',fetcher:async(url)=>{assert.match(url,/download$/);return new Response('',{status:409})}});
 await assert.rejects(uncertain.create('2027'),/conflict/);
});
