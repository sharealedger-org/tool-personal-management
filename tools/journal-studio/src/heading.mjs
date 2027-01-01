// Change the current line to an ordinary Markdown heading without touching adjacent lines.
export function formatHeading(text,start,end,level){
 if(![2,3].includes(level))throw Error('Choose Heading 2 or Heading 3.');
 const from=start===0?0:text.lastIndexOf('\n',start-1)+1;
 let to=text.indexOf('\n',start);if(to<0)to=text.length;
 if(end>to)throw Error('Select text on one line, or tap a line, to set its heading.');
 const old=text.slice(from,to);
 if(/^#(?!#)[ \t]|^##[ \t]*Entry:/i.test(old)||/^\||^Cert:/i.test(old))throw Error('Keep the journal’s entry, month, authorship and certificate lines unchanged.');
 // Use the entire current line, preserving the original wording, including no-space legacy headings.
 const wording=old.replace(/^#{2,6}(?!#)[ \t]*/, '');
 if(/^\s*Entry:/i.test(wording)&&level===2)throw Error('Use another topic name; Entry: is reserved.');
 const prefix='#'.repeat(level)+' ',line=prefix+wording;
 return {text:text.slice(0,from)+line+text.slice(to),start:from+prefix.length,end:from+line.length};
}
