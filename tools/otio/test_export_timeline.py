import hashlib
from pathlib import Path
import tempfile
import unittest
import uuid
import opentimelineio as otio
from export_timeline import build_timeline,manifest_digest

class ExportTest(unittest.TestCase):
    def test_two_approved_references_roundtrip_and_tamper_denial(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);shots=[]
            for frames in (24,48):
                asset=str(uuid.uuid4());p=root/(asset+".mp4");data=b"fixture reference "+asset.encode();p.write_bytes(data)
                shots.append(dict(shotId=str(uuid.uuid4()),versionId=str(uuid.uuid4()),assetId=asset,sha256=hashlib.sha256(data).hexdigest(),
                    bytes=len(data),durationFrames=frames,sourceDurationMs=frames*1000//24,requiresPadding=False))
            m=dict(schemaVersion=1,kind="office-editorial-cut",fps=24,title="Fixture",durationFrames=72,shots=shots,dialogue=None)
            m["manifestSha256"]=manifest_digest(m)
            timeline=build_timeline(m,root)
            restored=otio.adapters.read_from_string(otio.adapters.write_to_string(timeline,adapter_name="otio_json"),adapter_name="otio_json")
            self.assertEqual(restored.duration().to_frames(24),72)
            self.assertEqual(len(list(restored.find_clips())),2)
            self.assertFalse(restored.metadata["office"]["finalMixRecreated"])
            shots[0]["requiresPadding"]=True
            with self.assertRaisesRegex(ValueError,"digest"):build_timeline(m,root)
            m["manifestSha256"]=manifest_digest(m)
            with self.assertRaisesRegex(ValueError,"padding"):build_timeline(m,root)
            shots[0]["requiresPadding"]=False
            m["manifestSha256"]=manifest_digest(m)
            (root/(shots[0]["assetId"]+".mp4")).write_bytes(b"tampered")
            with self.assertRaisesRegex(ValueError,"mismatch"):build_timeline(m,root)

if __name__=="__main__":
    unittest.main()
