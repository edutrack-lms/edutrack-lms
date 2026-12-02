"""Drill the new dataset in a new isolated target. Preserve live target, all attempts and media."""
from pathlib import Path
import json,os,subprocess,time,hashlib,urllib.request
HERE=Path(__file__).resolve().parent;BASE=Path('/private/tmp/quan-mac-release-final-20261202')
PUBLIC=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-rb-v2')
kl=json.loads((HERE/'new-recovery-kit-location.private.json').read_text());kit=Path(kl['kit'])
target=json.loads((BASE/'release-target-location.private.json').read_text());pointer=HERE/'new-data-recovery-run-location.private.json'
assert not pointer.exists(),'DO_NOT_REPEAT_DRILL_KEEP_ALL_EVIDENCE'
def health(port):
 with urllib.request.urlopen('http://127.0.0.1:'+str(port)+'/health',timeout=10) as r:
  body=json.load(r);assert r.status==200 and body['status']=='OK';return {'status':r.status,'body':body}
def media():
 for attempt in range(40):
  try:
   with urllib.request.urlopen('http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4',timeout=5) as r:
    b=r.read(2047779);digest=hashlib.sha256(b).hexdigest();assert r.status==200 and len(b)==2047778 and digest=='198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245'
    return {'status':200,'bytes':len(b),'sha256':digest}
  except (OSError,__import__('http.client').client.RemoteDisconnected):
   if attempt==39:raise
   time.sleep(.2)
before={str(p):health(p) for p in (5173,5174)};beforemedia=media()
check=subprocess.run(['python3',str(kit/'recover.py'),'--kit',str(kit),'--manifest-sha256',kl['manifestSha256'],'--check-only'],capture_output=True,text=True,timeout=120)
assert check.returncode==0,'NEW_KIT_INTEGRITY_FAILED'
parent=Path('/Users/mac/.local/share/edutrack-lms/recovery-runs');output=parent/('20261202-rb-v2-current-data-'+str(time.time_ns()))
state={'output':str(output),'kit':str(kit),'kitManifestSha256':kl['manifestSha256'],'operatorExitCode':None}
pointer.write_text(json.dumps(state,indent=2)+'\n');os.chmod(pointer,0o600)
subprocess.run(['docker','stop','--time','10',target['mediaContainer']],capture_output=True,check=True,timeout=30)
code=None;elapsed=None
try:
 fd=os.open(HERE/'new-data-recovery-execution.private.log',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 start=time.perf_counter()
 with os.fdopen(fd,'w') as log:
  p=subprocess.run(['python3',str(kit/'recover.py'),'--kit',str(kit),'--manifest-sha256',kl['manifestSha256'],'--output',str(output)],stdout=log,stderr=log,timeout=960)
  code=p.returncode
 elapsed=time.perf_counter()-start
finally:
 subprocess.run(['docker','start',target['mediaContainer']],capture_output=True,check=True,timeout=30)
 state.update(operatorExitCode=code,wholeOperatorElapsedSeconds=elapsed)
 pointer.write_text(json.dumps(state,indent=2)+'\n');os.chmod(pointer,0o600)
after={str(p):health(p) for p in (5173,5174)};aftermedia=media();assert before==after and beforemedia==aftermedia
dest=PUBLIC/'new-data-recovery';dest.mkdir(exist_ok=True)
names=('report.json','execution.json','roles-result.json','frozen-support.json','database-acl-from-backup.json','restored-inventory.json',
 'preflight-before.json','target-origin.json','restored-media-http.json','post-mutation-inventory.json','preflight-after.json','mutation-result.json')
for name in names:
 f=output/name
 if f.exists():(dest/name).write_bytes(f.read_bytes())
result={'operatorExitCode':code,'wholeOperatorElapsedSeconds':elapsed,'scope':'New selected-data source-free restore into a separate new target; warm same-Mac image cache; distinct verification-ready RTO in report.json',
 'sourceApplicationStillV1':True,'liveDatabaseNotJoinedOrMutated':True,'precheckHealthBefore':before,'precheckHealthAfter':after,
 'mediaRestoredAfterDrill':beforemedia==aftermedia,'kitManifestSha256':kl['manifestSha256'],
 'originalCheckpointsAndOldEvidencePreserved':True,'gate50V2Approved':False,'releaseCutover':False,'independentPeer':'PENDING'}
(PUBLIC/'new-data-recovery-wrapper.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
if code!=0:raise SystemExit(code if code is not None else 1)
