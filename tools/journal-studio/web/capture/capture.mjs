import {captureFromFragment,newCaptureId,makeCapture} from '../../src/capture.mjs';
const $=id=>document.getElementById(id);let id=newCaptureId();
try{$('text').value=captureFromFragment(location.hash)}catch(e){$('status').textContent=e.message}finally{if(location.hash)history.replaceState(null,'',location.pathname)}
$('paste').onclick=async()=>{try{$('text').value=await navigator.clipboard.readText()}catch{$('text').focus();$('status').textContent='Use the iPhone Paste command in the text box.'}};
$('save').onclick=()=>{try{
 const c=makeCapture({id,text:$('text').value,sender:$('sender').value,originalTime:$('originalTime').value,context:$('context').value});
 const url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)+'\n'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='Journal-Capture-'+c.capturedAt.slice(0,10)+'-'+id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);$('status').textContent='Capture download requested. Check Files and keep it private. To use the text in your journal, copy it and paste it into the editor.';
 }catch(e){$('status').textContent=e.message}};
