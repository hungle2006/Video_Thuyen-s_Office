import {createRemoteMcp} from './remote-mcp.js';
import {createFirestoreReadBackend} from './firestore-read.js';
import {createFirestoreRest} from './firestore.js';
// Production data fetches require Cloudflare's GCP federated-credential binding. No static
// API/service-account key, caller token forwarding, plain fetch fallback, or remote writes.
export default {async fetch(request,env){
 try{
  if(typeof env?.FIRESTORE_GCP?.fetch!=='function')throw new Error('Missing federated identity binding');
  const db=createFirestoreRest({projectId:env.FIRESTORE_PROJECT_ID,fetcher:(url,options)=>env.FIRESTORE_GCP.fetch(url,options)});
  const handler=createRemoteMcp({oauth:{resource:env.MCP_RESOURCE_URL,issuer:env.OAUTH_ISSUER,jwksUrl:env.OAUTH_JWKS_URL,allowedClientIds:JSON.parse(env.OAUTH_ALLOWED_CLIENT_IDS)},data:createFirestoreReadBackend({db,issuer:env.OAUTH_ISSUER}),allowedOrigins:JSON.parse(env.MCP_ALLOWED_ORIGINS||'[]')});
  return await handler(request);
 }catch{return new Response(JSON.stringify({error:'service_not_configured'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
}};
