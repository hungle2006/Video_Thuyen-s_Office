"""Offline credit-aware routing for a single shot; NOT an execution or acceptance engine."""
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import json, sys

def decision(case, now=None):
    now = now or datetime.now(timezone.utc)
    def outcome(route, reason):
        return {"route":route,"reason":reason,"dispatch":False,"film_accepted":False}
    if not isinstance(case, dict):
        return outcome("STOP","Invalid record")
    if case.get("attempt_state") in {"reserved","submitting","submitted","unknown","rendered_pending_qa"}:
        return outcome("RECONCILE","Inspect existing job/artifact; no duplicate generation")
    if case.get("attempt_state") not in {"new","none"}:
        return outcome("REVIEW","An earlier attempt is closed/rejected or state is unknown; review cause")
    if not all(case.get(k) is True for k in ("rights_verified","source_hash_verified")):
        return outcome("STOP","Rights/source identity must be verified")
    defect = case.get("defect")
    trusted = all(case.get(k) is True for k in ("source_approved","motion_approved","continuity_approved"))
    if defect == "none":
        return outcome("REUSE" if trusted else "REVIEW","Reuse only immutable approved material")
    if defect in {"audio_only","caption_only","timeline_only","encoding_only"}:
        if not trusted:
            return outcome("REVIEW","Picture approval required before editorial-only repair")
        return outcome("CPU_REPAIR","Preserve motion asset and verify final audio/video, timing and hashes")
    if defect not in {"full_body_motion","identity","geometry","required_shot_missing"}:
        return outcome("REVIEW","Unknown, mixed or unverified defect")
    if not all(case.get(k) is True for k in ("previs_approved","action_plan_approved","native_model_rights_verified")):
        return outcome("REVIEW","Approve shot-level pose/story/audio timing and model rights before credit use")
    if case.get("approved_local_alternative") is True:
        return outcome("CPU_ANIMATE","Use genuinely authored multi-pose approved local path; not a still rig")
    receipt = case.get("budget")
    if not isinstance(receipt,dict):
        return outcome("STOP","Fresh provider budget receipt needed")
    gates=("hard_zero_cap","verified_free_allocation","rates_verified","no_other_jobs","no_persistent_storage","exact_one_attempt","narrow_auth_verified","github_budget_verified")
    if not all(receipt.get(k) is True for k in gates):
        return outcome("STOP","One or more budget, auth or queue controls are not verified")
    try:
        ts=datetime.fromisoformat(receipt["checked_at_utc"].replace("Z","+00:00"))
        age=(now-ts).total_seconds()
        if not 0<=age<=900:
            return outcome("STOP","Receipt is stale or future-dated")
        funds=Decimal(str(receipt["included_remaining_usd"]))
        estimated=Decimal(str(receipt["estimate_usd"]))
        reserve=Decimal(str(receipt["overhead_reserve_usd"]))
        if not all(x.is_finite() for x in (funds,estimated,reserve)) or min(funds,estimated,reserve)<=0:
            return outcome("STOP","Nonpositive or nonfinite budget")
        if estimated+reserve>=funds:
            return outcome("STOP","Insufficient verified included balance including reserve")
    except (KeyError,TypeError,ValueError,InvalidOperation,AttributeError):
        return outcome("STOP","Malformed or incomplete budget receipt")
    return outcome("PILOT_ELIGIBLE","Operator may reserve and submit one native candidate after live recheck; independent visual QA still required")

if __name__=="__main__":
    print(json.dumps(decision(json.load(sys.stdin)),ensure_ascii=False))
