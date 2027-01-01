import { renderKey, routeRender } from './gates.js';

// Pure reuse-first advisory gate. A caller obtains visual reviews and budgets
// independently; this helper neither verifies media nor submits jobs.
const SHA = /^[0-9a-f]{64}$/;
const id = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const money = v => Number.isSafeInteger(v) && v >= 0;
const check = (condition, message) => { if (!condition) throw new Error(message); };
const modes = new Set(['character', 'object', 'none']);
const reasons = new Set(['uncovered_action','critical_visible_speech','unrepairable_continuity']);
function verified(s, key) {
  const e=s?.source;
  return e?.motionKey===key && SHA.test(e.sha256||'') && e.fullDecode===true &&
    e.privateCopyReadback===true && e.privateCopySha256===e.sha256 &&
    Number.isSafeInteger(e.frames) && e.frames>=s.minimumFrames &&
    e.motionReview==='pass' && (s.visibleSpeech!==true||e.visibleSpeechTimingReviewed===true) &&
    (s.requiredMotion==='none'||e.motionType===s.requiredMotion);
}
export function planReuseFirst({shots,ledger,budget,pilot,maximumNewShots=1,reserveCredits=0}) {
  check(Array.isArray(shots)&&shots.length>0&&shots.length<=128,'Invalid coverage shots');
  check(Array.isArray(ledger)&&ledger.length<=10000,'Invalid ledger');
  check(money(maximumNewShots)&&maximumNewShots<=128&&money(reserveCredits),'Invalid wave or reserve');
  const accepted=pilot?.reviewed===true&&pilot?.fullDecode===true&&
    pilot?.actualMovingShots>=1&&pilot?.continuityReviewed===true&&pilot?.additionalUsdMicros===0;
  const live=budget?.liveVerified===true&&id(budget.poolId)&&money(budget.availableCredits)&&
    budget.maximumAdditionalUsdMicros===0&&budget.estimatedAdditionalUsdMicros===0;
  let available=live?Math.max(0,budget.availableCredits-reserveCredits):0;
  let reserved=0, count=0;const seen=new Set();
  const result=shots.map(s=>{
    const key=renderKey(s);
    check(!seen.has(s.shotId)&&!seen.has(key),'Duplicate shot or key');
    seen.add(s.shotId);seen.add(key);
    check(SHA.test(s.motionInputSha256||'')&&modes.has(s.requiredMotion)&&
      Number.isSafeInteger(s.minimumFrames)&&s.minimumFrames>0,'Invalid motion contract');
    const motionKey=s.motionInputSha256;
    const row=action=>({shotId:s.shotId,key,action,charged:false,authorization:false});
    // Exact compatible visual motion can survive an audio-only revision;
    // require independent review of both motion and any visible speaking.
    if(verified(s,motionKey)) return row('reuse_verified_motion');
    const prior=ledger.filter(l=>l?.key===key);
    check(prior.length<=1,'Conflicting registrations');
    if(prior.length) {
      const action=routeRender(s,ledger,null);
      return row(action==='recover_or_review'?'recover_or_review':action==='review_before_retry'?'hold_failed_review':'reconcile_without_resubmitting');
    }
    // An existing but unreviewed/failed asset must be reviewed first.
    if(s.source?.sha256) return row('hold_source_review');
    if(s.localOption?.available===true) {
      const o=s.localOption;
      // A local still or simulated camera pan does not meet required character/object motion.
      if(o.storyReviewed===true&&o.motionType===s.requiredMotion&&
        (s.visibleSpeech!==true||o.visibleSpeechTimingReviewed===true))
        return row('local_edit_or_rig');
    }
    if(!accepted) return row('hold_pilot_review');
    if(!reasons.has(s.gapReason)||s.gapReviewed!==true) return row('hold_gap_evidence');
    const cost=s.providerCost;
    if(!live||cost?.poolId!==budget.poolId||cost.liveVerified!==true||!money(cost.credits)||
      cost.additionalUsdMicros!==0||cost.credits>available) return row('hold_budget');
    if(count>=maximumNewShots) return row('hold_wave_limit');
    // Use the existing per-shot sealed-input and credit gate; budget is cumulative.
    const r=routeRender(s,ledger,{liveVerified:true,maximumAdditionalUsdMicros:0,
      estimatedAdditionalUsdMicros:0,availableCredits:available,requiredCredits:cost.credits});
    if(r!=='register_once_before_submit') return row(r);
    available-=cost.credits;reserved+=cost.credits;count++;
    return {...row('candidate_requires_authorized_submission'),estimatedCredits:cost.credits};
  });
  return {shots:result,estimatedReservedCredits:reserved,reserveCredits,
    remainingUnreservedCredits:available,pilotReviewed:accepted,providerCallExecuted:false};
}
