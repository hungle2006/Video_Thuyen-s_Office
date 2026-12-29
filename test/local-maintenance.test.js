import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStateStore } from '../src/local/state-store.js';
import { createStorageQuota } from '../src/v3/storage-quota.js';
import { retryJob } from '../src/v3/core.js';
import { defs, validate } from '../src/v3/tool-catalog.js';
import { createGoogleImpersonationFetch } from '../src/cloud/firestore-keyless.js';

test('JSON state store serializes concurrent mutations, isolates failed drafts and persists', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'thuyen-state-'));
  try {
    const store = await createStateStore(dir);
    await Promise.all(Array.from({length: 30}, (_, i) => store.mutate(s => s.trends.push({id: i}))));
    await assert.rejects(store.mutate(s => { s.trends.push({id: -1}); throw new Error('fail'); }));
    assert.equal(store.getState().trends.length, 30);
    const committed = JSON.parse(await readFile(join(dir, 'state.json'), 'utf8'));
    assert.deepEqual(committed, store.getState());
    const restored = await createStateStore(dir);
    assert.deepEqual(restored.getState(), committed);
  } finally { await rm(dir, {recursive: true, force: true}); }
});

test('storage reservations enforce shared quota and close idempotently', () => {
  const state = { assets: [{bytes: 100}] };
  const {reserve,quota} = createStorageQuota({view: () => state, maxStorage: 1000});
  const a=reserve({headers:{'content-length':'400'}},500);
  const b=reserve({headers:{'content-length':'400'}},500);
  assert.throws(()=>reserve({headers:{'content-length':'1'}},500),/quota/);
  assert.throws(()=>quota(state,101),/quota/);
  quota(state,400,a.limit);
  a.close();a.close();
  quota(state,500);
  b.close();
  assert.throws(()=>reserve({headers:{'content-length':'0'}},500),/size/);
});

test('dead job retry is owner-confirmed, bounded and bound to current version', () => {
  const job={id:'job',episodeId:'episode',type:'inspect',status:'dead',attempts:3,assetId:'asset'};
  const state={jobs:[job],episodes:[{id:'episode',phase:'production',shots:[{versions:[{assetId:'asset'}]}]}],events:[]};
  assert.throws(()=>retryJob(state,{jobId:'job'}),/confirmation/);
  retryJob(state,{jobId:'job',confirmed:true});
  assert.equal(job.status,'queued');assert.equal(job.attempts,0);
  assert.throws(()=>retryJob(state,{jobId:'job',confirmed:true}),/dead/);
  job.status='dead';state.episodes[0].shots[0].versions.push({assetId:'new'});
  assert.throws(()=>retryJob(state,{jobId:'job',confirmed:true}),/stale/);
  state.episodes[0].shots[0].versions.pop();job.manualRetries=3;
  assert.throws(()=>retryJob(state,{jobId:'job',confirmed:true}),/limit/);
});

test('catalog preserves original 23 tools plus factory workspace and nested validation', () => {
  assert.equal(Object.keys(defs).length,24);assert.deepEqual(Object.keys(defs).filter(x=>x!=='factory_workspace').sort(),['create_episode','list_episodes','get_episode','save_memory','list_projects','get_project_context','get_character_profile','save_character_profile','export_production_package','validate_production_package','list_assets','get_asset','inspect_video','extract_keyframes','compare_video_versions','get_job_status','get_worker_health','get_keyframe','save_quality_review','create_revision_package','get_production_cost','assemble_video','list_events'].sort());
  assert.throws(()=>validate({episodeId:'e',shotId:'s',versionId:'v',unexpected:1},defs.inspect_video[2]),/Unknown/);
  assert.throws(()=>validate({episodeId:'e',kind:'world',note:null},defs.save_memory[2]),/Invalid/);
});

test('keyless transport rejects nonproject and path-prefix confusion before calling gcloud', async () => {
  const transport=createGoogleImpersonationFetch({projectId:'thuyen-staging',serviceAccount:'worker@thuyen-staging.iam.gserviceaccount.com'});
  await assert.rejects(transport('https://firestore.googleapis.com/v1/projects/thuyen-staging/databases/(default)/documents-other'),/target_denied/);
  await assert.rejects(transport('https://firestore.googleapis.com/v1/projects/other-project/databases/(default)/documents'),/target_denied/);
  assert.throws(()=>createGoogleImpersonationFetch({projectId:'bad project',serviceAccount:'worker@thuyen-staging.iam.gserviceaccount.com'}),/identity_required/);
});
