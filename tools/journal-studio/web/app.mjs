import {saveEntry,describeCurrentEntry,checkYear} from '../src/core.mjs';
import {memoryStore} from '../src/memory-store.mjs';
import {sourceMaterial,insertAtWritingPoint,searchComposerJournal} from '../src/compose.mjs';
import {dropboxStore} from '../src/dropbox.mjs';
import {beginDropbox,finishDropbox} from '../src/oauth.mjs';
import {dropboxClientId} from './config.mjs';
const $=id=>document.getElementById(id), show=(id,on)=>{$(id).hidden=!on}, say=(s,id='status')=>{$(id).textContent=s};
const callback=location.origin+location.pathname;
const pad=n=>String(n).padStart(2,'0');
const localDate=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const localTime=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const offset=d=>{const n=-d.getTimezoneOffset();return (n<0?'-':'+')+pad(Math.floor(Math.abs(n)/60))+':'+pad(Math.abs(n)%60)};
let store,record,year,mode,kind,session,originalBytes,caret=0,busy=false,dirty=false,gps='';
$('year').value=new Date().getFullYear();$('appkey').value=dropboxClientId;$('callback').textContent=callback;
$('dropboxNote').textContent=dropboxClientId?'Dropbox uses a temporary session.':'A Dropbox app key must be registered before this option can work. Sample and file modes work without Dropbox.';
function setBusy(v){busy=v;for(const id of ['save','cancel','new','continue','close','connect','openRemote','demo','file'])$(id).disabled=v}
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
function refresh(){render(record.text);const current=describeCurrentEntry(record.text,year);$('current').textContent=current.title?'Latest: '+current.title:current.reason;$('continue').disabled=!current.canContinue||current.date!==localDate(new Date());$('continue').title=$('continue').disabled?'Only today’s clearly identified entry can be continued.':''}
async function open(s,k,y){store=s;record=await s.read(y);year=y;kind=k;originalBytes=record.bytes.slice();show('setup',false);show('journal',true);show('exports',false);$('connection').textContent=k==='dropbox'?'Dropbox':k==='sample'?'Sample only':'Local file';say('Opened Journal-'+year+'.md');refresh()}
function guarded(fn){return async(...args)=>{if(busy)return;setBusy(true);try{await fn(...args)}catch(e){say(e.message,$('editor').hidden?'status':'editStatus')}finally{setBusy(false);if(record&&!$('journal').hidden)refresh()}}}
$('demo').onclick=guarded(async()=>{const y=checkYear(String($('year').value)),now=new Date();const date=now.getFullYear()===+y?now:new Date(+y,0,1,12);const d=localDate(date),title=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(date),month=new Intl.DateTimeFormat('en-US',{month:'long'}).format(date);await open(memoryStore({[y]:'# Journal '+y+'\n\n# '+month+', '+y+'\n\n## Entry: '+title+'\n\n| Date and time | Author |\n|---|---:|\n| '+title+' 8:00 AM (UTC+00:00) | Sample Author |\n\nA fictional morning walk and a quiet moment to reflect.\n'}),'sample',y)});
$('file').onchange=guarded(async()=>{const f=$('file').files[0];if(!f)return;const m=f.name.match(/^Journal-(\d{4})\.md$/i),y=checkYear(m?.[1]||String($('year').value));const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());$('year').value=y;await open(memoryStore({[y]:text}),'file',y);$('file').value=''});
$('connect').onclick=guarded(async()=>{location.assign(await beginDropbox({clientId:$('appkey').value.trim(),redirectUri:callback}))});
$('openRemote').onclick=guarded(async()=>{if(!session||Date.now()>=session.expiresAt)throw Error('Reconnect to Dropbox.');await open(dropboxStore({token:session.token,folder:$('folder').value.trim()}),'dropbox',checkYear(String($('year').value)))});
function editor(m){if(busy)return;$('editAuthor').value=$('author').value||(kind==='sample'?'Sample Author':'');
 mode=m;const now=new Date();$('date').value=localDate(now);if(m==='new'&&$('date').value.slice(0,4)!==year)$('date').value=year+'-01-01';$('date').disabled=m==='continue';$('time').value=localTime(now);$('location').value='';gps='';$('body').value='';$('source').value='';$('intro').value='';$('editTitle').textContent=m==='new'?'New entry':'Continue entry';show('stamp',m==='continue');if(m==='continue')$('body').value=makeStamp()+' ';show('editor',true);show('journal',false);show('setup',false);say('','editStatus');dirty=true;caret=$('body').value.length;$('body').focus();$('body').setSelectionRange(caret,caret)}
function makeStamp(){const [h,m]=$('time').value.split(':').map(Number),parts=[$('location').value.trim(),gps].filter(Boolean);return '('+(h%12||12)+':'+pad(m)+(h>=12?' PM':' AM')+(parts.length?' — '+parts.join('; '):'')+')'}
function refreshStamp(){if(mode!=='continue')return;const b=$('body');b.value=b.value.replace(/^\([^\n]*?\)(?=\s|$)/,makeStamp());if(!b.value.startsWith('('))b.value=makeStamp()+' '+b.value}
$('new').onclick=()=>editor('new');$('continue').onclick=()=>editor('continue');$('stamp').onclick=refreshStamp;$('location').onchange=()=>{if(mode==='continue'&&$('body').value.trim().match(/^\([^\n]*?\)$/))refreshStamp()};
$('gps').onclick=()=>{if(!navigator.geolocation){say('GPS is unavailable. Enter a location manually.','editStatus');return}navigator.geolocation.getCurrentPosition(p=>{gps='GPS '+p.coords.latitude.toFixed(5)+', '+p.coords.longitude.toFixed(5);if(mode==='continue')refreshStamp();say(gps,'editStatus')},()=>say('GPS permission or position unavailable. Enter a place manually.','editStatus'),{timeout:10000,maximumAge:0})};
$('body').addEventListener('input',()=>{dirty=true;caret=$('body').selectionStart});for(const ev of ['click','keyup','select','blur'])$('body').addEventListener(ev,()=>{caret=$('body').selectionStart});
$('introCheck').onchange=()=>show('introField',$('introCheck').checked);
$('insertSource').onclick=()=>{try{const insert=insertAtWritingPoint($('body').value,caret,sourceMaterial({wording:$('source').value,intro:$('intro').value,includeIntro:$('introCheck').checked,quote:$('quote').checked}));$('body').value=insert.text;caret=insert.caret;$('insert').open=false;$('body').focus();$('body').setSelectionRange(caret,caret);dirty=true}catch(e){say(e.message,'editStatus')}};
$('find').onclick=()=>{const r=$('results');r.replaceChildren();for(const hit of searchComposerJournal(record.text,$('search').value)){const b=node('button',hit.heading+' — '+hit.quote.slice(0,160),r);b.onclick=()=>{$('source').value=hit.quote}}if(!r.children.length)node('p','No matches.',r)};
$('save').onclick=guarded(async()=>{const date=$('date').value,time=$('time').value,d=new Date(date+'T'+time+':00');const data={year,author:$('editAuthor').value,rev:record.rev,date,time,offset:offset(d),zone:Intl.DateTimeFormat().resolvedOptions().timeZone,body:$('body').value,location:[$('location').value.trim(),gps].filter(Boolean).join('; '),mode,editableContinuation:mode==='continue'};const updated=await saveEntry(store,data);record=await store.read(year);if(kind!=='sample')$('author').value=$('editAuthor').value;dirty=false;show('editor',false);show('journal',true);say(kind==='dropbox'?'Saved and verified. Backup: '+updated.backup:kind==='sample'?'Sample updated in this tab. Nothing was written to your journal.':'Edited file ready for download. Original file unchanged.');show('exports',kind==='file');refresh()});
$('cancel').onclick=()=>{if(dirty&&!confirm('Discard this unsaved entry?'))return;dirty=false;show('editor',false);show('journal',true);refresh();say('Entry canceled. Journal unchanged.')};
$('close').onclick=()=>{if(kind==='file'&&!$('exports').hidden&&!confirm('Close? Make sure you downloaded the updated journal.'))return;record=store=originalBytes=null;dirty=false;show('journal',false);show('exports',false);show('setup',true);$('connection').textContent=session?'Dropbox connected':'Not connected';say('Journal closed.')};
$('formatted').onclick=()=>{show('read',true);show('markdown',false);$('formatted').setAttribute('aria-pressed','true');$('raw').setAttribute('aria-pressed','false')};
$('raw').onclick=()=>{show('read',false);show('markdown',true);$('formatted').setAttribute('aria-pressed','false');$('raw').setAttribute('aria-pressed','true')};
$('backupDownload').onclick=()=>download('Journal-'+year+'.original-backup.md',originalBytes);
$('updatedDownload').onclick=()=>download('Journal-'+year+'.md',record.bytes);
addEventListener('beforeunload',e=>{if(dirty||kind==='file'&&record&&!$('exports').hidden){e.preventDefault();e.returnValue=''}});
try{session=await finishDropbox({url:location.href,redirectUri:callback,clear:()=>history.replaceState(null,'',callback)});if(session){$('connection').textContent='Dropbox connected';show('openRemote',true);$('openRemote').closest('details').open=true;say('Dropbox connected. Choose year, author and folder, then open.')}}catch(e){say(e.message)}
