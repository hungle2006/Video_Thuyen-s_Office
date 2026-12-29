import {timingSafeEqual} from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const modes=new Set(['read','memory','production','jobs']);
function listEnv(value,valid,name){
 if(value===undefined||value==='')return null;
 const rows=value.split(',').map(s=>s.trim());
 if(!rows.length||rows.some(x=>!valid(x)))throw new Error(name+' invalid');
 return new Set(rows);
}
export function config(env=process.env){
 const {OWNER_TOKEN:owner,MCP_TOKEN:ai}=env;
 const localMcpDisabled=env.MCP_LOCAL_DISABLED==='1';
 if(env.MCP_LOCAL_DISABLED!==undefined&&!['0','1'].includes(env.MCP_LOCAL_DISABLED))throw new Error('MCP_LOCAL_DISABLED invalid');
 if(localMcpDisabled&&(!owner||owner.length<32||/\s/.test(owner)||ai))throw new Error('Owner-only mode requires a private owner token and no MCP token');
 if(!localMcpDisabled&&(owner||ai)&&(!owner||!ai||owner.length<32||ai.length<32||/\s/.test(owner)||/\s/.test(ai)||owner===ai))throw new Error('Set distinct owner and MCP tokens of at least 32 characters');
 const projects=listEnv(env.MCP_PROJECT_IDS,x=>uuid.test(x),'MCP_PROJECT_IDS');
 const scopes=listEnv(env.MCP_TOOL_SCOPES,x=>modes.has(x),'MCP_TOOL_SCOPES');
 if((projects||scopes)&&!ai)throw new Error('MCP token required for scoped mode');
 const maxStorage=Number(env.MAX_STORAGE_BYTES??2*1024*1024*1024);
 if(!Number.isSafeInteger(maxStorage)||maxStorage<1024)throw new Error('MAX_STORAGE_BYTES invalid');
 return {owner,ai,projects,scopes,maxStorage,localMcpDisabled};
}
function equal(a,b){if(typeof a!=='string'||!b)return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export function role(req,cfg=config()){
 const h=req.headers.authorization;
 const token=typeof h==='string'?/^Bearer ([^\s]+)$/i.exec(h)?.[1]:null;
 return equal(token,cfg.owner)?'owner':equal(token,cfg.ai)?'ai':null;
}
export function validateOrigin(req){
 const host=req.headers.host;
 if(typeof host!=='string'||!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host))return false;
 const origin=req.headers.origin;if(!origin)return true;
 try{const u=new URL(origin);return u.protocol==='http:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash&&u.host.toLowerCase()===host.toLowerCase();}catch{return false;}
}
export function rateLimiter(){
 let windowStart=Date.now(),counts=new Map();
 return (role,now=Date.now())=>{
  if(now-windowStart>=60000){counts=new Map();windowStart=now;}
  const n=(counts.get(role)||0)+1;counts.set(role,n);return n<=(role==='anonymous'?80:600);
 };
}
export function mime(req){return String(req.headers['content-type']||'').split(';',1)[0].trim().toLowerCase();}
