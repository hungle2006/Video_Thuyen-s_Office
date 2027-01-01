import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createStaticApi } from '../src/local/static-api.js';
import { createLegacyApi } from '../src/local/legacy-api.js';
import { body } from '../src/local/http.js';
import { localPages, previewFiles, publicRoutes } from '../src/local/public-routes.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
function response() {
  return {
    status: null, headers: {}, bytes: undefined,
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
    setHeader(k, v) { this.headers[k] = v; },
    end(bytes) { this.bytes = bytes; }
  };
}
test('every declared local page and asset serves exact bytes with MIME and safety headers', async () => {
  const api = createStaticApi(publicDir);
  assert.equal(localPages.length, 9);
  for (const [path, entry] of Object.entries(publicRoutes)) {
    const res = response();
    assert.equal(await api({method: 'GET'}, res, path), true, path);
    assert.equal(res.status, 200, path);
    assert.deepEqual(res.bytes, await readFile(new URL('../public/' + entry.file, import.meta.url)));
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(res.headers['content-type'].startsWith(entry.contentType));
    if (entry.gzip) assert.equal(res.headers['content-encoding'], 'gzip');
    if (entry.security) assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/);
  }
});
test('private files, raw gzip, inherited keys, traversal and non-GET cannot reach static handler', async () => {
  const api = createStaticApi(publicDir);
  for (const path of ['/data/state.json','/.env','/archive.js/..','/art-assets/../.env','/art-assets/miko-luna-rig.glb.gz','/index.html','constructor','__proto__','/api/v3/state','/mcp']) {
    const res = response();
    assert.equal(await api({method:'GET'},res,path), false,path);
    assert.equal(res.status,null);
  }
  assert.equal(await api({method:'POST'},response(),'/studio'),false);
});
test('preview is a strict local static subset and never exposes owner/archive code', () => {
  const localFiles = new Set(Object.values(publicRoutes).map(x => x.file));
  assert.equal(new Set(previewFiles.map(f=>f.target)).size,previewFiles.length);
  for (const {source,target} of previewFiles) {
    assert.ok(localFiles.has(source));
    assert.doesNotMatch(target,/archive|^v3|^factory|^data|^\.env/);
  }
});
test('legacy routes keep auth distinctions, content type, and JSON response contract', async () => {
  const api = createLegacyApi({
    getState:()=>({trends:[],projects:[]}),mutate:fn=>fn({trends:[],projects:[]}),
    cfg:{owner:'configured'},json:(res,status,payload)=>{res.status=status;res.payload=payload;},body
  });
  const cases = [
    ['GET','/api/health',null,200],
    ['GET','/api/state',null,401],
    ['GET','/api/state','mcp',403],
    ['GET','/api/state','owner',200],
    ['POST','/api/trends','owner',415],
    ['GET','/api/unknown','owner',404]
  ];
  for (const [method,path,actor,status] of cases) {
    const res=response();
    assert.equal(await api({method,headers:{}},res,path,actor),true);
    assert.equal(res.status,status,path);
  }
  assert.equal(await api({method:'GET',headers:{}},response(),'/studio','owner'),false);
});
test('HTTP JSON parsing rejects overlength and non-object input', async () => {
  const req = chunks => ({async *[Symbol.asyncIterator](){for(const chunk of chunks)yield Buffer.from(chunk);}});
  assert.deepEqual(await body(req(['{"x":','1}'])),{x:1});
  await assert.rejects(body(req(['[]'])),/không hợp lệ/);
  await assert.rejects(body(req(['x'.repeat(65537)])),/quá lớn/);
});
