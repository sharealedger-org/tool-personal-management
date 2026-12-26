import {checkYear,JournalError} from './core.mjs';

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
 const next=editedText(base.text,draft);
 const current=await read(year);
 // A lost response can be retried safely; identical content needs no further write.
 if(current.text===next)return {record:current,unchanged:true};
 if(current.rev!==base.rev||current.text!==base.text)throw new JournalError('The journal changed since you opened it. Download your edited copy, then reopen and review the current journal before merging.',409);
 const name=await backup(year,current.bytes??new TextEncoder().encode(current.text));
 const result=await write(year,new TextEncoder().encode(next),current.rev);
 const checked=await verify(year);
 if(checked.rev!==result.rev||checked.text!==next)throw new JournalError('The write could not be verified. Reopen and inspect the journal before retrying. Backup: '+name,409);
 return {record:checked,backup:name};
}
