import {annualTitle,annualStem,annualFilename,annualInitialText,annualYearFromFilename} from '../src/annual-name.mjs?v=20261230-daybook2';
import {loadPreferences,savePreferences,clearPreferences} from '../src/preferences.mjs?v=20261226-live4';
import {editorText,entryHeadings,editedText,saveFullEdit,reviewEntries,replaceReviewEntry} from '../src/full-edit.mjs?v=20261230-closure1';
import {saveEntry,describeCurrentEntry,checkYear,validateEntry,validateAuthor,assertSavedInstallment,assertCheckpointEditable,gpsLocation,isJournalLocked,assertJournalWritable,lockAnnualJournal,lockConfirmation} from '../src/core.mjs?v=20261230-progress1';
import {memoryStore} from '../src/memory-store.mjs';
import {formatHeading} from '../src/heading.mjs?v=20261230-simple1';
import {dropboxStore} from '../src/dropbox.mjs?v=20261230-daybook2';
import {beginDropbox,finishDropbox,rememberedClient,forgetClient,clientFromFragment} from '../src/oauth.mjs?v=20261226-live1';
import {encodeRecovery,parseRecovery,textDigest,draftFingerprint,installmentMarker} from '../src/recovery.mjs?v=20261230-daybook1';
import {dropboxClientId} from './config.mjs';
import {requestDeviceLocation,accuracyDescription} from '../src/location.mjs?v=20261230-location1';
import {createJournalReference} from '../src/journal-reference.mjs?v=20261230-reference1';
const $=id=>document.getElementById(id), show=(id,on)=>{$(id).hidden=!on}, say=(s,id='status')=>{$(id).textContent=s};
const reference=createJournalReference({reader:$('read'),home:$('readerHome'),pane:$('referencePane'),scrollBox:$('referenceScroll'),formattedTab:$('formatted')});
const callback=location.origin+location.pathname;
const pad=n=>String(n).padStart(2,'0');
const localDate=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const localTime=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const offset=d=>{const n=-d.getTimezoneOffset();return (n<0?'-':'+')+pad(Math.floor(Math.abs(n)/60))+':'+pad(Math.abs(n)%60)};
let store,record,year,mode,kind,session,originalBytes,caret=0,busy=false,dirty=false,headerEdited=false,baseHash='',draftRev='',installmentId='',attempted=false,pendingData=null,reviewed=null,requiresReview=false,remoteFolder='',restoredClock=null,legacyAttribution={},legacyWorking={},fullBase=null,fullAttempted=false,fullScope=null,checkpointData=null,keepAfterAttempt=false;
const linkClient=clientFromFragment(location.hash);if(linkClient)history.replaceState(null,'',location.pathname+location.search);
let cancelLocationRequest=()=>{},locationRequestSequence=0;
let preferences=null;try{preferences=loadPreferences(localStorage)}catch{}
const returningFromDropbox=new URLSearchParams(location.search).has('code');
$('year').value=returningFromDropbox&&preferences?.year?preferences.year:new Date().getFullYear();$('author').value=preferences?.author||'';$('folder').value=preferences?.folder||'';$('appkey').value=linkClient||preferences?.clientId||dropboxClientId||rememberedClient();$('rememberSetup').checked=!!preferences;
if(linkClient||preferences){say(preferences?'Setup restored. Connect to Dropbox.':'Pilot app selected. Confirm the app key and connect to Dropbox.');}if(linkClient&&!preferences){$('dropboxSettings').open=true;$('appkey').closest('details').open=true;}if(!$('appkey').value){$('dropboxSettings').open=true;$('appkey').closest('details').open=true;}
$('callback').textContent=callback;
$('dropboxNote').textContent=$('appkey').value?'Dropbox uses a temporary session.':'A Dropbox app key must be registered before this option can work. Sample and file modes work without Dropbox.';
function persistSetup(){
 if(!$('rememberSetup').checked)return false;
 try{const success=savePreferences(localStorage,{author:$('author').value,folder:$('folder').value,year:$('year').value,clientId:$('appkey').value});if(success){preferences=loadPreferences(localStorage);return true}}catch{}
 say('This browser could not save setup preferences.','dropboxNote');return false;
}
$('rememberSetup').onchange=()=>{if($('rememberSetup').checked){if(persistSetup())say('Setup remembered on this device. Dropbox authorization is still temporary.','dropboxNote')}else{try{if(!clearPreferences(localStorage))throw Error();preferences=null;say('Saved setup removed from this device.','dropboxNote')}catch{say('Could not remove saved setup. Clear this site’s data in your browser.','dropboxNote')}}};
for(const id of ['year','author','folder','appkey'])$(id).addEventListener('change',persistSetup);
function setBusy(v){busy=v;for(const id of ['save','saveProgress','cancel','new','continue','editJournal','refreshJournal','fullSave','fullSaveBottom','fullProgress','fullCancel','fullBody','fullH2','fullH3','entryJump','fullSearch','fullNext','close','lockYear','connect','openRemote','createRemote','disconnect','demo','file','restore','adopt','reviewLatest','reauth'])$(id).disabled=v;for(const field of $('editor').querySelectorAll('input,textarea,button')){if(!['save','saveProgress','cancel','reviewLatest','reauth','downloadDraft','adopt','hideReview'].includes(field.id))field.disabled=v||!!pendingData||(field.id==='date'&&(mode==='continue'||!!checkpointData))}}
function setupAuthor(k){
 if(k==='sample')return $('author').value.trim()||'Sample Author';
 const field=$('author');
 try{const name=validateAuthor(field.value);field.removeAttribute('aria-invalid');return name}
 catch(e){field.setAttribute('aria-invalid','true');field.focus();throw Error('Set your name in Author on the journal setup screen before opening an editable journal.')}
}
$('author').addEventListener('input',()=>$('author').removeAttribute('aria-invalid'));
function displayAuthor(name){$('editAuthor').value=name;$('entryAuthorName').textContent='Author: '+name}
function markEntryDirty(){if(!dirty&&checkpointData)say('Unsaved changes since the last verified save.','editStatus');dirty=true}
function download(name,bytes){const u=URL.createObjectURL(new Blob([bytes],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
function node(tag,text,parent){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e}
// Deliberately limited Markdown renderer: no active HTML, external images or remote requests.
function inline(parent,s){
 const re=/(`[^`]+\`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\(([^)]+)\))/g;let at=0;
 for(const m of s.matchAll(re)){parent.append(document.createTextNode(s.slice(at,m.index)));const v=m[0];if(v.startsWith('`'))node('code',v.slice(1,-1),parent);else if(v.startsWith('**'))node('strong',v.slice(2,-2),parent);else if(v.startsWith('*'))node('em',v.slice(1,-1),parent);else node('span',m[2]+' ('+m[3]+')',parent);at=m.index+v.length}parent.append(document.createTextNode(s.slice(at)));
}
function render(text){
 const target=$('read');target.replaceChildren();const lines=text.replace(/<!--[^]*?-->/g,'').replace(/\r\n/g,'\n').split('\n');
 let i=0;while(i<lines.length){let line=lines[i++];if(!line.trim())continue;const heading=line.match(/^(#{1,6}) (.*)$/)||line.match(/^(#{2,6})([^#\s].*)$/);
 if(heading){inline(node('h'+heading[1].length,undefined,target),heading[2]);continue}
 if(/^\|/.test(line)&&/^\|[ :|-]+\|\s*$/.test(lines[i]||'')){const t=node('table',undefined,target);const row=(s,tag)=>{const tr=node('tr',undefined,t);for(const cell of s.trim().slice(1,-1).split('|'))inline(node(tag,undefined,tr),cell.trim())};row(line,'th');i++;while(/^\|/.test(lines[i]||''))row(lines[i++],'td');continue}
 if(/^>/.test(line)){const b=node('blockquote',undefined,target);inline(node('p',undefined,b),line.replace(/^> ?/,''));while(/^>/.test(lines[i]||''))inline(node('p',undefined,b),lines[i++].replace(/^> ?/,''));continue}
 if(/^[-*] /.test(line)){const ul=node('ul',undefined,target);inline(node('li',undefined,ul),line.slice(2));while(/^[-*] /.test(lines[i]||''))inline(node('li',undefined,ul),lines[i++].slice(2));continue}
 if(/^\x60\x60\x60/.test(line)){let block=[];while(i<lines.length&&!/^\x60\x60\x60/.test(lines[i]))block.push(lines[i++]);i++;node('pre',block.join('\n'),target);continue}
 let para=line;while(i<lines.length&&lines[i].trim()&&!/^(#|>|\||[-*] |\x60\x60\x60)/.test(lines[i]))para+=' '+lines[i++];inline(node('p',undefined,target),para);
 }
 $('markdown').textContent=text;
}
function refresh(){reference.restore();render(record.text);const locked=isJournalLocked(record.text);$('annualTitle').textContent=annualTitle(year);show('lockedNote',locked);for(const id of ['new','continue','editJournal','restoreLabel','yearEnd','reviewQueue'])show(id,!locked);$('new').disabled=$('editJournal').disabled=$('restore').disabled=busy||locked;$('lockYear').disabled=busy||locked;const current=describeCurrentEntry(record.text,year);$('current').textContent=current.title?'Latest: '+current.title:current.reason;$('continue').disabled=busy||locked||!current.canContinue||current.date!==localDate(new Date());$('continue').title=$('continue').disabled?'Only today’s clearly identified entry can be continued.':'';if(!locked)renderReviewQueue();else $('queueItems').replaceChildren();show('refreshJournal',kind==='dropbox')}
async function open(s,k,y){const opened=await s.read(y);if(!isJournalLocked(opened.text))setupAuthor(k);store=s;record=opened;year=y;kind=k;originalBytes=record.bytes.slice();remoteFolder=k==='dropbox'?$('folder').value.trim():'';$('yearEnd').open=false;show('setup',false);show('journal',true);show('exports',false);$('connection').textContent=k==='dropbox'?'Dropbox':k==='sample'?'Sample only':'Local file';say('Opened '+annualFilename(year)+(isJournalLocked(record.text)?' — read only.':''));refresh()}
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
$('demo').onclick=guarded(async()=>{const y=checkYear(String($('year').value)),now=new Date();const date=now.getFullYear()===+y?now:new Date(+y,0,1,12);const d=localDate(date),title=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(date),month=new Intl.DateTimeFormat('en-US',{month:'long'}).format(date);await open(memoryStore({[y]:annualInitialText(y)+'\n# '+month+', '+y+'\n\n## Entry: '+title+'\n\n| Date and time | Author |\n|---|---:|\n| '+title+' 8:00 AM (UTC+00:00) | Sample Author |\n\nA fictional morning walk and a quiet moment to reflect.\n'}),'sample',y)});
$('file').onchange=guarded(async()=>{const f=$('file').files[0];if(!f)return;$('file').value='';const inferred=annualYearFromFilename(f.name);if(!inferred)throw Error('Choose an annual Daybook-YYYY.md file. Finish historical journals separately.');const y=checkYear(inferred);const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());$('year').value=y;await open(memoryStore({[y]:text}),'file',y);$('file').value=''});
$('connect').onclick=guarded(async()=>{if(!$('appkey').value.trim()){$('dropboxSettings').open=true;$('appkey').closest('details').open=true;$('appkey').focus();throw Error('Enter the public Dropbox app key in Dropbox setup.')}persistSetup();location.assign(await beginDropbox({clientId:$('appkey').value.trim(),redirectUri:callback}))});
function remoteStore(){if(!session||Date.now()>=session.expiresAt){session=null;show('connect',true);for(const id of ['openRemote','createRemote','disconnect'])show(id,false);$('connection').textContent='Not connected';$('dropboxNote').textContent='Dropbox session expired. Connect again.';throw Error('Reconnect to Dropbox.');}return dropboxStore({token:session.token,folder:$('folder').value.trim()})}
$('openRemote').onclick=guarded(async()=>{persistSetup();await open(remoteStore(),'dropbox',checkYear(String($('year').value)))});
$('refreshJournal').onclick=guarded(async()=>{if(kind!=='dropbox')return;record=await store.read(year);say('Journal refreshed from Dropbox.');refresh()});
$('lockYear').onclick=guarded(async()=>{
 if(!record||$('journal').hidden||!$('yearEnd').open)return;
 assertJournalWritable(record.text);
 const expected=lockConfirmation(year),confirmation=prompt('Lock '+annualTitle(year)+'? Only do this after you finish the annual archive preparation. There is no unlock button in Daybook Studio. Type '+expected+' to confirm.','');
 if(confirmation===null||confirmation!==expected){say('Annual lock canceled. Journal unchanged.');return;}
 const result=await lockAnnualJournal(store,{year,base:record,confirmation});
 record=result.record;$('yearEnd').open=false;show('exports',kind==='file');refresh();
 say(kind==='file'?'Locked copy ready for download. Replace the original file manually to retain the lock.':kind==='sample'?'Sample journal locked in this tab only.':annualTitle(year)+' locked and verified. Read only.');
});
$('createRemote').onclick=guarded(async()=>{const y=checkYear(String($('year').value));setupAuthor('dropbox');if(!confirm('Create '+annualFilename(y)+' in the selected Dropbox folder? An existing file will not be overwritten.'))return;const s=remoteStore();await s.create(y);await open(s,'dropbox',y)});
$('disconnect').onclick=()=>{session=null;forgetClient();$('appkey').value=preferences?.clientId||dropboxClientId;show('connect',true);$('dropboxNote').textContent=dropboxClientId?'Connect again when ready.':'Enter the public Dropbox app key under Developer configuration.';$('connection').textContent='Not connected';for(const id of ['openRemote','createRemote','disconnect'])show(id,false);say('Disconnected from this tab. Revoke app authorization in Dropbox if desired.')};
async function editor(m){if(busy||!record)return;assertJournalWritable(record.text);cancelLocationRequest();const name=setupAuthor(kind),opening=record;setBusy(true);try{baseHash=await textDigest(opening.text)}finally{setBusy(false)};draftRev=opening.rev;installmentId=crypto.randomUUID();attempted=false;pendingData=null;checkpointData=null;keepAfterAttempt=false;requiresReview=false;restoredClock=null;reviewed=null;show('review',false);show('reviewLatest',false);show('reauth',false);displayAuthor(name);legacyAttribution={};legacyWorking={};
 mode=m;const now=new Date();$('date').value=localDate(now);if(m==='new'&&$('date').value.slice(0,4)!==year)$('date').value='';$('date').disabled=m==='continue';$('time').value=localTime(now);$('location').value='';headerEdited=false;$('entryHeader').value='';say('','locationStatus');say('','headerStatus');show('headerSection',m==='new');$('body').value='';$('editTitle').textContent=m==='new'?'New entry':'Continue entry';show('stamp',m==='continue');if(m==='continue')$('body').value=makeStamp()+' ';show('editor',true);show('journal',false);show('setup',false);reference.open($('entryReferenceSlot'));say('Unsaved entry.','editStatus');say('A recovery file goes to Files, even if the journal cannot be saved. Open the same journal and choose Recover draft from Files to restore it.','recoveryStatus');if(m==='new')refreshGeneratedHeader(true);dirty=true;caret=$('body').value.length;$('body').focus();$('body').setSelectionRange(caret,caret)}
function populateEntryJump(){
 const menu=$('entryJump');menu.replaceChildren(new Option('Choose an entry',''));
 for(const h of entryHeadings($('fullBody').value))menu.add(new Option(h.label,String(h.index)));
}
function leaveFullEditor(){fullBase=null;fullScope=null;fullAttempted=false;dirty=false;$('fullBody').value='';show('fullEditor',false);show('journal',true);refresh()}
function openFullEditor(scope=null){
 if(busy||!record||isJournalLocked(record.text))return;fullBase=record;fullScope=scope;fullAttempted=false;dirty=false;
 $('fullEditorHeading').textContent=scope?'Review entry':'Edit journal';
 $('fullTitle').textContent=scope?scope.label:annualFilename(year);
 $('fullBodyLabel').textContent=scope?'Entry Markdown':'Journal Markdown';
 $('fullBody').value=scope?scope.body:editorText(record.text);
 $('fullSave').textContent=$('fullSaveBottom').textContent='Save & close';
 $('fullDownload').textContent='Save recovery copy';say('Save a private edited Markdown copy to Files at any time.','fullRecoveryStatus');
 $('fullSearch').value='';$('fullSearch').placeholder=scope?'Search within this entry':'Search within the annual journal';
 show('fullCertNote',!!scope);show('entryJumpLabel',!scope);if(!scope)populateEntryJump();
 show('journal',false);show('fullEditor',true);reference.open($('fullReferenceSlot'));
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
$('fullDownload').onclick=()=>{if(fullScope){download(annualStem(year)+'.entry-draft.md',$('fullBody').value);say('Recovery download requested. Keep the entry draft in Files; it is not a Dropbox update.','fullRecoveryStatus');return}try{download(annualStem(year)+'.edited-draft.md',editedText(fullBase.text,$('fullBody').value));say('Recovery download requested. Keep the edited copy in Files; it is not a Dropbox update.','fullRecoveryStatus')}catch(e){download(annualStem(year)+'.edited-draft.md',$('fullBody').value);say('Recovery download requested with browser line endings. Review before replacing the original.','fullRecoveryStatus')}};
const saveJournal=guarded(async(keep=false)=>{
 const scope=fullScope,draft=scope?replaceReviewEntry(fullBase.text,scope,$('fullBody').value):$('fullBody').value,next=editedText(fullBase.text,draft);
 if(!scope&&next!==fullBase.text&&/(^|\n)Cert:\s*\S+/im.test(fullBase.text)&&!confirm('This journal contains a certification marker. Changing the contents may invalidate it. Save your edits with a backup?'))return;
 fullAttempted=true;
 const v=await saveFullEdit(store,{year,base:fullBase,draft});
 record=v.record;const nextScope=scope&&reviewEntries(record.text).find(e=>e.start===scope.start),certified=nextScope?.certified;
 if(keep&&(!scope||nextScope&&!certified&&!nextScope.ambiguous)){
  fullBase=record;fullScope=nextScope||null;fullAttempted=false;dirty=false;
  render(record.text);reference.resetScroll();show('exports',kind==='file');
  say(kind==='dropbox'?'Saved and verified. Keep editing this same journal.':kind==='sample'?'Sample saved in this tab. Keep editing.':'Progress saved in this tab. Download an updated copy to keep it.','fullStatus');return;
 }
 leaveFullEditor();show('exports',kind==='file');if(scope&&kind==='dropbox'){say(certified?'Your certificate was saved and verified. Entry removed from the review queue.':'Entry review saved and verified; it remains uncertified.');return}say(v.unchanged?'Journal matches the saved version. No additional write was made.':kind==='dropbox'?'Journal edits saved and verified. Backup: '+v.backup:kind==='sample'?'Sample journal edited in this tab.':'Edited journal ready for download. Original file unchanged.');
});
$('fullSave').onclick=$('fullSaveBottom').onclick=()=>saveJournal(false);$('fullProgress').onclick=()=>saveJournal(true);
function makeStamp(){const [h,m]=$('time').value.split(':').map(Number),parts=[$('location').value.trim()].filter(Boolean);return '('+(h%12||12)+':'+pad(m)+(h>=12?' PM':' AM')+(parts.length?' — '+parts.join('; '):'')+')'}
function refreshStamp(){if(mode!=='continue')return;const b=$('body');b.value=b.value.replace(/^\([^\n]*?\)(?=\s|$)/,makeStamp());if(!b.value.startsWith('('))b.value=makeStamp()+' '+b.value}
$('new').onclick=()=>editor('new').catch(e=>say(e.message));$('continue').onclick=()=>editor('continue').catch(e=>say(e.message));$('stamp').onclick=()=>{refreshStamp();markEntryDirty()};$('location').onchange=()=>{if(mode==='continue'&&$('body').value.trim().match(/^\([^\n]*?\)$/))refreshStamp();if(mode==='new')refreshGeneratedHeader()};
$('gps').onclick=()=>{
 if(busy||pendingData||$('editor').hidden)return;
 cancelLocationRequest();
 const entryId=installmentId,sequence=++locationRequestSequence;
 const active=()=>installmentId===entryId&&locationRequestSequence===sequence&&!$('editor').hidden&&!pendingData&&!busy;
 say('Finding your location… This can take up to 25 seconds.','locationStatus');
 // Keep the button enabled for a deliberate retry; older responses are ignored.
 let geolocation;try{geolocation=navigator.geolocation}catch{}
 cancelLocationRequest=requestDeviceLocation({geolocation,secure:globalThis.isSecureContext!==false,success:p=>{
  if(!active())return;try{
   const previous=mode==='continue'?makeStamp():null;
   $('location').value=gpsLocation($('location').value,p.coords);
   markEntryDirty();
   if(mode==='new')refreshGeneratedHeader();
   if(mode==='continue'&&$('body').value.startsWith(previous))refreshStamp();
   const status=mode==='new'&&headerEdited?'Location found and editable above. Your manual header is unchanged; edit or regenerate it to include the location.':mode==='continue'&&!$('body').value.startsWith(makeStamp())?'Location found and editable above. Use Refresh update stamp to insert it in your continuation.':'Location found. You can edit or replace these coordinates above.';
   say(status+accuracyDescription(p.coords),'locationStatus');
  }catch(e){say(e.message,'locationStatus')}
 },failure:message=>{if(active())say(message,'locationStatus')}});
};
function rememberCaret(){if(document.activeElement===$('body'))caret=$('body').selectionStart??caret}
$('body').addEventListener('input',()=>{markEntryDirty();rememberCaret()});for(const ev of ['click','keyup','select','pointerup','touchend'])$('body').addEventListener(ev,rememberCaret);document.addEventListener('selectionchange',rememberCaret);
// A heading changes only the selected line. Reserved entry/month headers are protected.
function applyHeading(id,level){const field=$(id);if(field.disabled)return;try{const result=formatHeading(field.value,field.selectionStart,field.selectionEnd,level);field.value=result.text;field.focus();field.setSelectionRange(result.start,result.end);field.dispatchEvent(new Event('input'));}catch(e){say(e.message,id==='body'?'editStatus':'fullStatus')}}
for(const [button,field,level] of [['bodyH2','body',2],['bodyH3','body',3],['fullH2','fullBody',2],['fullH3','fullBody',3]])$(button).onclick=()=>applyHeading(field,level);
function draftData(){
 const date=$('date').value,time=$('time').value,d=new Date(date+'T'+time+':00');
 const clock=restoredClock&&restoredClock.date===date&&restoredClock.time===time?restoredClock:{offset:offset(d),zone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 return {year,author:$('editAuthor').value,rev:draftRev,date,time,offset:clock.offset,zone:clock.zone,body:$('body').value,location:$('location').value.trim(),...(mode==='new'&&headerEdited?{header:$('entryHeader').value}:{}),mode,editableContinuation:mode==='continue',installmentId,...legacyAttribution};
}
function refreshGeneratedHeader(force=false){
 if(mode!=='new')return;
 if(headerEdited&&!force){say('Your manually edited header is preserved. Edit it to match any field changes, or regenerate it.','headerStatus');return}
 try{const data=draftData();const preview=validateEntry({...data,author:data.author.trim()||'(your name)',body:'Preview only',header:undefined,aiAssisted:false});$('entryHeader').value=preview.header;headerEdited=false;say('','headerStatus')}
 catch(e){say('Header preview: '+e.message,'headerStatus')}
}
$('entryHeader').oninput=()=>{headerEdited=true;markEntryDirty();say('Header edited. The text shown here will be saved after validation.','headerStatus')};
$('resetHeader').onclick=()=>{headerEdited=false;markEntryDirty();refreshGeneratedHeader(true)};
for(const id of ['date','time'])$(id).addEventListener('input',()=>{markEntryDirty();if(mode==='new')refreshGeneratedHeader()});
$('location').addEventListener('input',()=>{markEntryDirty();if(mode==='new')refreshGeneratedHeader()});
function recoveryText(){return encodeRecovery({kind,folder:remoteFolder,baseHash,data:pendingData||draftData(),checkpoint:checkpointData,attempted,working:{...legacyWorking,caret}})}
function saveRecovery(){download(annualStem(year)+'-draft-recovery-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',recoveryText())}
$('downloadDraft').onclick=()=>{try{saveRecovery();say('Recovery download requested. Save the JSON file in Files; open the same journal and choose Recover draft from Files. Your journal has not been changed by this download.','recoveryStatus')}catch(e){say('Could not prepare recovery file: '+e.message+' Copy your text before leaving this page.','recoveryStatus')}};
$('restore').onchange=async()=>{const f=$('restore').files[0];$('restore').value='';if(!f||busy)return;try{
 if(!record)throw Error('Open the journal before recovering a draft.');assertJournalWritable(record.text);
 const r=parseRecovery(await f.text()),d=r.draft;
 if(r.kind!==kind||d.year!==year||r.folder!==remoteFolder)throw Error('Open the same journal and storage folder before recovering this draft.');
 const name=setupAuthor(kind);if(d.author?.trim()&&d.author.trim()!==name)throw Error('Set the author of this recovery draft in journal setup before restoring it.');
 if(!d.author?.trim()){if(r.attempted||r.checkpoint)throw Error('The previous save has no valid author. Preserve the recovery file for manual review.');d.author=name;}
 await editor(d.mode);baseHash=r.baseHash;draftRev=d.rev;installmentId=d.installmentId;attempted=r.attempted;checkpointData=r.checkpoint||null;keepAfterAttempt=true;pendingData=r.attempted?d:null;restoredClock=d;
 displayAuthor(d.author);legacyAttribution=d.aiAssisted?{aiAssisted:true,aiAttributionEngine:d.aiAttributionEngine||''}:{};$('date').value=d.date;$('time').value=d.time;$('location').value=d.location||'';$('body').value=d.body;if(d.mode==='new'){headerEdited=typeof d.header==='string';if(headerEdited){$('entryHeader').value=d.header;say('Recovered manually edited header.','headerStatus')}else refreshGeneratedHeader(true)}
 const w=r.working||{};legacyWorking=w;caret=Math.min(w.caret??$('body').value.length,$('body').value.length);$('body').setSelectionRange(caret,caret);requiresReview=await textDigest(record.text)!==baseHash||record.rev!==draftRev;
 show('reviewLatest',requiresReview||attempted);show('reauth',kind==='dropbox');setBusy(false);
 say(requiresReview?'Draft recovered. Review the current journal or check whether the earlier save succeeded before retrying.':attempted?'Draft recovered from an unresolved save. Retry the same wording or review the latest journal.':'Draft recovered. Review the wording before saving.','editStatus');
 if(w.source||w.aiDraft||w.brief||w.intro||w.scripture)say($('editStatus').textContent+' Older recovery notes are retained in the recovery file, not automatically inserted. Keep the original or download another recovery file before saving.','editStatus');
 }catch(e){say(e.message,!$('fullEditor').hidden?'fullStatus':$('editor').hidden?'status':'editStatus')}};
async function finishSave(updated,data,keep=false){
 const saved=updated.record;if(!saved)throw Error('Save result missing verified record. Reopen before another save.');
 record=saved;pendingData=null;attempted=false;requiresReview=false;reviewed=null;dirty=false;show('review',false);show('reviewLatest',false);show('reauth',false);show('exports',kind==='file');
 const message=updated.alreadySaved?'This wording is already saved. No duplicate was written.':kind==='dropbox'?'Saved and verified.':kind==='sample'?'Sample saved in this tab only.':'Progress saved in this tab; download the updated journal to keep it.';
 if(keep){
  try{
   // A lost response may have been followed by another writer or a closure. Do not
   // continue editing an installment that is no longer the last, eligible block.
   await assertCheckpointEditable(saved.text,data);
   baseHash=await textDigest(saved.text);draftRev=saved.rev;checkpointData={...data,rev:saved.rev};
   render(saved.text);reference.resetScroll();
   say(message+' Keep writing in the same entry.','editStatus');
   return;
  }catch(e){say(message+' This installment can no longer be edited in place. Review the saved journal.');}
 }else say(message);
 checkpointData=null;show('editor',false);show('journal',true);refresh();
}
const saveDraft=guarded(async(keep=false)=>{
 cancelLocationRequest();if($('locationStatus').textContent.startsWith('Finding'))say('Location request stopped for saving. Tap Use current location to retry.','locationStatus');
 say('Checking entry…','editStatus');
 const data=draftData();
 if(pendingData&&await draftFingerprint(data)!==await draftFingerprint(pendingData))throw Error('The previous save is unresolved. Review the latest journal before changing this draft or retry with its original wording.');
 if(requiresReview)throw Error('Review the latest journal before saving this recovered draft.');
 validateEntry(data);
 // Freeze an attempted installment so an ambiguous network response cannot be followed by a different payload with the same ID.
 pendingData=data;attempted=true;keepAfterAttempt=keep;
 try{say(kind==='dropbox'?'Saving to Dropbox and verifying…':'Saving entry…','editStatus');const updated=await saveEntry(store,data,checkpointData);await finishSave(updated,data,keep)}
 catch(e){show('reviewLatest',true);show('reauth',kind==='dropbox');say(e.message+' Your draft is still here. Retry the same wording, review the latest journal, or save a recovery file.','editStatus')}
});
$('saveProgress').onclick=()=>saveDraft(true);$('save').onclick=()=>saveDraft(false);
$('reviewLatest').onclick=guarded(async()=>{
 const latest=await store.read(year),data=pendingData||draftData(),fingerprint=await draftFingerprint(data);
 if(latest.text.includes(installmentMarker(data.installmentId,fingerprint))){await assertSavedInstallment(latest.text,data);await finishSave({record:latest,alreadySaved:true},data,keepAfterAttempt);return}
 if(isJournalLocked(latest.text))throw Error('This annual journal was closed elsewhere. Download your draft; it cannot be applied to this journal.');
 if(checkpointData)await assertCheckpointEditable(latest.text,checkpointData);
 else if(latest.text.includes('<!-- journal-studio:installment '+data.installmentId+' '))throw Error('A different version of this installment is present. Review it manually; no write was made.');
 reviewed=latest;$('latest').textContent=latest.text;show('review',true);
 say('Review the current contents. No journal update has been made by reviewing.','editStatus');
});
$('adopt').onclick=guarded(async()=>{
 if(!reviewed)return;
 assertJournalWritable(reviewed.text);
 const current=describeCurrentEntry(reviewed.text,year);
 if(mode==='continue'&&(!current.canContinue||current.date!==$('date').value))throw Error('The current entry is different or no longer editable. Download the draft and begin a new entry manually.');
 if(checkpointData)await assertCheckpointEditable(reviewed.text,checkpointData);
 if(!checkpointData&&mode==='new'&&current.date===$('date').value&&reviewed.rev!==draftRev)throw Error('An entry now exists for this date. Download the draft and choose Continue entry rather than creating a duplicate.');
 record=reviewed;render(record.text);reference.resetScroll();draftRev=record.rev;baseHash=await textDigest(record.text);pendingData=null;attempted=false;requiresReview=false;reviewed=null;show('review',false);say('Latest revision selected. Review your draft and tap Save entry to apply it.','editStatus');
});
$('hideReview').onclick=()=>show('review',false);
$('reauth').onclick=guarded(async()=>{
 // Never silently persist journal drafts in the shared github.io origin.
 if(!confirm('Reconnect opens Dropbox and leaves this page. Download a recovery draft now, then confirm you have saved it in Files before continuing.'))return;
 saveRecovery();say('Recovery file created. Check Files, then reconnect from the journal home page.','editStatus');
 if(!confirm('Have you saved the recovery file? Continue to Dropbox authorization?'))return;
 const url=await beginDropbox({clientId:$('appkey').value.trim(),redirectUri:callback});dirty=false;location.assign(url);
});
$('cancel').onclick=()=>{if(dirty&&!confirm('Discard unsaved changes? Previously saved progress will remain in the journal.'))return;const hadCheckpoint=!!checkpointData;cancelLocationRequest();dirty=false;pendingData=null;checkpointData=null;show('editor',false);show('journal',true);refresh();say(attempted?'Draft closed. An earlier save attempt was not verified; reopen and inspect the journal.':hadCheckpoint?'Editing closed. Previously saved progress remains.':'Entry canceled. Journal unchanged.')};
$('close').onclick=()=>{if(kind==='file'&&!$('exports').hidden&&!confirm('Close? Make sure you downloaded the updated journal.'))return;record=store=originalBytes=null;dirty=false;$('year').value=new Date().getFullYear();$('yearEnd').open=false;show('journal',false);show('exports',false);show('setup',true);$('connection').textContent=session?'Dropbox connected':'Not connected';say('Journal closed.')};
$('formatted').onclick=()=>{show('read',true);show('markdown',false);$('formatted').setAttribute('aria-pressed','true');$('raw').setAttribute('aria-pressed','false')};
$('raw').onclick=()=>{show('read',false);show('markdown',true);$('formatted').setAttribute('aria-pressed','false');$('raw').setAttribute('aria-pressed','true')};
$('backupDownload').onclick=()=>download(annualStem(year)+'.original-backup.md',originalBytes);
$('updatedDownload').onclick=()=>download(annualFilename(year),record.bytes);
addEventListener('beforeunload',e=>{if(dirty||fullAttempted||kind==='file'&&record&&!$('exports').hidden){e.preventDefault();e.returnValue=''}});
try{session=await finishDropbox({url:location.href,redirectUri:callback,clear:()=>history.replaceState(null,'',callback)});if(session){$('connection').textContent='Dropbox connected';$('appkey').value=session.clientId||dropboxClientId;show('connect',false);$('dropboxNote').textContent='Connected in this tab. You can open or close journals without reconnecting.';for(const id of ['openRemote','createRemote','disconnect'])show(id,true);$('dropboxSettings').open=false;say('Dropbox connected. Choose year, author and folder, then open.');if(preferences?.clientId===session.clientId&&preferences.author&&preferences.year){await open(remoteStore(),'dropbox',checkYear(String($('year').value)))}}}catch(e){say(e.message)}
