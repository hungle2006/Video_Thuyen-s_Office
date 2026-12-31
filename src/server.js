import http from 'node:http';
import {packFiles} from './v3/art/pack.js';
import {characterFiles} from './v3/characters/pack.js';
import {createV3} from './v3/gateway.js';
import {config,role,validateOrigin,rateLimiter,mime} from './v3/security.js';
import {InputError} from './v3/core.js';
import {randomUUID} from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {createStateStore} from './local/state-store.js';
import { resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agents, stages, weights, newTrend, newProject, advanceProject, agentStatus } from './domain.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const publicDir=resolve(root,'public');
const dataDir=resolve(process.env.DATA_DIR||resolve(root,'data'));
const port=Number(process.env.PORT||3000);
const host=process.env.HOST||'127.0.0.1';
const store=await createStateStore(dataDir);
const {mutate,getState}=store;
function json(res,status,body) {
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(JSON.stringify(body));
}
async function body(req) {
  let size=0, chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>65536) throw new InputError('Yêu cầu quá lớn');
    chunks.push(chunk);
  }
  const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)) throw new InputError('Dữ liệu không hợp lệ');
  return parsed;
}
if(!['127.0.0.1','localhost','::1'].includes(host)) throw new Error('Local MVP only: deploy behind an authenticated gateway after replacing legacy API');
const cfg=config(),admit=rateLimiter();
const v3=await createV3({dataDir,mutate,getState,json,body,cfg});
function legacy(fn){try{return fn();}catch(err){throw new InputError(err.message||'Dữ liệu không hợp lệ');}}
const app=http.createServer(async(req,res)=>{
  res.setHeader('x-request-id',randomUUID());
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(!validateOrigin(req))return json(res,403,{error:'Host or origin rejected'});
    const r=role(req,cfg);
    if(!admit(r??'anonymous')){res.setHeader('retry-after','60');return json(res,429,{error:'Rate limit exceeded'});}
    if(await v3(req,res,path))return;
    if(req.method==='GET'&&path==='/api/health') return json(res,200,{status:'ok',mode:'local-manual'});
    if(path.startsWith('/api/')&&cfg.owner&&r!=='owner'){res.setHeader('www-authenticate','Bearer realm="thuyens-office-local"');return json(res,r?403:401,{error:'Owner token required'});}
    if(req.method==='POST'&&path.startsWith('/api/')&&mime(req)!=='application/json')return json(res,415,{error:'JSON required'});
    if(req.method==='GET'&&path==='/api/state'){const state=getState();return json(res,200,{trends:state.trends,projects:state.projects,agents:agentStatus(state.projects),stages,weights,mode:'local-manual'});}
    if(req.method==='POST'&&path==='/api/trends') {
      const input=await body(req);
      return json(res,201,await mutate(s=>{const trend=legacy(()=>newTrend(input));s.trends.push(trend);return trend;}));
    }
    if(req.method==='POST'&&path==='/api/projects') {
      const input=await body(req);
      return json(res,201,await mutate(s=>{const project=legacy(()=>newProject(input,s.trends));s.projects.push(project);return project;}));
    }
    const advance=path.match(/^\/api\/projects\/([\w-]+)\/advance$/);
    if(req.method==='POST'&&advance) {
      const input=await body(req);
      return json(res,200,await mutate(s=>{
        const i=s.projects.findIndex(p=>p.id===advance[1]);
        if(i<0) throw new InputError('Không tìm thấy dự án');
        return s.projects[i]=legacy(()=>advanceProject(s.projects[i],input));
      }));
    }
    if(req.method==='GET'&&path.startsWith('/api/')) return json(res,404,{error:'API không tồn tại'});
    if(req.method==='GET'&&path.startsWith('/art-assets/')){
      const rest=path.slice('/art-assets/'.length), v2=rest.startsWith('v2/'), name=v2?rest.slice(3):rest;
      const base=v2?resolve(publicDir,'art-assets','v2'):resolve(publicDir,'art-assets');
      if(name==='miko-luna-rig.glb'){const b=await readFile(resolve(base,'miko-luna-rig.glb.gz'));res.writeHead(200,{'content-type':'model/gltf-binary','content-encoding':'gzip','x-content-type-options':'nosniff'});return res.end(b);}
      if(packFiles.includes(name)&&!name.endsWith('.gz')){const b=await readFile(resolve(base,name));res.writeHead(200,{'content-type':name.endsWith('.jpg')?'image/jpeg':'application/json','x-content-type-options':'nosniff'});return res.end(b);}
    }
    if(req.method==='GET'&&['/animation-assets/energy-cell-preview.mp4','/animation-assets/cinematic/energy-cell-preview.mp4'].includes(path)){const b=await readFile(resolve(publicDir,'animation-assets',path.includes('/cinematic/')?'cinematic/energy-cell-preview.mp4':'energy-cell-preview.mp4'));res.writeHead(200,{'content-type':'video/mp4','content-length':b.length,'x-content-type-options':'nosniff'});return res.end(b);}
    if(req.method==='GET'&&path.startsWith('/character-assets/')){const name=path.slice('/character-assets/'.length);if(name==='character-families.glb'){const b=await readFile(resolve(publicDir,'character-assets','character-families.glb.gz'));res.writeHead(200,{'content-type':'model/gltf-binary','content-encoding':'gzip','x-content-type-options':'nosniff'});return res.end(b);}if(characterFiles.includes(name)&&!name.endsWith('.gz')){const b=await readFile(resolve(publicDir,'character-assets',name));res.writeHead(200,{'content-type':name.endsWith('.jpg')?'image/jpeg':'application/json','x-content-type-options':'nosniff'});return res.end(b);}}
    const files={'/studio':'studio.html','/studio.css':'studio.css','/studio.js':'studio.js','/studio-model.js':'studio-model.js','/studio-views.js':'studio-views.js','/studio-tasks.js':'studio-tasks.js','/':'index.html','/app.js':'app.js','/styles.css':'styles.css','/v3':'v3.html','/v3.js':'v3.js','/studio-actions.js':'studio-actions.js','/factory':'factory.html','/factory.js':'factory.js','/archive':'archive.html','/archive.js':'archive.js','/series':'series.html','/series.js':'series.js','/art':'art.html','/art.js':'art.js','/animation':'animation.html','/animation.js':'animation.js','/characters':'characters.html','/characters.js':'characters.js'};
    if(req.method!=='GET'||!files[path]) return json(res,404,{error:'Không tìm thấy'});
    const target=resolve(publicDir,files[path]);
    const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(target)];
    res.writeHead(200,{'content-type':mime+'; charset=utf-8','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});
    res.end(await readFile(target));
  } catch(err) {
    if(!res.headersSent) json(res,err instanceof InputError||err instanceof SyntaxError?400:500,{error:err instanceof InputError?err.message:err instanceof SyntaxError?'Dữ liệu không hợp lệ':'Lỗi xử lý nội bộ'});
    else res.end();
  }
});
app.maxConnections=32;app.requestTimeout=120000;app.headersTimeout=15000;app.maxRequestsPerSocket=500;
app.listen(port,host,()=>console.log('Thuyen’s Office: http://'+host+':'+port));
// Stop claiming new jobs on normal shutdown; interrupted work is recovered
// from persisted state at the next start.
for (const signal of ['SIGINT','SIGTERM']) {
  process.once(signal, () => {
    v3.stop();
    app.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
