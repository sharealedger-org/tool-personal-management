import {draftFingerprint,installmentMarker} from './recovery.mjs?v=20261228-header1';
const months=["January","February","March","April","May","June","July","August","September","October","November","December"];
export class JournalError extends Error {constructor(message,status=400){super(message);this.status=status}}
export function checkYear(year){if(typeof year!=="string"||!/^[1-9][0-9]{3}$/.test(year))throw new JournalError("Choose a four-digit annual journal year.");return year}
// Closure travels with the annual Markdown file, not with device preferences.
export const CLOSED_MARKER="<!-- journal-studio:closed -->";
export const isJournalLocked=text=>typeof text==="string"&&text.includes(CLOSED_MARKER);
export function assertJournalWritable(text){
 if(isJournalLocked(text))throw new JournalError("This annual journal is closed and read only. No journal change was made.",409);
}
export function assertNoClosureMarker(text){
 if(isJournalLocked(text))throw new JournalError("Use the explicit Year-end actions to lock the annual journal.");
}
export function lockConfirmation(year){return "LOCK "+checkYear(year)}
// Keep the original content byte-for-byte (including a UTF-8 BOM and line endings).
// The marker is the only change; archive preparation and final hashing are separate.
export async function lockAnnualJournal({read,backup,write,verify},{year,base,confirmation}){
 if(confirmation!==lockConfirmation(year))throw new JournalError("Type the exact lock confirmation to close this year.");
 if(!base?.rev||typeof base.text!=="string")throw new JournalError("Open the annual journal before locking it.");
 const current=await read(year);
 if(isJournalLocked(current.text))return {record:current,alreadyLocked:true};
 if(current.rev!==base.rev||current.text!==base.text)throw new JournalError("The journal changed since opening. Refresh and review before locking the year.",409);
 const original=current.bytes??new TextEncoder().encode(current.text);
 const bom=original[0]===0xef&&original[1]===0xbb&&original[2]===0xbf?3:0;
 const nl=current.text.match(/\r\n|\n|\r/)?.[0]||"\n";
 const prefix=new TextEncoder().encode(CLOSED_MARKER+nl+nl);
 const bytes=new Uint8Array(original.length+prefix.length);
 bytes.set(original.subarray(0,bom));bytes.set(prefix,bom);bytes.set(original.subarray(bom),bom+prefix.length);
 const name=await backup(year,original);
 const result=await write(year,bytes,current.rev);
 const checked=await verify(year),verified=checked.bytes??new TextEncoder().encode(checked.text);
 if(checked.rev!==result.rev||verified.length!==bytes.length||!verified.every((b,i)=>b===bytes[i]))throw new JournalError("Closure could not be verified. Refresh and inspect the journal before retrying. Backup: "+name,409);
 return {record:checked,backup:name};
}
function locationText(location,coordinates){
 if(location!==undefined&&(typeof location!=="string"||location.length>120||/[\x00-\x1f\x7f]/.test(location)))throw new JournalError("Enter a single-line place name, up to 120 characters.");
 const place=(location||"").trim().replace(/[\\`*_[\]<>~#]/g,"\\$&");
 let gps="";
 if(coordinates!==undefined&&coordinates!==null){
  if(typeof coordinates!=="object"||!Number.isFinite(coordinates.latitude)||!Number.isFinite(coordinates.longitude)||Math.abs(coordinates.latitude)>90||Math.abs(coordinates.longitude)>180)throw new JournalError("Invalid GPS coordinates.");
  gps="GPS "+coordinates.latitude.toFixed(5)+", "+coordinates.longitude.toFixed(5);
 }
 return [place,gps].filter(Boolean).join("; ");
}
// The browser displays the detected coordinates; no hidden GPS value is retained.
export function gpsLocation(existing,coordinates){
 if(!coordinates||!Number.isFinite(coordinates.latitude)||!Number.isFinite(coordinates.longitude)||Math.abs(coordinates.latitude)>90||Math.abs(coordinates.longitude)>180)throw new JournalError("Location returned invalid coordinates.");
 const place=String(existing??"").trim().replace(/(?:^|;\s*)GPS -?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?\s*$/,"").trim();
 return [place,"GPS "+coordinates.latitude.toFixed(5)+", "+coordinates.longitude.toFixed(5)].filter(Boolean).join("; ");
}
function customHeader(text,formatted,author){
 if(typeof text!=="string"||text.length>2000||text.includes("\0"))throw new JournalError("Enter a valid new-entry header.");
 const value=text.replace(/\r\n?/g,"\n").trim(),lines=value.split("\n");
 const row=lines[4]?.match(/^\|\s*([^|\n]+?)\s*\|\s*([^|\n]+?)\s*\|$/);
 if(lines.length!==5||!lines[0].startsWith("## Entry: "+formatted)||lines[1].trim()!==""||lines[2]!=="| Date and time | Author |"||lines[3]!=="|---|---:|"||!row||!row[1].startsWith(formatted)||row[2].trim()!==author)
  throw new JournalError("The edited header must keep the selected entry date, authorship table and human author. Adjust the fields or regenerate the header.");
 return value;
}
export function validateAuthor(author){
 if(typeof author!=="string"||!author.trim()||author.length>120||/[\x00-\x1f\x7f|<>\\]/.test(author))throw new JournalError("Supply the authenticated author's display name.");
 return author.trim();
}
export function validateEntry(data) {
 const year=checkYear(data.year);
 const author=validateAuthor(data.author).replace(/[\`*_\[\]~#]/g,"\\$&");
 if(data.mode!==undefined&&!["new","continue"].includes(data.mode))throw new JournalError("Choose New entry or Continue current entry.");
 if(typeof data.rev!=="string"||!data.rev.trim()||data.rev.length>256||/[\x00-\x1f\x7f]/.test(data.rev))throw new JournalError("Open the journal again to obtain its current revision.");
 if(typeof data.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||!data.date.startsWith(year+"-"))throw new JournalError("The entry date must belong to the selected journal year.");
 const date=new Date(data.date+"T12:00:00Z");if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==data.date)throw new JournalError("Choose a valid calendar date.");
 if(typeof data.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time))throw new JournalError("Enter the local time.");
 if(typeof data.zone!=="string"||data.zone.length>100||!/^[A-Za-z0-9_+\-/]+$/.test(data.zone))throw new JournalError("Invalid time zone.");
 try{new Intl.DateTimeFormat("en-US",{timeZone:data.zone})}catch{throw new JournalError("Invalid time zone.")}
 if(typeof data.offset!=="string"||!/^[-+]([01]\d|2[0-3]):[0-5]\d$/.test(data.offset))throw new JournalError("Provide the original local UTC offset.");
 const instant=new Date(data.date+"T"+data.time+":00"+data.offset),parts=new Intl.DateTimeFormat("en-CA",{timeZone:data.zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(instant),part=k=>parts.find(p=>p.type===k)?.value;
 if(part("year")+"-"+part("month")+"-"+part("day")!==data.date||part("hour")+":"+part("minute")!==data.time)throw new JournalError("The date, local time and time zone do not agree.");
 if(typeof data.body!=="string"||!data.body.trim()||data.body.length>120000)throw new JournalError("Enter one journal installment, up to 120,000 characters.");
 // Ordinary H2+ headings are permitted; H1 and explicit Entry headings are structural.
 if(/^#(?!#)[ \t]/m.test(data.body)||/^##[ \t]+Entry:/im.test(data.body)||/^Cert:.*$/im.test(data.body)||/^\|[ \t]*Date and time[ \t]*\|[ \t]*Author[ \t]*\|[ \t]*\r?$/im.test(data.body))throw new JournalError("Use Heading 2 or lower for topics; entry/month boundaries, authorship tables and certification are managed separately.");
 if(data.body.includes("\0"))throw new JournalError("Invalid text.");
 const formatted=new Intl.DateTimeFormat("en-US",{weekday:"long",year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(date);
 const [h,m]=data.time.split(":").map(Number),clock=(h%12||12)+":"+String(m).padStart(2,"0")+" "+(h>=12?"PM":"AM");
 const location=locationText(data.location,data.coordinates);
 const editableContinuation=data.mode==="continue"&&data.editableContinuation===true;
 if(editableContinuation){
  // A visible, editable parenthetical timestamp is part of the draft itself.
  const marker=data.body.trim().match(/^\([^\r\n]{1,300}?\)(?=\s|$)/);
  if(!marker||!data.body.trim().slice(marker[0].length).trim())throw new JournalError("Keep a parenthetical update stamp and add your journal wording before saving.");
 }
 if(data.aiAssisted!==undefined&&typeof data.aiAssisted!=="boolean")throw new JournalError("AI Assisted must be a checkbox choice.");
 let attribution="";if(data.aiAssisted){const engine=data.aiAttributionEngine??"";if(typeof engine!=="string"||engine.length>120||/[\x00-\x1f\x7f]/.test(engine))throw new JournalError("Enter a single-line AI engine name, up to 120 characters.");const safe=engine.trim().replace(/[\\`*_[\]<>~#]/g,ch=>"\\"+ch);attribution="\n\n**AI Assisted**"+(safe?": "+safe:"");}
 const body=data.body.trim()+attribution;
 const generatedHeader="## Entry: "+formatted+(location?" — "+location:"")+"\n\n| Date and time | Author |\n|---|---:|\n| "+formatted+" "+clock+" ("+data.zone+", UTC"+data.offset+") | "+author+" |";
 const header=data.header!==undefined&&data.mode!=="continue"?customHeader(data.header,formatted,author):generatedHeader;
 const entry=header+"\n\n"+body+"\n";
 assertNoClosureMarker(entry);
 return {year,date:data.date,month:date.getUTCMonth(),entry,header,rev:data.rev,clock,location,editableContinuation,body,offset:data.offset,zone:data.zone,mode:data.mode||"new"};
}
export function insertEntry(original,validated){
 assertJournalWritable(original);
 assertNoClosureMarker(validated.entry);
 const nl=original.includes("\r\n")?"\r\n":"\n",entry=validated.entry.replaceAll("\n",nl);
 const heading="# "+months[validated.month]+", "+validated.year;
 // Locate observed annual month headings only. A new entry is placed first in the newest month.
 let hits=[...original.matchAll(/^# (January|February|March|April|May|June|July|August|September|October|November|December), (\d{4})[ \t]*\r?$/gm)];
 if(hits.some(h=>h[2]!==validated.year)||new Set(hits.map(h=>h[1])).size!==hits.length)throw new JournalError("Unexpected annual journal month structure. No change was made.",409);
 for(let i=1;i<hits.length;i++)if(months.indexOf(hits[i-1][1])<=months.indexOf(hits[i][1]))throw new JournalError("The annual journal is not in reverse chronological month order.",409);
 // Do not insert a new entry into an earlier month ahead of newer entries.
 if(hits.length&&validated.month<months.indexOf(hits[0][1]))throw new JournalError("This editor adds current entries only. Older months require manual review.",409);
 const existing=hits.find(h=>h[1]===months[validated.month]);if(existing){
   // Guard against an explicitly dated later entry in the same month.
   const section=original.slice(existing.index+existing[0].length,hits[1]?.index??original.length);
   for(let match of section.matchAll(/^## Entry: ([^\r\n]+)/gm)){
     const d=match[1].match(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), ([A-Za-z]+) (\d{1,2}), (\d{4})/);
     if(d){const iso=d[3]+"-"+String(months.indexOf(d[1])+1).padStart(2,"0")+"-"+String(d[2]).padStart(2,"0");if(iso>validated.date)throw new JournalError("The journal already contains a later dated entry. Choose a current date.",409)}
   }
   const end=existing.index+existing[0].length;const offset=original[end]==="\n"?end+1:end;
   return original.slice(0,offset)+(offset===end?nl:"")+nl+entry+nl+original.slice(offset);
 }
 if(hits.length)return original.slice(0,hits[0].index)+heading+nl+nl+entry+nl+original.slice(hits[0].index);
 // New year placeholder or front matter only. Refuse a document with existing entries but no month headings.
 if(/^## Entry:/m.test(original)||original.trim().replace(/^\uFEFF/,"").replace(/<!--[^]*?-->/g,"").trim()&&!/^# [^\r\n]+$/.test(original.trim().replace(/<!--[^]*?-->/g,"").trim()))throw new JournalError("Unrecognized annual journal format. Nothing was written.",409);
 return original+(original.endsWith(nl+nl)?"":original.endsWith(nl)?nl:nl+nl)+heading+nl+nl+entry;
}
function parseEnglishDate(text){
 const d=String(text).match(/(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})/);
 if(!d)return null;return d[3]+"-"+String(months.indexOf(d[1])+1).padStart(2,"0")+"-"+String(d[2]).padStart(2,"0");
}
// Current entry begins at the first explicit Entry heading under the newest month.
// Migrated entries can lack that heading, so the next dated authorship table also
// ends the current entry. Fail closed if a boundary is not clearly understood.
export function describeCurrentEntry(text,year){
 const unavailable=reason=>({canContinue:false,reason});
 if(isJournalLocked(text))return unavailable("This annual journal is closed and read only.");
 const month=[...text.matchAll(/^# (January|February|March|April|May|June|July|August|September|October|November|December), (\d{4})[ \t]*\r?$/gm)][0];
 if(!month||month[2]!==year)return unavailable("There is no current dated entry in this annual journal.");
 const contentStart=month.index+month[0].length,after=text.slice(contentStart);
 const first=after.match(/^\n[\s]*?(## Entry: ([^\r\n]+))\r?$/m);
 // The first explicit entry must immediately follow the month (not an older entry after legacy content).
 if(!first||after.slice(0,first.index).trim()||after.slice(0,first.index+first[0].indexOf("## Entry:")).trim())return unavailable("The newest entry does not have an explicit Entry heading.");
 const start=contentStart+first.index+first[0].indexOf("## Entry:"),title=first[2].trim(),date=parseEnglishDate(title);
 if(!date||!date.startsWith(year+"-")||Number(date.slice(5,7))!==months.indexOf(month[1])+1)return unavailable("The newest entry date could not be verified.");
 const headEnd=start+first[1].length;
 let tail=text.slice(headEnd);
 // Detect the journal's established date/author table. It's the first block after this heading.
 const tableRe=/^\|[ \t]*Date and time[ \t]*\|[ \t]*Author[ \t]*\|[ \t]*\r?\n\|[^\r\n]+\|[ \t]*\r?\n\|([^|\r\n]+)\|([^|\r\n]+)\|[ \t]*\r?$/gmi;
 const tables=[...tail.matchAll(tableRe)],firstTable=tables[0];
 if(!firstTable||tail.slice(0,firstTable.index).trim()||parseEnglishDate(firstTable[1])!==date)return unavailable("The current entry's authorship table could not be verified.");
 const initialOffset=firstTable[1].match(/UTC([+-]\d{2}:\d{2})/)?.[1]||null;
 const boundaryHeading=/^(?:# |## Entry: )[^\r\n]+\r?$/gm;const nextHeading=boundaryHeading.exec(tail);let boundary=nextHeading?.index??tail.length;
 for(const t of tables.slice(1)){
  if(t.index>=boundary)break;
  const followingDate=parseEnglishDate(t[1]);
  if(!followingDate||followingDate>=date)return unavailable("A second authorship table makes the current entry boundary ambiguous.");
  // A legacy dated H2 immediately above its own authorship table belongs to the older entry.
  // Do not place a continuation between that heading and table.
  const beforeTable=tail.slice(firstTable.index+firstTable[0].length,t.index);
  const datedHeading=[...beforeTable.matchAll(/^## [^\r\n]+\r?$/gm)].at(-1);
  const headingAt=datedHeading?firstTable.index+firstTable[0].length+datedHeading.index:null;
  boundary=headingAt!==null&&parseEnglishDate(datedHeading[0])===followingDate&&!beforeTable.slice(datedHeading.index+datedHeading[0].length).trim()?headingAt:t.index;break;
 }
 let end=headEnd+boundary;
 const body=text.slice(start,end);
 if(/^Cert:\s*\S+/im.test(body))return {date,title,start,end,canContinue:false,reason:"The current entry is certified. Start a new entry rather than changing it."};
 // Retain all existing whitespace; insert before the ending separators.
 let at=end;while(at>start&&/[ \t\r\n]/.test(text[at-1]))at--;
 if(at<=headEnd+firstTable.index+firstTable[0].length-1)return unavailable("The current entry has no clear body.");
 return {date,title,start,end,at,initialOffset,canContinue:true,reason:""};
}
export function continuationPreview(v,current){
 if(!current?.canContinue)throw new JournalError(current?.reason||"No current entry to continue.",409);
 if(v.date!==current.date)throw new JournalError("Continue current entry uses its existing date. Start a new entry for a different date.",409);
 if(v.editableContinuation)return v.body;
 const marker="("+v.clock+(current.initialOffset&&current.initialOffset!==v.offset?", UTC"+v.offset:"")+(v.location?" — "+v.location:"")+")";
 return marker+(/^#{2,6} |^> |^\|/.test(v.body)?"\n\n":" ")+v.body;
}
export function insertContinuation(original,v){
 assertJournalWritable(original);
 assertNoClosureMarker(v.body);
 const current=describeCurrentEntry(original,v.year),material=continuationPreview(v,current),nl=original.includes("\r\n")?"\r\n":"\n";
 return original.slice(0,current.at)+nl+nl+material.replaceAll("\n",nl)+original.slice(current.at);
}
async function installmentPayload(data){
 const v=validateEntry(data);
 let marker;
 if(data.installmentId!==undefined){
  marker=installmentMarker(data.installmentId,await draftFingerprint(data));
  if(v.entry.includes("<!-- journal-studio:installment "))throw new JournalError("Installment markers are managed by the editor.");
  v.body+="\n\n"+marker;
  v.entry=v.entry.trimEnd()+"\n\n"+marker+"\n";
 }
 return {v,marker};
}
// The only editable checkpoint is the exact, most recent block created by this
// writing session. Refuse a changed, moved, certified or superseded installment.
function exactCheckpointBlock(text,v,marker){
 const nl=text.includes("\r\n")?"\r\n":"\n";
 const block=(v.mode==="new"?v.entry.trimEnd():v.body).replaceAll("\n",nl);
 const index=text.indexOf(marker),end=index+marker.length,at=end-block.length;
 if(index<0||index!==text.lastIndexOf(marker)||at<0||text.slice(at,end)!==block)
  throw new JournalError("The saved installment has changed, moved, been certified, or is no longer the latest. Keep your recovery file and review the journal manually.",409);
 return {at,end,nl};
}
async function locateCheckpoint(text,previous){
 assertJournalWritable(text);
 const {v,marker}=await installmentPayload(previous);
 if(!marker||v.mode==="continue"&&!v.editableContinuation)throw new JournalError("The saved writing checkpoint is not eligible for an in-place update.",409);
 const {at,end,nl}=exactCheckpointBlock(text,v,marker),current=describeCurrentEntry(text,v.year);
 if(!current.canContinue||current.date!==v.date||at<current.start||end!==current.at||v.mode==="new"&&at!==current.start)
  throw new JournalError("The saved installment has changed, moved, been certified, or is no longer the latest. Keep your recovery file and review the journal manually.",409);
 return {at,end,nl};
}
export async function assertSavedInstallment(text,data){
 const {v,marker}=await installmentPayload(data);
 if(!marker||v.mode==="continue"&&!v.editableContinuation)throw new JournalError("The saved writing installment cannot be verified.",409);
 exactCheckpointBlock(text,v,marker);
}
export async function assertCheckpointEditable(text,previous){await locateCheckpoint(text,previous);}
export async function saveEntry({read,backup,write,verify},data,previous=null){
 const {v,marker}=await installmentPayload(data);
 if(previous&&(data.installmentId!==previous.installmentId||data.year!==previous.year||data.date!==previous.date||data.mode!==previous.mode||data.author!==previous.author))
  throw new JournalError("Keep the saved installment's date, author and identity unchanged while writing.");
 const current=await read(v.year);
 const alreadySaved=()=>({rev:current.rev,text:current.text,record:current,bytes:current.bytes?.length??new TextEncoder().encode(current.text).length,alreadySaved:true,currentEntry:describeCurrentEntry(current.text,v.year)});
 if(marker&&current.text.includes(marker)){if(v.mode==="new"||v.editableContinuation)exactCheckpointBlock(current.text,v,marker);return alreadySaved();}
 assertJournalWritable(current.text);
 if(!previous&&marker&&current.text.includes("<!-- journal-studio:installment "+data.installmentId.toLowerCase()+" "))throw new JournalError("An earlier version of this draft is already saved. Review the journal before creating another installment.",409);
 if(current.rev!==v.rev)throw new JournalError("Storage revision changed since opening. Refresh and review the file before saving.",409);
 let next;
 if(previous){
  const {at,end,nl}=await locateCheckpoint(current.text,previous);
  const block=(v.mode==="new"?v.entry.trimEnd():v.body).replaceAll("\n",nl);
  next=current.text.slice(0,at)+block+current.text.slice(end);
 }else{
  next=v.mode==="continue"?insertContinuation(current.text,v):insertEntry(current.text,v);
 }
 const backupName=await backup(v.year,current.bytes??new TextEncoder().encode(current.text));
 const result=await write(v.year,new TextEncoder().encode(next),current.rev);
 const checked=await verify(v.year);
 if(checked.rev!==result.rev||checked.text!==next)throw new JournalError("Storage provider reported a write, but verification did not match. Inspect the current journal before another save; backup: "+backupName,409);
 return {rev:checked.rev,text:checked.text,record:checked,bytes:checked.bytes?.length??new TextEncoder().encode(checked.text).length,backup:backupName,currentEntry:describeCurrentEntry(checked.text,v.year)}
}
