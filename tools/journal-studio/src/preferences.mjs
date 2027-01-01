// Only opt-in setup values, never tokens, recovery files or journal contents.
const key='sharealedger-journal-studio-setup-v1';
function sanitize(value){
 const s=(field,max)=>typeof value?.[field]==='string'&&value[field].length<=max&&!/[\x00-\x1f\x7f]/.test(value[field])?value[field]:'';
 const year=s('year',4),clientId=s('clientId',100);
 return {author:s('author',120),folder:s('folder',1024),year:/^[1-9][0-9]{3}$/.test(year)?year:'',clientId:/^[A-Za-z0-9_-]{6,100}$/.test(clientId)?clientId:''};
}
export function loadPreferences(storage){try{const raw=storage.getItem(key);return raw?sanitize(JSON.parse(raw)):null}catch{return null}}
export function savePreferences(storage,fields){try{storage.setItem(key,JSON.stringify(sanitize(fields)));return true}catch{return false}}
export function clearPreferences(storage){try{storage.removeItem(key);return true}catch{return false}}
