"""Minimal completion receipt for Thuyen's Office. No artwork or logs leave Modal.
The public marker is a wake signal, not an authorization or proof of completion.
"""
from __future__ import annotations
import json
import os
import re
import urllib.error
import urllib.request

REPO = "hungle2006/Video_Thuyen-s_Office"
API = f"https://api.github.com/repos/{REPO}"
FORMAT = re.compile(r"OFFICE_MODAL_DONE v1 ([0-9a-f]{32}) (PASS|FAIL)\Z")
ACTOR = "hungle2006"
MAX_PAGES = 5
MAX_RESPONSE = 2 * 1024 * 1024

class SignalError(RuntimeError):
    pass

def marker(job_id: str, status: str) -> str:
    value = f"OFFICE_MODAL_DONE v1 {job_id} {status}"
    if not FORMAT.fullmatch(value):
        raise ValueError("Invalid opaque job ID or terminal status")
    return value

def request(method: str, url: str, token: str, payload=None):
    if not url.startswith(API + "/"):
        raise ValueError("Only the fixed project API is permitted")
    headers={"Accept":"application/vnd.github+json",
             "Authorization":"Bearer "+token,
             "X-GitHub-Api-Version":"2022-11-28",
             "User-Agent":"thuyen-office-modal-event-v1"}
    data=None
    if payload is not None:
        data=json.dumps(payload,separators=(",",":")).encode()
        headers["Content-Type"]="application/json"
    req=urllib.request.Request(url,data=data,headers=headers,method=method)
    try:
        # Standard HTTPS validation. Refuse redirects and never log credentials.
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self,*args,**kwargs):
                return None
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=15) as res:
            raw=res.read(MAX_RESPONSE+1)
            if len(raw)>MAX_RESPONSE:
                raise SignalError("Oversized GitHub response")
            return res.status,json.loads(raw)
    except urllib.error.HTTPError as e:
        raise SignalError(f"GitHub HTTP {e.code}") from None
    except (urllib.error.URLError,TimeoutError,ValueError) as e:
        raise SignalError(f"GitHub request failed: {type(e).__name__}") from None

def publish(job_id: str, status: str, *, pr: int, token: str, transport=request):
    value=marker(job_id,status)
    if type(pr) is not int or not 1<=pr<=1000000 or not token:
        raise ValueError("Signal PR and restricted token required")
    # Check the dedicated PR is open and belongs to the fixed repo.
    code,meta=transport("GET",f"{API}/pulls/{pr}",token)
    if code!=200 or meta.get("state")!="open" or meta.get("base",{}).get("repo",{}).get("full_name","").lower()!=REPO.lower():
        raise SignalError("Invalid or closed event PR")
    path=f"{API}/issues/{pr}/comments"
    # Bounded search, exact author and job identity; no commands from comments.
    for page in range(1,MAX_PAGES+1):
        code,comments=transport("GET",f"{path}?per_page=100&page={page}",token)
        if code!=200 or not isinstance(comments,list):
            raise SignalError("Comment check failed")
        for c in comments:
            if c.get("user",{}).get("login")==ACTOR:
                match=FORMAT.fullmatch(c.get("body",""))
                if match and match[1]==job_id:
                    if match[2]!=status:
                        raise SignalError("Conflicting terminal receipt")
                    return {"commentId":c.get("id"),"duplicate":True}
        if len(comments)<100:
            break
    else:
        raise SignalError("Signal PR reached comment scan limit")
    # Exactly one POST; uncertain writes must be reconciled before retries.
    code,c=transport("POST",path,token,{"body":value})
    if code!=201 or c.get("body")!=value or c.get("user",{}).get("login")!=ACTOR or not isinstance(c.get("id"),int):
        raise SignalError("Signal receipt unverified")
    return {"commentId":c["id"],"duplicate":False}

def emit(job_id: str,status: str):
    return publish(job_id,status,pr=int(os.environ["OFFICE_EVENT_PR"]),
                   token=os.environ["OFFICE_EVENT_GITHUB_TOKEN"])

def supervise(job_id, render_and_persist, signal=emit):
    """A CPU supervisor calls the renderer, verifies/persists private results,
    then emits a wake marker. Signal failures are distinct from render failures.
    The renderer and secret must use separate Modal functions.
    """
    marker(job_id,"PASS")
    try:
        receipt=render_and_persist()
        if not isinstance(receipt,dict) or receipt.get("verified") is not True:
            raise SignalError("Private result receipt is not verified")
    except Exception as original:
        try:
            signal(job_id,"FAIL")
        except Exception:
            original.add_note("Completion signal failed; verify through private job state")
        raise
    signal(job_id,"PASS")
    return receipt
