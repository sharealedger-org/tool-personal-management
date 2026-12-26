import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPreferences,savePreferences,clearPreferences} from '../src/preferences.mjs';
const fake=()=>{const m=new Map();return {m,getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
test('preferences are opt-in and explicitly allowlist setup fields only',()=>{
 const s=fake();assert.equal(loadPreferences(s),null);
 assert.equal(savePreferences(s,{author:'Example',year:'2026',folder:'/Journal',clientId:'demo_key',token:'SECRET',body:'PRIVATE',refresh_token:'SECRET'}),true);
 assert.deepEqual(loadPreferences(s),{author:'Example',year:'2026',folder:'/Journal',clientId:'demo_key'});
 assert.doesNotMatch([...s.m.values()][0],/SECRET|PRIVATE/);
 assert.equal(clearPreferences(s),true);assert.equal(loadPreferences(s),null);
});
test('unavailable storage is handled without blocking use',()=>{
 const s={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}};
 assert.equal(loadPreferences(s),null);assert.equal(savePreferences(s,{}),false);assert.equal(clearPreferences(s),false);
});
