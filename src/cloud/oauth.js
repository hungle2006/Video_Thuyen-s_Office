// OAuth resource-server checks, with only Web platform APIs (Node >=20 / Workers).
const decoder = new TextDecoder('utf-8', {fatal: true});
const encoder = new TextEncoder();
const B64 = /^[A-Za-z0-9_-]+$/;
const SCOPES = ['office.read'];
export class AuthFailure extends Error {
  constructor(status = 401) { super(status === 403 ? 'insufficient_scope' : 'invalid_token'); this.status = status; }
}
function httpsUrl(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || (u.href !== value && u.origin !== value)) throw new Error('Expected exact canonical HTTPS URL');
  return u;
}
function decodePart(part) {
  if (!B64.test(part) || part.length % 4 === 1) throw new AuthFailure();
  const raw = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function jsonPart(part) {
  const value = JSON.parse(decoder.decode(decodePart(part)));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AuthFailure();
  return value;
}
function string(value, max = 256) { return typeof value === 'string' && value.length > 0 && value.length <= max; }
async function boundedJson(response, max) {
  if (!response.ok || !response.body) throw new AuthFailure(503);
  if (Number(response.headers.get('content-length')) > max) throw new AuthFailure(503);
  const reader = response.body.getReader(); let size = 0; const chunks = [];
  try { for (;;) { const {done,value}=await reader.read(); if (done) break; size+=value.byteLength; if(size>max) throw new AuthFailure(503); chunks.push(value); } }
  finally { await reader.cancel().catch(()=>{}); }
  const bytes = new Uint8Array(size); let offset=0; for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(decoder.decode(bytes));
}
export function createOAuthVerifier({resource, issuer, jwksUrl, allowedClientIds, fetcher=fetch, now=()=>Date.now(), maxLifetime=3600}) {
  const r = httpsUrl(resource), i = httpsUrl(issuer), j = httpsUrl(jwksUrl);
  if (r.pathname === '/' || r.pathname.endsWith('/')) throw new Error('Configure canonical MCP endpoint path without trailing slash');
  if (j.origin !== i.origin) throw new Error('JWKS must be on the configured issuer origin');
  if (!Array.isArray(allowedClientIds) || !allowedClientIds.length || allowedClientIds.some(v=>!string(v,1024))) throw new Error('Configure explicit approved OAuth client IDs');
  if (!Number.isInteger(maxLifetime) || maxLifetime < 60 || maxLifetime > 86400) throw new Error('Invalid maximum token lifetime');
  const allowed = new Set(allowedClientIds);
  const metadataUrl = r.origin + '/.well-known/oauth-protected-resource' + r.pathname;
  const metadata = {resource, authorization_servers:[issuer], scopes_supported:SCOPES, bearer_methods_supported:['header'], resource_name:"THUYEN'S OFFICE"};
  let cached, expires = 0, pending, lastRefresh = -Infinity;
  async function loadKeys(force=false) {
    const time = now();
    if (!force && cached && time < expires) return cached;
    if (force && cached && time-lastRefresh<30000) return cached;
    if (!pending) pending = (async()=>{try {
      lastRefresh=now();
      const res=await fetcher(j.href,{method:'GET',redirect:'error',headers:{accept:'application/json'},signal:AbortSignal.timeout(5000)});
      const body=await boundedJson(res,65536);
      if (!Array.isArray(body.keys)||body.keys.length<1||body.keys.length>32) throw new Error('JWKS shape');
      const keys=new Map();
      for(const key of body.keys){
        if(!string(key?.kid)||keys.has(key.kid)) throw new Error('JWKS key ID ambiguity');
        keys.set(key.kid,key);
      }
      cached=keys; expires=now()+300000;return cached;
    } catch {throw new AuthFailure(503);} finally {pending=null;}})();
    return pending;
  }
  async function verify(authorization) {
    if(typeof authorization!=='string'||authorization.length>16384)throw new AuthFailure();
    const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authorization)?.[1];
    if(!token)throw new AuthFailure();
    try {
      const [h,p,s]=token.split('.'), header=jsonPart(h), claims=jsonPart(p);
      // RFC 9068 access token profile. Never accept ID tokens or symmetric algorithms.
      if(!['at+jwt','application/at+jwt'].includes(String(header.typ).toLowerCase())||!['RS256','ES256'].includes(header.alg)||!string(header.kid)||header.crit!==undefined||header.jku!==undefined||header.jwk!==undefined||header.x5u!==undefined)throw new AuthFailure();
      if(claims.iss!==issuer || claims.aud!==resource && !(Array.isArray(claims.aud)&&claims.aud.length===1&&claims.aud[0]===resource) || !string(claims.sub)||!allowed.has(claims.client_id)||!string(claims.jti)) throw new AuthFailure();
      const ts=Math.floor(now()/1000);
      if(!Number.isSafeInteger(claims.exp)||!Number.isSafeInteger(claims.iat)||claims.exp<=ts||claims.iat>ts+30||claims.exp<=claims.iat||claims.exp-claims.iat>maxLifetime|| ts-claims.iat>maxLifetime || claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>ts))throw new AuthFailure();
      let key=(await loadKeys()).get(header.kid); if(!key)key=(await loadKeys(true)).get(header.kid);
      if(!key||key.alg&&key.alg!==header.alg||key.use&&key.use!=='sig'||key.key_ops&&!key.key_ops.includes('verify')||key.d!==undefined)throw new AuthFailure();
      const rsa=header.alg==='RS256';
      if(rsa ? key.kty!=='RSA'||typeof key.n!=='string'||decodePart(key.n).length<256 : key.kty!=='EC'||key.crv!=='P-256')throw new AuthFailure();
      const algo=rsa?{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}:{name:'ECDSA',namedCurve:'P-256'};
      const cryptoKey=await crypto.subtle.importKey('jwk',key,algo,false,['verify']);
      const valid=await crypto.subtle.verify(rsa?algo:{name:'ECDSA',hash:'SHA-256'},cryptoKey,decodePart(s),encoder.encode(h+'.'+p));
      if(!valid)throw new AuthFailure();
      if(typeof claims.scope!=='string'||!claims.scope.split(' ').includes('office.read'))throw new AuthFailure(403);
      // No credentials or unverified user_metadata escape the verifier.
      return Object.freeze({issuer, subject:claims.sub, clientId:claims.client_id, scopes:Object.freeze(claims.scope.split(' ').filter(Boolean))});
    } catch(error){if(error instanceof AuthFailure)throw error;throw new AuthFailure();}
  }
  return {resource:r.href, origin:r.origin,path:r.pathname,metadataUrl,metadataPath:new URL(metadataUrl).pathname,metadata,verify};
}
