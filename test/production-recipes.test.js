import test from 'node:test';
import assert from 'node:assert/strict';
import { renderKey, routeRender, checkShotEvidence, checkMasterEvidence, compareDialoguePcm } from '../src/v3/production-recipes/gates.js';

const sha = 'a'.repeat(64);
const different = 'b'.repeat(64);
const plan = Object.freeze({
  projectId:'fixture-project', episodeId:'fixture-episode', shotId:'shot-2',
  revision:1, inputSha256:sha, minimumFrames:192
});
const key = renderKey(plan);
const budget = Object.freeze({liveVerified:true,maximumAdditionalUsdMicros:0,
  estimatedAdditionalUsdMicros:0,availableCredits:100,requiredCredits:24});
const registration = Object.freeze({key,jobId:'fixture-job'});
const receipt = Object.freeze({key,jobId:'fixture-job',state:'completed',
  additionalUsdMicros:0,sha256:sha,bytes:1200,frames:192});
const observation = Object.freeze({sha256:sha,bytes:1200,frames:192,fullDecode:true,
  privateCopyReadback:true,privateCopySha256:sha,privateCopyBytes:1200});

test('render keys bind exact identity, revision and input digest', () => {
  assert.equal(key,renderKey({...plan}));
  for (const changed of [{episodeId:'other'},{shotId:'shot-3'},{revision:2},{inputSha256:different}])
    assert.notEqual(key,renderKey({...plan,...changed}));
  assert.throws(()=>renderKey({...plan,inputSha256:'invalid'}));
});
test('a live free-only budget is mandatory for a new registration', () => {
  assert.equal(routeRender(plan,[],budget),'register_once_before_submit');
  for (const bad of [{liveVerified:false},{availableCredits:23},
    {maximumAdditionalUsdMicros:1},{estimatedAdditionalUsdMicros:1},{requiredCredits:-1}])
    assert.equal(routeRender(plan,[],{...budget,...bad}),'blocked_budget');
  assert.equal(routeRender(plan,[],null),'blocked_budget');
});
test('already submitted or completed shots never request another registration', () => {
  for (const state of ['queued','running','uncertain'])
    assert.equal(routeRender(plan,[{key,state}],budget),'reconcile_without_resubmitting');
  assert.equal(routeRender(plan,[{key,state:'completed'}],budget),'recover_or_review');
  assert.equal(routeRender(plan,[{key,state:'failed'}],budget),'review_before_retry');
  assert.throws(()=>routeRender(plan,[{key,state:'completed'},{key,state:'running'}],budget));
  assert.throws(()=>routeRender(plan,[{key,state:'unknown'}],budget));
});
test('stale, paid, or mismatched render receipt fails closed', () => {
  for (const bad of [{key:different},{jobId:'other'},{state:'running'},
    {additionalUsdMicros:1},{bytes:0},{frames:0},{sha256:'invalid'}])
    assert.throws(()=>checkShotEvidence(plan,registration,{...receipt,...bad},observation));
  assert.throws(()=>checkShotEvidence(plan,{...registration,key:different},receipt,observation));
});
test('actual bytes, frame coverage and durable private readback are necessary', () => {
  for (const bad of [{sha256:different},{bytes:1199},{frames:193},{fullDecode:false},
    {privateCopyReadback:false},{privateCopySha256:different},{privateCopyBytes:1199}])
    assert.throws(()=>checkShotEvidence(plan,registration,receipt,{...observation,...bad}));
  assert.throws(()=>checkShotEvidence({...plan,minimumFrames:193},registration,receipt,observation));
  const result=checkShotEvidence(plan,registration,receipt,observation);
  assert.equal(result.status,'technical_evidence_consistent');
  assert.equal(result.ownerApproved,false);
  assert.equal(result.humanReviewRequired,true);
  assert.equal(result.publicationAuthorized,false);
});
const timeline={storyFrames:240,coverFrames:12,fps:24};
const master={sha256:sha,bytes:10000,frames:252,fullDecode:true,
  width:720,height:1280,fps:24,audioDurationMs:10500,peakDbFS:-2};
test('master includes optional cover after the approved story frame count', () => {
  const r=checkMasterEvidence(timeline,master);
  assert.equal(r.frames,252);
  assert.equal(r.lipSyncVerified,false);
  assert.equal(r.humanReviewRequired,true);
  assert.equal(r.ownerApproved,false);
  assert.equal(r.publicationAuthorized,false);
  assert.equal(checkMasterEvidence({...timeline,coverFrames:0},{...master,frames:240,audioDurationMs:10000}).frames,240);
});
test('master rejects missing frames, geometry, decode, audio mismatch and clipped levels', () => {
  for (const bad of [{frames:251},{fullDecode:false},{fps:25},{width:1280},
    {audioDurationMs:10449},{peakDbFS:0},{peakDbFS:1},{peakDbFS:NaN},
    {peakDbFS:undefined},{sha256:'invalid'}])
    assert.throws(()=>checkMasterEvidence(timeline,{...master,...bad}));
  assert.throws(()=>checkMasterEvidence({...timeline,coverFrames:-1},master));
});

test('full dialogue waveform comparison tracks known delay without claiming lip-sync', () => {
  // Deterministic aperiodic, non-musical synthetic signal.
  let state = 12345;
  const sample = Float32Array.from({length:1000}, () => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  });
  const window = new Float32Array(1320);
  window.set(sample,180);
  const result=compareDialoguePcm(sample,window,{startSample:160});
  assert.equal(result.approximateLagMs,5);
  assert.equal(result.comparedSamples,sample.length);
  assert.ok(result.correlation>0.999);
  assert.equal(result.matched,true);
  assert.equal(result.lipSyncVerified,false);
  assert.throws(()=>compareDialoguePcm(sample,window.subarray(0,900),{startSample:160}));
  assert.throws(()=>compareDialoguePcm(new Float32Array(1000),window));
  assert.equal(compareDialoguePcm(sample,Float32Array.from(window,x=>-x),{startSample:160}).matched,false);
});
