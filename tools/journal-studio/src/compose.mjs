// Pure helpers used by the live composer, never a storage write.
export function sourceMaterial({wording,intro="",includeIntro=false,quote=true,captureId=null,captureMetadata=""}){
 if(typeof wording!=="string"||!wording.trim())throw Error("Enter the material you want to insert.");
 let text=wording.replace(/\r\n?/g,"\n").trim();
 const prefix=includeIntro?String(intro).trim():"";
 if(includeIntro&&!prefix)throw Error("Enter an introduction or uncheck Include introduction.");
 if(/^#{1,2}\s/m.test(prefix)||/^Cert:.*$/im.test(prefix))throw Error("Use an ordinary paragraph for the introduction.");
 if(!quote&&(/^#{1,2}\s/m.test(text)||/^Cert:.*$/im.test(text)))throw Error("Use level-three or lower headings; this is a draft, not a certification.");
 if(quote)text=text.split("\n").map(line=>"> "+line).join("\n");
 // Mark just the inserted source, not the author's introduction. The source
 // stays legible if the original inbox record is later removed.
 if(captureId!==null){if(typeof captureId!=="string"||!/^[A-Za-z0-9_-]{24}$/.test(captureId))throw Error("Invalid capture reference.");text="<!-- journal-studio:capture "+captureId+" begin -->\n\n"+text+"\n\n<!-- journal-studio:capture "+captureId+" end -->";}
 // Quote supplied metadata outside the recoverable source span. It is not message wording.
 const metadata=String(captureMetadata).trim().replace(/\r\n?/g,"\n");
 if(metadata && !captureId)throw Error("Metadata requires a capture reference.");
 const context=metadata?metadata.split("\n").map(line=>"> "+line).join("\n"):"";
 return [prefix,context,text].filter(Boolean).join("\n\n");
}
export function resolveWritingPoint(text,caret){
 let pos=Math.max(0,Math.min(text.length,Number.isFinite(caret)?caret:text.length));
 // Do not insert another source inside an already-marked source block.
 const markers=/^<!-- journal-studio:capture ([A-Za-z0-9_-]{24}) begin -->[ \t]*\r?\n[\s\S]*?^<!-- journal-studio:capture \1 end -->[ \t]*/gm;
 for(const m of text.matchAll(markers)){const end=m.index+m[0].length;if(pos>m.index&&pos<=end)return {pos:end,adjusted:true}}
 let lineStart=text.lastIndexOf("\n",Math.max(0,pos-1))+1;if(pos===0)lineStart=0;let lineEnd=text.indexOf("\n",pos);if(lineEnd<0)lineEnd=text.length;
 let line=text.slice(lineStart,lineEnd),adjusted=false;
 if(pos>lineStart&&pos<lineEnd&&/^#{1,6} /.test(line)){pos=lineEnd;adjusted=true}
 // A cursor inside a quoted block goes to the end of the entire contiguous quotation.
 if(/^>/.test(line)&&(pos>lineStart||/^>/.test(text.slice(text.lastIndexOf("\n",Math.max(0,lineStart-2))+1,lineStart-1)))){let end=lineEnd;while(end<text.length){let n=text.indexOf("\n",end+1);if(n<0)n=text.length;if(!/^>/.test(text.slice(end+1,n)))break;end=n;}if(pos<end){pos=end;adjusted=true}}
 return {pos,adjusted};
}
export function insertAtWritingPoint(text,caret,material){
 const {pos,adjusted}=resolveWritingPoint(text,caret);
 const left=text.slice(0,pos),right=text.slice(pos);
 // Add only the blank-line separators required by Markdown; never trim the author's existing words.
 const start=left&&material?(left.endsWith("\n\n")?"":left.endsWith("\n")?"\n":"\n\n"):"";
 const end=right&&material?(right.startsWith("\n\n")?"":right.startsWith("\n")?"\n":"\n\n"):"\n\n";
 const existingSeparators=right.startsWith("\n\n")?2:right.startsWith("\n")?1:0;
 return {text:left+start+material+end+right,caret:left.length+start.length+material.length+end.length+existingSeparators,pos,adjusted,material};
}
export function searchComposerJournal(journal,query,limit=18){
 const q=String(query).trim().toLowerCase();if(!q)return [];
 const terms=q.split(/\s+/g),results=[];let heading="Annual journal",section="";
 for(let raw of journal.replace(/\r\n?/g,"\n").split(/\n[ \t]*\n+/)){
   let block=raw.trim();if(!block)continue;
   if(/^# /.test(block)){heading=block.slice(2).split("\n")[0];section="";continue}
   if(/^## Entry: /.test(block)){heading=block.slice(3).split("\n")[0];section="";continue}
   if(/^#{3,6} /.test(block)){section=block.replace(/^#{3,6} /,"").split("\n")[0];continue}
   if(/^\|/.test(block)||/^<!--/.test(block)||/^Cert:/i.test(block))continue;
   const hay=(heading+" "+section+" "+block).toLowerCase();
   if(terms.every(term=>hay.includes(term))){
     const quote=/^>/.test(block)?block.replace(/^> ?/gm,""):block;
     results.push({heading,section,quote,score:block.toLowerCase().includes(q)?2:1});
   }
 }
 return results.sort((a,b)=>b.score-a.score).slice(0,limit);
}
