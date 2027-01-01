// Browser-only OAuth: no client secret, persistent access token or refresh token.
const key='journal-studio-oauth-v1';
const publicKey='sharealedger-journal-studio-public-client-v1';
export function rememberedClient(storage=sessionStorage){try{const v=storage.getItem(publicKey)||'';return /^[A-Za-z0-9_-]{6,100}$/.test(v)?v:''}catch{return ''}}
export function forgetClient(storage=sessionStorage){try{storage.removeItem(publicKey)}catch{}}
function b64(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
export async function beginDropbox({clientId,redirectUri,storage=sessionStorage,crypt=crypto}){
 if(!/^[A-Za-z0-9_-]{6,100}$/.test(clientId))throw Error('Configure a Dropbox app key first.');
 storage.setItem(publicKey,clientId);
 const verifier=b64(crypt.getRandomValues(new Uint8Array(48))),state=b64(crypt.getRandomValues(new Uint8Array(32)));
 const challenge=b64(new Uint8Array(await crypt.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 storage.setItem(key,JSON.stringify({verifier,state,clientId,redirectUri,created:Date.now()}));
 return 'https://www.dropbox.com/oauth2/authorize?'+new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:'code',code_challenge:challenge,code_challenge_method:'S256',state,token_access_type:'online',scope:'files.metadata.read files.content.read files.content.write'});
}
export async function finishDropbox({url,redirectUri,storage=sessionStorage,fetcher=fetch,clear=()=>{}}){
 const q=new URL(url).searchParams;if(!q.has('code')&&!q.has('error'))return null;
 const raw=storage.getItem(key);storage.removeItem(key);clear();
 const saved=JSON.parse(raw||'null');
 if(!saved||q.get('state')!==saved.state||Date.now()-saved.created>600000||saved.redirectUri!==redirectUri)throw Error('Dropbox authorization expired or did not match this tab.');
 if(q.has('error'))throw Error('Dropbox authorization was not completed.');
 const r=await fetcher('https://api.dropboxapi.com/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code:q.get('code'),grant_type:'authorization_code',client_id:saved.clientId,redirect_uri:redirectUri,code_verifier:saved.verifier}),cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error('Dropbox authorization exchange failed.');
 const data=await r.json();if(!data.access_token||!Number.isFinite(data.expires_in))throw Error('Dropbox returned an invalid session.');
 return {clientId:saved.clientId,token:data.access_token,expiresAt:Date.now()+data.expires_in*1000};
}

// A setup link carries only a public client ID. It cannot authorize access.
export function clientFromFragment(hash){const v=new URLSearchParams(hash.replace(/^#/,'' )).get('client')||'';return /^[A-Za-z0-9_-]{6,100}$/.test(v)?v:''}
