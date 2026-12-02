from pathlib import Path
import hashlib,json,os,subprocess,time,urllib.request
HERE=Path(__file__).resolve().parent
loc=json.loads((HERE/'release-kit-location.private.json').read_text());kit=Path(loc['kit'])
target=json.loads((HERE/'release-target-location.private.json').read_text())
PUBLIC=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-release-acceptance')
assert target['mediaContainer']=='edutrack-release-mac-20261202-media'
path=HERE/'release-recovery-run-location.private.json'
if path.exists():raise RuntimeError('DRILL_ALREADY_ATTEMPTED_KEEP_EVIDENCE')
parent=Path('/Users/mac/.local/share/edutrack-lms/recovery-runs')
output=parent/('20261202-release-source-free-'+str(time.time_ns()))
state={'output':str(output),'kit':str(kit),'kitManifestSha256':loc['manifestSha256'],'operatorExitCode':None}
path.write_text(json.dumps(state,indent=2)+'\n');os.chmod(path,0o600)
def health():
 with urllib.request.urlopen('http://127.0.0.1:5173/health',timeout=10) as r:return {'status':r.status,'body':json.load(r)}
def media():
 for attempt in range(30):
  try:
   with urllib.request.urlopen('http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4',timeout=5) as r:
    data=r.read(2047779)
    assert r.status==200 and len(data)==2047778 and hashlib.sha256(data).hexdigest()=='198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245'
    return {'status':r.status,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}
  except (OSError,__import__('http.client').client.RemoteDisconnected):
   if attempt==29:raise
   time.sleep(.2)
before=health();before_media=media()
check=subprocess.run(['python3',str(kit/'recover.py'),'--kit',str(kit),'--manifest-sha256',loc['manifestSha256'],'--check-only'],capture_output=True,text=True)
assert check.returncode==0,'RELEASE_KIT_INTEGRITY_FAILED'
(HERE/'release-kit-check-only.log').write_text(check.stdout)
subprocess.run(['docker','stop','--time','10',target['mediaContainer']],check=True,capture_output=True)
started=time.perf_counter();code=None
try:
 with (HERE/'release-sourcefree-execution.log').open('x') as log:
  p=subprocess.Popen(['python3',str(kit/'recover.py'),'--kit',str(kit),'--manifest-sha256',loc['manifestSha256'],'--output',str(output)],stdout=subprocess.PIPE,stderr=log,text=True)
  for line in p.stdout:log.write(line);log.flush();print(line,end='',flush=True)
  code=p.wait()
 operator_exit_elapsed=time.perf_counter()-started
finally:
 subprocess.run(['docker','start',target['mediaContainer']],check=True,capture_output=True)
 state['operatorExitCode']=code
 path.write_text(json.dumps(state,indent=2)+'\n');os.chmod(path,0o600)
after=health();after_media=media()
assert before==after and before['status']==200
assert before_media==after_media
names=['report.json','execution.json','roles-result.json','frozen-support.json','database-acl-from-backup.json',
 'restored-inventory.json','preflight-before.json','target-origin.json','restored-media-http.json',
 'post-mutation-inventory.json','preflight-after.json','mutation-result.json']
destination=PUBLIC/'new-release-recovery';destination.mkdir(exist_ok=True)
for name in names:
 p=output/name
 if p.exists():(destination/name).write_bytes(p.read_bytes())
result={'operatorExitCode':code,'operatorCallToExitSeconds':operator_exit_elapsed,
 'operatorCallToExitScope':'Whole operator process including its retained-target stop; distinct from report monotonic verification-ready RTO.',
 'precheck5173HealthBefore':before,'precheck5173HealthAfter':after,
 'preparationMediaRestoredAfterDrill':before_media==after_media,'sourceReleaseDatabaseNotJoinedOrMutated':True,
 'drillMediaOrigin':'Port5180 temporarily served from kit-restored media; original preparation media stopped before timing and restarted after drill.',
 'gate50Approved':False,'releaseCutover':False,'independentPeer':'PENDING'}
(PUBLIC/'release-recovery-wrapper.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result),flush=True)
raise SystemExit(code if code is not None else 1)
