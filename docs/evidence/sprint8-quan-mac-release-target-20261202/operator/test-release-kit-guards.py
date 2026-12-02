"""Synthetic negative integrity controls; never call Docker or recover a DB."""
from pathlib import Path
import hashlib,importlib.util,json,os,sys,tempfile,unittest
from unittest.mock import patch
sys.dont_write_bytecode=True
source=Path(__file__).parent/'release-recovery-source/recover.py'
spec=importlib.util.spec_from_file_location('release_recover',source);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class Guards(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory(dir=str(Path(tempfile.gettempdir()).resolve()));self.addCleanup(self.temp.cleanup)
  self.parent=Path(self.temp.name).resolve();self.parent.chmod(0o700);self.kit=self.parent/'kit';self.kit.mkdir(mode=0o700)
  self.file=self.kit/'frozen-catalog-data.json';self.file.write_text('{}');self.file.chmod(0o600)
  self.value={'kind':'QUAN_SOURCE_FREE_RELEASE_RECOVERY_KIT_V2','scope':'FROZEN_RELEASE_DATASET_VERIFICATION_NOT_ACCEPTANCE',
   'applicationSha':'7a0547a80015e29e88ba60edba7c86dd97e0cf7c','releaseManifestSha256':'97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965',
   'media':{'sha256':'198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245','url':'http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4'},
   'database':'edutrack_s7_local_test','images':{n:'sha256:'+'a'*64 for n in ('database','backend','frontend')},
   'files':{'frozen-catalog-data.json':{'sha256':hashlib.sha256(b'{}').hexdigest(),'bytes':2}}}
  self.anchor=self.bind()
 def bind(self):
  p=self.kit/'manifest.json';p.write_text(json.dumps(self.value));p.chmod(0o600);return hashlib.sha256(p.read_bytes()).hexdigest()
 def test_wrong_anchor_refused(self):
  with self.assertRaisesRegex(ValueError,'TRUST_ANCHOR'):module.verify_kit(self.kit,'0'*64)
 def test_tampered_baseline_refused(self):
  self.file.write_text('[]')
  with self.assertRaisesRegex(ValueError,'INTEGRITY'):module.verify_kit(self.kit,self.anchor)
 def test_extra_file_refused(self):
  (self.kit/'extra').write_text('x')
  with self.assertRaisesRegex(ValueError,'FILE_SET'):module.verify_kit(self.kit,self.anchor)
 def test_symlink_refused(self):
  self.file.unlink();self.file.symlink_to(self.parent/'outside')
  with self.assertRaisesRegex(ValueError,'SYMLINK'):module.verify_kit(self.kit,self.anchor)
 def test_public_private_file_mode_refused(self):
  self.file.chmod(0o644)
  with self.assertRaisesRegex(ValueError,'OWNER_ONLY'):module.verify_kit(self.kit,self.anchor)
 def test_release_or_media_relabel_refused(self):
  self.value['applicationSha']='b'*40;anchor=self.bind()
  with self.assertRaisesRegex(ValueError,'EXACT_RELEASE'):module.verify_kit(self.kit,anchor)
 def test_existing_output_refused_before_docker(self):
  output=self.parent/'exists';output.mkdir(mode=0o700)
  with patch.object(module.subprocess,'run') as call,self.assertRaisesRegex(ValueError,'NEW_PRIVATE_OUTPUT'):
   module.recover(self.kit,self.anchor,output)
  call.assert_not_called()
if __name__=='__main__':unittest.main(verbosity=2)
