// AI engines are optional. A caller supplies a provider function, never credentials or journal-write rights.
export async function requestDraft(brief, generate) {
 if(!brief||typeof brief.notes!=='string'||!brief.notes.trim())throw Error('Supply notes for the draft.');
 if(typeof generate!=='function')throw Error('No AI adapter configured. Manual writing remains available.');
 const result=await generate({notes:brief.notes, instructions:'Draft body only, using Markdown H3 or lower. Do not invent facts or sources. Return markdown, engine, sources. Do not certify or save.'});
 if(typeof result?.markdown!=='string'||!result.markdown.trim()||result.markdown.length>120000||/^#{1,2}\s|^Cert:/im.test(result.markdown))throw Error('Invalid draft body.');
 if(typeof result.engine!=='string'||!result.engine.trim()||!Array.isArray(result.sources))throw Error('Draft provenance required.');
 return {markdown:result.markdown,engine:result.engine,sources:result.sources, state:'review-required'};
}
