"""Back up only the new frozen release-preparation DB, with exported snapshot.

Private checkpoint/key/config remain on this Mac. No source precheck mutation,
rebuild, delete/prune, new benchmark, Gate50 approval or app deploy.
"""
from pathlib import Path
import hashlib,json,os,secrets,shutil,subprocess,time
HERE=Path(__file__).resolve().parent
loc=json.loads((HERE/'release-target-location.private.json').read_text())
target=Path(loc['target']);kit=Path(loc['kit'])
PUB=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-release-acceptance')
CHECKOUT=Path('/private/tmp/quan-execution-20261201/pr178-test-checkout')
APP='7a0547a80015e29e88ba60edba7c86dd97e0cf7c'
BE='sha256:7f825b0c77311d08aeaf6ae88ca90d0877b4e40cd9c368f8ca88851060cef668'
FE='sha256:11aa27e728a13ce9af9cd1803d0ef63341db69ece6fd792b2cd911b33e42458f'
PG='sha256:8c09255f70126bbf4797edd5f25821cad8151c24536dccd100b3b7df7cd30b42'
def sha(p):
 with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def write(p,data):
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:f.write(data)
def save(p,value):write(p,json.dumps(value,indent=2)+'\n')
if (HERE/'release-checkpoint-location.private.json').exists():raise RuntimeError('CHECKPOINT_ALREADY_CREATED_DO_NOT_REPEAT')
parent=Path('/Users/mac/.local/share/edutrack-lms/backups');assert parent.resolve()==parent and parent.stat().st_uid==os.getuid()
assert shutil.disk_usage(parent).free>3*1024**3
backup=parent/('20261202-release-7a0547a-'+secrets.token_hex(4));backup.mkdir(mode=0o700)
save(HERE/'release-checkpoint-location.private.json',{'backup':str(backup),'target':str(target),'status':'CREATING'})
def run(args,stdout=None,timeout=180):
 p=subprocess.run([str(a) for a in args],stdout=stdout if stdout is not None else subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
 if p.returncode:
  write(backup/('private-error-'+secrets.token_hex(3)+'.log'),((p.stdout or b'')+p.stderr).decode(errors='replace'))
  raise RuntimeError('CHECKPOINT_COMMAND_FAILED_PRIVATE_DETAILS_RETAINED')
 return (p.stdout or b'').decode()
def docker(*args,**kw):return run(['docker',*args],**kw)
def wait_file(name):
 for _ in range(180):
  p=backup/name
  if p.exists():return json.loads(p.read_text())
  time.sleep(.2)
 raise RuntimeError('SNAPSHOT_OUTPUT_DEADLINE')
shutil.copyfile(HERE/'checkpoint-snapshot.cjs',backup/'checkpoint-snapshot.cjs');os.chmod(backup/'checkpoint-snapshot.cjs',0o600)
holder=loc['project']+'-checkpoint-holder'
print('Exporting repeatable-read snapshot on the new release DB',flush=True)
docker('run','--detach','--pull=never','--name',holder,'--label','edutrack.purpose=release-checkpoint',
 '--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user',str(os.getuid())+':'+str(os.getgid()),'--network',loc['network'],
 '--mount','type=bind,src='+str(kit)+',dst=/kit,readonly','--mount','type=bind,src='+str(target)+',dst=/target,readonly',
 '--mount','type=bind,src='+str(backup)+',dst=/backup','--entrypoint','node',BE,'/backup/checkpoint-snapshot.cjs')
snap=wait_file('snapshot-ready.json');assert __import__('re').fullmatch('[0-9A-Fa-f-]+',snap['snapshot'])
fd=os.open(backup/'database.dump',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'wb') as stream:
 docker('exec','--user','postgres',loc['dbContainer'],'pg_dump','-U','postgres','--dbname=edutrack_s7_local_test','--format=custom','--create','--snapshot='+snap['snapshot'],stdout=stream)
save(backup/'dump-finished.json',{'atEpochMs':round(time.time()*1000),'dumpSha256':sha(backup/'database.dump')})
wait_file('snapshot-released.json')
assert docker('wait',holder).strip()=='0'
roles=docker('exec','--user','postgres',loc['dbContainer'],'pg_dumpall','-U','postgres','--roles-only','--no-role-passwords')
assert 'PASSWORD ' not in roles
write(backup/'roles-without-passwords.sql',roles)
run(['node',kit/'crypt.cjs','encrypt',backup/'dump.key',backup/'database.dump',backup/'database.dump.aesgcm',backup/'encryption.json'])
(backup/'config').mkdir(mode=0o700)
for name in ('database_password','runtime_password','snapshot_password','jwt_access','jwt_refresh','demo_password'):
 shutil.copyfile(kit/'config'/name,backup/'config'/name);os.chmod(backup/'config'/name,0o600)
for source,name in [(target/'runtime.env','runtime.env'),(target/'media-nginx.conf','media-nginx.conf'),(target/'media/edutrack-hoc-chu-dong-120s.mp4','educational-video.mp4')]:
 shutil.copyfile(source,backup/name);os.chmod(backup/name,0o600)
shutil.copyfile(Path(loc['promoted'])/'release-manifest.json',backup/'release-manifest.json');os.chmod(backup/'release-manifest.json',0o600)
shutil.copyfile(target/'media-fixture-ledger.json',backup/'media-fixture-ledger.json');os.chmod(backup/'media-fixture-ledger.json',0o600)
fd=os.open(backup/'source-support.tar',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'wb') as stream:
 run(['git','-c','core.fsmonitor=false','archive',APP,'migrations','scripts/lib/sprint5-demo-data.js'],stdout=stream)
print('Saving the three pinned local images, without rebuild',flush=True)
docker('save','--output',str(backup/'images.tar'),PG,BE,FE,timeout=300);os.chmod(backup/'images.tar',0o600)
images={'database':PG,'backend':BE,'frontend':FE}
files={n:{'bytes':(backup/n).stat().st_size,'sha256':sha(backup/n)} for n in ('database.dump.aesgcm','encryption.json','roles-without-passwords.sql','frozen-catalog-data.json','source-support.tar','images.tar','release-manifest.json','media-fixture-ledger.json','educational-video.mp4','media-nginx.conf')}
manifest={'kind':'MAC_ONLY_RELEASE_PREPARATION_CHECKPOINT','applicationSha':APP,'executionToolingSha':loc['toolingSha'],
 'releaseManifestSha256':loc['manifestSha256'],'sourceSystemIdentifier':snap['sourceSystemIdentifier'],'frozenAt':snap['at'],
 'database':'edutrack_s7_local_test','images':images,'files':files,'encryptedDump':True,
 'snapshotConsistent':snap['all16TableHashesAndCatalogMatchFrozenTarget'],'globalPublicDefaultAclEntries':0,
 'retention':'UNTIL_QUAN_REQUESTS_DELETE_NO_AUTO_PRUNE','location':'THIS_MAC_ONLY','keyAndConfigOnSameMac':True,
 'rpo':'EXACT_NEW_FROZEN_DATASET_INCLUDING_TWO_APPROVED_MEDIA_URLS','rtoTargetSeconds':900,
 'gate50Approved':False,'restoreOfThisCheckpoint':'NOT_RUN'}
save(backup/'manifest.json',manifest)
save(PUB/'release-checkpoint.json',manifest)
location={'backup':str(backup),'target':str(target),'status':'CHECKPOINT_CREATED_RESTORE_NOT_RUN','manifestSha256':sha(backup/'manifest.json')}
(HERE/'release-checkpoint-location.private.json').write_text(json.dumps(location,indent=2)+'\n');os.chmod(HERE/'release-checkpoint-location.private.json',0o600)
print(json.dumps({'status':location['status'],'encryptedDumpBytes':files['database.dump.aesgcm']['bytes'],
 'backupSha256':files['database.dump.aesgcm']['sha256'],'all16TableHashesMatch':True,'snapshotConsistent':True,'gate50Approved':False}),flush=True)
