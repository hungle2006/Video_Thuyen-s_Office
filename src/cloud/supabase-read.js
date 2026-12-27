// The only DB operations reachable from the OAuth resource server are membership-filtered RPCs.
// Supabase secret key is backend-only. Never forward the caller's MCP access token to Supabase.
export function createSupabaseReadBackend({url,key,fetcher=fetch}) {
 const endpoint=new URL(url);
 if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||endpoint.pathname!=='/'||!/^([a-z0-9]+)\.supabase\.co$/.test(endpoint.hostname)||endpoint.port)throw new Error('Dedicated Supabase HTTPS project URL required');
 if(typeof key!=='string'||!/^sb_secret_[A-Za-z0-9_-]+$/.test(key))throw new Error('Backend-only Supabase secret key required');
 async function query(operation,actor,extra={}){
  if(!actor||typeof actor.issuer!=='string'||typeof actor.subject!=='string'||!actor.scopes?.includes('office.read'))throw new Error('Authenticated actor required');
  const response=await fetcher(new URL('/rest/v1/rpc/'+operation,endpoint),{method:'POST',redirect:'error',headers:{apikey:key,'Content-Type':'application/json','Content-Profile':'thuyen','Accept-Profile':'thuyen',Accept:'application/json'},body:JSON.stringify({p_issuer:actor.issuer,p_subject:actor.subject,...extra}),signal:AbortSignal.timeout(10000)});
  if(!response.ok||!response.body||Number(response.headers.get('Content-Length'))>262144)throw new Error('Database operation unavailable');
  const reader=response.body.getReader();let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144)throw new Error('Response too large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }
 return {listProjects:async(actor)=>query('get_actor_projects',actor),getProjectContext:async(actor,projectId)=>query('get_actor_project_context',actor,{p_project_id:projectId})};
}
