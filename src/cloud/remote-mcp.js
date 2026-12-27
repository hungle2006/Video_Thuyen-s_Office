import {AuthFailure,createOAuthVerifier} from './oauth.js';
const protocolVersions = ['2025-11-25','2025-06-18','2025-03-26'];
const scope = 'office.read';
const projectId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const defs = [
  {name:'list_projects',description:'List the projects that the authenticated account is a member of.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
  {name:'get_project_context',description:'Read a project summary, recent episodes, characters and world events only if the authenticated account is a member.',inputSchema:{type:'object',properties:{projectId:{type:'string',format:'uuid'}},required:['projectId'],additionalProperties:false}}
].map(t=>({...t,annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},securitySchemes:[{type:'oauth2',scopes:[scope]}],_meta:{securitySchemes:[{type:'oauth2',scopes:[scope]}]}}));
const noCache={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
function json(status,body,headers={}){return new Response(JSON.stringify(body),{status,headers:{...noCache,'Content-Type':'application/json',...headers}});}
function rpc(id,result){return json(200,{jsonrpc:'2.0',id,result});}
function err(id,code,message,status=200){return json(status,{jsonrpc:'2.0',id,error:{code,message}});}
function challenge(v,status){
 const headers={'WWW-Authenticate':`Bearer resource_metadata="${v.metadataUrl}", scope="${scope}"${status===403?', error="insufficient_scope"':', error="invalid_token"'}`};
 return json(status,{error:status===403?'insufficient_scope':'unauthorized'},headers);
}
async function readBody(request){
 if(Number(request.headers.get('Content-Length'))>65536)throw new Error('Body too large');
 if(!request.body)throw new Error('Missing body');
 const reader=request.body.getReader();let size=0;const chunks=[];
 try {for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536)throw new Error('Body too large');chunks.push(value);}}
 finally {await reader.cancel().catch(()=>{});}
 const content=new Uint8Array(size);let offset=0;for(const chunk of chunks){content.set(chunk,offset);offset+=chunk.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(content));
}
export function createRemoteMcp({oauth,data,allowedOrigins=[]}) {
 const verifier=createOAuthVerifier(oauth);
 if(!data||typeof data.listProjects!=='function'||typeof data.getProjectContext!=='function')throw new Error('No authorized tenant data backend configured');
 for(const origin of allowedOrigins){const u=new URL(origin);if(u.origin!==origin||u.protocol!=='https:')throw new Error('Invalid trusted origin');}
 const origins=new Set(allowedOrigins);
 return async function handle(request){
  const url=new URL(request.url);
  if(url.protocol!=='https:'||url.origin!==verifier.origin||url.search||url.hash) return json(421,{error:'invalid_resource'});
  if(request.headers.has('Origin')&&!origins.has(request.headers.get('Origin')))return json(403,{error:'origin_denied'});
  // RFC 9728 path-specific discovery. The origin-only route is safe because this deployment has only one resource.
  if(url.pathname===verifier.metadataPath||url.pathname==='/.well-known/oauth-protected-resource'){
   if(request.method!=='GET')return new Response(null,{status:405,headers:{...noCache,Allow:'GET'}});
   return json(200,verifier.metadata);
  }
  if(url.pathname!==verifier.path)return json(404,{error:'not_found'});
  let actor;
  try {actor=await verifier.verify(request.headers.get('Authorization'));}
  catch(error){return error instanceof AuthFailure && error.status!==503?challenge(verifier,error.status):json(503,{error:'authentication_unavailable'});}
  if(request.method!=='POST')return new Response(null,{status:405,headers:{...noCache,Allow:'POST'}});
  const version=request.headers.get('MCP-Protocol-Version');
  if(version&&!protocolVersions.includes(version))return json(400,{error:'unsupported_protocol'});
  const mime=request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if(mime!=='application/json')return json(415,{error:'unsupported_media_type'});
  const accept=request.headers.get('Accept');
  if(accept&&!accept.split(',').some(x=>['application/json','*/*','application/*'].includes(x.trim().split(';')[0])))return json(406,{error:'unsupported_accept'});
  let m;try{m=await readBody(request);}catch{return err(null,-32700,'Parse error',400);}
  if(!object(m)||m.jsonrpc!=='2.0'||typeof m.method!=='string'||(Object.hasOwn(m,'id')&&!(typeof m.id==='string'&&m.id.length<=256||Number.isSafeInteger(m.id)))||m.params!==undefined&&!object(m.params))return err(null,-32600,'Invalid Request',400);
  const notification=!Object.hasOwn(m,'id');
  // Do not execute actions from notifications. Clients cannot issue tools/call without an ID.
  if(notification)return new Response(null,{status:202,headers:noCache});
  const {id,method}=m;
  if(method==='initialize'){
   if(typeof m.params?.protocolVersion!=='string')return err(id,-32602,'Invalid params');
   return rpc(id,{protocolVersion:protocolVersions.includes(m.params.protocolVersion)?m.params.protocolVersion:protocolVersions[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:'thuyens-office-cloud-readonly',version:'0.4.0'}});
  }
  if(method==='ping')return rpc(id,{});
  if(method==='tools/list')return rpc(id,{tools:defs});
  if(method!=='tools/call')return err(id,-32601,'Method not found');
  const name=m.params?.name,args=m.params?.arguments??{};
  if(!object(args)||!defs.some(d=>d.name===name)||Object.keys(m.params).some(k=>!['name','arguments','_meta'].includes(k)))return err(id,-32602,'Invalid tool arguments');
  if(name==='list_projects'&&Object.keys(args).length||name==='get_project_context'&&(Object.keys(args).length!==1||typeof args.projectId!=='string'||!projectId.test(args.projectId)))return err(id,-32602,'Invalid tool arguments');
  try {
   const result= name==='list_projects'?await data.listProjects(actor):await data.getProjectContext(actor,args.projectId);
   if(result===null||result===undefined)return rpc(id,{isError:true,content:[{type:'text',text:'Project not available.'}]});
   if(name==='list_projects'&&!Array.isArray(result)||name==='get_project_context'&&!object(result))throw new Error('Invalid backend return');
   const payload=JSON.stringify(result);if(payload.length>150000)throw new Error('Backend response exceeded limit');
   return rpc(id,{content:[{type:'text',text:payload}],structuredContent:name==='list_projects'?{projects:result}:result});
  }catch{return rpc(id,{isError:true,content:[{type:'text',text:'Authorized data operation unavailable.'}]});}
 };
}
