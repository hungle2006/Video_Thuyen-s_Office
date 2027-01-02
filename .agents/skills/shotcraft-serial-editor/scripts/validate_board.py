"""Deterministic local frame and route validation; no external access."""
import json,sys
from pathlib import Path
import re
HASH=re.compile(r'^[0-9a-f]{64}$')
def validate(board):
    fps=board.get('fps')
    if fps not in (24,25,30):raise ValueError('unsupported fps')
    if board.get('paid_cap_usd')!=0:raise ValueError('paid cap must be zero')
    pos=0;ids=set();needs=[]
    for s in board.get('shots',[]):
        ident=s.get('id');start=s.get('start_frame');end=s.get('end_frame')
        if not ident or ident in ids or type(start)!=int or type(end)!=int or start!=pos or end<=start:raise ValueError(f'invalid timeline: {ident}')
        ids.add(ident);pos=end;route=s.get('route')
        if route not in ('reuse','local-prop','model-motion','hold'):raise ValueError(f'invalid route: {ident}')
        if s.get('visible_speech') and route=='local-prop':raise ValueError(f'local prop cannot replace visible speaker: {ident}')
        if s.get('requires_body_action') and route=='local-prop':raise ValueError(f'local prop cannot replace body acting: {ident}')
        if route=='reuse' and (not s.get('compatibility_verified') or not HASH.fullmatch(s.get('source_sha256',''))):raise ValueError(f'reuse needs verified source: {ident}')
        if s.get('speech_ms',0)*fps>(end-start)*1000:raise ValueError(f'speech does not fit: {ident}')
        if route in ('model-motion','hold'):needs.append(ident)
    if not ids or pos!=board.get('total_frames'):raise ValueError('frame total mismatch')
    return {'status':'ADVISORY_ONLY','shots':len(ids),'total_frames':pos,'remaining_motion_or_hold':needs,'dispatch':False}
if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('Usage: validate_board.py PRIVATE_BOARD.json')
    print(json.dumps(validate(json.loads(Path(sys.argv[1]).read_text())),indent=2))
