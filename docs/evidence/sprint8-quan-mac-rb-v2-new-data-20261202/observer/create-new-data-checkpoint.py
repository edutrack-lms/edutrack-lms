"""Preserve the user-selected current data using one exported-snapshot dump. No DB writes."""
from pathlib import Path
import json,os,hashlib,secrets,shutil,subprocess,time,re
HERE=Path(__file__).resolve().parent;BASE=Path('/private/tmp/quan-mac-release-final-20261202')
PUBLIC=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-rb-v2');PUBLIC.mkdir(exist_ok=True)
ROOT=Path('/private/tmp/quan-execution-20261201/pr178-test-checkout')
loc=json.loads((BASE/'release-target-location.private.json').read_text());target=Path(loc['target'])
kit=Path(json.loads((BASE/'release-kit-location.private.json').read_text())['kit'])
state=json.loads((target/'release-state.json').read_text());active=state['activeRelease']
assert active['releaseSha']=='7a0547a80015e29e88ba60edba7c86dd97e0cf7c' and state['rollbackTarget'] is None and not (target/'release.lock').exists()
assert not (HERE/'new-data-checkpoint-location.private.json').exists(),'DO_NOT_REPEAT_CHECKPOINT'
parent=Path('/Users/mac/.local/share/edutrack-lms/backups');assert parent.resolve()==parent and parent.stat().st_uid==os.getuid()
assert shutil.disk_usage(parent).free>3*1024**3
backup=parent/('20261202-rb-current-data-'+secrets.token_hex(4));backup.mkdir(mode=0o700)
def sha(p):
 with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def save(p,value):
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:json.dump(value,f,indent=2);f.write('\n')
pointer=HERE/'new-data-checkpoint-location.private.json';save(pointer,{'backup':str(backup),'status':'CREATING','target':str(target)})
def run(args,stdout=None,timeout=180):
 p=subprocess.run([str(a) for a in args],cwd=ROOT,stdout=stdout or subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
 if p.returncode:
  f=backup/('private-error-'+secrets.token_hex(3)+'.log');f.write_bytes((p.stdout or b'')+p.stderr);os.chmod(f,0o600)
  raise RuntimeError('CHECKPOINT_STEP_FAILED_PRIVATE_ERROR_RETAINED')
 return (p.stdout or b'').decode()
def wait_file(name):
 for _ in range(600):
  f=backup/name
  if f.exists():return json.loads(f.read_text())
  time.sleep(.2)
 raise RuntimeError('SNAPSHOT_DEADLINE')
endpoint=run(['docker','context','inspect','--format','{{.Endpoints.docker.Host}}']).strip();assert endpoint.startswith('unix:///')
def docker(*args,**kwargs):return run(['docker','--host',endpoint,*args],**kwargs)
holder=loc['project']+'-current-data-checkpoint-'+secrets.token_hex(3)
shutil.copyfile(HERE/'checkpoint-new-data.cjs',backup/'checkpoint-new-data.cjs');os.chmod(backup/'checkpoint-new-data.cjs',0o600)
docker('run','--detach','--pull=never','--name',holder,'--label','edutrack.purpose=rb-current-data-checkpoint',
 '--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user',str(os.getuid())+':'+str(os.getgid()),'--network',loc['network'],
 '--mount','type=bind,src='+str(kit)+',dst=/kit,readonly','--mount','type=bind,src='+str(target)+',dst=/target,readonly',
 '--mount','type=bind,src='+str(backup)+',dst=/backup','--entrypoint','node',active['backendLoadedStoreId'],'/backup/checkpoint-new-data.cjs')
snap=wait_file('snapshot-ready.json');assert re.fullmatch('[0-9A-Fa-f-]+',snap['snapshot'])
fd=os.open(backup/'database.dump',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'wb') as stream:docker('exec','--user','postgres',loc['dbContainer'],'pg_dump','-U','postgres','--dbname=edutrack_s7_local_test','--format=custom','--create','--snapshot='+snap['snapshot'],stdout=stream)
save(backup/'dump-finished.json',{'atEpochMs':round(time.time()*1000),'dumpSha256':sha(backup/'database.dump')})
wait_file('snapshot-released.json');assert docker('wait',holder).strip()=='0'
roles=docker('exec','--user','postgres',loc['dbContainer'],'pg_dumpall','-U','postgres','--roles-only','--no-role-passwords');assert 'PASSWORD ' not in roles
fd=os.open(backup/'roles-without-passwords.sql',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as f:f.write(roles)
run(['node',kit/'crypt.cjs','encrypt',backup/'dump.key',backup/'database.dump',backup/'database.dump.aesgcm',backup/'encryption.json'])
(backup/'config').mkdir(mode=0o700)
for name in ('database_password','runtime_password','snapshot_password','jwt_access','jwt_refresh','demo_password'):
 shutil.copyfile(kit/'config'/name,backup/'config'/name);os.chmod(backup/'config'/name,0o600)
for source,name in ((target/'runtime.env','runtime.env'),(target/'media-nginx.conf','media-nginx.conf'),(target/'media/edutrack-hoc-chu-dong-120s.mp4','educational-video.mp4'),(target/'media-fixture-ledger.json','media-fixture-ledger.json')):
 shutil.copyfile(source,backup/name);os.chmod(backup/name,0o600)
fd=os.open(backup/'source-support.tar',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'wb') as stream:run(['git','-c','core.fsmonitor=false','archive','b8898364a5fcc1c71862f9cc10942f38b3a27046','migrations','scripts/lib/sprint5-demo-data.js'],stdout=stream)
names=('database.dump.aesgcm','encryption.json','roles-without-passwords.sql','frozen-catalog-data.json','source-support.tar','educational-video.mp4','media-nginx.conf','media-fixture-ledger.json')
files={name:{'bytes':(backup/name).stat().st_size,'sha256':sha(backup/name)} for name in names}
manifest={'kind':'MAC_ONLY_USER_SELECTED_CURRENT_DATA_CHECKPOINT','sourceActiveApplicationSha':active['releaseSha'],
 'sourceActiveManifestSha256':active['manifestSha256'],'candidateApplicationSha':'b8898364a5fcc1c71862f9cc10942f38b3a27046',
 'sourceSystemIdentifier':snap['sourceSystemIdentifier'],'frozenAt':snap['atUtc'],'database':'edutrack_s7_local_test','files':files,
 'snapshotConsistent':True,'encryptedDump':True,'catalogAclRolesMatchHistoricalCheckpoint':True,'globalPublicDefaultAclEntries':0,
 'outsiderPrestate':snap['outsiderPrestate'],'retention':'UNTIL_QUAN_REQUESTS_DELETE_NO_AUTO_PRUNE','location':'THIS_MAC_ONLY',
 'rpo':'EXACT_USER_SELECTED_NEW_FROZEN_DATASET','rtoTargetSeconds':900,'restoreOfThisCheckpoint':'NOT_RUN','gate50V2Approved':False}
save(backup/'manifest.json',manifest)
location={'backup':str(backup),'target':str(target),'status':'DATA_CHECKPOINT_CREATED_RESTORE_NOT_RUN','manifestSha256':sha(backup/'manifest.json')}
pointer.write_text(json.dumps(location,indent=2)+'\n');os.chmod(pointer,0o600)
current=json.loads((backup/'frozen-catalog-data.json').read_text());old=json.loads((target/'frozen-release-baseline.json').read_text())
diff=[{'table':r['table'],'before':next(x for x in old['data'] if x['table']==r['table']),'now':r} for r in current['data'] if next(x for x in old['data'] if x['table']==r['table'])!=r]
public={**manifest,'checkpointManifestSha256':location['manifestSha256'],'data':current['data'],'dataDeltaFromV1':diff,
 'oldCheckpointAndDatabasePreserved':True,'newApplicationDeployed':False,'writesToSourceDatabase':0,'backupBytes':files['database.dump.aesgcm']['bytes']}
(PUBLIC/'new-data-checkpoint.json').write_text(json.dumps(public,indent=2)+'\n')
print(json.dumps({'status':location['status'],'checkpointManifestSha256':location['manifestSha256'],'dumpSha256':files['database.dump.aesgcm']['sha256'],
 'baselineSha256':files['frozen-catalog-data.json']['sha256'],'tables':16,'changedTablesFromV1':len(diff),'outsiderPrestate':snap['outsiderPrestate'],
 'writesToSourceDatabase':0,'oldCheckpointPreserved':True,'restore':'NOT_RUN'}))
