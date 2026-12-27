// Tenant-scoped Firestore server adapter. IAM server access bypasses client Security Rules;
// every returned project therefore requires a fresh verified identity and authoritative membership.
const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
const projectPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const memberRoles=new Set(['owner','editor','reviewer','reader']);
const isId=x=>typeof x==='string'&&idPattern.test(x);
const isProject=x=>typeof x==='string'&&projectPattern.test(x);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const value=(x,n)=>typeof x==='string'&&x.length<=n?x:undefined;
const integer=(x)=>Number.isSafeInteger(x)&&x>=0?x:undefined;
const date=x=>typeof x==='string'&&x.length<=40&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(x)?x:undefined;
const optional=(obj)=>Object.fromEntries(Object.entries(obj).filter(([,x])=>x!==undefined));
export async function oauthIdentityId(issuer,subject){
 if(typeof issuer!=='string'||!issuer.length||issuer.length>1024||typeof subject!=='string'||!subject.length||subject.length>256)throw new Error('Invalid actor identity');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([issuer,subject])))),n=>n.toString(16).padStart(2,'0')).join('');
}
const projectView=(id,p)=>optional({id,name:value(p.name,240),title:value(p.title,240),createdAt:date(p.createdAt),updatedAt:date(p.updatedAt)});
const episodeView=(id,e)=>optional({id,title:value(e.title,240),seriesId:isId(e.seriesId)?e.seriesId:undefined,episodeNumber:integer(e.episodeNumber),revision:integer(e.revision),phase:value(e.phase,80),createdAt:date(e.createdAt),updatedAt:date(e.updatedAt)});
const characterView=(id,c)=>optional({id,name:value(c.name,240),revision:integer(c.revision),createdAt:date(c.createdAt),updatedAt:date(c.updatedAt)});
const worldView=(id,e)=>optional({id,episodeId:isId(e.episodeId)?e.episodeId:undefined,kind:value(e.kind,80),note:value(e.note,1000),event:value(e.event,1000),createdAt:date(e.createdAt)});
export function createFirestoreReadBackend({db,issuer,maxProjects=15,maxContextItems=20}){
 if(!db||typeof db.get!=='function'||typeof db.list!=='function'||typeof issuer!=='string'||!issuer.startsWith('https://'))throw new Error('Authorized Firestore backend required');
 if(!Number.isSafeInteger(maxProjects)||maxProjects<1||maxProjects>20||!Number.isSafeInteger(maxContextItems)||maxContextItems<1||maxContextItems>20)throw new Error('Invalid Firestore read bound');
 async function resolveActor(actor){
  if(!actor||actor.issuer!==issuer||typeof actor.subject!=='string'||!actor.scopes?.includes('office.read'))throw new Error('Verified OAuth read actor required');
  const mapping=await db.get(`oauthIdentities/${await oauthIdentityId(actor.issuer,actor.subject)}`);
  if(!record(mapping)||mapping.issuer!==actor.issuer||mapping.subject!==actor.subject||(mapping.active!==undefined&&mapping.active!==true)||!isId(mapping.uid))return null;
  return mapping.uid;
 }
 async function authorized(uid,pid){
  if(!isProject(pid))return null;
  const p=await db.get(`projects/${pid}`);if(!record(p)||!isId(p.ownerId))return null;
  if(p.ownerId===uid)return p;
  const m=await db.get(`projects/${pid}/members/${uid}`);
  return record(m)&&(m.active===undefined||m.active===true)&&memberRoles.has(m.role)&&m.role!=='owner'?p:null;
 }
 async function boundedList(path,limit){
  const rows=await db.list(path,{limit});
  if(!Array.isArray(rows)||rows.length>limit||rows.some(x=>!record(x)||!isId(x.id)||!record(x.data)))throw new Error('Invalid Firestore list response');
  return rows;
 }
 return {
  async listProjects(actor){
   const uid=await resolveActor(actor);if(!uid)return [];
   const rows=await boundedList(`users/${uid}/projectMemberships`,maxProjects);const results=[];const seen=new Set();
   for(const entry of rows){if(!isProject(entry.id)||seen.has(entry.id))continue;seen.add(entry.id);const p=await authorized(uid,entry.id);if(p)results.push(projectView(entry.id,p));}
   if(await resolveActor(actor)!==uid)return [];
   return results;
  },
  async getProjectContext(actor,pid){
   if(!isProject(pid))return null;
   const uid=await resolveActor(actor);if(!uid||!await authorized(uid,pid))return null;
   const root=`projects/${pid}`;
   const [episodes,characters,worldEvents]=await Promise.all(['episodes','characters','worldEvents'].map(collection=>boundedList(`${root}/${collection}`,maxContextItems)));
   // Avoid returning results if a membership or identity was revoked during the data fetch.
   if(await resolveActor(actor)!==uid)return null;
   const p=await authorized(uid,pid);if(!p)return null;
   return {project:projectView(pid,p),episodes:episodes.filter(({data})=>data.projectId===pid).map(({id,data})=>episodeView(id,data)),characters:characters.filter(({data})=>data.projectId===pid).map(({id,data})=>characterView(id,data)),worldEvents:worldEvents.filter(({data})=>data.projectId===pid).map(({id,data})=>worldView(id,data))};
  }
 };
}
