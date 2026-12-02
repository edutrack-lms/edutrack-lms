"""Read-only target witness for intake and each R-B boundary. No runtime mutation."""
from pathlib import Path
import json,os,subprocess,hashlib,urllib.request,sys,re
HERE=Path(__file__).resolve().parent;BASE=Path('/private/tmp/quan-mac-release-final-20261202')
PUBLIC=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-rb-v2');PUBLIC.mkdir(exist_ok=True)
ROOT=Path('/private/tmp/quan-execution-20261201/pr178-test-checkout')
stage=sys.argv[1];assert stage in ('intake-v1','new-baseline-v1','after-recovery-v1','before-v2','after-v2','after-rollback-v1','after-final-v2')
loc=json.loads((BASE/'release-target-location.private.json').read_text());target=Path(loc['target'])
kitpointer=HERE/'new-recovery-kit-location.private.json'
if not kitpointer.exists():kitpointer=BASE/'release-kit-location.private.json'
kl=json.loads(kitpointer.read_text());kit=Path(kl['kit'])
cppointer=HERE/'new-data-checkpoint-location.private.json'
if not cppointer.exists():cppointer=BASE/'release-checkpoint-location.private.json'
cp_loc=json.loads(cppointer.read_text());cpdir=Path(cp_loc['backup']);cp=json.loads((cpdir/'manifest.json').read_text())
def run(args,timeout=90):
 p=subprocess.run([str(a) for a in args],capture_output=True,text=True,timeout=timeout)
 if p.returncode:
  err=HERE/('observer-'+stage+'-error.private.json');err.write_text(json.dumps({'returnCode':p.returncode,'stderr':p.stderr,'stdout':p.stdout},indent=2)+'\n');os.chmod(err,0o600)
  safe=re.search(r'GATE50_REFRESH_FAILED:[A-Za-z_:0-9]+',p.stderr)
  raise RuntimeError('TARGET_OBSERVER_FAILED:'+(safe.group(0) if safe else 'PRIVATE_DETAILS_OMITTED'))
 return p.stdout
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
endpoint=run(['docker','context','inspect','--format','{{.Endpoints.docker.Host}}']).strip();assert endpoint.startswith('unix:///')
def docker(*args):return run(['docker','--host',endpoint,*args])
state=json.loads((target/'release-state.json').read_text());active=state['activeRelease'];assert active and not (target/'release.lock').exists()
if stage in ('intake-v1','new-baseline-v1','after-recovery-v1','before-v2','after-rollback-v1'):assert active['manifestSha256']=='97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965'
else:assert active['manifestSha256']==json.loads((HERE/'release-location.private.json').read_text())['manifestSha256']
containers={}
for service in ('backend','frontend','database'):
 c=json.loads(docker('inspect',loc['project']+'-'+service+'-1'))[0]
 assert c['State']['Running'] and c['Config']['Labels']['com.docker.compose.project']==loc['project']
 if service!='database':assert c['Image']==active[service+'LoadedStoreId'] and c['State']['Health']['Status']=='healthy'
 else:
  assert c['Id']=='ac0d299504210d942e15eb3c1eb9c4f7797611936f8c6e44e908f2dffc104a17'
  assert c['Image']=='sha256:8c09255f70126bbf4797edd5f25821cad8151c24536dccd100b3b7df7cd30b42'
  assert any(m.get('Name')=='edutrack-release-mac-20261202-data' and m['Destination']=='/var/lib/postgresql/data' for m in c['Mounts'])
 containers[service]={'id':c['Id'],'imageId':c['Image'],'running':True,'startedAt':c['State']['StartedAt']}
args=['docker','--host',endpoint,'run','--rm','--pull=never','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user',str(os.getuid())+':'+str(os.getgid()),
 '--network',loc['network'],'--mount','type=bind,src='+str(kit)+',dst=/kit,readonly','--mount','type=bind,src='+str(target)+',dst=/target,readonly',
 '--mount','type=bind,src='+str(cpdir/'frozen-catalog-data.json')+',dst=/target/frozen-release-baseline.json,readonly',
 '--mount','type=bind,src='+str(target/'migrations')+',dst=/app/migrations,readonly',
 '--mount','type=bind,src=/private/tmp/quan-gate50-v1-20261202,dst=/inspection,readonly',
 '--entrypoint','node',active['backendLoadedStoreId'],'/inspection/refresh-target.cjs']
current=json.loads(run(args));assert current['status']=='CURRENT_TARGET_BINDINGS_PASS'
assert sha(cpdir/'manifest.json')==cp_loc['manifestSha256']
for name in ('database.dump.aesgcm','frozen-catalog-data.json'):assert sha(cpdir/name)==cp['files'][name]['sha256']
assert current['baselineSha256']==cp['files']['frozen-catalog-data.json']['sha256']
assert 'KIT_INTEGRITY_PASS' in run(['python3',kit/'recover.py','--kit',kit,'--manifest-sha256',kl['manifestSha256'],'--check-only'])
def env(p):return dict(line.split('=',1) for line in p.read_text().splitlines() if line and not line.startswith('#'))
assert {**env(target/'runtime.env'),'NODE_ENV':'production','PORT':'3000'}=={**env(kit/'runtime.env'),'NODE_ENV':'production','PORT':'3000'}
for port in (5173,5174):
 with urllib.request.urlopen('http://127.0.0.1:'+str(port)+'/health',timeout=10) as r:assert r.status==200 and json.load(r)['status']=='OK'
result={'kind':'QUAN_RB_READONLY_BOUNDARY_WITNESS','stage':stage,'status':'PASS','atUtc':current['atUtc'],
 'activeRelease':active,'rollbackTarget':state['rollbackTarget'],'containers':containers,'database':current,
 'checkpointSha256':cp['files']['database.dump.aesgcm']['sha256'],'checkpointManifestSha256':cp_loc['manifestSha256'],
 'kitManifestSha256':kl['manifestSha256'],'kitScope':'Current V2 recovery kit' if kitpointer.parent==HERE else 'Historical V1 kit used only for readonly credentials/inventory code',
 'referenceBaseline':'USER_SELECTED_CURRENT_DATA' if cppointer.parent==HERE else 'HISTORICAL_V1',
 'effectiveConfigurationMapsEqual':True,'dbContainerAndVolumePreserved':True,
 'stateSha256':sha(target/'release-state.json'),'writes':0,'newRecovery':False,'newBackup':False,'newNfr':False}
path=PUBLIC/(stage+'-target-observer.json');assert not path.exists(),'DO_NOT_OVERWRITE_BOUNDARY_EVIDENCE'
path.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'stage':stage,'status':'PASS','atUtc':current['atUtc'],'tables':16,'dataCatalogRolesDefaultAclUnchanged':True,
 'activeApplication':active['releaseSha'],'activeManifest':active['manifestSha256'],'checkpointAndKitIntegrity':'PASS','writes':0}))
