import {loadPreferences,savePreferences,clearPreferences} from '../src/preferences.mjs?v=20261226-live4';
import {editorText,entryHeadings,editedText,saveFullEdit,reviewEntries,replaceReviewEntry} from '../src/full-edit.mjs?v=20261228-review1';
import {saveEntry,describeCurrentEntry,checkYear,validateEntry,gpsLocation} from '../src/core.mjs?v=20261228-header1';
import {memoryStore} from '../src/memory-store.mjs';
import {sourceMaterial,insertAtWritingPoint,searchComposerJournal} from '../src/compose.mjs';
import {dropboxStore} from '../src/dropbox.mjs?v=20261226-live1';
import {beginDropbox,finishDropbox,rememberedClient,forgetClient,clientFromFragment} from '../src/oauth.mjs?v=20261226-live1';
import {encodeRecovery,parseRecovery,textDigest,draftFingerprint,installmentMarker} from '../src/recovery.mjs?v=20261228-header1';
import {parseCapture,captureMetadata} from '../src/capture.mjs';
import {scriptureReference} from '../src/scripture.mjs?v=20261226-live2';
import {dropboxClientId} from './config.mjs';
const $=id=>document.getElementById(id), show=(id,on)=>{$(id).hidden=!on}, say=(s,id='status')=>{$(id).textContent=s};
const callback=location.origin+location.pathname;
const pad=n=>String(n).padStart(2,'0');
const localDate=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const localTime=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const offset=d=>{const n=-d.getTimezoneOffset();return (n<0?'-':'+')+pad(Math.floor(Math.abs(n)/60))+':'+pad(Math.abs(n)%60)};
let store,record,year,mode,kind,session,originalBytes,caret=0,busy=false,dirty=false,headerEdited=false,baseHash='',draftRev='',installmentId='',attempted=false,pendingData=null,reviewed=null,requiresReview=false,remoteFolder='',restoredClock=null,captureId=null,captureMeta="",foundScripture=null,fullBase=null,fullAttempted=false,fullScope=null;
const linkClient=clientFromFragment(location.hash);if(linkClient)history.replaceState(null,'',location.pathname+location.search);
let preferences=null;try{preferences=loadPreferences(localStorage)}catch{}
$('year').value=preferences?.year||new Date().getFullYear();$('author').value=preferences?.author||'';$('folder').value=preferences?.folder||'';$('appkey').value=linkClient||preferences?.clientId||dropboxClientId||rememberedClient();$('rememberSetup').checked=!!preferences;
if(linkClient||preferences){$('connect').closest('details').open=true;say(preferences?'Setup restored. Connect to Dropbox.':'Pilot app selected. Confirm the app key and connect to Dropbox.');}if(linkClient&&!preferences)$('appkey').closest('details').open=true;
$('callback').textContent=callback;
$('dropboxNote').textContent=$('appkey').value?'Dropbox uses a temporary session.':'A Dropbox app key must be registered before this option can work. Sample and file modes work without Dropbox.';
function persistSetup(){
 if(!$('rememberSetup').checked)return false;
 try{const success=savePreferences(localStorage,{author:$('author').value,folder:$('folder').value,year:$('year').value,clientId:$('appkey').value});if(success){preferences=loadPreferences(localStorage);return true}}catch{}
 say('This browser could not save setup preferences.','dropboxNote');return false;
}
$('rememberSetup').onchange=()=>{if($('rememberSetup').checked){if(persistSetup())say('Setup remembered on this device. Dropbox authorization is still temporary.','dropboxNote')}else{try{if(!clearPreferences(localStorage))throw Error();preferences=null;say('Saved setup removed from this device.','dropboxNote')}catch{say('Could not remove saved setup. Clear this site’s data in your browser.','dropboxNote')}}};
for(const id of ['year','author','folder','appkey'])$(id).addEventListener('change',persistSetup);
function setBusy(v){busy=v;for(const id of ['save','cancel','new','continue','editJournal','refreshJournal','fullSave','fullSaveBottom','fullCancel','fullDownload','fullBody','entryJump','fullSearch','fullNext','close','connect','openRemote','createRemote','disconnect','demo','file','restore','adopt','reviewLatest','reauth','downloadDraft'])$(id).disabled=v;for(const field of $('editor').querySelectorAll('input,textarea,button')){if(!['save','cancel','reviewLatest','reauth','downloadDraft','adopt','hideReview'].includes(field.id))field.disabled=v||!!pendingData||(field.id==='date'&&mode==='continue')}}
function download(name,bytes){const u=URL.createObjectURL(new Blob([bytes],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
function node(tag,text,parent){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e}
// Deliberately limited Markdown renderer: no active HTML, external images or remote requests.
function inline(parent,s){
 const re=/(`[^`]+\`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\(([^)]+)\))/g;let at=0;
 for(const m of s.matchAll(re)){parent.append(document.createTextNode(s.slice(at,m.index)));const v=m[0];if(v.startsWith('`'))node('code',v.slice(1,-1),parent);else if(v.startsWith('**'))node('strong',v.slice(2,-2),parent);else if(v.startsWith('*'))node('em',v.slice(1,-1),parent);else node('span',m[2]+' ('+m[3]+')',parent);at=m.index+v.length}parent.append(document.createTextNode(s.slice(at)));
}
function render(text){
 const target=$('read');target.replaceChildren();const lines=text.replace(/<!--[^]*?-->/g,'').replace(/\r\n/g,'\n').split('\n');
 let i=0;while(i<lines.length){let line=lines[i++];if(!line.trim())continue;const heading=line.match(/^(#{1,6}) (.*)$/);
 if(heading){inline(node('h'+heading[1].length,undefined,target),heading[2]);continue}
 if(/^\|/.test(line)&&/^\|[ :|-]+\|\s*$/.test(lines[i]||'')){const t=node('table',undefined,target);const row=(s,tag)=>{const tr=node('tr',undefined,t);for(const cell of s.trim().slice(1,-1).split('|'))inline(node(tag,undefined,tr),cell.trim())};row(line,'th');i++;while(/^\|/.test(lines[i]||''))row(lines[i++],'td');continue}
 if(/^>/.test(line)){const b=node('blockquote',undefined,target);inline(node('p',undefined,b),line.replace(/^> ?/,''));while(/^>/.test(lines[i]||''))inline(node('p',undefined,b),lines[i++].replace(/^> ?/,''));continue}
 if(/^[-*] /.test(line)){const ul=node('ul',undefined,target);inline(node('li',undefined,ul),line.slice(2));while(/^[-*] /.test(lines[i]||''))inline(node('li',undefined,ul),lines[i++].slice(2));continue}
 if(/^\x60\x60\x60/.test(line)){let block=[];while(i<lines.length&&!/^\x60\x60\x60/.test(lines[i]))block.push(lines[i++]);i++;node('pre',block.join('\n'),target);continue}
 let para=line;while(i<lines.length&&lines[i].trim()&&!/^(#|>|\||[-*] |\x60\x60\x60)/.test(lines[i]))para+=' '+lines[i++];inline(node('p',undefined,target),para);
 }
 $('markdown').textContent=text;
}
function refresh(){render(record.text);const current=describeCurrentEntry(record.text,year);$('current').textContent=current.title?'Latest: '+current.title:current.reason;$('continue').disabled=!current.canContinue||current.date!==localDate(new Date());$('continue').title=$('continue').disabled?'Only today’s clearly identified entry can be continued.':'';renderReviewQueue();show('refreshJournal',kind==='dropbox')}
async function open(s,k,y){const opened=await s.read(y);store=s;record=opened;year=y;kind=k;originalBytes=record.bytes.slice();remoteFolder=k==='dropbox'?$('folder').value.trim():'';show('setup',false);show('journal',true);show('exports',false);$('connection').textContent=k==='dropbox'?'Dropbox':k==='sample'?'Sample only':'Local file';say('Opened Journal-'+year+'.md');refresh()}
function renderReviewQueue(){
 const target=$('queueItems');target.replaceChildren();
 const entries=reviewEntries(record.text).filter(e=>!e.certified);
 say(entries.length?entries.length+' entries without a final Cert: KMT marker.':'No explicit entries awaiting certification.','queueSummary');
 for(const e of entries){
  const row=node('div',undefined,target);row.className='queueRow';
  const info=node('div',undefined,row);node('strong',e.label,info);
  const status=e.ambiguous?'Manual review needed':e.provisional?'Provisional AI draft':e.aiAssisted?'AI Assisted · Uncertified':'Uncertified';
  node('small',status,info);
  const b=node('button',e.ambiguous?'Edit journal':'Review entry',row);b.disabled=busy;b.onclick=()=>{if(!busy){openFullEditor(e.ambiguous?null:e);if(e.ambiguous){selectFullRange(e.start,0);say('This entry has ambiguous boundaries or a certificate marker. Review it in the full journal editor.','fullStatus')}}};
 }
}
function guarded(fn){return async(...args)=>{if(busy)return;setBusy(true);try{await fn(...args)}catch(e){say(e.message,!$('fullEditor').hidden?'fullStatus':$('editor').hidden?'status':'editStatus')}finally{setBusy(false);if(record&&!$('journal').hidden)refresh()}}}
$('demo').onclick=guarded(async()=>{const y=checkYear(String($('year').value)),now=new Date();const date=now.getFullYear()===+y?now:new Date(+y,0,1,12);const d=localDate(date),title=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(date),month=new Intl.DateTimeFormat('en-US',{month:'long'}).format(date);await open(memoryStore({[y]:'# Journal '+y+'\n\n# '+month+', '+y+'\n\n## Entry: '+title+'\n\n| Date and time | Author |\n|---|---:|\n| '+title+' 8:00 AM (UTC+00:00) | Sample Author |\n\nA fictional morning walk and a quiet moment to reflect.\n'}),'sample',y)});
$('file').onchange=guarded(async()=>{const f=$('file').files[0];if(!f)return;const m=f.name.match(/^Journal-(\d{4})\.md$/i),y=checkYear(m?.[1]||String($('year').value));const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());$('year').value=y;await open(memoryStore({[y]:text}),'file',y);$('file').value=''});
$('connect').onclick=guarded(async()=>{persistSetup();location.assign(await beginDropbox({clientId:$('appkey').value.trim(),redirectUri:callback}))});
function remoteStore(){if(!session||Date.now()>=session.expiresAt){session=null;show('connect',true);for(const id of ['openRemote','createRemote','disconnect'])show(id,false);$('connection').textContent='Not connected';$('dropboxNote').textContent='Dropbox session expired. Connect again.';throw Error('Reconnect to Dropbox.');}return dropboxStore({token:session.token,folder:$('folder').value.trim()})}
$('openRemote').onclick=guarded(async()=>{persistSetup();await open(remoteStore(),'dropbox',checkYear(String($('year').value)))});
$('refreshJournal').onclick=guarded(async()=>{if(kind!=='dropbox')return;record=await store.read(year);say('Journal refreshed from Dropbox.');refresh()});
$('createRemote').onclick=guarded(async()=>{const y=checkYear(String($('year').value));if(!confirm('Create Journal-'+y+'.md in the selected Dropbox folder? An existing file will not be overwritten.'))return;const s=remoteStore();await s.create(y);await open(s,'dropbox',y)});
$('disconnect').onclick=()=>{session=null;forgetClient();$('appkey').value=preferences?.clientId||dropboxClientId;show('connect',true);$('dropboxNote').textContent=dropboxClientId?'Connect again when ready.':'Enter the public Dropbox app key under Developer configuration.';$('connection').textContent='Not connected';for(const id of ['openRemote','createRemote','disconnect'])show(id,false);say('Disconnected from this tab. Revoke app authorization in Dropbox if desired.')};
async function editor(m){if(busy)return;const opening=record;setBusy(true);try{baseHash=await textDigest(opening.text)}finally{setBusy(false)};draftRev=opening.rev;installmentId=crypto.randomUUID();attempted=false;pendingData=null;requiresReview=false;restoredClock=null;reviewed=null;show('review',false);show('reviewLatest',false);show('reauth',false);$('editAuthor').value=$('author').value||(kind==='sample'?'Sample Author':'');$('editAuthor').removeAttribute('aria-invalid');$('aiAssisted').checked=false;$('attributionEngine').value='';show('attributionField',false);
 mode=m;const now=new Date();$('date').value=localDate(now);if(m==='new'&&$('date').value.slice(0,4)!==year)$('date').value=year+'-01-01';$('date').disabled=m==='continue';$('time').value=localTime(now);$('location').value='';headerEdited=false;$('entryHeader').value='';say('','locationStatus');say('','headerStatus');show('headerSection',m==='new');$('body').value='';$('source').value='';captureId=null;captureMeta="";foundScripture=null;$('scripture').value='';show('scriptureResult',false);say('','sourceStatus');say('','aiStatus');$('introCheck').checked=false;show('introField',false);$('quote').checked=true;$('insert').open=false;$('aiPanel').open=false;$('intro').value='';$('brief').value='';$('aiDraft').value='';$('aiEngine').value='';$('editTitle').textContent=m==='new'?'New entry':'Continue entry';show('stamp',m==='continue');if(m==='continue')$('body').value=makeStamp()+' ';show('editor',true);show('journal',false);show('setup',false);say('','editStatus');if(m==='new')refreshGeneratedHeader(true);dirty=true;caret=$('body').value.length;$('body').focus();$('body').setSelectionRange(caret,caret)}
function populateEntryJump(){
 const menu=$('entryJump');menu.replaceChildren(new Option('Choose an entry',''));
 for(const h of entryHeadings($('fullBody').value))menu.add(new Option(h.label,String(h.index)));
}
function leaveFullEditor(){fullBase=null;fullScope=null;fullAttempted=false;dirty=false;$('fullBody').value='';show('fullEditor',false);show('journal',true);refresh()}
$('aiAssisted').onchange=()=>show('attributionField',$('aiAssisted').checked);
$('editAuthor').oninput=()=>{$('editAuthor').removeAttribute('aria-invalid');if($('editAuthor').value.trim())say('','editStatus')};
function openFullEditor(scope=null){
 if(busy||!record)return;fullBase=record;fullScope=scope;fullAttempted=false;dirty=false;
 $('fullEditorHeading').textContent=scope?'Review entry':'Edit journal';
 $('fullTitle').textContent=scope?scope.label:'Journal-'+year+'.md';
 $('fullBodyLabel').textContent=scope?'Entry Markdown':'Journal Markdown';
 $('fullBody').value=scope?scope.body:editorText(record.text);
 $('fullSave').textContent=$('fullSaveBottom').textContent=scope?'Save entry review':'Save journal';
 $('fullDownload').textContent=scope?'Download entry draft':'Download edited copy';
 $('fullSearch').value='';$('fullSearch').placeholder=scope?'Search within this entry':'Search within the annual journal';
 show('fullCertNote',!!scope);show('entryJumpLabel',!scope);if(!scope)populateEntryJump();
 show('journal',false);show('fullEditor',true);
 say(scope?'Edit this entry freely; a scoped save preserves the rest of the journal.':'Edit any portion of the annual journal. A backup is made before saving to Dropbox, and the new content is verified afterward.','fullStatus');
}
$('editJournal').onclick=()=>openFullEditor();
$('fullBody').oninput=()=>{dirty=$('fullBody').value!==(fullScope?fullScope.body:editorText(fullBase.text))};
$('entryJump').onfocus=populateEntryJump;
function selectFullRange(at,length){const b=$('fullBody');b.focus();b.setSelectionRange(at,at+length);b.scrollIntoView({block:'start'});
 // Scroll close to the line even in browsers that do not scroll programmatic selections.
 const lines=b.value.slice(0,at).split('\n').length-1,total=b.value.split('\n').length;
 b.scrollTop=Math.max(0,(b.scrollHeight-b.clientHeight)*lines/Math.max(1,total-1));}
$('entryJump').onchange=()=>{if($('entryJump').value==='')return;const at=Number($('entryJump').value);selectFullRange(at,0)};
$('fullNext').onclick=()=>{const b=$('fullBody'),q=$('fullSearch').value;if(!q)return;let at=b.value.toLowerCase().indexOf(q.toLowerCase(),b.selectionEnd);if(at<0)at=b.value.toLowerCase().indexOf(q.toLowerCase());if(at<0){say('No matching text.','fullStatus');return}selectFullRange(at,q.length);say('Match selected.','fullStatus')};
$('fullCancel').onclick=()=>{if((dirty||fullAttempted)&&!confirm(fullAttempted?'Close this edit? A prior save was not verified; reopen the journal to check it.':'Discard unsaved journal edits?'))return;leaveFullEditor();say('Journal editor closed.')};
$('fullDownload').onclick=()=>{if(fullScope){download('Journal-'+year+'.entry-draft.md',$('fullBody').value);say('Private entry draft downloaded. It is not an update to Dropbox.','fullStatus');return}try{download('Journal-'+year+'.edited-draft.md',editedText(fullBase.text,$('fullBody').value));say('Private edited copy downloaded. It is not an update to Dropbox.','fullStatus')}catch(e){download('Journal-'+year+'.edited-draft.md',$('fullBody').value);say('Private edited copy downloaded with browser line endings. Review before replacing the original.','fullStatus')}};
const saveJournal=guarded(async()=>{
 const scope=fullScope,draft=scope?replaceReviewEntry(fullBase.text,scope,$('fullBody').value):$('fullBody').value,next=editedText(fullBase.text,draft);
 if(!scope&&next!==fullBase.text&&/(^|\n)Cert:\s*\S+/im.test(fullBase.text)&&!confirm('This journal contains a certification marker. Changing the contents may invalidate it. Save your edits with a backup?'))return;
 fullAttempted=true;
 const v=await saveFullEdit(store,{year,base:fullBase,draft});
 record=v.record;const certified=scope&&reviewEntries(record.text).find(e=>e.start===scope.start)?.certified;leaveFullEditor();show('exports',kind==='file');if(scope&&kind==='dropbox'){say(certified?'Your certificate was saved and verified. Entry removed from the review queue.':'Entry review saved and verified; it remains uncertified.');return}say(v.unchanged?'Journal matches the saved version. No additional write was made.':kind==='dropbox'?'Journal edits saved and verified. Backup: '+v.backup:kind==='sample'?'Sample journal edited in this tab.':'Edited journal ready for download. Original file unchanged.');
});
$('fullSave').onclick=$('fullSaveBottom').onclick=saveJournal;
function makeStamp(){const [h,m]=$('time').value.split(':').map(Number),parts=[$('location').value.trim()].filter(Boolean);return '('+(h%12||12)+':'+pad(m)+(h>=12?' PM':' AM')+(parts.length?' — '+parts.join('; '):'')+')'}
function refreshStamp(){if(mode!=='continue')return;const b=$('body');b.value=b.value.replace(/^\([^\n]*?\)(?=\s|$)/,makeStamp());if(!b.value.startsWith('('))b.value=makeStamp()+' '+b.value}
$('new').onclick=()=>editor('new').catch(e=>say(e.message));$('continue').onclick=()=>editor('continue').catch(e=>say(e.message));$('stamp').onclick=refreshStamp;$('location').onchange=()=>{if(mode==='continue'&&$('body').value.trim().match(/^\([^\n]*?\)$/))refreshStamp();if(mode==='new')refreshGeneratedHeader()};
$('gps').onclick=()=>{
 if(!navigator.geolocation){say('Location is unavailable. Enter your location above.','locationStatus');return}
 const requestId=installmentId;const active=()=>installmentId===requestId&&!$('editor').hidden&&!pendingData&&!busy;
 say('Finding your location…','locationStatus');
 navigator.geolocation.getCurrentPosition(p=>{
  if(!active())return;try{
   const previous=mode==='continue'?makeStamp():null;
   $('location').value=gpsLocation($('location').value,p.coords);
   dirty=true;
   if(mode==='new')refreshGeneratedHeader();
   if(mode==='continue'&&$('body').value.startsWith(previous))refreshStamp();
   say(mode==='new'&&headerEdited?'Location found and editable above. Your manual header is unchanged; edit or regenerate it to include the location.':mode==='continue'&&!$('body').value.startsWith(makeStamp())?'Location found and editable above. Use Refresh update stamp to insert it in your continuation.':'Location found. You can edit or replace these coordinates above.','locationStatus');
  }catch(e){say(e.message,'locationStatus')}
 },()=>{if(active())say('Location unavailable or permission denied. Enter a place manually.','locationStatus')},{timeout:10000,maximumAge:0});
};
function rememberCaret(){if(document.activeElement===$('body'))caret=$('body').selectionStart??caret}
$('body').addEventListener('input',()=>{dirty=true;rememberCaret()});for(const ev of ['click','keyup','select','pointerup','touchend'])$('body').addEventListener(ev,rememberCaret);document.addEventListener('selectionchange',rememberCaret);
for(const panel of ['insert','aiPanel'])$(panel).querySelector('summary').addEventListener('pointerdown',rememberCaret);
function returnToWriting(result,message){const body=$('body');body.value=result.text;caret=result.caret;dirty=true;body.focus({preventScroll:true});body.setSelectionRange(caret,caret);body.scrollIntoView({block:'center'});say(message,'editStatus')}
async function pasteInto(id,status){try{const text=await navigator.clipboard.readText();if(!text.trim())throw Error('No copied text was found.');$(id).value=text;return true}catch(e){$(id).focus();say('Use the iPhone Paste menu in this box if clipboard access is unavailable.',status);return false}}
$('introCheck').onchange=()=>show('introField',$('introCheck').checked);
$('source').addEventListener('input',()=>{captureId=null;captureMeta='';say('','sourceStatus')});
$('pasteSource').onclick=async()=>{if(await pasteInto('source','sourceStatus')){captureId=null;captureMeta='';say('Copied text ready to insert.','sourceStatus')}};
$('findScripture').onclick=()=>{foundScripture=scriptureReference($('scripture').value);show('scriptureResult',!!foundScripture);if(!foundScripture){say('Enter a book and chapter or verse, or use Search Church sources for a topic.','sourceStatus');return}say('','sourceStatus');$('scriptureLink').href=foundScripture.url;$('scriptureStatus').textContent=foundScripture.reference+' — open the source and copy the wording, then return to this tab.'};
$('scripture').oninput=()=>{foundScripture=null;show('scriptureResult',false)};
$('useReference').onclick=()=>{if(!foundScripture)return;const result=insertAtWritingPoint($('body').value,caret,foundScripture.reference);$('insert').open=false;returnToWriting(result,'Scripture reference inserted.')};
$('insertSource').onclick=()=>{try{const material=sourceMaterial({wording:$('source').value,intro:$('intro').value,includeIntro:$('introCheck').checked,quote:$('quote').checked,captureId,captureMetadata:captureMeta});const insert=insertAtWritingPoint($('body').value,caret,foundScripture?foundScripture.reference+'\n\n'+material:material);$('insert').open=false;$('source').value='';captureId=null;captureMeta='';foundScripture=null;$('scripture').value='';show('scriptureResult',false);say('','sourceStatus');returnToWriting(insert,'Material inserted at your writing point.')}catch(e){say(e.message,'sourceStatus')}};
$('find').onclick=()=>{const r=$('results');r.replaceChildren();for(const hit of searchComposerJournal(record.text,$('search').value)){const b=node('button',hit.heading+' — '+hit.quote.slice(0,160),r);b.onclick=()=>{$('source').value=hit.quote;captureId=null;captureMeta="";foundScripture=null;$('scripture').value='';show('scriptureResult',false);say('Passage ready to insert.','sourceStatus')}}if(!r.children.length)node('p','No matches.',r)};
function draftData(){
 const date=$('date').value,time=$('time').value,d=new Date(date+'T'+time+':00');
 const clock=restoredClock&&restoredClock.date===date&&restoredClock.time===time?restoredClock:{offset:offset(d),zone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 return {year,author:$('editAuthor').value,rev:draftRev,date,time,offset:clock.offset,zone:clock.zone,body:$('body').value,location:$('location').value.trim(),...(mode==='new'&&headerEdited?{header:$('entryHeader').value}:{}),mode,editableContinuation:mode==='continue',installmentId,aiAssisted:$('aiAssisted').checked,aiAttributionEngine:$('aiAssisted').checked?$('attributionEngine').value.trim():''};
}
function refreshGeneratedHeader(force=false){
 if(mode!=='new')return;
 if(headerEdited&&!force){say('Your manually edited header is preserved. Edit it to match any field changes, or regenerate it.','headerStatus');return}
 try{const data=draftData();const preview=validateEntry({...data,author:data.author.trim()||'(your name)',body:'Preview only',header:undefined,aiAssisted:false});$('entryHeader').value=preview.header;headerEdited=false;say('','headerStatus')}
 catch(e){say('Header preview: '+e.message,'headerStatus')}
}
$('entryHeader').oninput=()=>{headerEdited=true;dirty=true;say('Header edited. The text shown here will be saved after validation.','headerStatus')};
$('resetHeader').onclick=()=>{headerEdited=false;refreshGeneratedHeader(true)};
for(const id of ['editAuthor','date','time'])$(id).addEventListener('input',()=>{if(mode==='new')refreshGeneratedHeader()});
$('location').addEventListener('input',()=>{if(mode==='new')refreshGeneratedHeader()});
function recoveryText(){return encodeRecovery({kind,folder:remoteFolder,baseHash,data:pendingData||draftData(),attempted,working:{caret,brief:$('brief').value,aiDraft:$('aiDraft').value,aiEngine:$('aiEngine').value,source:$('source').value,intro:$('intro').value,includeIntro:$('introCheck').checked,quote:$('quote').checked,scripture:$('scripture').value,captureId,captureMeta}})}
function saveRecovery(){download('Journal-'+year+'-draft-recovery.json',recoveryText())}
$('downloadDraft').onclick=guarded(async()=>{saveRecovery();say('Recovery file downloaded. It contains private draft wording, not your entire journal. Keep it private.','editStatus')});
$('handoffRecovery').onclick=guarded(async()=>{saveRecovery();say('Private recovery file downloaded. Keep the original Safari tab open and return to it after research.','aiStatus')});
$('restore').onchange=async()=>{const f=$('restore').files[0];$('restore').value='';if(!f||busy)return;try{
 const r=parseRecovery(await f.text()),d=r.draft;
 if(r.kind!==kind||d.year!==year||r.folder!==remoteFolder)throw Error('Open the same journal and storage folder before recovering this draft.');
 await editor(d.mode);baseHash=r.baseHash;draftRev=d.rev;installmentId=d.installmentId;attempted=r.attempted;pendingData=r.attempted?d:null;restoredClock=d;
 $('editAuthor').value=d.author||$('author').value;$('aiAssisted').checked=!!d.aiAssisted;$('attributionEngine').value=d.aiAttributionEngine||'';show('attributionField',!!d.aiAssisted);$('date').value=d.date;$('time').value=d.time;$('location').value=d.location||'';$('body').value=d.body;if(d.mode==='new'){headerEdited=typeof d.header==='string';if(headerEdited){$('entryHeader').value=d.header;say('Recovered manually edited header.','headerStatus')}else refreshGeneratedHeader(true)}
 const w=r.working||{};for(const id of ['brief','aiDraft','aiEngine','source','intro','scripture'])$(id).value=w[id]||'';$('introCheck').checked=!!w.includeIntro;show('introField',!!w.includeIntro);$('quote').checked=w.quote!==false;captureId=w.captureId||null;captureMeta=w.captureMeta||'';foundScripture=scriptureReference($('scripture').value);if(foundScripture)$('findScripture').click();$('aiPanel').open=!!(w.brief||w.aiDraft);$('insert').open=!!(w.source||w.scripture);caret=Math.min(w.caret??$('body').value.length,$('body').value.length);$('body').setSelectionRange(caret,caret);requiresReview=await textDigest(record.text)!==baseHash||record.rev!==draftRev;
 show('reviewLatest',requiresReview||attempted);show('reauth',kind==='dropbox');setBusy(false);
 say(requiresReview?'Draft recovered. Review the current journal or check whether the earlier save succeeded before retrying.':attempted?'Draft recovered from an unresolved save. Retry the same wording or review the latest journal.':'Draft recovered. Review the wording before saving.','editStatus');
 }catch(e){say(e.message,!$('fullEditor').hidden?'fullStatus':$('editor').hidden?'status':'editStatus')}};
function finishSave(updated){
 record=updated.record;if(!record)throw Error('Save result missing verified record. Reopen before another save.');
 if(kind!=='sample'){$('author').value=$('editAuthor').value;if(kind==='dropbox')persistSetup()}dirty=false;pendingData=null;attempted=false;requiresReview=false;show('review',false);show('editor',false);show('journal',true);
 say(updated.alreadySaved?'This installment was already saved. No duplicate was written.':kind==='dropbox'?'Saved and verified. Backup: '+updated.backup:kind==='sample'?'Sample updated in this tab. Nothing was written to your journal.':'Edited file ready for download. Original file unchanged.');show('exports',kind==='file');refresh();
}
const saveDraft=guarded(async()=>{
 say('Checking entry…','editStatus');
 const data=draftData();
 if(pendingData&&await draftFingerprint(data)!==await draftFingerprint(pendingData))throw Error('The previous save is unresolved. Review the latest journal before changing this draft or retry with its original wording.');
 if(requiresReview)throw Error('Review the latest journal before saving this recovered draft.');
 validateEntry(data);
 // Freeze an attempted installment so an ambiguous network response cannot be followed by a different payload with the same ID.
 pendingData=data;attempted=true;
 try{say(kind==='dropbox'?'Saving to Dropbox and verifying…':'Saving entry…','editStatus');const updated=await saveEntry(store,data);finishSave(updated)}
 catch(e){show('reviewLatest',true);show('reauth',kind==='dropbox');say(e.message+' Your draft is still here. Retry the same wording, review the latest journal, or download a recovery copy.','editStatus')}
});
$('save').onclick=()=>{if(busy)return;const author=$('editAuthor');if(!author.value.trim()){author.setAttribute('aria-invalid','true');say('Enter your name in Author before saving. Your draft is still here.','editStatus');author.focus();author.scrollIntoView({block:'center'});return;}saveDraft()};
$('reviewLatest').onclick=guarded(async()=>{
 const latest=await store.read(year),data=pendingData||draftData(),fingerprint=await draftFingerprint(data);
 if(latest.text.includes(installmentMarker(data.installmentId,fingerprint))){finishSave({record:latest,alreadySaved:true});return}
 if(latest.text.includes('<!-- journal-studio:installment '+data.installmentId+' '))throw Error('A different version of this installment is present. Review it manually; no write was made.');
 reviewed=latest;$('latest').textContent=latest.text;show('review',true);
 say('Review the current contents. No journal update has been made by reviewing.','editStatus');
});
$('adopt').onclick=guarded(async()=>{
 if(!reviewed)return;
 const current=describeCurrentEntry(reviewed.text,year);
 if(mode==='continue'&&(!current.canContinue||current.date!==$('date').value))throw Error('The current entry is different or no longer editable. Download the draft and begin a new entry manually.');
 if(mode==='new'&&current.date===$('date').value&&reviewed.rev!==draftRev)throw Error('An entry now exists for this date. Download the draft and choose Continue entry rather than creating a duplicate.');
 record=reviewed;draftRev=record.rev;baseHash=await textDigest(record.text);pendingData=null;attempted=false;requiresReview=false;reviewed=null;show('review',false);say('Latest revision selected. Review your draft and tap Save entry to apply it.','editStatus');
});
$('hideReview').onclick=()=>show('review',false);
$('reauth').onclick=guarded(async()=>{
 // Never silently persist journal drafts in the shared github.io origin.
 if(!confirm('Reconnect opens Dropbox and leaves this page. Download a recovery draft now, then confirm you have saved it in Files before continuing.'))return;
 saveRecovery();say('Recovery file created. Check Files, then reconnect from the journal home page.','editStatus');
 if(!confirm('Have you saved the recovery file? Continue to Dropbox authorization?'))return;
 const url=await beginDropbox({clientId:$('appkey').value.trim(),redirectUri:callback});dirty=false;location.assign(url);
});
$('cancel').onclick=()=>{if(dirty&&!confirm('Discard this unsaved entry?'))return;dirty=false;pendingData=null;show('editor',false);show('journal',true);refresh();say(attempted?'Draft closed. An earlier save attempt was not verified; reopen and inspect the journal.':'Entry canceled. Journal unchanged.')};
$('close').onclick=()=>{if(kind==='file'&&!$('exports').hidden&&!confirm('Close? Make sure you downloaded the updated journal.'))return;record=store=originalBytes=null;dirty=false;show('journal',false);show('exports',false);show('setup',true);$('connection').textContent=session?'Dropbox connected':'Not connected';say('Journal closed.')};
$('formatted').onclick=()=>{show('read',true);show('markdown',false);$('formatted').setAttribute('aria-pressed','true');$('raw').setAttribute('aria-pressed','false')};
$('raw').onclick=()=>{show('read',false);show('markdown',true);$('formatted').setAttribute('aria-pressed','false');$('raw').setAttribute('aria-pressed','true')};
$('backupDownload').onclick=()=>download('Journal-'+year+'.original-backup.md',originalBytes);
$('updatedDownload').onclick=()=>download('Journal-'+year+'.md',record.bytes);
$('sourceFile').onchange=guarded(async()=>{const f=$('sourceFile').files[0];if(f){if(f.size>180000)throw Error('Source file is too large.');const text=await f.text();if(f.name.endsWith('.json')){const c=parseCapture(text);$('source').value=c.text;captureId=c.id;captureMeta=captureMetadata(c);say('Capture loaded. Supplied metadata will appear above the marked original text.','sourceStatus')}else{$('source').value=text;captureId=null;captureMeta=""}$('sourceFile').value=''}});
$('copyBrief').onclick=async()=>{try{const notes=$('brief').value.trim();if(!notes)throw Error('Enter what you want the AI to cover.');await navigator.clipboard.writeText('Draft a personal journal installment in Markdown using only H3 or lower headings. Do not invent facts, quotations or sources. Clearly identify uncertain information. Return draft wording for my review, not a certification. Notes:\n'+notes);say('Draft instructions copied. Switch to your AI app and paste them. Return to this tab when done.','aiStatus')}catch(e){say(e.message+' You can also copy your notes manually.','aiStatus')}};
$('pasteAI').onclick=async()=>{if(await pasteInto('aiDraft','aiStatus'))say('AI draft ready for review.','aiStatus')};
$('insertAI').onclick=()=>{try{const engine=$('aiEngine').value.trim();if(!engine||/[\r\n]/.test(engine))throw Error('Name the AI engine that drafted the wording.');const wording=$('aiDraft').value;if(!wording.trim())throw Error('Paste the reviewed draft.');const material=sourceMaterial({wording,quote:false});$('aiAssisted').checked=true;$('attributionEngine').value=engine;show('attributionField',true);const result=insertAtWritingPoint($('body').value,caret,material);$('aiPanel').open=false;say('','aiStatus');returnToWriting(result,'AI draft inserted at your writing point.')}catch(e){say(e.message,'aiStatus')}};
addEventListener('beforeunload',e=>{if(dirty||fullAttempted||kind==='file'&&record&&!$('exports').hidden){e.preventDefault();e.returnValue=''}});
try{session=await finishDropbox({url:location.href,redirectUri:callback,clear:()=>history.replaceState(null,'',callback)});if(session){$('connection').textContent='Dropbox connected';$('appkey').value=session.clientId||dropboxClientId;show('connect',false);$('dropboxNote').textContent='Connected in this tab. You can open or close journals without reconnecting.';for(const id of ['openRemote','createRemote','disconnect'])show(id,true);$('openRemote').closest('details').open=true;say('Dropbox connected. Choose year, author and folder, then open.');if(preferences?.clientId===session.clientId&&preferences.author&&preferences.year){await open(remoteStore(),'dropbox',checkYear(String($('year').value)))}}}catch(e){say(e.message)}
