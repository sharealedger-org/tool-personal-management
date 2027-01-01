// Reuse the existing formatted reader instead of rendering a second annual journal.
// These operations affect only DOM placement, visibility and the independent scroll position.
export function createJournalReference({reader,home,pane,scrollBox,formattedTab}){
 const restore=()=>{
  if(reader.parentNode!==home)home.append(reader);
  reader.hidden=formattedTab.getAttribute('aria-pressed')!=='true';
  pane.hidden=true;
 };
 const open=slot=>{
  slot.append(pane);
  scrollBox.append(reader);
  reader.hidden=false;
  pane.hidden=false;
  scrollBox.scrollTop=0;
 };
 return {open,restore,resetScroll:()=>{scrollBox.scrollTop=0;}};
}
