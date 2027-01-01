import { InputError } from '../v3/core.js';
import { mime } from '../v3/security.js';
import { stages, weights, newTrend, newProject, advanceProject, agentStatus } from '../domain.js';

function legacy(fn) {
  try { return fn(); }
  catch (err) { throw new InputError(err.message || 'Dữ liệu không hợp lệ'); }
}

export function createLegacyApi({ getState, mutate, cfg, json, body }) {
  return async (req, res, path, r) => {
    function handled(status, payload) { json(res, status, payload); return true; }
    if(req.method==='GET'&&path==='/api/health') return handled(200,{status:'ok',mode:'local-manual'});
    if(path.startsWith('/api/')&&cfg.owner&&r!=='owner'){res.setHeader('www-authenticate','Bearer realm="thuyens-office-local"');return handled(r?403:401,{error:'Owner token required'});}
    if(req.method==='POST'&&path.startsWith('/api/')&&mime(req)!=='application/json')return handled(415,{error:'JSON required'});
    if(req.method==='GET'&&path==='/api/state'){const state=getState();return handled(200,{trends:state.trends,projects:state.projects,agents:agentStatus(state.projects),stages,weights,mode:'local-manual'});}
    if(req.method==='POST'&&path==='/api/trends') {
      const input=await body(req);
      return handled(201,await mutate(s=>{const trend=legacy(()=>newTrend(input));s.trends.push(trend);return trend;}));
    }
    if(req.method==='POST'&&path==='/api/projects') {
      const input=await body(req);
      return handled(201,await mutate(s=>{const project=legacy(()=>newProject(input,s.trends));s.projects.push(project);return project;}));
    }
    const advance=path.match(/^\/api\/projects\/([\w-]+)\/advance$/);
    if(req.method==='POST'&&advance) {
      const input=await body(req);
      return handled(200,await mutate(s=>{
        const i=s.projects.findIndex(p=>p.id===advance[1]);
        if(i<0) throw new InputError('Không tìm thấy dự án');
        return s.projects[i]=legacy(()=>advanceProject(s.projects[i],input));
      }));
    }
    if(req.method==='GET'&&path.startsWith('/api/')) return handled(404,{error:'API không tồn tại'});
    return false;
  };
}
