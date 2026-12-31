import {checkYear,JournalError,assertJournalWritable,assertNoClosureMarker} from './core.mjs?v=20261230-progress1';

export const editorText=original=>original.replace(/\r\n?/g,'\n');
export function editedText(original,draft){
 if(typeof draft!=='string'||!draft.trim()||draft.includes('\0'))throw new JournalError('The annual journal cannot be empty or contain invalid text.');
 if(draft===editorText(original))return original;
 // Textareas normalize line endings. Keep the existing file's uniform convention.
 const endings=new Set(original.match(/\r\n|\r|\n/g)||[]);
 if(endings.size>1)throw new JournalError('This file has mixed line endings. Download the edited copy for manual review rather than silently changing them.');
 return draft.replace(/\r\n?|\n/g,[...endings][0]||'\n');
}
export function entryHeadings(text){
 return [...text.matchAll(/^## Entry: [^\r\n]+/gm)].map(m=>({label:m[0].slice(10),index:m.index}));
}
export async function saveFullEdit({read,backup,write,verify},{year,base,draft}){
 checkYear(year);
 if(!base?.rev||typeof base.text!=='string')throw new JournalError('Open the journal before editing.');
 assertJournalWritable(base.text);
 const next=editedText(base.text,draft);
 assertNoClosureMarker(next);
 const current=await read(year);
 assertJournalWritable(current.text);
 // A lost response can be retried safely; identical content needs no further write.
 if(current.text===next)return {record:current,unchanged:true};
 if(current.rev!==base.rev||current.text!==base.text)throw new JournalError('The journal changed since you opened it. Download your edited copy, then reopen and review the current journal before merging.',409);
 const name=await backup(year,current.bytes??new TextEncoder().encode(current.text));
 const result=await write(year,new TextEncoder().encode(next),current.rev);
 const checked=await verify(year);
 if(checked.rev!==result.rev||checked.text!==next)throw new JournalError('The write could not be verified. Reopen and inspect the journal before retrying. Backup: '+name,409);
 return {record:checked,backup:name};
}

const ENTRY=/^## Entry: [^\n]+$/;
const MONTH=/^# (January|February|March|April|May|June|July|August|September|October|November|December), \d{4}[ \t]*$/;
const CERT=/^Cert:[ \t]*KMT[ \t]*$/;
const PROVISIONAL=/^<!-- journal-studio:provisional -->[ \t]*$/m;
const dateOf=title=>title.match(/(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}/)?.[0]||null;
function certState(body){
 const visible=body.replace(/<!--[^]*?-->/g,'').trimEnd(),lines=visible.split('\n');
 const markers=lines.filter(l=>/^Cert:/i.test(l));
 const certified=markers.length===1&&CERT.test(lines.at(-1));
 return {certified,ambiguous:markers.length>0&&!certified};
}
export function reviewEntries(original){
 const text=editorText(original),matches=[...text.matchAll(/^(?:## Entry: [^\n]+|# (?:January|February|March|April|May|June|July|August|September|October|November|December), \d{4}[ \t]*)$/gm)];
 return matches.flatMap((m,i)=>{
  if(!ENTRY.test(m[0]))return [];
  const end=matches[i+1]?.index??text.length,raw=text.slice(m.index,end),body=raw.trimEnd(),cert=certState(body);
  const tables=body.match(/^\|[ \t]*Date and time[ \t]*\|[ \t]*Author[ \t]*\|[ \t]*$/gmi)||[];
  return [{start:m.index,end,label:m[0].slice(10),body,certified:cert.certified,ambiguous:cert.ambiguous||tables.length>1,provisional:PROVISIONAL.test(body),aiAssisted:/\*\*AI Assisted\*\*|\*\*AI-assisted draft\b/i.test(body)}];
 });
}
export function replaceReviewEntry(original,scope,draft){
 assertJournalWritable(original);
 assertNoClosureMarker(draft);
 const source=editorText(original),selected=reviewEntries(source).find(e=>e.start===scope?.start&&e.body===scope.body);
 if(!selected||selected.certified||selected.ambiguous)throw new JournalError('Review only a clearly bounded uncertified entry. For other changes use the full journal editor.');
 if(typeof draft!=='string'||!draft.trim()||draft.includes('\0'))throw new JournalError('The entry cannot be empty or contain invalid text.');
 let edited=editorText(draft).trimEnd(),lines=edited.split('\n');
 if(!ENTRY.test(lines[0])||lines.slice(1).some(l=>ENTRY.test(l)||MONTH.test(l)))throw new JournalError('Keep one Entry heading and do not add a month or another entry inside this review.');
 const date=dateOf(selected.label);
 if(date?dateOf(lines[0])!==date:lines[0]!=='## Entry: '+selected.label)throw new JournalError('The selected entry date must stay unchanged. Use the full journal editor for moving an entry.');
 if((edited.match(/^\|[ \t]*Date and time[ \t]*\|[ \t]*Author[ \t]*\|[ \t]*$/gmi)||[]).length>1)throw new JournalError('Do not introduce a second authorship table inside this entry.');
 if(certState(edited).ambiguous)throw new JournalError('To certify, type exactly Cert: KMT on the final line after your review, or remove the certificate marker.');
 if(certState(edited).certified)edited=edited.replace(/^<!-- journal-studio:provisional -->[ \t]*\n?/gm,'');
 if(edited===selected.body)return source;
 const gap=source.slice(selected.start+selected.body.length,selected.end);
 return source.slice(0,selected.start)+edited+gap+source.slice(selected.end);
}
