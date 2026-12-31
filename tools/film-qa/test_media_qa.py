"""Run: python -m unittest discover -s tools/film-qa -p 'test_*.py' -v"""
import json
import shutil
import subprocess
import tempfile
import unittest
from fractions import Fraction
from pathlib import Path

from media_qa import audit, check_cfr, events


class TimingTests(unittest.TestCase):
    def test_cfr_valid(self):
        frames = [{"best_effort_timestamp": i*512} for i in range(30)]
        r = check_cfr(frames, "1/12288", Fraction(24))
        self.assertTrue(r["ok"])
        self.assertEqual(r["span_plus_frame_s"], 1.25)

    def test_cfr_rejects_gap_and_duplicate(self):
        for pts in [[0, 512, 1536], [0, 512, 512]]:
            with self.subTest(pts=pts):
                self.assertFalse(check_cfr([{"best_effort_timestamp": p} for p in pts], "1/12288", Fraction(24))["ok"])

    def test_unfinished_silence(self):
        r = events("silence_start: 0.1\nsilence_end: 0.7\nsilence_start: 1.2", "silence_start", "silence_end", 2)
        self.assertEqual(len(r), 2)
        self.assertFalse(r[0]["closed_at_eof"])
        self.assertTrue(r[1]["closed_at_eof"])


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "requires FFmpeg tools")
class IntegrationTests(unittest.TestCase):
    def fixture(self, path, video="color=c=black:s=160x288:r=24:d=1", audio="anullsrc=r=48000:cl=mono"):
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", video,
                        "-f", "lavfi", "-i", audio, "-t", "1", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", str(path)], check=True)

    def test_flags_are_not_aesthetic_pass(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)/"black_silent.mp4"
            self.fixture(p)
            r = audit(p, width=160, height=288, expected_frames=24)
            self.assertEqual(r["mechanical_status"], "PASS", r)
            flags = {f["type"] for f in r["flags_for_review"]}
            self.assertIn("freeze", flags)
            self.assertIn("silence", flags)
            self.assertIn("black", flags)
            self.assertIn("all_silent_audio", flags)
            self.assertFalse(r["aesthetic_pass"])
            self.assertFalse(r["release_allowed"])
            self.assertEqual(audit(p, width=160, height=288, expected_frames=23)["mechanical_status"], "FAIL")

    def test_scene_flag(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)/"hardcut.mp4"
            subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                            "-f", "lavfi", "-i", "color=c=black:s=160x288:r=24:d=0.5",
                            "-f", "lavfi", "-i", "color=c=white:s=160x288:r=24:d=0.5",
                            "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0",
                            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "24", str(p)], check=True)
            r = audit(p, width=160, height=288, expected_frames=24, require_audio=False)
            self.assertEqual(r["mechanical_status"], "PASS", r)
            cuts = [f for f in r["flags_for_review"] if f["type"] == "scene_cut"]
            self.assertTrue(cuts, r)
            self.assertAlmostEqual(cuts[0]["time_s"], .5, places=3)
            self.assertFalse(r["release_allowed"])

    def test_peak_excess(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)/"headroom_fail.mp4"
            # Non-musical test signal: constant amplitude pulses, not a tune.
            self.fixture(p, video="testsrc2=s=160x288:r=24:d=1",
                         audio="aevalsrc=0.99*gte(mod(t\\,0.2)\\,0.1):s=48000")
            r = audit(p, width=160, height=288, expected_frames=24)
            self.assertFalse(r["checks"]["audio_0_diagnostics"]["ok"], r)
            self.assertEqual(r["mechanical_status"], "FAIL")



if __name__ == "__main__":
    unittest.main()
