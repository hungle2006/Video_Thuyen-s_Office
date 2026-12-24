import http from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agents, stages, weights, newTrend, newProject, advanceProject, agentStatus } from './domain.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const publicDir=resolve(root,'public');
const dataDir=resolve(process.env.DATA_DIR||resolve(root,'data'));
const file=resolve(dataDir,'state.json');
const port=Number(process.env.PORT||3000);
const host=process.env.HOST||'127.0.0.1';
await mkdir(dataDir,{recursive:true});
let state={trends:[],projects:[]};
try { state=JSON.parse(await readFile(file,'utf8')); } catch(err) {if(err.code!=='ENOENT') throw err;}
let queue=Promise.resolve();
async function mutate(fn) {
  const job=queue.then(async()=>{
    const copy=structuredClone(state);
    const result=fn(copy);
    await writeFile(file+'.tmp',JSON.stringify(copy,null,2));
    await rename(file+'.tmp',file);
    state=copy;
    return result;
  });
  queue=job.catch(()=>{});
  return job;
}
function json(res,status,body) {
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(JSON.stringify(body));
}
async function body(req) {
  let size=0, chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>65536) throw new Error('Yêu cầu quá lớn');
    chunks.push(chunk);
  }
  const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)) throw new Error('Dữ liệu không hợp lệ');
  return parsed;
}
const app=http.createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET'&&path==='/api/health') return json(res,200,{status:'ok',mode:'local-manual'});
    if(req.method==='GET'&&path==='/api/state') return json(res,200,{...state,agents:agentStatus(state.projects),stages,weights,mode:'local-manual'});
    if(req.method==='POST'&&path==='/api/trends') {
      const input=await body(req);
      return json(res,201,await mutate(s=>{const trend=newTrend(input);s.trends.push(trend);return trend;}));
    }
    if(req.method==='POST'&&path==='/api/projects') {
      const input=await body(req);
      return json(res,201,await mutate(s=>{const project=newProject(input,s.trends);s.projects.push(project);return project;}));
    }
    const advance=path.match(/^\/api\/projects\/([\w-]+)\/advance$/);
    if(req.method==='POST'&&advance) {
      const input=await body(req);
      return json(res,200,await mutate(s=>{
        const i=s.projects.findIndex(p=>p.id===advance[1]);
        if(i<0) throw new Error('Không tìm thấy dự án');
        return s.projects[i]=advanceProject(s.projects[i],input);
      }));
    }
    if(req.method==='GET'&&path.startsWith('/api/')) return json(res,404,{error:'API không tồn tại'});
    const files={'/':'index.html','/app.js':'app.js','/styles.css':'styles.css'};
    if(req.method!=='GET'||!files[path]) return json(res,404,{error:'Không tìm thấy'});
    const target=resolve(publicDir,files[path]);
    const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(target)];
    res.writeHead(200,{'content-type':mime+'; charset=utf-8','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});
    res.end(await readFile(target));
  } catch(err) {
    if(!res.headersSent) json(res,400,{error:err.message||'Lỗi xử lý'});
    else res.end();
  }
});
app.listen(port,host,()=>console.log('Thuyen’s Office: http://'+host+':'+port));
