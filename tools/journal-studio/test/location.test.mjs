import test from 'node:test';
import assert from 'node:assert/strict';
import {requestDeviceLocation,locationFailure,accuracyDescription} from '../src/location.mjs';
function fixture(){
 let timer,callbacks,clears=0;
 const success=[],failure=[];
 const args={geolocation:{getCurrentPosition(ok,bad,options){callbacks={ok,bad,options}}},success:p=>success.push(p),failure:e=>failure.push(e),schedule:(fn,ms)=>{assert.equal(ms,35000);timer=fn;return 1},clear:()=>clears++};
 return {args,success,failure,callbacks:()=>callbacks,timeout:()=>timer(),clears:()=>clears};
}
test('device-only location request permits a recent fix and a longer native timeout',()=>{
 const f=fixture();requestDeviceLocation(f.args);
 assert.deepEqual(f.callbacks().options,{enableHighAccuracy:false,timeout:25000,maximumAge:30000});
 const position={coords:{latitude:0,longitude:0,accuracy:25}};f.callbacks().ok(position);
 assert.deepEqual(f.success,[position]);assert.deepEqual(f.failure,[]);assert.equal(f.clears(),1);
 f.timeout();assert.deepEqual(f.failure,[]);
});
test('permission denial, unavailable position, timeout are differentiated',()=>{
 for(const [code,re] of [[1,/permission denied.*Website Settings/],[2,/could not determine its location/],[3,/timed out/]]){
  const f=fixture();requestDeviceLocation(f.args);f.callbacks().bad({code,message:'Untrusted provider text'});
  assert.match(f.failure[0],re);assert.doesNotMatch(f.failure[0],/Untrusted provider text/);assert.equal(f.clears(),1);
 }
 assert.match(locationFailure(null),/could not be requested/);
});
test('absence of browser callback releases UI status and ignores late result',()=>{
 const f=fixture();requestDeviceLocation(f.args);f.timeout();
 assert.match(f.failure[0],/No response/);f.callbacks().ok({coords:{latitude:0,longitude:0}});assert.deepEqual(f.success,[]);
});
test('a newer request or editor exit can cancel callbacks from an obsolete request',()=>{
 const f=fixture(),cancel=requestDeviceLocation(f.args);cancel();f.callbacks().bad({code:1});f.callbacks().ok({});f.timeout();
 assert.deepEqual(f.success,[]);assert.deepEqual(f.failure,[]);assert.equal(f.clears(),1);
});
test('unavailable/insecure/synchronous permission errors have clear non-destructive feedback',()=>{
 for(const [overrides,re] of [[{secure:false},/secure HTTPS/],[{geolocation:null},/unavailable in this browser/],[{geolocation:{getCurrentPosition(){throw Object.assign(Error('blocked'),{name:'SecurityError'})}}},/permission denied/]]){
  const f=fixture();requestDeviceLocation({...f.args,...overrides});assert.match(f.failure[0],re);assert.deepEqual(f.success,[]);
 }
});
test('accuracy is separately reported, not used to invent a named place',()=>{
 assert.equal(accuracyDescription({accuracy:2000}),' Approximate accuracy: 2.0 km.');
 assert.equal(accuracyDescription({accuracy:5.4}),' Approximate accuracy: 5 m.');
 assert.equal(accuracyDescription({accuracy:NaN}),'');
});
