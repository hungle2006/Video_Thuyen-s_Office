import test from 'node:test';
import assert from 'node:assert/strict';
import {planReuseFirst} from '../src/v3/production-recipes/coverage.js';
import {renderKey} from '../src/v3/production-recipes/gates.js';
const hash='a'.repeat(64), motion='b'.repeat(64), out='c'.repeat(64);
const base={projectId:'fixture-p',episodeId:'fixture-e',shotId:'s1',revision:1,inputSha256:hash,motionInputSha256:motion,minimumFrames:100,requiredMotion:'character',visibleSpeech:true,gapReviewed:true,gapReason:'critical_visible_speech',providerCost:{poolId:'pool-a',credits:10,liveVerified:true,additionalUsdMicros:0}};
const pilot={reviewed:true,fullDecode:true,actualMovingShots:4,continuityReviewed:true,additionalUsdMicros:0};
const budget={poolId:'pool-a',liveVerified:true,availableCredits:30,maximumAdditionalUsdMicros:0,estimatedAdditionalUsdMicros:0};
const plan=(shots,over={})=>planReuseFirst({shots,ledger:[],pilot,budget,maximumNewShots:3,reserveCredits:10,...over});
const source={motionKey:motion,sha256:out,fullDecode:true,privateCopyReadback:true,privateCopySha256:out,frames:120,motionReview:'pass',motionType:'character',visibleSpeechTimingReviewed:true};
test('compatible visual reuse consumes zero even with an audio-only revision or budget unavailable',()=>{
 const r=plan([{...base,revision:2,inputSha256:'d'.repeat(64),source}],{budget:null,pilot:null});
 assert.equal(r.shots[0].action,'reuse_verified_motion');assert.equal(r.estimatedReservedCredits,0);
});
test('still imagery and incorrect lip timing cannot satisfy a character speaking shot',()=>{
 assert.equal(plan([{...base,source:{...source,motionType:'none'}}]).shots[0].action,'hold_source_review');
 assert.equal(plan([{...base,source:{...source,visibleSpeechTimingReviewed:false}}]).shots[0].action,'hold_source_review');
 const r=plan([{...base,localOption:{available:true,storyReviewed:true,motionType:'none'}}],{budget:null});
 assert.equal(r.shots[0].action,'hold_budget');
});
test('reconcile incomplete or completed existing registrations before any new candidate',()=>{
 for(const state of ['running','uncertain','queued']) assert.equal(plan([base],{ledger:[{key:renderKey(base),state}]}).shots[0].action,'reconcile_without_resubmitting');
 assert.equal(plan([base],{ledger:[{key:renderKey(base),state:'completed'}]}).shots[0].action,'recover_or_review');
 assert.equal(plan([base],{ledger:[{key:renderKey(base),state:'failed'}]}).shots[0].action,'hold_failed_review');
});
test('local object rig can satisfy object-only coverage, not a character acting requirement',()=>{
 const localOption={available:true,storyReviewed:true,motionType:'object',visibleSpeechTimingReviewed:false};
 assert.equal(plan([{...base,requiredMotion:'object',visibleSpeech:false,localOption}],{pilot:null,budget:null}).shots[0].action,'local_edit_or_rig');
 assert.equal(plan([{...base,localOption}],{pilot:null}).shots[0].action,'hold_pilot_review');
});
test('candidate requires pilot, actual gap and live same-pool zero-charge cost',()=>{
 for(const o of [{pilot:null},{pilot:{...pilot,continuityReviewed:false}}])assert.equal(plan([base],o).shots[0].action,'hold_pilot_review');
 assert.equal(plan([{...base,gapReviewed:false}]).shots[0].action,'hold_gap_evidence');
 for(const providerCost of [{...base.providerCost,poolId:'other'},{...base.providerCost,liveVerified:false},{...base.providerCost,additionalUsdMicros:1}])assert.equal(plan([{...base,providerCost}]).shots[0].action,'hold_budget');
 assert.equal(plan([base],{budget:{...budget,maximumAdditionalUsdMicros:1}}).shots[0].action,'hold_budget');
});
test('cumulative capped wave preserves reserve, never dispatches and rejects duplicate IDs',()=>{
 const s=[base,{...base,shotId:'s2'},{...base,shotId:'s3'}]; const r=plan(s);
 assert.deepEqual(r.shots.map(x=>x.action),['candidate_requires_authorized_submission','candidate_requires_authorized_submission','hold_budget']);
 assert.equal(r.estimatedReservedCredits,20);assert.equal(r.remainingUnreservedCredits,0);
 assert.equal(r.providerCallExecuted,false);assert.ok(r.shots.every(x=>!x.authorization&&!x.charged));
 assert.equal(plan(s,{maximumNewShots:1}).shots[1].action,'hold_wave_limit');
 assert.throws(()=>plan([base,base]));
});
