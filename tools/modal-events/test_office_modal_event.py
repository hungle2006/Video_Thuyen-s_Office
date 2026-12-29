import unittest
from office_modal_event import API,ACTOR,REPO,marker,publish,SignalError,supervise
JOB="1"*32
def mock(comments=None,closed=False,wrong=False):
    history=[]
    def request(method,url,token,payload=None):
        history.append((method,url,payload))
        if "/pulls/" in url:
            return 200,{"state":"closed" if closed else "open","base":{"repo":{"full_name":REPO}}}
        if method=="GET":
            return 200,comments or []
        return 201,{"id":22,"body":payload["body"],"user":{"login":"other" if wrong else ACTOR}}
    return request,history
class EventTest(unittest.TestCase):
    def test_marker_only(self):
        self.assertEqual(marker(JOB,"PASS"),"OFFICE_MODAL_DONE v1 "+"1"*32+" PASS")
        for bad in ["a","\nprivate",JOB+"\nextra"]:
            with self.assertRaises(ValueError):marker(bad,"PASS")
        with self.assertRaises(ValueError):marker(JOB,"RUNNING")
    def test_post_exact(self):
        f,h=mock()
        self.assertEqual(publish(JOB,"PASS",pr=15,token="fixture",transport=f),{"commentId":22,"duplicate":False})
        self.assertEqual(h[-1],("POST",API+"/issues/15/comments",{"body":marker(JOB,"PASS")}))
    def test_idempotent_and_conflict(self):
        comments=[{"id":1,"body":marker(JOB,"PASS"),"user":{"login":ACTOR}}]
        f,h=mock(comments)
        self.assertTrue(publish(JOB,"PASS",pr=15,token="fixture",transport=f)["duplicate"])
        self.assertFalse(any(x[0]=="POST" for x in h))
        with self.assertRaises(SignalError):publish(JOB,"FAIL",pr=15,token="fixture",transport=f)
    def test_external_comment_ignored(self):
        f,h=mock([{"id":1,"body":marker(JOB,"PASS"),"user":{"login":"someone"}}])
        self.assertFalse(publish(JOB,"PASS",pr=15,token="fixture",transport=f)["duplicate"])
    def test_closed_and_wrong_actor(self):
        for f,h in [mock(closed=True),mock(wrong=True)]:
            with self.assertRaises(SignalError):publish(JOB,"FAIL",pr=15,token="fixture",transport=f)
    def test_supervisor_success_failure(self):
        events=[]
        emit=lambda j,s:events.append((j,s))
        self.assertEqual(supervise(JOB,lambda:{"verified":True},emit),{"verified":True})
        with self.assertRaises(SignalError):supervise(JOB,lambda:{"verified":False},emit)
        self.assertEqual(events,[(JOB,"PASS"),(JOB,"FAIL")])
    def test_original_failure_preserved_when_signal_fails(self):
        def render():raise ValueError("fixture failure")
        def signal(j,s):raise SignalError("network")
        with self.assertRaisesRegex(ValueError,"fixture failure"):supervise(JOB,render,signal)
    def test_signal_failure_not_relabelled(self):
        events=[]
        def emit(j,s):
            events.append(s)
            raise SignalError("network")
        with self.assertRaises(SignalError):supervise(JOB,lambda:{"verified":True},emit)
        self.assertEqual(events,["PASS"])
if __name__=="__main__":unittest.main()
