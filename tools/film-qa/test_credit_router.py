import copy, unittest
from datetime import datetime, timezone, timedelta
from credit_router import decision

NOW=datetime(2027,1,1,tzinfo=timezone.utc)
def sample():
    return dict(attempt_state='new', rights_verified=True, source_hash_verified=True,
      source_approved=True,motion_approved=True,continuity_approved=True,defect='full_body_motion',
      previs_approved=True,action_plan_approved=True,native_model_rights_verified=True,
      budget=dict(hard_zero_cap=True,verified_free_allocation=True,rates_verified=True,
       no_other_jobs=True,no_persistent_storage=True,exact_one_attempt=True,narrow_auth_verified=True,
       github_budget_verified=True,checked_at_utc=NOW.isoformat(),included_remaining_usd='30',
       estimate_usd='0.62478',overhead_reserve_usd='0.22522'))

class Router(unittest.TestCase):
    def check(self,c,route):
        result=decision(c,NOW)
        self.assertEqual(result['route'],route)
        self.assertFalse(result['dispatch'])
        self.assertFalse(result['film_accepted'])
    def test_pilot(self): self.check(sample(),'PILOT_ELIGIBLE')
    def test_reuse(self):
        c=sample(); c['defect']='none'; self.check(c,'REUSE')
    def test_no_reuse_unapproved(self):
        c=sample(); c.update(defect='none',motion_approved=False); self.check(c,'REVIEW')
    def test_audio_only_no_gpu(self):
        c=sample(); c.update(defect='audio_only',budget=None); self.check(c,'CPU_REPAIR')
    def test_edit_unapproved_picture(self):
        c=sample(); c.update(defect='caption_only',motion_approved=False); self.check(c,'REVIEW')
    def test_unknown_defect(self):
        c=sample(); c['defect']='maybe'; self.check(c,'REVIEW')
    def test_rights(self):
        c=sample(); c['rights_verified']=False; self.check(c,'STOP')
    def test_hash(self):
        c=sample(); c['source_hash_verified']=False; self.check(c,'STOP')
    def test_previs(self):
        c=sample(); c['previs_approved']=False; self.check(c,'REVIEW')
    def test_local_approved(self):
        c=sample(); c['approved_local_alternative']=True; self.check(c,'CPU_ANIMATE')
    def test_existing_states(self):
        for state in ('reserved','submitted','submitting','unknown','rendered_pending_qa'):
            c=sample(); c['attempt_state']=state; self.check(c,'RECONCILE')
    def test_no_retry_after_reject(self):
        c=sample(); c['attempt_state']='rejected'; self.check(c,'REVIEW')
    def test_gate_each(self):
        for key in ('hard_zero_cap','verified_free_allocation','rates_verified','no_other_jobs','no_persistent_storage','exact_one_attempt','narrow_auth_verified','github_budget_verified'):
            c=sample(); c['budget'][key]=False; self.check(c,'STOP')
    def test_stale(self):
        c=sample(); c['budget']['checked_at_utc']=(NOW-timedelta(seconds=901)).isoformat(); self.check(c,'STOP')
    def test_future(self):
        c=sample(); c['budget']['checked_at_utc']=(NOW+timedelta(seconds=1)).isoformat(); self.check(c,'STOP')
    def test_capacity(self):
        c=sample(); c['budget']['included_remaining_usd']='0.85'; self.check(c,'STOP')
    def test_nonfinite(self):
        for v in ['NaN','Infinity','-1','0']:
            c=sample(); c['budget']['estimate_usd']=v; self.check(c,'STOP')
    def test_malformed(self):
        c=sample(); c['budget']['checked_at_utc']='invalid'; self.check(c,'STOP')
    def test_no_receipt(self):
        c=sample(); c.pop('budget'); self.check(c,'STOP')
    def test_no_false_bool(self):
        c=sample(); c['budget']['hard_zero_cap']='true'; self.check(c,'STOP')
if __name__=='__main__': unittest.main()
