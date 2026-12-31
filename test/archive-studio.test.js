import {test} from 'node:test';
import assert from 'node:assert/strict';
import {init} from '../src/v3/core.js';
import {previewArchive,importArchive,exportArchive} from '../src/v3/archive/studio.js';

const production={id:'test-v1',title:'Synthetic private catalog',kind:'microdrama',status:'complete',episodeCount:2,language:'en',subtitles:'vi',artifacts:[{name:'synthetic.mp4',kind:'video',ref:'opaque_demo_ref',sha256:'a'.repeat(64),bytes:123}]};
const manifest=(...productions)=>({schemaVersion:1,productions});
const approval=m=>({manifest:m,confirmed:true,expectedSha256:previewArchive({manifest:m}).sha256});
test('archive hash binding, idempotent retries, atomic conflicts and round-trip',()=>{
 const s=init(),m=manifest(production),a=approval(m);
 assert.equal(exportArchive(s).productionCount,0);
 assert.throws(()=>importArchive(s,{...a,confirmed:false}),/preview again/);
 assert.throws(()=>importArchive(s,{...a,manifest:manifest({...production,title:'Changed'})}),/preview again/);
 assert.equal(importArchive(s,a).inserted,1);
 assert.equal(importArchive(s,a).unchanged,1);
 assert.equal(s.events.length,1);
 const before=structuredClone(s);
 assert.throws(()=>importArchive(s,approval(manifest({...production,id:'new-v1'},{...production,title:'Changed'}))),/different metadata/);
 assert.deepEqual(s,before);
 const exported=exportArchive(s);assert.equal(exported.verification,'declared_metadata_only');
 assert.deepEqual(exported.manifest,m);
 const s2=init();assert.equal(importArchive(s2,approval(exported.manifest)).sha256,exported.sha256);
});
test('reject archive unsafe reference, unknown fields, malformed hash, duplicate ids and excessive metadata',()=>{
 const bad=[{...production,artifacts:[{name:'x',kind:'source',ref:'https://example.test/private'}]},{...production,artifacts:[{name:'x',kind:'source',ref:'../file'}]},{...production,apiKey:'abc'},{...production,artifacts:[{name:'x',kind:'video',sha256:'bad'}]},{...production,artifacts:[{name:'x',kind:'video',bytes:-1}]},{...production,artifacts:[{name:'x',kind:'video'},{name:'x',kind:'source'}]},{...production,language:'none'}];
 for(const v of bad)assert.throws(()=>previewArchive({manifest:manifest(v)}));
 assert.throws(()=>previewArchive({manifest:manifest(production,production)}),/Duplicate/);
 assert.throws(()=>previewArchive({manifest:manifest(...Array.from({length:70},(_,i)=>({...production,id:'v'+i,note:'x'.repeat(1000)})))}),/55 KB/);
});

test('strict archive rejects URLs, obvious credentials in recognized fields, and unknown nested fields',()=>{
 const secret='sample_'+'verylongsyntheticvalue';
 for(const v of [
  {...production,note:'api_key='+secret},
  {...production,title:'Bearer '+secret},
  {...production,note:'https://example.invalid/private'},
  {...production,title:'x\u202e'},
  {...production,artifacts:[{name:'secret',kind:'source',ref:'ak-'+'a'.repeat(20)}]},
  {...production,artifacts:[{name:'demo',kind:'other',token:secret}]},
  {...production,artifacts:[{name:'github_pat_'+'a'.repeat(24),kind:'other'}]},
 ]) assert.throws(()=>previewArchive({manifest:manifest(v)}));
 assert.throws(()=>previewArchive({manifest:manifest(production),credentials:{}}));
 assert.equal(previewArchive({manifest:manifest({...production,note:'A token is not included; local metadata only.'})}).productionCount,1);
});
