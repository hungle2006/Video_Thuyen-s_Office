/** Firestore REST repository. Production credentials are supplied by an explicitly
 * authenticated transport (e.g. a keyless Cloudflare federated credentials binding).
 * No OAuth caller token is forwarded. Local emulator mode is demo-project, loopback only.
 */
const PROJECT=/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const SEGMENT=/^[A-Za-z0-9_-]{1,128}$/;
const FIELD=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const MAX_RESPONSE=2*1024*1024;
const err=(code,retry=false)=>Object.assign(new Error(code),{code,retry});
function pathParts(path,document){
 if(typeof path!=='string'||path.length>1024)throw err('invalid_firestore_path');
 const parts=path.split('/');
 if(!parts.every(x=>SEGMENT.test(x)&&!/^__.*__$/.test(x))||parts.length>12||parts.length%2!==(document?0:1))throw err('invalid_firestore_path');
 return parts;
}
function val(v,depth=0){
 if(depth>16)throw err('firestore_value_too_deep');
 if(v===null)return {nullValue:null};
 if(typeof v==='string')return {stringValue:v};
 if(typeof v==='boolean')return {booleanValue:v};
 if(typeof v==='number'&&Number.isFinite(v)){if(Number.isSafeInteger(v))return {integerValue:String(v)};return {doubleValue:v};}
 if(Array.isArray(v))return {arrayValue:{values:v.map(x=>val(x,depth+1))}};
 if(v&&Object.getPrototypeOf(v)===Object.prototype)return {mapValue:{fields:fields(v,depth+1)}};
 throw err('invalid_firestore_value');
}
function fields(o,depth=0){
 if(!o||Object.getPrototypeOf(o)!==Object.prototype)throw err('invalid_firestore_document');
 return Object.fromEntries(Object.entries(o).map(([k,v])=>{
  if(!FIELD.test(k)||['__proto__','constructor','prototype'].includes(k)||/^__.*__$/.test(k))throw err('invalid_firestore_field');
  return [k,val(v,depth)];
 }));
}
function decode(v,depth=0){
 if(!v||depth>16)throw err('invalid_firestore_response');
 if(Object.hasOwn(v,'nullValue'))return null;
 if(Object.hasOwn(v,'stringValue'))return v.stringValue;
 if(Object.hasOwn(v,'booleanValue'))return v.booleanValue;
 if(Object.hasOwn(v,'integerValue')){const n=Number(v.integerValue);if(!Number.isSafeInteger(n))throw err('unsafe_firestore_integer');return n;}
 if(Object.hasOwn(v,'doubleValue')&&Number.isFinite(v.doubleValue))return v.doubleValue;
 if(v.arrayValue)return (v.arrayValue.values||[]).map(x=>decode(x,depth+1));
 if(v.mapValue)return decodeFields(v.mapValue.fields||{},depth+1);
 if(typeof v.timestampValue==='string')return v.timestampValue;
 throw err('unsupported_firestore_response_type');
}
function decodeFields(f,depth=0){
 return Object.fromEntries(Object.entries(f??{}).map(([k,v])=>{if(!FIELD.test(k)||['__proto__','constructor','prototype'].includes(k)||/^__.*__$/.test(k))throw err('invalid_firestore_field');return [k,decode(v,depth)];}));
}
async function jsonBody(response){
 if(!response.body)throw err('firestore_invalid_response');
 const r=response.body.getReader();let n=0;const d=new TextDecoder('utf-8',{fatal:true});let s='';
 try{for(;;){const {done,value}=await r.read();if(done)break;n+=value.byteLength;if(n>MAX_RESPONSE)throw err('firestore_response_too_large');s+=d.decode(value,{stream:true});}return JSON.parse(s+d.decode());}
 finally{await r.cancel().catch(()=>{});}
}
export function createFirestoreRest({projectId,fetcher,emulatorUrl}={}){
 if(typeof projectId!=='string'||!PROJECT.test(projectId))throw err('firestore_project_invalid');
 let root,transport;
 if(emulatorUrl){
  const u=new URL(emulatorUrl);
  if(!projectId.startsWith('demo-')||u.protocol!=='http:'||!['127.0.0.1','[::1]','localhost'].includes(u.hostname)||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!u.port||fetcher)throw err('firestore_emulator_configuration_invalid');
  root=u.origin;transport=(url,opts)=>fetch(url,{...opts,headers:{...opts.headers,Authorization:'Bearer owner'}});
 } else {
  if(projectId.startsWith('demo-')||typeof fetcher!=='function')throw err('firestore_authenticated_transport_required');
  root='https://firestore.googleapis.com';transport=fetcher;
 }
 const database=`projects/${projectId}/databases/(default)`,base=`${root}/v1/${database}/documents`;
 const resource=path=>`${database}/documents/${path}`;
 function docUrl(path){pathParts(path,true);return base+'/'+path;}
 const unpack=d=>{if(!d||typeof d.name!=='string'||!d.name.startsWith(database+'/documents/'))throw err('invalid_firestore_document');const path=d.name.slice((database+'/documents/').length);pathParts(path,true);return {id:path.split('/').at(-1),path,data:decodeFields(d.fields||{}),updateTime:d.updateTime};};
 async function call(url,{method='GET',body,notFound=false}={}){
  let res;try{res=await transport(url,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});}catch{throw err('firestore_unavailable');}
  if(notFound&&res.status===404){await res.body?.cancel().catch(()=>{});return null;}
  let result;try{result=await jsonBody(res);}catch{throw err('firestore_invalid_response');}
  if(!res.ok){const status=result?.error?.status;throw err(['ABORTED','FAILED_PRECONDITION','ALREADY_EXISTS'].includes(status)?'firestore_transaction_conflict':'firestore_request_failed',['ABORTED','FAILED_PRECONDITION','ALREADY_EXISTS'].includes(status));}
  return result;
 }
 async function getRecord(path,transaction){
  const url=docUrl(path);let d;
  if(transaction){
   // Use JSON batchGet, avoiding emulator's GET query bytes encoder issue.
   // This also reads absent documents in the transaction snapshot.
   const rows=await call(base+':batchGet',{method:'POST',body:{documents:[resource(path)],transaction}});
   if(!Array.isArray(rows))throw err('firestore_invalid_response');
   const records=rows.filter(x=>x.found||x.missing);
   if(records.length!==1)throw err('firestore_invalid_response');
   if(records[0].missing){if(records[0].missing!==resource(path))throw err('firestore_path_mismatch');return null;}
   d=records[0].found;
  }else d=await call(url,{notFound:true});
  if(!d)return null;const r=unpack(d);if(r.path!==path)throw err('firestore_path_mismatch');return r;
 }
 async function query(path,{where=[],orderBy=[],limit=50}={}){
  const parts=pathParts(path,false),collectionId=parts.pop(),parent=parts.length?base+'/'+parts.join('/'):base;
  if(!Number.isInteger(limit)||limit<1||limit>100||!Array.isArray(where)||where.length>5||!Array.isArray(orderBy)||orderBy.length>3)throw err('firestore_query_invalid');
  const ops={eq:'EQUAL',lte:'LESS_THAN_OR_EQUAL',lt:'LESS_THAN',gte:'GREATER_THAN_OR_EQUAL',gt:'GREATER_THAN'};
  const clauses=where.map(w=>{if(!FIELD.test(w.field)||!Object.hasOwn(ops,w.op))throw err('firestore_query_invalid');return {fieldFilter:{field:{fieldPath:w.field},op:ops[w.op],value:val(w.value)}};});
  const orders=orderBy.map(o=>{if(!FIELD.test(o.field)||!['ASCENDING','DESCENDING'].includes(o.direction))throw err('firestore_query_invalid');return {field:{fieldPath:o.field},direction:o.direction};});
  const sq={from:[{collectionId}],limit,...(clauses.length?{where:clauses.length===1?clauses[0]:{compositeFilter:{op:'AND',filters:clauses}}}:{}),...(orders.length?{orderBy:orders}:{})};
  const result=await call(parent+':runQuery',{method:'POST',body:{structuredQuery:sq}});
  if(!Array.isArray(result))throw err('firestore_query_response_invalid');
  const docs=result.filter(x=>x.document).map(x=>unpack(x.document));
  if(docs.length>limit||docs.some(x=>x.path.split('/').slice(0,-1).join('/')!==path))throw err('firestore_query_response_invalid');
  return docs.map(({id,data})=>({id,data}));
 }
 async function transaction(fn){
  if(typeof fn!=='function')throw err('firestore_transaction_invalid');
  for(let attempt=0;attempt<7;attempt++){
   const begin=await call(base+':beginTransaction',{method:'POST',body:{options:{readWrite:{}}}});
   const token=begin?.transaction;if(typeof token!=='string'||!token||token.length>4096)throw err('firestore_transaction_invalid');
   const cache=new Map(),writes=new Map();let writing=false;
   const tx={
    get:async path=>{if(writing&&!cache.has(path))throw err('firestore_transaction_read_after_write');if(!cache.has(path))cache.set(path,await getRecord(path,token));return cache.get(path)?.data??null;},
    create:(path,data)=>{pathParts(path,true);if(writes.has(path)||cache.get(path))throw err('firestore_create_conflict');writing=true;writes.set(path,{update:{name:resource(path),fields:fields(data)},currentDocument:{exists:false}});},
    set:(path,data)=>{pathParts(path,true);const prev=cache.get(path);if(!prev||typeof prev.updateTime!=='string'||writes.has(path))throw err('firestore_update_requires_read');writing=true;writes.set(path,{update:{name:resource(path),fields:fields(data)},currentDocument:{updateTime:prev.updateTime}});}
   };
   try {
    const result=await fn(tx);
    if(writes.size>100)throw err('firestore_transaction_write_limit');
    if(writes.size){const receipt=await call(base+':commit',{method:'POST',body:{transaction:token,writes:[...writes.values()]}});if(!Array.isArray(receipt.writeResults)||receipt.writeResults.length!==writes.size)throw err('firestore_commit_unconfirmed');}
    else await call(base+':rollback',{method:'POST',body:{transaction:token}});
    return result;
   }catch(error){
    await call(base+':rollback',{method:'POST',body:{transaction:token}}).catch(()=>{});
    if(error?.retry&&attempt<6){
      // Randomized backoff prevents two lock-upgrading transactions from
      // retrying in lockstep (also exercised by the local emulator).
      const jitter=crypto.getRandomValues(new Uint32Array(1))[0]%500;
      await new Promise(r=>setTimeout(r,100*(2**attempt)+jitter));continue;
    }
    throw error;
   }
  }
  throw err('firestore_transaction_conflict');
 }
 return Object.freeze({get:async path=>(await getRecord(path))?.data??null,list:(path,opts)=>query(path,opts),query,transaction});
}
