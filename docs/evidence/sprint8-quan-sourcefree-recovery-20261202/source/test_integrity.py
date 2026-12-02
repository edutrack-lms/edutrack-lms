import unittest,tempfile,os,json,hashlib,importlib.util
from pathlib import Path
spec=importlib.util.spec_from_file_location('recovery',str(Path(__file__).with_name('recover.py')));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class IntegrityControls(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory(dir='/private/tmp',prefix='quan-recovery-control-');self.root=Path(self.temp.name);os.chmod(self.root,0o700)
  self.kit=self.root/'kit';self.kit.mkdir(mode=0o700);self.payload=self.kit/'payload';self.payload.write_bytes(b'frozen bytes');os.chmod(self.payload,0o600)
  self.manifest={'kind':'QUAN_SOURCE_FREE_RECOVERY_KIT_V1','scope':'FROZEN_CANDIDATE_VERIFICATION_NOT_RELEASE_ACCEPTANCE','database':'edutrack_s7_local_test','images':dict.fromkeys(['database','backend','frontend'],'sha256:'+'a'*64),'files':{'payload':{'bytes':12,'sha256':m.sha(self.payload)}}}
  self.path=self.kit/'manifest.json';self.path.write_text(json.dumps(self.manifest));os.chmod(self.path,0o600);self.anchor=m.sha(self.path)
 def tearDown(self):self.temp.cleanup()
 def test_valid_private_kit(self):self.assertEqual(m.verify_kit(self.kit,self.anchor)['kind'],self.manifest['kind'])
 def test_wrong_external_anchor(self):
  with self.assertRaisesRegex(ValueError,'TRUST_ANCHOR'):m.verify_kit(self.kit,'0'*64)
 def test_tampered_payload(self):
  self.payload.write_bytes(b'changed data')
  with self.assertRaisesRegex(ValueError,'INTEGRITY'):m.verify_kit(self.kit,self.anchor)
 def test_unlisted_file(self):
  (self.kit/'extra').touch(mode=0o600)
  with self.assertRaisesRegex(ValueError,'FILE_SET'):m.verify_kit(self.kit,self.anchor)
 def test_direct_symlink(self):
  target=self.root/'external';target.write_bytes(self.payload.read_bytes());os.chmod(target,0o600);self.payload.unlink();self.payload.symlink_to(target)
  with self.assertRaisesRegex(ValueError,'SYMLINK'):m.verify_kit(self.kit,self.anchor)
 def test_symlink_directory(self):
  (self.kit/'link').symlink_to(self.root,target_is_directory=True)
  with self.assertRaisesRegex(ValueError,'SYMLINK'):m.verify_kit(self.kit,self.anchor)
 def test_symlink_kit_root(self):
  link=self.root/'linked-kit';link.symlink_to(self.kit,target_is_directory=True)
  with self.assertRaisesRegex(ValueError,'CANONICAL'):m.verify_kit(link,self.anchor)
 def test_relative_kit(self):
  with self.assertRaisesRegex(ValueError,'ABSOLUTE'):m.verify_kit(Path('relative-kit'),self.anchor)
 def test_insecure_payload_mode(self):
  os.chmod(self.payload,0o644)
  with self.assertRaisesRegex(ValueError,'OWNER_ONLY'):m.verify_kit(self.kit,self.anchor)
 def test_existing_output_before_any_docker(self):
  dest=self.root/'exists';dest.mkdir(mode=0o700)
  with self.assertRaisesRegex(ValueError,'NEW_PRIVATE_OUTPUT'):m.recover(self.kit,self.anchor,dest)
class DatabaseAclControls(unittest.TestCase):
 def setUp(self):self.sql='ALTER DATABASE edutrack_s7_local_test OWNER TO postgres;\nGRANT CONNECT ON DATABASE edutrack_s7_local_test TO edutrack_local_runtime;\nGRANT CONNECT ON DATABASE edutrack_s7_local_test TO edutrack_local_snapshot;\n'
 def test_frozen_explicit_connect_grants(self):self.assertEqual(len(m.database_acl_from_dump(self.sql,'edutrack_s7_local_test')['commands']),2)
 def test_reject_unknown_owner(self):
  with self.assertRaises(ValueError):m.database_acl_from_dump(self.sql.replace('OWNER TO postgres','OWNER TO other'),'edutrack_s7_local_test')
 def test_reject_grant_option(self):
  with self.assertRaises(ValueError):m.database_acl_from_dump(self.sql.replace('TO edutrack_local_snapshot;','TO postgres WITH GRANT OPTION;'),'edutrack_s7_local_test')
 def test_reject_unknown_privilege(self):
  with self.assertRaises(ValueError):m.database_acl_from_dump(self.sql.replace('GRANT CONNECT','GRANT UNKNOWN',1),'edutrack_s7_local_test')
if __name__=='__main__':unittest.main(verbosity=2)
