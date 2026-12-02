"""Restore an isolated Mac release DB and serve the approved local media asset.

Does not start the release application, sign Gate50, cut over port5173, or touch
existing containers/volumes. No secret/config hashes or raw rows are exported.
"""
from pathlib import Path
import hashlib, importlib.util, json, os, secrets, shutil, subprocess, sys, tarfile, time
from urllib.parse import quote

HERE=Path(__file__).resolve().parent
CHECKOUT=Path('/private/tmp/quan-execution-20261201/pr178-test-checkout')
PUBLIC=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-release-acceptance')
KIT_LOCATION=Path('/private/tmp/quan-target-execution-20261202/kit-location.private.json')
RELEASE_LOCATION=Path('/private/tmp/quan-release-intake-20261202/release-location.private.json')
MEDIA=Path('/Users/mac/edutrack-lms/outputs/quan-20261202-edutrack-video/edutrack-hoc-chu-dong-120s.mp4')
MEDIA_SHA='198c33222e2c6c95f72e71d677114264004ee0faba5a979c81a7d9bc70be0245'
APPLICATION='7a0547a80015e29e88ba60edba7c86dd97e0cf7c'
TOOLING='b8898364a5fcc1c71862f9cc10942f38b3a27046'
MANIFEST_SHA='97e4e3e8100ef2b8adad25ed8f5e306d7f9336870b2cf90bf1c431509681f965'
PROJECT='edutrack-release-mac-20261202'
MEDIA_URL='http://127.0.0.1:5180/media/edutrack-hoc-chu-dong-120s.mp4'
PG_IMAGE='sha256:8c09255f70126bbf4797edd5f25821cad8151c24536dccd100b3b7df7cd30b42'
FE_IMAGE='sha256:11aa27e728a13ce9af9cd1803d0ef63341db69ece6fd792b2cd911b33e42458f'
BE_IMAGE='sha256:7f825b0c77311d08aeaf6ae88ca90d0877b4e40cd9c368f8ca88851060cef668'

def sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def write(path,data,mode=0o600):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,mode)
    with os.fdopen(fd,'w') as f:f.write(data)
def save(path,value):write(path,json.dumps(value,indent=2)+'\n')
def clean_env():
    env=dict(os.environ)
    for key in ('DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH','DOCKER_API_VERSION'):
        env.pop(key,None)
    return env

if (HERE/'release-target-location.private.json').exists():raise RuntimeError('TARGET_ALREADY_PREPARED_DO_NOT_REPEAT')
assert subprocess.check_output(['git','-c','core.fsmonitor=false','rev-parse','HEAD'],cwd=CHECKOUT,text=True).strip()==TOOLING
assert not subprocess.check_output(['git','-c','core.fsmonitor=false','status','--porcelain'],cwd=CHECKOUT,text=True).strip()
subprocess.run(['git','-c','core.fsmonitor=false','diff','--exit-code',APPLICATION,TOOLING,'--','backend','frontend','migrations'],cwd=CHECKOUT,check=True,stdout=subprocess.DEVNULL)
assert MEDIA.stat().st_size==2047778 and sha(MEDIA)==MEDIA_SHA
kitloc=json.loads(KIT_LOCATION.read_text());kit=Path(kitloc['kit'])
assert kitloc['manifestSha256']=='977f5a75f50a2052a8b4be7c04246cef877119ce3d4ba8bfba1e761938259ec3'
sys.dont_write_bytecode=True  # Never add __pycache__ to the immutable recovery kit.
spec=importlib.util.spec_from_file_location('reviewed_recover',kit/'recover.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
km=module.verify_kit(kit,kitloc['manifestSha256'])
release=json.loads(RELEASE_LOCATION.read_text());promoted=Path(release['promoted'])
assert sha(promoted/'release-manifest.json')==MANIFEST_SHA
manifest=json.loads((promoted/'release-manifest.json').read_text());assert manifest['application']['releaseSha']==APPLICATION
parent=Path('/Users/mac/.local/share/edutrack-lms/release-targets')
parent.mkdir(mode=0o700,exist_ok=True);os.chmod(parent,0o700)
assert parent.resolve()==parent and parent.stat().st_uid==os.getuid() and shutil.disk_usage(parent).free>3*1024**3
target=parent/('20261202-7a0547a-'+secrets.token_hex(4));target.mkdir(mode=0o700)
state={'target':str(target),'kit':str(kit),'promoted':str(promoted),'project':PROJECT,'network':PROJECT+'_default',
       'dbContainer':PROJECT+'-database-1','mediaContainer':PROJECT+'-media','manifestSha256':MANIFEST_SHA,
       'applicationSha':APPLICATION,'toolingSha':TOOLING,'phase':'PREPARING','gate50Approved':False}
save(HERE/'release-target-location.private.json',state)
def run(args,stdin=None,timeout=180):
    p=subprocess.run([str(a) for a in args],stdin=stdin,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=clean_env(),timeout=timeout)
    if p.returncode:
        write(target/('private-error-'+secrets.token_hex(3)+'.log'),(p.stdout+p.stderr).decode(errors='replace'))
        raise RuntimeError('COMMAND_FAILED_PRIVATE_DETAILS_RETAINED')
    return p.stdout.decode()
endpoint=run(['docker','context','inspect','--format','{{.Endpoints.docker.Host}}']).strip()
assert endpoint.startswith('unix:///')
def docker(*args,**kwargs):return run(['docker','--host',endpoint,*args],**kwargs)
def mark(stage):
    print(json.dumps({'stage':stage}),flush=True)
    state['phase']=stage
    (HERE/'release-target-location.private.json').write_text(json.dumps(state,indent=2)+'\n')
    os.chmod(HERE/'release-target-location.private.json',0o600)
def verifier(mode):
    return docker('run','--rm','--pull=never','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges',
      '--tmpfs','/tmp:rw,nosuid,nodev,size=16m','--user',str(os.getuid())+':'+str(os.getgid()),'--network',state['network'],
      '--mount','type=bind,src='+str(kit)+',dst=/kit,readonly',
      '--mount','type=bind,src='+str(target)+',dst=/run/task',
      '--mount','type=bind,src='+str(target/'migrations')+',dst=/app/migrations,readonly',
      '--entrypoint','node',km['images']['backend'],'/kit/verifier.cjs',mode)

mark('verify_native_images_and_new_target')
server=json.loads(docker('version','--format','{{json .Server}}'))
assert server['Os']=='linux' and server['Arch']=='arm64'
for image in (PG_IMAGE,BE_IMAGE,FE_IMAGE):
    data=json.loads(docker('image','inspect','--format','{{json .}}',image))
    assert data['Id']==image and data['Os']=='linux' and data['Architecture']=='arm64'
assert not docker('ps','--all','--filter','label=com.docker.compose.project='+PROJECT,'--format','{{.Names}}').strip()
assert PROJECT+'_default' not in docker('network','ls','--format','{{.Name}}').splitlines()
assert PROJECT+'-data' not in docker('volume','ls','--format','{{.Name}}').splitlines()
for name in ('migrations','empty-init','media'):(target/name).mkdir(mode=0o700)
with tarfile.open(kit/'source.tar') as archive:
    selected=[m for m in archive if (m.name.startswith('migrations/') and m.name.endswith('.sql')) or m.name=='scripts/lib/sprint5-demo-data.js']
    assert len(selected)==7
    for m in selected:
        assert m.isfile() and m.size<5*1024**2 and '..' not in Path(m.name).parts
        destination=target/('fixture.cjs' if m.name.endswith('.js') else m.name)
        fd=os.open(destination,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
        with os.fdopen(fd,'wb') as out:out.write(archive.extractfile(m).read())
run(['node',kit/'crypt.cjs','decrypt',kit/'dump.key',kit/'database.dump.aesgcm',target/'database.dump',kit/'encryption.json'])
with (target/'database.dump').open('rb') as f:
    sql=docker('run','--rm','-i','--pull=never','--network','none','--entrypoint','pg_restore',PG_IMAGE,'--schema-only','--create','--file=-',stdin=f)
save(target/'database-acl-from-backup.json',module.database_acl_from_dump(sql,km['database']))
dbcompose={'services':{'database':{'image':PG_IMAGE,'restart':'unless-stopped',
    'environment':{'POSTGRES_USER':'postgres','POSTGRES_DB':'postgres','POSTGRES_PASSWORD_FILE':'/run/secrets/database_password','POSTGRES_INITDB_ARGS':'--auth-host=scram-sha-256 --auth-local=peer','TZ':'UTC'},
    'volumes':[{'type':'volume','source':'pgdata','target':'/var/lib/postgresql/data'},
               {'type':'bind','source':str(kit/'config/database_password'),'target':'/run/secrets/database_password','read_only':True},
               {'type':'bind','source':str(target/'empty-init'),'target':'/docker-entrypoint-initdb.d','read_only':True}],
    'healthcheck':{'test':['CMD-SHELL','pg_isready -h 127.0.0.1 -U postgres -d postgres'],'interval':'1s','timeout':'3s','retries':60}}},
    'volumes':{'pgdata':{'name':PROJECT+'-data','labels':{'edutrack.purpose':'release-isolated-target'}}},
    'networks':{'default':{'internal':True,'labels':{'edutrack.purpose':'release-isolated-target'}}}}
save(target/'docker-compose.database.json',dbcompose)
mark('restore_frozen_checkpoint_into_new_cluster')
docker('compose','-p',PROJECT,'-f',str(target/'docker-compose.database.json'),'up','--no-build','--detach','--wait','database')
verifier('roles')
with (target/'database.dump').open('rb') as f:
    docker('exec','-i','--user','postgres',state['dbContainer'],'pg_restore','-U','postgres','--dbname=postgres','--create','--exit-on-error',stdin=f)
verifier('before')
mark('freeze_approved_media_delta')
shutil.copyfile(HERE/'freeze-target.cjs',target/'freeze-target.cjs');os.chmod(target/'freeze-target.cjs',0o600)
save(target/'target-public-input.json',{'mediaUrl':MEDIA_URL,'releaseSha':APPLICATION,'manifestSha256':MANIFEST_SHA})
docker('run','--rm','--pull=never','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges',
  '--tmpfs','/tmp:rw,nosuid,nodev,size=16m','--user',str(os.getuid())+':'+str(os.getgid()),'--network',state['network'],
  '--mount','type=bind,src='+str(kit)+',dst=/kit,readonly','--mount','type=bind,src='+str(target)+',dst=/run/task',
  '--mount','type=bind,src='+str(target/'migrations')+',dst=/app/migrations,readonly','--entrypoint','node',BE_IMAGE,'/run/task/freeze-target.cjs')
runtime_password=(kit/'config/runtime_password').read_text().strip()
env_lines=['DATABASE_URL=postgresql://edutrack_local_runtime:'+quote(runtime_password,safe='')+'@database:5432/'+km['database'],
    'DATABASE_TRANSPORT=tcp','DB_SCHEMA=public','JWT_ACCESS_SECRET='+(kit/'config/jwt_access').read_text().strip(),
    'JWT_REFRESH_SECRET='+(kit/'config/jwt_refresh').read_text().strip(),'ADVANCED_ANALYTICS_ENABLED=true']
assert all('\n' not in s and '\r' not in s for s in env_lines)
write(target/'runtime.env','\n'.join(env_lines)+'\n')
mark('serve_readonly_educational_media_on_loopback')
shutil.copyfile(MEDIA,target/'media/edutrack-hoc-chu-dong-120s.mp4');os.chmod(target/'media/edutrack-hoc-chu-dong-120s.mp4',0o644)
shutil.copyfile(HERE/'media-nginx.conf',target/'media-nginx.conf');os.chmod(target/'media-nginx.conf',0o644)
docker('run','--detach','--pull=never','--name',state['mediaContainer'],'--label','edutrack.purpose=release-media',
    '--network',state['network'],'--read-only','--user','101:101','--cap-drop=ALL','--security-opt=no-new-privileges',
    '--memory','64m','--cpus','0.25','--tmpfs','/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777',
    '--publish','127.0.0.1:5180:8080','--mount','type=bind,src='+str(target/'media-nginx.conf')+',dst=/etc/nginx/nginx.conf,readonly',
    '--mount','type=bind,src='+str(target/'media/edutrack-hoc-chu-dong-120s.mp4')+',dst=/srv/edutrack-hoc-chu-dong-120s.mp4,readonly',
    '--entrypoint','nginx',FE_IMAGE,'-g','daemon off;')
media_input={'version':1,'kind':'EDUTRACK_MEDIA_CHECK_INPUT','status':'APPROVED_MEDIA_INPUT','origin':'http://127.0.0.1:5174',
    'declaredSource':{'applicationSha':APPLICATION,'toolingSha':TOOLING,'manifestSha256':MANIFEST_SHA},
    'media':{'approvalRef':'User explicitly requested 120s educational Vietnamese audio video on20261202; Quân prepared loopback release media target',
             'url':MEDIA_URL,'bytes':2047778,'sha256':MEDIA_SHA,'contentType':'video/mp4','durationSeconds':120}}
save(target/'media-input.json',media_input)
mark('TARGET_PREPARED_PENDING_BACKUP_AND_PEER_GATE50')
PUBLIC.mkdir(exist_ok=True)
for name in ('roles-result.json','preflight-before.json','frozen-release-baseline.json','media-fixture-ledger.json','target-preflight.json'):
    shutil.copyfile(target/name,PUBLIC/name)
receipt={'status':state['phase'],'targetAlias':'quan-mac-demo-20261202','composeProject':PROJECT,'targetPlatform':'linux/arm64',
    'applicationSha':APPLICATION,'executionToolingSha':TOOLING,'manifestSha256':MANIFEST_SHA,
    'media':{'url':MEDIA_URL,'sha256':MEDIA_SHA,'bytes':2047778,'durationSeconds':120},
    'db':{'database':km['database'],'host':'database','port':5432,'schema':'public','runtimeRole':'edutrack_local_runtime'},
    'sourceFreeKitAnchor':kitloc['manifestSha256'],'originalCheckpointPreserved':True,
    'onlyPreparedNewResources':True,'releaseAppStarted':False,'cutover':False,'gate50Approved':False,
    'newReleaseBackup':'PENDING','peerTargetReceipt':'PENDING','scope':'Preparation, not RTO drill or release acceptance'}
save(PUBLIC/'target-preparation.json',receipt)
print(json.dumps(receipt),flush=True)
