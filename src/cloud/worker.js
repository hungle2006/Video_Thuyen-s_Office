import {createRemoteMcp} from './remote-mcp.js';
import {createSupabaseReadBackend} from './supabase-read.js';
// No remote writes, no direct asset access, no public health data. Only protected metadata is public.
export default {async fetch(request,env){
 try{
  const handler=createRemoteMcp({oauth:{resource:env.MCP_RESOURCE_URL,issuer:env.OAUTH_ISSUER,jwksUrl:env.OAUTH_JWKS_URL,allowedClientIds:JSON.parse(env.OAUTH_ALLOWED_CLIENT_IDS)},data:createSupabaseReadBackend({url:env.SUPABASE_URL,key:env.SUPABASE_SECRET_KEY}),allowedOrigins:JSON.parse(env.MCP_ALLOWED_ORIGINS||'[]')});
  return await handler(request);
 }catch{return new Response(JSON.stringify({error:'service_not_configured'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
}};
