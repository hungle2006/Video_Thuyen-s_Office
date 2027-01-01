import http from 'node:http';
import {createV3} from './v3/gateway.js';
import {config,role,validateOrigin,rateLimiter} from './v3/security.js';
import {InputError} from './v3/core.js';
import {randomUUID} from 'node:crypto';
import {createStateStore} from './local/state-store.js';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { json, body } from './local/http.js';
import { createLegacyApi } from './local/legacy-api.js';
import { createStaticApi } from './local/static-api.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const publicDir=resolve(root,'public');
const dataDir=resolve(process.env.DATA_DIR||resolve(root,'data'));
const port=Number(process.env.PORT||3000);
const host=process.env.HOST||'127.0.0.1';
const store=await createStateStore(dataDir);
const {mutate,getState}=store;
if(!['127.0.0.1','localhost','::1'].includes(host)) throw new Error('Local MVP only: deploy behind an authenticated gateway after replacing legacy API');
const cfg=config(),admit=rateLimiter();
const v3=await createV3({dataDir,mutate,getState,json,body,cfg});
const legacyApi = createLegacyApi({ getState, mutate, cfg, json, body });
const staticApi = createStaticApi(publicDir);
const app=http.createServer(async(req,res)=>{
  res.setHeader('x-request-id',randomUUID());
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(!validateOrigin(req))return json(res,403,{error:'Host or origin rejected'});
    const r=role(req,cfg);
    if(!admit(r??'anonymous')){res.setHeader('retry-after','60');return json(res,429,{error:'Rate limit exceeded'});}
    if(await v3(req,res,path))return;
    if (await legacyApi(req, res, path, r)) return;
    if (await staticApi(req, res, path)) return;
    return json(res,404,{error:'Không tìm thấy'});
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
