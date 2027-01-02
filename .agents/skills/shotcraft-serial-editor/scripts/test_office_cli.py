import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from office_cli import board_status, check_media, command, digest, run_status

BOARD = {"fps":24,"paid_cap_usd":0,"total_frames":24,
         "shots":[{"id":"S01","route":"model-motion","start_frame":0,"end_frame":24}]}

class CliTests(unittest.TestCase):
    def test_missing(self):
        r=board_status(BOARD,{}, ".",720,1280,True)
        self.assertEqual(r["remaining"],["S01"])
        self.assertFalse(r["film_accepted"])
    def test_reported_running_not_verified(self):
        r=board_status(BOARD,{"S01":{"state":"running"}},".",720,1280)
        self.assertEqual(r["shots"][0]["state"],"REPORTED_RUNNING")
        self.assertFalse(r["shots"][0]["provider_verified"])
    def test_unknown_shot(self):
        with self.assertRaises(ValueError):
            board_status(BOARD,{"S09":{}},".",720,1280)
    def test_external_path(self):
        with tempfile.TemporaryDirectory() as d:
            r=board_status(BOARD,{"S01":{"state":"rendered","file":"../outside.mp4","sha256":"a"*64}},d,720,1280,True)
            self.assertEqual(r["shots"][0]["state"],"QC_FAILED")
    def test_real_video_decode(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"test.mp4"
            command(["ffmpeg","-v","error","-f","lavfi","-i","testsrc2=size=64x96:rate=24","-t","1","-c:v","mpeg4","-y",str(p)])
            receipt={"S01":{"state":"rendered","file":p.name,"sha256":digest(p)}}
            r=board_status(BOARD,receipt,d,64,96,True)
            self.assertEqual(r["technical_pass"],1)
            self.assertFalse(r["film_accepted"])
            receipt["S01"]["sha256"]="0"*64
            self.assertEqual(board_status(BOARD,receipt,d,64,96,True)["technical_pass"],0)
    def test_freeze_flag(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"frozen.mp4"
            command(["ffmpeg","-v","error","-f","lavfi","-i","color=black:size=64x96:rate=24","-t","1","-c:v","mpeg4","-y",str(p)])
            self.assertGreater(check_media(p,digest(p),24,24,64,96)["freeze_or_black_flags"],0)
    @patch("office_cli.command")
    def test_github_identity(self, mock):
        mock.return_value.stdout=json.dumps({"id":123,"head_sha":"a"*40,"run_attempt":1,
          "repository":{"full_name":"o/r"},"status":"completed","conclusion":"success"})
        self.assertEqual(run_status("o/r","123","a"*40,1)["conclusion"],"success")
        with self.assertRaises(ValueError):
            run_status("o/r","123","b"*40,1)

if __name__=="__main__":
    unittest.main()
