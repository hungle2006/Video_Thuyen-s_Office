import unittest
from validate_board import validate
def board():
 return {'fps':24,'paid_cap_usd':0,'total_frames':72,'shots':[{'id':'a','start_frame':0,'end_frame':48,'route':'model-motion','visible_speech':True,'requires_body_action':True,'speech_ms':1600},{'id':'b','start_frame':48,'end_frame':72,'route':'local-prop','requires_body_action':False,'speech_ms':500}]}
class Test(unittest.TestCase):
 def test_valid(self):self.assertEqual(validate(board())['remaining_motion_or_hold'],['a'])
 def test_body(self):
  a=board();a['shots'][0]['route']='local-prop';self.assertRaises(ValueError,validate,a)
 def test_gap(self):
  a=board();a['shots'][1]['start_frame']=49;self.assertRaises(ValueError,validate,a)
 def test_audio(self):
  a=board();a['shots'][0]['speech_ms']=2100;self.assertRaises(ValueError,validate,a)
 def test_paid(self):
  a=board();a['paid_cap_usd']=1;self.assertRaises(ValueError,validate,a)
 def test_reuse(self):
  a=board();a['shots'][0]['route']='reuse';self.assertRaises(ValueError,validate,a)
if __name__=='__main__':unittest.main()
