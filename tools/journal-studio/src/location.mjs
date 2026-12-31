// User-initiated, browser/device geolocation only. No remote lookup or network
// call is made by this module. A short-lived cached fix is adequate for a
// journal's place description; never substitute an IP-based or guessed location.
const PERMISSION='Location permission denied. In Safari, check Page Menu > Website Settings > Location for this site, and Settings > Privacy & Security > Location Services.';
export function locationFailure(error){
 switch(error?.code){
  case 1:return PERMISSION+' You can still type a place manually.';
  case 2:return 'Your device could not determine its location. Check Location Services, then try again when you have a better signal. You can type a place manually.';
  case 3:return 'The location request timed out. Try again when the device can obtain a location fix, or type a place manually.';
  default:return 'Location could not be requested. Check your browser location permissions, or type a place manually.';
 }
}
export function accuracyDescription(coords){
 const accuracy=coords?.accuracy;
 if(!Number.isFinite(accuracy)||accuracy<0)return '';
 return accuracy>=1000?' Approximate accuracy: '+(accuracy/1000).toFixed(1)+' km.':' Approximate accuracy: '+Math.max(1,Math.round(accuracy))+' m.';
}
export function requestDeviceLocation({geolocation,secure=true,success,failure,schedule=setTimeout,clear=clearTimeout}){
 if(!secure){failure('Location requires a secure HTTPS page. You can type a place manually.');return ()=>{}}
 if(typeof geolocation?.getCurrentPosition!=='function'){failure('Device location is unavailable in this browser. You can type a place manually.');return ()=>{}}
 let done=false,timer;
 const finish=(fn,value)=>{if(done)return;done=true;if(timer!==undefined)clear(timer);fn(value)};
 timer=schedule(()=>finish(failure,'No response to the location request. Check for a Safari permission prompt or try again. You can type a place manually.'),35000);
 try{
  geolocation.getCurrentPosition(p=>finish(success,p),e=>finish(failure,locationFailure(e)),{enableHighAccuracy:false,timeout:25000,maximumAge:30000});
 }catch(e){finish(failure,e?.name==='NotAllowedError'||e?.name==='SecurityError'?PERMISSION:locationFailure(e))}
 // Cancelling the outstanding UI request ignores late results without pretending
 // that a browser's own location permission prompt can be dismissed by the app.
 return ()=>{if(!done){done=true;clear(timer)}};
}
